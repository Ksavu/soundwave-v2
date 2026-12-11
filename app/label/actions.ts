'use server'
import { revalidatePath } from 'next/cache'
import { getSessionProfile, supabaseAdmin } from '@/lib/supabase/server'

export async function requestLabel() {
  const { user, profile } = await getSessionProfile()
  if (!user || !profile || profile.is_label) return
  await supabaseAdmin().from('profiles').update({ label_requested: true }).eq('id', user.id)
  revalidatePath('/label')
}
