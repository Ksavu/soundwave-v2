import { AwsClient } from 'aws4fetch'

/** Cloudflare R2 storage for audio-only uploads (cheap, no egress fees). Optional — falls back to Mux when not configured. */
export const r2Enabled = () =>
  !!(process.env.R2_ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY && process.env.R2_BUCKET && process.env.R2_PUBLIC_URL)

const client = () => new AwsClient({
  accessKeyId: process.env.R2_ACCESS_KEY_ID!, secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!, service: 's3', region: 'auto',
})
const objectUrl = (key: string) =>
  `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${process.env.R2_BUCKET}/${key.split('/').map(encodeURIComponent).join('/')}`

/** Compressed audio stored on R2 as-is (small, instant). WAV is NOT here: it goes to Mux, which converts it to a small stream. */
export const AUDIO_TYPES: Record<string, string> = {
  'audio/mpeg': 'mp3', 'audio/mp3': 'mp3', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac',
}
export const isWav = (type: string, name = '') => /wav|wave/i.test(type) || /\.wav$/i.test(name)
export const MAX_AUDIO_BYTES = 60 * 1024 * 1024

/** A URL the browser can PUT the file to directly (valid 15 minutes). */
export async function presignUpload(key: string, contentType: string) {
  const url = new URL(objectUrl(key))
  url.searchParams.set('X-Amz-Expires', '900')
  const signed = await client().sign(new Request(url, { method: 'PUT', headers: { 'Content-Type': contentType } }), { aws: { signQuery: true } })
  return signed.url
}

/** Confirms the upload really landed and returns its size (bytes), or null. */
export async function headObject(key: string): Promise<number | null> {
  const res = await client().fetch(objectUrl(key), { method: 'HEAD' })
  if (!res.ok) return null
  return Number(res.headers.get('content-length') ?? 0)
}

export async function deleteObject(key: string) {
  await client().fetch(objectUrl(key), { method: 'DELETE' })
}

export const publicUrl = (key: string) => `${process.env.R2_PUBLIC_URL!.replace(/\/$/, '')}/${key}`

/** The R2 object key for one of our public audio URLs, or null if the URL isn't ours (e.g. demo audio). */
export const keyFromPublicUrl = (url: string | null | undefined) => {
  const base = process.env.R2_PUBLIC_URL?.replace(/\/$/, '')
  if (!url || !base || !url.startsWith(base + '/')) return null
  return url.slice(base.length + 1)
}
