import { cookies } from 'next/headers'
import { GENRES, type Profile } from './types'

const valid = (list: string[]) => list.filter(x => (GENRES as readonly string[]).includes(x))

/**
 * Which genres the feed should show:
 *  ?g=… (a genre link)  →  signed-in profile genres  →  signed-out cookie  →  all.
 * Returns null for "no filter" (the SQL then applies the profile's genres for signed-in users).
 */
export async function feedGenres(profile: Profile | null, urlG?: string): Promise<string[] | null> {
  if (urlG) { const g = valid(urlG.split(',')); if (g.length) return g }
  if (profile) return null
  const c = (await cookies()).get('vt_genres')?.value
  if (c) { const g = valid(decodeURIComponent(c).split(',')); if (g.length && g.length < GENRES.length) return g }
  return null
}

/** The genre list a visitor currently has selected (for the "Genres (N)" button). */
export async function selectedGenres(profile: Profile | null): Promise<string[]> {
  if (profile?.genres?.length) return profile.genres
  const c = (await cookies()).get('vt_genres')?.value
  const g = c ? valid(decodeURIComponent(c).split(',')) : []
  return g.length ? g : [...GENRES]
}
