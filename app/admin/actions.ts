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

export async function setPlan(form: FormData) {
  await assertAdmin()
  const plan = String(form.get('plan'))
  if (!['Free', 'Creator Pro', 'Creator Plus'].includes(plan)) return
  await supabaseAdmin().from('profiles').update({ plan }).eq('handle', String(form.get('handle')).toLowerCase())
  revalidatePath('/admin')
}

export async function resolveRedemption(form: FormData) {
  await assertAdmin()
  const db = supabaseAdmin(), id = String(form.get('id')), action = String(form.get('action'))
  if (action === 'fulfil') await db.from('redemptions').update({ status: 'fulfilled' }).eq('id', id)
  if (action === 'cancel') {
    const { data: r } = await db.from('redemptions').select('*').eq('id', id).single()
    if (r && r.status === 'pending') {
      await db.from('redemptions').update({ status: 'cancelled' }).eq('id', id)
      await db.from('points_ledger').insert({ user_id: r.user_id, points: r.cost, reason: 'refund', ref: id })
    }
  }
  revalidatePath('/admin')
}

export async function resolveLive(form: FormData) {
  await assertAdmin()
  const db = supabaseAdmin(), id = String(form.get('id')), ok = form.get('action') === 'approve'
  const { data: r } = await db.from('live_requests').update({ status: ok ? 'approved' : 'rejected' }).eq('id', id).select('user_id').single()
  if (ok && r) await db.from('profiles').update({ live_enabled: true }).eq('id', r.user_id)
  revalidatePath('/admin')
}

/** Removes every demo account (…@demo.votune.space) and, by cascade, their tracks, votes, ratings and points. */
export async function deleteDemoContent(form: FormData) {
  await assertAdmin()
  if (form.get('confirm') !== 'DELETE') return
  const db = supabaseAdmin()
  const { data: demo } = await db.from('profiles').select('id').eq('is_demo', true)
  for (const p of demo ?? []) await db.auth.admin.deleteUser(p.id)
  revalidatePath('/admin'); revalidatePath('/')
}
