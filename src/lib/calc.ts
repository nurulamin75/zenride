import type { AppData, FuelLog, ServiceKind, ServiceLog, Vehicle } from '../types'
import { addMonths, daysBetween, today } from './format'

export interface EconomySegment {
  endId: string
  date: string
  distance: number
  volume: number
  cost: number
  economy: number // distance per volume unit
  /** true = measured between two full tanks; false = estimated from the previous fill. */
  exact: boolean
}

const byOdo = <T extends { odometer: number; date: string; createdAt: number }>(a: T, b: T) =>
  a.odometer - b.odometer || a.date.localeCompare(b.date) || a.createdAt - b.createdAt

export const fuelFor = (d: AppData, vehicleId: string) =>
  d.fuel.filter((f) => f.vehicleId === vehicleId).sort(byOdo)

export const servicesFor = (d: AppData, vehicleId: string) =>
  d.services.filter((s) => s.vehicleId === vehicleId).sort(byOdo)

/**
 * Mileage that works whatever the rider puts in the tank.
 *
 * Fill-to-fill (default): the fuel added at one fill is the fuel burned before
 * the next, so each pair of fills gives distance ÷ previous fill's volume. The
 * tank level drifts a little between fills, but that error does not add up:
 * over several fills, total distance ÷ total fuel is accurate.
 *
 * Full-to-full (exact): when a fill is marked "full" and the last full fill is
 * known, the stretch between them is measured exactly — distance ÷ all fuel
 * added after the earlier full fill — and replaces the estimates inside it.
 */
export function economySegments(fuel: FuelLog[]): EconomySegment[] {
  const out: EconomySegment[] = []
  let lastFull = -1 // index into `fuel`
  let segAtLastFull = 0 // out.length when lastFull was set
  if (fuel[0]?.full) lastFull = 0
  for (let i = 1; i < fuel.length; i++) {
    const prev = fuel[i - 1]
    const cur = fuel[i]
    if (cur.odometer <= prev.odometer) continue
    if (cur.full && lastFull >= 0 && cur.odometer > fuel[lastFull].odometer) {
      let vol = 0
      let cost = 0
      for (let k = lastFull + 1; k <= i; k++) {
        vol += fuel[k].volume
        cost += fuel[k].total
      }
      if (vol > 0) {
        out.splice(segAtLastFull) // drop the estimates this exact span covers
        const distance = cur.odometer - fuel[lastFull].odometer
        out.push({ endId: cur.id, date: cur.date, distance, volume: vol, cost, economy: distance / vol, exact: true })
      }
    } else if (prev.volume > 0) {
      const distance = cur.odometer - prev.odometer
      out.push({ endId: cur.id, date: cur.date, distance, volume: prev.volume, cost: prev.total, economy: distance / prev.volume, exact: false })
    }
    if (cur.full) {
      lastFull = i
      segAtLastFull = out.length
    }
  }
  return out
}

export function currentOdometer(d: AppData, v: Vehicle) {
  let max = v.startOdometer || 0
  for (const f of d.fuel) if (f.vehicleId === v.id && f.odometer > max) max = f.odometer
  for (const s of d.services) if (s.vehicleId === v.id && s.odometer > max) max = s.odometer
  return max
}

export interface VehicleStats {
  odometer: number
  avgEconomy: number | null
  /** True when any estimated (non full-to-full) stretch feeds the numbers. */
  estimated: boolean
  lastEconomy: number | null
  bestEconomy: number | null
  costPerDistance: number | null
  fuelSpend: number
  serviceSpend: number
  totalVolume: number
  fills: number
  segments: EconomySegment[]
  avgPrice: number | null
  lastPrice: number | null
}

export function vehicleStats(d: AppData, v: Vehicle): VehicleStats {
  const fuel = fuelFor(d, v.id)
  const services = servicesFor(d, v.id)
  const segments = economySegments(fuel)
  const segDist = segments.reduce((a, s) => a + s.distance, 0)
  const segVol = segments.reduce((a, s) => a + s.volume, 0)
  const segCost = segments.reduce((a, s) => a + s.cost, 0)
  const fuelSpend = fuel.reduce((a, f) => a + f.total, 0)
  const totalVolume = fuel.reduce((a, f) => a + f.volume, 0)
  const byDate = [...fuel].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  return {
    odometer: currentOdometer(d, v),
    avgEconomy: segVol > 0 ? segDist / segVol : null,
    estimated: segments.some((x) => !x.exact),
    lastEconomy: segments.at(-1)?.economy ?? null,
    bestEconomy: segments.length ? Math.max(...segments.map((s) => s.economy)) : null,
    costPerDistance: segDist > 0 ? segCost / segDist : null,
    fuelSpend,
    serviceSpend: services.reduce((a, s) => a + s.cost, 0),
    totalVolume,
    fills: fuel.length,
    segments,
    avgPrice: totalVolume > 0 ? fuelSpend / totalVolume : null,
    lastPrice: byDate.at(-1)?.pricePerUnit ?? null,
  }
}

/* ---------- reminders ---------- */

export type DueState = 'ok' | 'soon' | 'due' | 'unknown'

export interface Reminder {
  kind: ServiceKind
  vehicleId: string
  last?: ServiceLog
  dueDistance?: number
  dueDate?: string
  remainingDistance?: number
  remainingDays?: number
  /** 0..1 of the interval already used */
  progress: number
  state: DueState
}

export function oilReminder(d: AppData, v: Vehicle): Reminder {
  const odo = currentOdometer(d, v)
  const last = servicesFor(d, v.id)
    .filter((s) => s.kind === 'engine_oil')
    .sort((a, b) => a.odometer - b.odometer || a.date.localeCompare(b.date))
    .at(-1)

  if (!last) {
    return { kind: 'engine_oil', vehicleId: v.id, progress: 0, state: 'unknown' }
  }
  const dueDistance = last.nextDueDistance ?? (v.oilIntervalDistance ? last.odometer + v.oilIntervalDistance : undefined)
  const dueDate = last.nextDueDate ?? (v.oilIntervalMonths ? addMonths(last.date, v.oilIntervalMonths) : undefined)
  return build('engine_oil', v.id, last, odo, dueDistance, dueDate)
}

/** Any other service where the user set a next-due value. Latest per kind. */
export function otherReminders(d: AppData, v: Vehicle): Reminder[] {
  const odo = currentOdometer(d, v)
  const latest = new Map<ServiceKind, ServiceLog>()
  for (const s of servicesFor(d, v.id)) {
    if (s.kind === 'engine_oil') continue
    latest.set(s.kind, s)
  }
  return [...latest.values()]
    .filter((s) => s.nextDueDistance || s.nextDueDate)
    .map((s) => build(s.kind, v.id, s, odo, s.nextDueDistance, s.nextDueDate))
}

function build(
  kind: ServiceKind,
  vehicleId: string,
  last: ServiceLog,
  odo: number,
  dueDistance?: number,
  dueDate?: string,
): Reminder {
  const remainingDistance = dueDistance != null ? dueDistance - odo : undefined
  const remainingDays = dueDate ? daysBetween(today(), dueDate) : undefined

  let pDist = 0
  if (dueDistance != null && dueDistance > last.odometer) pDist = (odo - last.odometer) / (dueDistance - last.odometer)
  let pTime = 0
  if (dueDate) {
    const span = daysBetween(last.date, dueDate)
    if (span > 0) pTime = daysBetween(last.date, today()) / span
  }
  const progress = Math.max(0, Math.min(1, Math.max(pDist, pTime)))

  let state: DueState = 'ok'
  if ((remainingDistance != null && remainingDistance <= 0) || (remainingDays != null && remainingDays <= 0)) state = 'due'
  else if (progress >= 0.85) state = 'soon'

  return { kind, vehicleId, last, dueDistance, dueDate, remainingDistance, remainingDays, progress, state }
}

/* ---------- monthly spend ---------- */

export interface MonthBucket {
  key: string // yyyy-mm
  fuel: number
  service: number
  volume: number
  distance: number
}

export function monthlySpend(d: AppData, vehicleId: string | null, months = 6): MonthBucket[] {
  const now = new Date()
  const buckets: MonthBucket[] = []
  for (let i = months - 1; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1)
    buckets.push({
      key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
      fuel: 0,
      service: 0,
      volume: 0,
      distance: 0,
    })
  }
  const idx = new Map(buckets.map((b, i) => [b.key, i]))
  for (const f of d.fuel) {
    if (vehicleId && f.vehicleId !== vehicleId) continue
    const i = idx.get(f.date.slice(0, 7))
    if (i != null) {
      buckets[i].fuel += f.total
      buckets[i].volume += f.volume
    }
  }
  for (const s of d.services) {
    if (vehicleId && s.vehicleId !== vehicleId) continue
    const i = idx.get(s.date.slice(0, 7))
    if (i != null) buckets[i].service += s.cost
  }
  return buckets
}
