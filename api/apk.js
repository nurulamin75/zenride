import { incr } from './redis.js'

function prefetched(req) {
  const purpose = `${req.headers.purpose || ''} ${req.headers['sec-purpose'] || ''} ${req.headers['x-purpose'] || ''}`.toLowerCase()
  return purpose.includes('prefetch') || purpose.includes('preview')
}

/** Count one Android download, then send the browser to the file. */
export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD')
    res.status(405).end()
    return
  }
  if (req.method === 'GET' && !prefetched(req)) {
    try {
      await incr('zenride_apk')
    } catch {
      // A missed count should not stop the download.
    }
  }
  res.redirect(302, '/download/ZenRide.apk')
}
