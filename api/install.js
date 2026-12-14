import { configured, incr } from './redis.js'

/** One ping the first time an iPhone opens ZenRide from the home screen. */
export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.status(405).end()
    return
  }
  if (!configured()) {
    res.status(503).end()
    return
  }
  try {
    const n = await incr('zenride_pwa')
    if (n == null) {
      res.status(503).end()
      return
    }
  } catch {
    res.status(503).end()
    return
  }
  res.status(204).end()
}
