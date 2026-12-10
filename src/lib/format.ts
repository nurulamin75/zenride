import type { ServiceKind, Settings, VehicleType } from '../types'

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

export function daysBetween(a: string, b: string) {
  return Math.round((parse(b).getTime() - parse(a).getTime()) / 86_400_000)
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export function fmtDate(s: string, withYear = false) {
  const d = parse(s)
  const base = `${d.getDate()} ${MONTHS[d.getMonth()]}`
  return withYear || d.getFullYear() !== new Date().getFullYear() ? `${base} ${d.getFullYear()}` : base
}

export function fmtMonth(key: string) {
  const [y, m] = key.split('-').map(Number)
  return { short: MONTHS[m - 1], year: y }
}

export function relDays(n: number) {
  if (n === 0) return 'today'
  if (n === 1) return 'tomorrow'
  if (n === -1) return 'yesterday'
  if (n > 0) return n < 60 ? `in ${n} days` : `in ${Math.round(n / 30)} months`
  const a = -n
  return a < 60 ? `${a} days ago` : `${Math.round(a / 30)} months ago`
}

export function num(n: number, max = 0) {
  return n.toLocaleString('en-US', { maximumFractionDigits: max, minimumFractionDigits: 0 })
}

export function money(n: number, s: Settings, decimals?: number) {
  const max = decimals ?? (Math.abs(n) >= 1000 ? 0 : 2)
  const sign = n < 0 ? '−' : ''
  return `${sign}${s.currency}${num(Math.abs(n), max)}`
}

export const econUnit = (s: Settings) => `${s.distanceUnit}/${s.volumeUnit === 'L' ? 'L' : 'gal'}`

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

export const serviceLabel = (k: ServiceKind) => SERVICE_KINDS.find((x) => x.value === k)?.label ?? 'Service'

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

/** Parse a number typed by the user, tolerant of commas. */
export function toNum(v: string): number {
  const n = parseFloat(v.replace(/,/g, '').trim())
  return Number.isFinite(n) ? n : NaN
}
