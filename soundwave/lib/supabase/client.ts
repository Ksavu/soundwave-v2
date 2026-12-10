'use client'
import { createBrowserClient } from '@supabase/ssr'
let client: ReturnType<typeof createBrowserClient> | undefined
export const supabaseBrowser = () =>
  (client ??= createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!))
