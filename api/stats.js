import { readCounts } from './redis.js'

/** The two public totals. No names, no dates. */
export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).end()
    return
  }
  try {
    const counts = await readCounts()
    if (!counts) {
      res.status(503).json({ error: 'Counter is not configured yet.' })
      return
    }
    res.setHeader('Cache-Control', 'no-store')
    res.json(counts)
  } catch {
    res.status(503).json({ error: 'Counter is not configured yet.' })
  }
}
