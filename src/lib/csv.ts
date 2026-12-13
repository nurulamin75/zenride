import type { AppData } from '../types'
import { saveTextFile } from './backup'
import { today } from './format'

const COLUMNS = [
  'type',
  'date',
  'vehicle',
  'odometer',
  'amount',
  'volume',
  'price_per_unit',
  'full',
  'station',
  'category',
  'title',
  'start_odometer',
  'end_odometer',
  'purpose',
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
      note: tr.note,
    })),
  ].sort((a, b) => String(a.date).localeCompare(String(b.date)))
  const lines = [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((c) => cell(r[c])).join(','))]
  // The byte-order mark makes Excel read the file as UTF-8 (Bangla notes, ৳).
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

export const exportCsv = (d: AppData) => saveTextFile(toCsv(d), `zenride-${today()}.csv`, 'text/csv', 'ZenRide CSV')
