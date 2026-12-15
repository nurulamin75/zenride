import type { DocKind, ExpenseKind, FuelLog, FuelType, ServiceKind, Settings, TripPurpose, Vehicle, VehicleType } from '../types'
import type { OdoIssue } from './calc'
import { t } from './i18n'

export const pad = (n: number) => String(n).padStart(2, '0')

export function today() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const parse = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}

export function addMonths(date: string, months: number) {
  const d = parse(date)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + months)
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(day, last))
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function addDays(date: string, days: number) {
  const d = parse(date)
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function daysBetween(a: string, b: string) {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function fmtDate(s: string, withYear = false) {
  const d = parse(s)
  const base = `${d.getDate()} ${t(MONTHS[d.getMonth()])}`
  return withYear || d.getFullYear() !== new Date().getFullYear() ? `${base} ${d.getFullYear()}` : base
}

const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function fmtMonth(key: string) {
  const [y, m] = key.split('-').map(Number)
  return { short: t(MONTHS[m - 1]), long: t(LONG_MONTHS[m - 1]), year: y }
}

export function relDays(n: number) {
  if (n === 0) return t('today')
  if (n === 1) return t('tomorrow')
  if (n === -1) return t('yesterday')
  if (n > 0) return n < 60 ? t('in {n} days', { n }) : t('in {n} months', { n: Math.round(n / 30) })
  const a = -n
  return a < 60 ? t('{n} days ago', { n: a }) : t('{n} months ago', { n: Math.round(a / 30) })
}

export function num(n: number, max = 0) {
  return n.toLocaleString('en-US', { maximumFractionDigits: max, minimumFractionDigits: 0 })
}

/** 950, 1.2k, 13k */
export const compact = (n: number) => (n >= 10000 ? `${num(n / 1000, 0)}k` : n >= 1000 ? `${num(n / 1000, 1)}k` : num(n))

export function money(n: number, s: Settings, decimals?: number) {
  const max = decimals ?? (Math.abs(n) >= 1000 ? 0 : 2)
  const sign = n < 0 ? '−' : ''
  return `${sign}${s.currency}${num(Math.abs(n), max)}`
}

/** Unit the fuel is bought in: CNG by the cubic metre, liquids in the chosen volume unit. */
export const volUnit = (s: Settings, fuel?: FuelType) => (fuel === 'cng' ? 'm³' : s.volumeUnit)

/** Mileage unit, e.g. km/L or km/m³. */
export const econUnit = (s: Settings, fuel?: FuelType) => `${s.distanceUnit}/${volUnit(s, fuel)}`

export const FUEL_TYPES: { value: FuelType; label: string }[] = [
  { value: 'petrol', label: 'Petrol' },
  { value: 'octane', label: 'Octane' },
  { value: 'diesel', label: 'Diesel' },
  { value: 'cng', label: 'CNG' },
  { value: 'lpg', label: 'LPG' },
]

/** A vehicle's main fuel. Vehicles from before fuel types existed count as petrol. */
export const mainFuel = (v?: Pick<Vehicle, 'fuelType'>): FuelType => v?.fuelType ?? 'petrol'

/** Every fuel a vehicle takes, main first. */
export const fuelsOf = (v?: Pick<Vehicle, 'fuelType' | 'fuelType2'>): FuelType[] => {
  const main = mainFuel(v)
  return v?.fuelType2 && v.fuelType2 !== main ? [main, v.fuelType2] : [main]
}

/** The fuel a fill-up was. Untyped (older) fill-ups follow the vehicle's main fuel. */
export const fuelOf = (f: Pick<FuelLog, 'fuelType'>, v?: Pick<Vehicle, 'fuelType'>): FuelType => f.fuelType ?? mainFuel(v)

/* ---------- speed & time (GPS trips) ---------- */

/** Metres → the user's distance unit. */
export const fromMetres = (m: number, s: Settings) => m / (s.distanceUnit === 'mi' ? 1609.344 : 1000)

/** Metres per second → km/h or mph. */
export const speedOf = (mps: number, s: Settings) => mps * (s.distanceUnit === 'mi' ? 2.236936 : 3.6)

export const speedUnit = (s: Settings) => (s.distanceUnit === 'mi' ? 'mph' : 'km/h')

/** 1:05:09 or 12:04 */
export function clock(sec: number) {
  const s = Math.max(0, Math.round(sec))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`
}

/** 1 h 5 min, 12 min, 40 s */
export function duration(sec: number) {
  const s = Math.max(0, Math.round(sec))
  if (s < 60) return t('{n} s', { n: s })
  const h = Math.floor(s / 3600)
  const m = Math.round((s % 3600) / 60)
  return h ? t('{h} h {m} min', { h, m }) : t('{n} min', { n: m })
}

/** 9:41 in the local clock. */
export const timeOfDay = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

export const VEHICLE_TYPES: { value: VehicleType; label: string }[] = [
  { value: 'motorcycle', label: 'Motorcycle' },
  { value: 'scooter', label: 'Scooter' },
  { value: 'car', label: 'Car' },
]

export const SERVICE_KINDS: { value: ServiceKind; label: string }[] = [
  { value: 'engine_oil', label: 'Engine oil' },
  { value: 'oil_filter', label: 'Oil filter' },
  { value: 'air_filter', label: 'Air filter' },
  { value: 'chain', label: 'Chain & sprocket' },
  { value: 'brakes', label: 'Brakes' },
  { value: 'tyres', label: 'Tyres' },
  { value: 'battery', label: 'Battery' },
  { value: 'spark_plug', label: 'Spark plug' },
  { value: 'coolant', label: 'Coolant' },
  { value: 'general', label: 'General service' },
  { value: 'repair', label: 'Repair' },
  { value: 'other', label: 'Other' },
]

export const EXPENSE_KINDS: { value: ExpenseKind; label: string }[] = [
  { value: 'parking', label: 'Parking' },
  { value: 'toll', label: 'Toll' },
  { value: 'wash', label: 'Wash' },
  { value: 'fine', label: 'Fine' },
  { value: 'accessory', label: 'Accessory' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'tax', label: 'Tax & papers' },
  { value: 'other', label: 'Other' },
]

export const TRIP_PURPOSES: { value: TripPurpose; label: string }[] = [
  { value: 'work', label: 'Work' },
  { value: 'personal', label: 'Personal' },
]

/** Option lists with their labels in the current language. */
export const translated = <T extends string>(list: { value: T; label: string }[]) => list.map((o) => ({ ...o, label: t(o.label) }))

const labelOf = <T extends string>(list: { value: T; label: string }[], k: T, fallback: string) => t(list.find((x) => x.value === k)?.label ?? fallback)

export const serviceLabel = (k: ServiceKind) => labelOf(SERVICE_KINDS, k, 'Service')
export const expenseLabel = (k: ExpenseKind) => labelOf(EXPENSE_KINDS, k, 'Expense')
export const purposeLabel = (k: TripPurpose) => labelOf(TRIP_PURPOSES, k, 'Trip')
export const fuelLabel = (k: FuelType) => labelOf(FUEL_TYPES, k, 'Fuel')

export const DOC_KINDS: { value: DocKind; label: string }[] = [
  { value: 'licence', label: 'Driving licence' },
  { value: 'registration', label: 'Registration' },
  { value: 'insurance', label: 'Insurance' },
  { value: 'tax_token', label: 'Tax token' },
  { value: 'fitness', label: 'Fitness certificate' },
  { value: 'other', label: 'Other' },
]

export const docLabel = (k: DocKind) => labelOf(DOC_KINDS, k, 'Document')

export const CURRENCIES = [
  { value: '৳', label: 'Taka (৳)' },
  { value: '₹', label: 'Rupee (₹)' },
  { value: 'Rs ', label: 'Rupee (Rs)' },
  { value: '$', label: 'Dollar ($)' },
  { value: '€', label: 'Euro (€)' },
  { value: '£', label: 'Pound (£)' },
  { value: 'RM ', label: 'Ringgit (RM)' },
  { value: 'AED ', label: 'Dirham (AED)' },
]

export function odoWarning(issue: OdoIssue | null, unit: string) {
  if (!issue) return undefined
  if (issue.kind === 'below') return t('Below earlier {n}', { n: num(issue.prev) })
  if (issue.kind === 'above') return t('Above later {n}', { n: num(issue.next) })
  return t('Jump of {n} {u}. Check it', { n: num(issue.distance), u: unit })
}

/** Parse a number typed by the user, tolerant of commas. */
export function toNum(v: string): number {
  const n = parseFloat(v.replace(/,/g, '').trim())
  return Number.isFinite(n) ? n : NaN
}
