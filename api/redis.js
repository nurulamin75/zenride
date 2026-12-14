/** Upstash Redis REST. Accepts the names Vercel sets when Redis is connected. */
function creds() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  if (!url || !token) return null
  return { url: url.replace(/\/$/, ''), token }
}

async function command(parts) {
  const redis = creds()
  if (!redis) return null
  const [name, ...args] = parts
  const path = [name, ...args].map((p) => encodeURIComponent(p)).join('/')
  const res = await fetch(`${redis.url}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${redis.token}` },
  })
  if (!res.ok) return null
  const data = await res.json()
  return data.result
}

export const configured = () => creds() != null

export function incr(key) {
  return command(['INCR', key])
}

export async function readCounts() {
  const apk = await command(['GET', 'zenride_apk'])
  const pwa = await command(['GET', 'zenride_pwa'])
  if (apk == null && pwa == null && !configured()) return null
  return { androidDownloads: Number(apk) || 0, iosHomeScreen: Number(pwa) || 0 }
}
