// Sample ride for the website demo (open /app/?demo). Never writes the real log.
import { replaceAll, uid, emptyData } from './store'
import type { FuelLog, ServiceLog } from '../types'

export function seedDemo(theme: 'light' | 'dark' | 'system' = 'light') {
  const d = emptyData()
  const vid = uid()
  d.vehicles.push({
    id: vid, name: 'Daily rider', type: 'motorcycle', make: 'Yamaha', model: 'FZ-S V3', year: 2023,
    startOdometer: 12000, oilIntervalDistance: 2000, oilIntervalMonths: 3, createdAt: 1,
  })
  d.vehicles.push({
    id: uid(), name: 'Family car', type: 'car', make: 'Toyota', model: 'Axio', year: 2018,
    startOdometer: 64000, oilIntervalDistance: 5000, oilIntervalMonths: 6, createdAt: 2,
  })
  const now = new Date()
  const iso = (daysAgo: number) => {
    const t = new Date(now.getTime() - daysAgo * 86400000)
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  }
  const fills: [number, number, number, number, boolean?][] = [
    [160, 12010, 9.2, 125], [142, 12420, 9.0, 125], [123, 12850, 9.6, 125], [103, 13190, 4.0, 125, false],
    [95, 13290, 5.5, 125], [75, 13700, 9.1, 122], [56, 14120, 9.4, 122], [36, 14560, 9.8, 122],
    [16, 14990, 9.3, 124], [3, 15420, 9.1, 124],
  ]
  d.fuel = fills.map(([ago, odo, vol, price, full = true], i): FuelLog => ({
    id: uid(), vehicleId: vid, date: iso(ago), odometer: odo, volume: vol, pricePerUnit: price,
    total: Math.round(vol * price), full, station: i % 3 ? 'Padma Oil, Mirpur' : undefined, createdAt: i,
  }))
  const svc = (ago: number, odo: number, kind: ServiceLog['kind'], cost: number, extra: Partial<ServiceLog> = {}): ServiceLog => ({
    id: uid(), vehicleId: vid, date: iso(ago), odometer: odo, kind, cost, createdAt: ago, ...extra,
  })
  d.services = [svc(58, 14150, 'engine_oil', 950, { note: 'Motul 10W-40' }), svc(30, 14650, 'chain', 350, { nextDueDistance: 16000 })]
  d.expenses = [
    { id: uid(), vehicleId: vid, date: iso(20), kind: 'wash', amount: 150, createdAt: 1 },
    { id: uid(), vehicleId: vid, date: iso(9), kind: 'parking', amount: 60, createdAt: 2 },
    { id: uid(), vehicleId: vid, date: iso(40), kind: 'accessory', title: 'Helmet visor', amount: 1200, createdAt: 3 },
  ]
  d.trips = [{ id: uid(), vehicleId: vid, date: iso(5), startOdometer: 15200, endOdometer: 15284, purpose: 'work', note: 'Client visit, Gulshan', createdAt: 1 }]
  d.docs = [
    { id: uid(), kind: 'licence', number: 'DK0123456', expiresOn: iso(-400), createdAt: 1 },
    { id: uid(), kind: 'tax_token', vehicleId: vid, expiresOn: iso(-12), createdAt: 2 },
  ]
  d.settings.activeVehicleId = vid
  d.settings.theme = theme
  d.settings.autoBackup = false
  d.settings.notifications = false
  d.updatedAt = Date.now()
  replaceAll(d)
}
