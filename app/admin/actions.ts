'use server'
import { revalidatePath } from 'next/cache'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'

async function assertAdmin() {
  const { profile } = await getSessionProfile()
  if (!profile?.is_admin) throw new Error('Not allowed')
}

export async function resolveReport(form: FormData) {
  await assertAdmin()
  const id = String(form.get('id')), action = String(form.get('action'))
  const type = String(form.get('type')), target = String(form.get('target'))
  const db = supabaseAdmin()
  if (action === 'remove') {
    if (type === 'track') await db.from('tracks').update({ status: 'removed' }).eq('id', target)
    if (type === 'comment') await db.from('comments').update({ hidden: true }).eq('id', target)
    // close every open report on the same target
    await db.from('reports').update({ status: 'actioned' }).eq('target_type', type).eq('target_id', target).eq('status', 'open')
  } else {
    await db.from('reports').update({ status: 'dismissed' }).eq('id', id)
  }
  revalidatePath('/admin')
}

export async function setVerified(form: FormData) {
  await assertAdmin()
  await supabaseAdmin().from('profiles').update({ verified: form.get('v') === '1' }).eq('handle', String(form.get('handle')).toLowerCase())
  revalidatePath('/admin')
}
