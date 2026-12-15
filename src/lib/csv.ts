import type { AppData } from '../types'
import { saveTextFile } from './backup'
import { fromMetres, fuelOf, today } from './format'

const COLUMNS = [
  'type',
  'date',
  'vehicle',
  'odometer',
  'amount',
  'volume',
  'price_per_unit',
  'full',
  'fuel_type',
  'station',
  'category',
  'title',
  'start_odometer',
  'end_odometer',
  'purpose',
  'gps_distance',
  'duration_min',
  'moving_min',
  'max_speed',
  'start_time',
  'end_time',
  'note',
] as const

type Row = Partial<Record<(typeof COLUMNS)[number], string | number | boolean>>

const cell = (v: Row[keyof Row]) => {
  const s = v == null ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** Every entry as one spreadsheet-friendly table, oldest first. */
function toCsv(d: AppData) {
  const name = new Map(d.vehicles.map((v) => [v.id, v.name]))
  const vehicle = new Map(d.vehicles.map((v) => [v.id, v]))
  const s = d.settings
  const iso = (ms?: number) => (ms ? new Date(ms).toISOString() : undefined)
  const mins = (sec?: number) => (sec != null ? Math.round(sec / 60) : undefined)
  const rows: Row[] = [
    ...d.fuel.map((f): Row => ({
      type: 'fuel',
      date: f.date,
      vehicle: name.get(f.vehicleId),
      odometer: f.odometer,
      amount: f.total,
      volume: f.volume,
      price_per_unit: f.pricePerUnit,
      full: f.full,
      fuel_type: fuelOf(f, vehicle.get(f.vehicleId)),
      station: f.station,
      note: f.note,
    })),
    ...d.services.map((s): Row => ({ type: 'service', date: s.date, vehicle: name.get(s.vehicleId), odometer: s.odometer, amount: s.cost, category: s.kind, title: s.title, note: s.note })),
    ...d.expenses.map((x): Row => ({ type: 'expense', date: x.date, vehicle: name.get(x.vehicleId), odometer: x.odometer, amount: x.amount, category: x.kind, title: x.title, note: x.note })),
    ...d.trips.map((tr): Row => ({
      type: 'trip',
      date: tr.date,
      vehicle: name.get(tr.vehicleId),
      odometer: tr.endOdometer,
      start_odometer: tr.startOdometer,
      end_odometer: tr.endOdometer,
      purpose: tr.purpose,
      // GPS figures in the user's units: distance, km/h or mph.
      gps_distance: tr.gpsDistance != null ? Math.round(fromMetres(tr.gpsDistance, s) * 100) / 100 : undefined,
      duration_min: tr.startedAt && tr.endedAt ? mins((tr.endedAt - tr.startedAt) / 1000) : undefined,
      moving_min: mins(tr.movingTime),
      max_speed: tr.maxSpeed != null ? Math.round(tr.maxSpeed * (s.distanceUnit === 'mi' ? 2.236936 : 3.6)) : undefined,
      start_time: iso(tr.startedAt),
      end_time: iso(tr.endedAt),
      note: tr.note,
    })),
  ].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const lines = [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','))]
  // The byte-order mark makes Excel read the file as UTF-8 (Bangla notes, ৳).
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export const exportCsv = (d: AppData) => saveTextFile(toCsv(d), `zenride-${today()}.csv`, 'text/csv', 'ZenRide CSV')
