import type { AppData, FuelLog, FuelType, RideDocument, ServiceKind, ServiceLog, Vehicle } from '../types'
import { addDays, addMonths, daysBetween, fuelOf, fuelsOf, mainFuel, today } from './format'

export interface EconomySegment {
  /** The fill whose fuel was burned over this stretch. */
  startId: string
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

/**
 * A vehicle's fill-ups in odometer order. With `fuel`, only fill-ups of that
 * fuel: mileage, prices and volumes are only comparable within one fuel
 * (a CNG car's m³ and its petrol litres don't add up).
 */
export const fuelFor = (d: AppData, vehicleId: string, fuel?: FuelType) => {
  const v = d.vehicles.find((x) => x.id === vehicleId)
  return d.fuel.filter((f) => f.vehicleId === vehicleId && (!fuel || fuelOf(f, v) === fuel)).sort(byOdo)
}

/** Mileage stretches of every fuel the vehicle takes, keyed by the fill that closes them. */
export function economyById(d: AppData, v: Vehicle) {
  const out = new Map<string, number>()
  for (const fuel of fuelsOf(v)) for (const seg of economySegments(fuelFor(d, v.id, fuel))) out.set(seg.endId, seg.economy)
  return out
}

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
        out.push({ startId: fuel[lastFull].id, endId: cur.id, date: cur.date, distance, volume: vol, cost, economy: distance / vol, exact: true })
      }
    } else if (prev.volume > 0) {
      const distance = cur.odometer - prev.odometer
      out.push({ startId: prev.id, endId: cur.id, date: cur.date, distance, volume: prev.volume, cost: prev.total, economy: distance / prev.volume, exact: false })
    }
    if (cur.full) {
      lastFull = i
      segAtLastFull = out.length
    }
  }
  return out
}

interface Reading {
  id: string
  date: string
  odometer: number
}

/** Every dated odometer reading for a vehicle, oldest first. */
export function readingsFor(d: AppData, vehicleId: string): Reading[] {
  const out: Reading[] = []
  const add = (id: string, date: string, odometer?: number) => odometer != null && odometer > 0 && out.push({ id, date, odometer })
  for (const f of d.fuel) if (f.vehicleId === vehicleId) add(f.id, f.date, f.odometer)
  for (const s of d.services) if (s.vehicleId === vehicleId) add(s.id, s.date, s.odometer)
  for (const x of d.expenses) if (x.vehicleId === vehicleId) add(x.id, x.date, x.odometer)
  for (const t of d.trips) if (t.vehicleId === vehicleId) add(t.id, t.date, t.endOdometer)
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.odometer - b.odometer)
}

export function currentOdometer(d: AppData, v: Vehicle) {
  return readingsFor(d, v.id).reduce((max, r) => Math.max(max, r.odometer), v.startOdometer || 0)
}

/** Typical distance per day over the last ~90 days of readings, or null with too little history. */
export function dailyDistance(d: AppData, vehicleId: string): number | null {
  const all = readingsFor(d, vehicleId)
  const last = all.at(-1)
  if (!last) return null
  const recent = all.filter((r) => daysBetween(r.date, last.date) <= 90)
  const first = recent.length > 1 ? recent[0] : all.at(-2)
  if (!first) return null
  const days = daysBetween(first.date, last.date)
  const dist = last.odometer - first.odometer
  return days >= 7 && dist > 0 ? dist / days : null
}

/** Best guess of today's odometer, from the last reading plus the usual daily distance. */
export function estimatedOdometer(d: AppData, v: Vehicle): number | null {
  const last = readingsFor(d, v.id).at(-1)
  const perDay = dailyDistance(d, v.id)
  if (!last || perDay == null) return null
  const days = daysBetween(last.date, today())
  return days > 0 ? Math.round(last.odometer + perDay * days) : null
}

export type OdoIssue = { kind: 'below'; prev: number } | { kind: 'above'; next: number } | { kind: 'jump'; distance: number; days: number }

const MAX_PER_DAY = 800

/** Flags a reading that goes backwards against its neighbours by date, or jumps implausibly far. */
export function checkOdometer(d: AppData, vehicleId: string, odometer: number, date: string, excludeId?: string): OdoIssue | null {
  if (!(odometer > 0)) return null
  const all = readingsFor(d, vehicleId).filter((r) => r.id !== excludeId)
  const prev = all.filter((r) => r.date <= date).at(-1)
  const next = all.find((r) => r.date > date)
  if (prev && odometer < prev.odometer) return { kind: 'below', prev: prev.odometer }
  if (next && odometer > next.odometer) return { kind: 'above', next: next.odometer }
  if (prev) {
    const days = Math.max(1, daysBetween(prev.date, date))
    const distance = odometer - prev.odometer
    if (distance > 1000 && distance / days > MAX_PER_DAY) return { kind: 'jump', distance, days }
  }
  return null
}

export interface VehicleStats {
  /** The fuel the mileage, volume and price figures are for (the main fuel). */
  fuelType: FuelType
  odometer: number
  avgEconomy: number | null
  /** True when any estimated (non full-to-full) stretch feeds the numbers. */
  estimated: boolean
  lastEconomy: number | null
  bestEconomy: number | null
  costPerDistance: number | null
  /** Fuel, service and other expenses over the distance driven since the vehicle was added. */
  totalCostPerDistance: number | null
  fuelSpend: number
  serviceSpend: number
  expenseSpend: number
  /** Volume of the main fuel only. */
  totalVolume: number
  fills: number
  segments: EconomySegment[]
  avgPrice: number | null
  lastPrice: number | null
  /** Distance on one full tank at the average mileage. */
  range: number | null
}

export function vehicleStats(d: AppData, v: Vehicle): VehicleStats {
  // Mileage, volume and prices on the main fuel; spend counts every fill-up.
  const all = fuelFor(d, v.id)
  const fuel = fuelFor(d, v.id, mainFuel(v))
  const services = servicesFor(d, v.id)
  const odometer = currentOdometer(d, v)
  const expenseSpend = d.expenses.reduce((a, x) => a + (x.vehicleId === v.id ? x.amount : 0), 0)
  const serviceSpend = services.reduce((a, s) => a + s.cost, 0)
  const driven = odometer - (v.startOdometer || 0)
  const segments = economySegments(fuel)
  const segDist = segments.reduce((a, s) => a + s.distance, 0)
  const segVol = segments.reduce((a, s) => a + s.volume, 0)
  const segCost = segments.reduce((a, s) => a + s.cost, 0)
  const fuelSpend = all.reduce((a, f) => a + f.total, 0)
  const mainSpend = fuel.reduce((a, f) => a + f.total, 0)
  const totalVolume = fuel.reduce((a, f) => a + f.volume, 0)
  const byDate = [...fuel].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
  const avgEconomy = segVol > 0 ? segDist / segVol : null
  return {
    fuelType: mainFuel(v),
    odometer,
    avgEconomy,
    estimated: segments.some((x) => !x.exact),
    lastEconomy: segments.at(-1)?.economy ?? null,
    bestEconomy: segments.length ? Math.max(...segments.map((s) => s.economy)) : null,
    costPerDistance: segDist > 0 ? segCost / segDist : null,
    totalCostPerDistance: driven > 0 && segDist > 0 ? (fuelSpend + serviceSpend + expenseSpend) / driven : null,
    fuelSpend,
    serviceSpend,
    expenseSpend,
    totalVolume,
    fills: all.length,
    segments,
    avgPrice: totalVolume > 0 ? mainSpend / totalVolume : null,
    lastPrice: byDate.at(-1)?.pricePerUnit ?? null,
    range: avgEconomy != null && v.tankCapacity ? avgEconomy * v.tankCapacity : null,
  }
}

/** Latest mileage well below the usual: worth checking tyres, chain or air filter. Returns the drop as 0..1. */
export function mileageDrop(segments: EconomySegment[]): number | null {
  if (segments.length < 4) return null
  const last = segments.at(-1)!
  const before = segments.slice(-7, -1)
  const avg = before.reduce((a, s) => a + s.distance, 0) / before.reduce((a, s) => a + s.volume, 0)
  const drop = 1 - last.economy / avg
  return drop >= 0.15 ? drop : null
}

export interface StationStat {
  name: string
  fills: number
  avgPrice: number
  /** Mileage on the fuel bought here, when it can be told apart. */
  economy: number | null
}

export function stationStats(d: AppData, vehicleId: string, fuelType?: FuelType): StationStat[] {
  const fuel = fuelFor(d, vehicleId, fuelType ?? mainFuel(d.vehicles.find((v) => v.id === vehicleId)))
  const segs = economySegments(fuel)
  const stationOf = new Map(fuel.map((f) => [f.id, f.station?.trim() ?? '']))
  const groups = new Map<string, { label: string; fills: number; spend: number; volume: number; dist: number; segVol: number }>()
  const group = (name: string) => {
    const key = name.toLowerCase()
    let g = groups.get(key)
    if (!g) groups.set(key, (g = { label: name, fills: 0, spend: 0, volume: 0, dist: 0, segVol: 0 }))
    return g
  }
  for (const f of fuel) {
    const name = stationOf.get(f.id)
    if (!name) continue
    const g = group(name)
    g.fills++
    g.spend += f.total
    g.volume += f.volume
  }
  for (const s of segs) {
    const name = stationOf.get(s.startId)
    if (!name) continue
    const g = group(name)
    g.dist += s.distance
    g.segVol += s.volume
  }
  return [...groups.values()]
    .filter((g) => g.fills > 0 && g.volume > 0)
    .map((g) => ({ name: g.label, fills: g.fills, avgPrice: g.spend / g.volume, economy: g.segVol > 0 ? g.dist / g.segVol : null }))
    .sort((a, b) => b.fills - a.fills)
}

export function lastStation(d: AppData, vehicleId: string, fuelType?: FuelType) {
  return [...fuelFor(d, vehicleId, fuelType)]
    .filter((f) => f.station?.trim())
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .at(-1)?.station
}

export interface PricePoint {
  id: string
  date: string
  value: number
}

export const priceTrend = (d: AppData, vehicleId: string, fuelType?: FuelType): PricePoint[] =>
  fuelFor(d, vehicleId, fuelType ?? mainFuel(d.vehicles.find((v) => v.id === vehicleId)))
    .filter((f) => f.pricePerUnit > 0)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt)
    .map((f) => ({ id: f.id, date: f.date, value: f.pricePerUnit }))

/** Last price paid for a fuel on this vehicle, to prefill the next fill-up. */
export const lastPriceOf = (d: AppData, vehicleId: string, fuelType: FuelType) => priceTrend(d, vehicleId, fuelType).at(-1)?.value

/** This month's spend so far, run forward to the end of the month at the same daily rate. */
export function monthProjection(spentSoFar: number, now = new Date()) {
  const day = now.getDate()
  const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  return day >= 5 && spentSoFar > 0 ? (spentSoFar / day) * days : null
}

/** Distance ridden in a period given as `yyyy` or `yyyy-mm`. */
export function distanceIn(d: AppData, v: Vehicle, period: string) {
  const readings = readingsFor(d, v.id)
  const before = readings.filter((r) => r.date < period).at(-1)?.odometer ?? v.startOdometer ?? 0
  const end = readings.filter((r) => r.date.startsWith(period)).reduce((m, r) => Math.max(m, r.odometer), before)
  return Math.max(0, end - before)
}

export interface YearSummary {
  year: number
  distance: number
  fuel: number
  service: number
  expense: number
  fills: number
  volume: number
  bestMonth: string | null
  economy: number | null
}

export function yearSummary(d: AppData, v: Vehicle, year = new Date().getFullYear()): YearSummary {
  const inYear = (date: string) => date.startsWith(`${year}-`)
  const fuel = d.fuel.filter((f) => f.vehicleId === v.id && inYear(f.date))
  const main = fuel.filter((f) => fuelOf(f, v) === mainFuel(v))
  const segs = economySegments(fuelFor(d, v.id, mainFuel(v))).filter((s) => inYear(s.date))
  const segVol = segs.reduce((a, s) => a + s.volume, 0)
  const byMonth = new Map<string, { dist: number; vol: number }>()
  for (const s of segs) {
    const m = byMonth.get(s.date.slice(0, 7)) ?? { dist: 0, vol: 0 }
    m.dist += s.distance
    m.vol += s.volume
    byMonth.set(s.date.slice(0, 7), m)
  }
  const best = [...byMonth].map(([key, m]) => ({ key, economy: m.dist / m.vol })).sort((a, b) => b.economy - a.economy)[0]
  return {
    year,
    distance: distanceIn(d, v, String(year)),
    fuel: fuel.reduce((a, f) => a + f.total, 0),
    service: d.services.reduce((a, s) => a + (s.vehicleId === v.id && inYear(s.date) ? s.cost : 0), 0),
    expense: d.expenses.reduce((a, x) => a + (x.vehicleId === v.id && inYear(x.date) ? x.amount : 0), 0),
    fills: fuel.length,
    volume: main.reduce((a, f) => a + f.volume, 0),
    bestMonth: best?.key ?? null,
    economy: segVol > 0 ? segs.reduce((a, s) => a + s.distance, 0) / segVol : null,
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

/** When a distance-based reminder will likely fall due, from the usual daily distance. */
export function estimatedDueDate(d: AppData, r: Reminder): string | null {
  if (r.remainingDistance == null) return null
  const perDay = dailyDistance(d, r.vehicleId)
  if (perDay == null) return null
  return addDays(today(), Math.max(0, Math.round(r.remainingDistance / perDay)))
}

export interface DocReminder {
  doc: RideDocument
  remainingDays: number
  state: DueState
}

/** Papers that expire within 30 days, or already have. */
export function docReminders(d: AppData, vehicleId?: string): DocReminder[] {
  return d.docs
    .filter((x) => x.expiresOn && (!x.vehicleId || !vehicleId || x.vehicleId === vehicleId))
    .map((doc) => {
      const remainingDays = daysBetween(today(), doc.expiresOn!)
      return { doc, remainingDays, state: (remainingDays <= 0 ? 'due' : remainingDays <= 30 ? 'soon' : 'ok') as DueState }
    })
    .filter((x) => x.state !== 'ok')
    .sort((a, b) => a.remainingDays - b.remainingDays)
}

/* ---------- monthly spend ---------- */

export interface MonthBucket {
  key: string // yyyy-mm
  fuel: number
  service: number
  expense: number
  volume: number
}

export function monthlySpend(d: AppData, vehicleId: string | null, months = 6, now = new Date()): MonthBucket[] {
  const buckets: MonthBucket[] = []
  for (let i = months - 1; i >= 0; i--) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1)
    buckets.push({
      key: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`,
      fuel: 0,
      service: 0,
      expense: 0,
      volume: 0,
    })
  }
  const idx = new Map(buckets.map((b, i) => [b.key, i]))
  const bucket = (x: { vehicleId: string; date: string }) => (vehicleId && x.vehicleId !== vehicleId ? undefined : buckets[idx.get(x.date.slice(0, 7)) ?? -1])
  for (const f of d.fuel) {
    const b = bucket(f)
    if (b) {
      b.fuel += f.total
      b.volume += f.volume
    }
  }
  for (const s of d.services) {
    const b = bucket(s)
    if (b) b.service += s.cost
  }
  for (const x of d.expenses) {
    const b = bucket(x)
    if (b) b.expense += x.amount
  }
  return buckets
}
