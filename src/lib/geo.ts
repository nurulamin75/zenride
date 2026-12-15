/**
 * GPS trip maths: distances, the compact route encoding stored on a Trip, and
 * path simplification. Pure functions, no browser APIs.
 * Swift port: ios-native/ZenRide/Model/Route.swift. Keep the two in step.
 */

/** One point of a route: degrees, and seconds since the recording started. */
export interface RoutePoint {
  lat: number
  lng: number
  t: number
}

const R = 6_371_000 // Earth radius, metres
const rad = (d: number) => (d * Math.PI) / 180

/** Great-circle distance in metres. */
export function haversine(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const dLat = rad(b.lat - a.lat)
  const dLng = rad(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)))
}

export const pathDistance = (pts: RoutePoint[]) => pts.reduce((sum, p, i) => (i ? sum + haversine(pts[i - 1], p) : 0), 0)

/* ---------- encoding ----------
 * Google's encoded-polyline algorithm, with a third value per point: the
 * whole seconds since the start. Each value is stored as the difference from
 * the previous point, so a long ride costs a few bytes per point.
 */

function put(v: number, out: string[]) {
  let n = v < 0 ? ~(v << 1) : v << 1
  while (n >= 0x20) {
    out.push(String.fromCharCode((0x20 | (n & 0x1f)) + 63))
    n >>>= 5
  }
  out.push(String.fromCharCode(n + 63))
}

export function encodeRoute(pts: RoutePoint[]): string {
  const out: string[] = []
  let pLat = 0
  let pLng = 0
  let pT = 0
  for (const p of pts) {
    const lat = Math.round(p.lat * 1e5)
    const lng = Math.round(p.lng * 1e5)
    const t = Math.max(pT, Math.round(p.t))
    put(lat - pLat, out)
    put(lng - pLng, out)
    put(t - pT, out)
    pLat = lat
    pLng = lng
    pT = t
  }
  return out.join('')
}

/** Inverse of encodeRoute. Stops cleanly at the first malformed value. */
export function decodeRoute(s: string | undefined): RoutePoint[] {
  if (!s) return []
  const pts: RoutePoint[] = []
  let i = 0
  const vals = [0, 0, 0]
  const next = (): number | null => {
    let shift = 0
    let result = 0
    for (;;) {
      if (i >= s.length || shift > 30) return null
      const b = s.charCodeAt(i++) - 63
      if (b < 0) return null
      result |= (b & 0x1f) << shift
      shift += 5
      if (b < 0x20) break
    }
    return result & 1 ? ~(result >> 1) : result >> 1
  }
  while (i < s.length) {
    const dLat = next()
    const dLng = next()
    const dT = next()
    if (dLat == null || dLng == null || dT == null) break
    vals[0] += dLat
    vals[1] += dLng
    vals[2] += dT
    const lat = vals[0] / 1e5
    const lng = vals[1] / 1e5
    if (Math.abs(lat) > 90 || Math.abs(lng) > 180) break
    pts.push({ lat, lng, t: vals[2] })
  }
  return pts
}

/* ---------- simplification ---------- */

/**
 * Douglas–Peucker with the synchronised distance: each point is measured
 * against where the rider would have been at that moment moving steadily
 * between the kept points. Straight roads at steady speed shrink to a few
 * points; bends *and* changes of speed (a jam on a straight road) are kept,
 * so the speed colours on the map stay true. First and last points are kept.
 */
export function simplify(pts: RoutePoint[], tolerance = 8): RoutePoint[] {
  if (pts.length < 3) return pts.slice()
  // Flat projection around the route: plenty accurate over a ride's extent.
  const lat0 = rad(pts[0].lat)
  const xy = pts.map((p) => [rad(p.lng) * Math.cos(lat0) * R, rad(p.lat) * R] as const)
  const keep = new Uint8Array(pts.length)
  keep[0] = keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [a, b] = stack.pop()!
    const [ax, ay] = xy[a]
    const [bx, by] = xy[b]
    const span = pts[b].t - pts[a].t
    let worst = -1
    let worstD = tolerance
    for (let k = a + 1; k < b; k++) {
      const u = span > 0 ? (pts[k].t - pts[a].t) / span : 0.5
      const d = Math.hypot(xy[k][0] - (ax + u * (bx - ax)), xy[k][1] - (ay + u * (by - ay)))
      if (d > worstD) {
        worstD = d
        worst = k
      }
    }
    if (worst > 0) {
      keep[worst] = 1
      stack.push([a, worst], [worst, b])
    }
  }
  return pts.filter((_, k) => keep[k])
}

/* ---------- drawing helpers ---------- */

/**
 * Two points this far apart in time and space mean the recording was paused or
 * lost signal (a tunnel); the map draws that stretch dashed. A long stop at a
 * signal doesn't count: the bike hasn't moved.
 */
export const GAP_SECONDS = 60
export const GAP_METRES = 100

export interface Run {
  pts: RoutePoint[]
  /** Average speed over the run, m/s. NaN for gaps. */
  speed: number
  gap: boolean
}

/**
 * Splits a route into runs of similar speed so the map can colour it.
 * `bands` are the speed limits (m/s) between colours.
 */
export function speedRuns(pts: RoutePoint[], bands: number[]): Run[] {
  const band = (v: number) => bands.findIndex((b) => v < b)
  const runs: Run[] = []
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    const dt = b.t - a.t
    const d = haversine(a, b)
    const gap = dt > GAP_SECONDS && d > GAP_METRES
    const v = dt > 0 ? d / dt : 0
    const last = runs.at(-1)
    if (last && last.gap === gap && (gap || band(last.speed) === band(v))) {
      // Average the run by distance over time.
      const t0 = last.pts[0].t
      last.pts.push(b)
      const dist = pathDistance(last.pts)
      last.speed = gap ? NaN : dist / Math.max(1, b.t - t0)
    } else {
      runs.push({ pts: [a, b], speed: gap ? NaN : v, gap })
    }
  }
  return runs
}

/* ---------- live filtering ---------- */

export interface Fix {
  lat: number
  lng: number
  /** Metres, 68% confidence. */
  accuracy: number
  /** m/s from the GPS chip, when it reports one. */
  speed: number | null
  /** ms since epoch. */
  time: number
}

/** Fixes worse than this are too vague to draw (indoors, under a flyover). */
export const MAX_ACCURACY = 35
/** Faster than this between two fixes is a GPS jump, not a ride. */
const MAX_SPEED = 70 // ≈ 250 km/h

export type FixVerdict = 'vague' | 'old' | 'still' | 'jump' | 'ok'

/**
 * Should `fix` extend a route whose last kept point is `last`?
 * Points closer than the GPS can tell apart are skipped, which keeps a parked
 * bike from "riding" around on GPS drift.
 */
export function judgeFix(last: Fix | null, fix: Fix): FixVerdict {
  if (!(fix.accuracy <= MAX_ACCURACY)) return 'vague'
  if (!last) return 'ok'
  const dt = (fix.time - last.time) / 1000
  if (dt <= 0) return 'old'
  const d = haversine(last, fix)
  if (d < Math.max(5, fix.accuracy / 2)) return 'still'
  if (d / dt > MAX_SPEED) return 'jump'
  return 'ok'
}
