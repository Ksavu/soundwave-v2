import crypto from 'node:crypto'
const auth = () => 'Basic ' + Buffer.from(`${process.env.MUX_TOKEN_ID}:${process.env.MUX_TOKEN_SECRET}`).toString('base64')

/** Create a Mux direct upload. The browser PUTs the file straight to the returned URL. */
export async function createDirectUpload(trackId: string, origin: string) {
  const res = await fetch('https://api.mux.com/video/v1/uploads', {
    method: 'POST',
    headers: { Authorization: auth(), 'Content-Type': 'application/json' },
    body: JSON.stringify({
      cors_origin: origin,
      new_asset_settings: { playback_policies: ['public'], passthrough: trackId, video_quality: 'basic' },
    }),
  })
  if (!res.ok) throw new Error(`Mux upload failed: ${res.status} ${await res.text()}`)
  const { data } = await res.json()
  return { uploadId: data.id as string, url: data.url as string }
}

/** Verify the `mux-signature` header (t=timestamp,v1=hmac). Rejects events older than 5 minutes. */
export function verifyMuxSignature(raw: string, header: string | null, secret: string) {
  if (!header) return false
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=') as [string, string]))
  const t = Number(parts.t)
  if (!t || Math.abs(Date.now() / 1000 - t) > 300 || !parts.v1) return false
  const expected = crypto.createHmac('sha256', secret).update(`${t}.${raw}`).digest('hex')
  const a = Buffer.from(expected), b = Buffer.from(parts.v1)
  return a.length === b.length && crypto.timingSafeEqual(a, b)
}

/** Permanently delete a Mux asset (stops storage billing). Ignores "already gone". */
export async function deleteAsset(assetId: string) {
  const res = await fetch(`https://api.mux.com/video/v1/assets/${encodeURIComponent(assetId)}`, { method: 'DELETE', headers: { Authorization: auth() } })
  return res.ok || res.status === 404
}

/** Cancel a direct upload that never finished. */
export async function cancelUpload(uploadId: string) {
  await fetch(`https://api.mux.com/video/v1/uploads/${encodeURIComponent(uploadId)}/cancel`, { method: 'PUT', headers: { Authorization: auth() } }).catch(() => {})
}
