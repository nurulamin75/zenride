import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import type { AppData, ExpenseLog, FuelLog, FuelType, HomeFocus, HomeStyle, RideDocument, ServiceLog, Settings, Trip, Vehicle } from '../types'

/** Sample ride on the website. Kept apart from a real log on this browser. */
export const isDemo = () => location.pathname.startsWith('/app') && new URLSearchParams(location.search).has('demo')

const KEY = isDemo() ? 'zenride:demo' : 'zenride:data'

export const defaultSettings: Settings = {
  currency: '৳',
  distanceUnit: 'km',
  volumeUnit: 'L',
  theme: 'system',
  language: 'en',
  autoBackup: true,
  notifications: false,
  homeFocus: 'odometer',
  homeStyle: 'plate',
}

export const emptyData = (): AppData => ({
  schema: 1,
  vehicles: [],
  fuel: [],
  services: [],
  expenses: [],
  trips: [],
  docs: [],
  deleted: {},
  settings: { ...defaultSettings },
  updatedAt: 0,
})

let state: AppData = emptyData()
let ready = false
const listeners = new Set<() => void>()
const changeHooks = new Set<(d: AppData) => void>()

function emit() {
  listeners.forEach((l) => l())
}

export async function loadStore() {
  try {
    const saved = await get<AppData>(KEY)
    if (saved) state = normalize(saved)
  } catch (e) {
    console.error('Failed to load data', e)
  }
  ready = true
  // Ask the browser not to evict our data under storage pressure.
  navigator.storage?.persist?.().catch(() => {})
  emit()
}

const IMAGE_URL = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/
const list = <T>(x: unknown): T[] => (Array.isArray(x) ? x : [])
// Photos must be real image data (a backup file is untrusted input).
const safePhoto = <T extends { photo?: string }>(x: T): T => (x.photo && !IMAGE_URL.test(x.photo) ? { ...x, photo: undefined } : x)

// Vehicle cover photos were removed; drop old ones so they stop bloating backups.
const withoutCover = ({ cover: _cover, ...v }: Vehicle & { cover?: string }): Vehicle => v

const FUELS = new Set<FuelType>(['petrol', 'octane', 'diesel', 'cng', 'lpg'])
const fuelOrNone = (f: unknown) => (FUELS.has(f as FuelType) ? (f as FuelType) : undefined)
const cleanVehicle = (v: Vehicle): Vehicle => ({ ...v, fuelType: fuelOrNone(v.fuelType), fuelType2: fuelOrNone(v.fuelType2) })
const cleanFuel = (f: FuelLog): FuelLog => ({ ...f, fuelType: fuelOrNone(f.fuelType) })
// An encoded route is printable ASCII (polyline characters are 63–126).
const ROUTE = /^[\x3F-\x7E]*$/
const cleanTrip = (x: Trip): Trip => (x.route != null && (typeof x.route !== 'string' || !ROUTE.test(x.route)) ? { ...x, route: undefined } : x)

const HOME_FOCUS = new Set<HomeFocus>(['odometer', 'mileage', 'month', 'oil'])
const HOME_STYLE = new Set<HomeStyle>(['plate', 'lilac', 'sky', 'rose', 'sun', 'arc', 'poster', 'overview', 'rows', 'ink'])

function cleanSettings(raw?: Partial<Settings>): Settings {
  const s = { ...defaultSettings, ...(raw ?? {}) }
  if (!HOME_FOCUS.has(s.homeFocus)) s.homeFocus = 'odometer'
  if (!HOME_STYLE.has(s.homeStyle)) s.homeStyle = 'plate'
  return s
}

export function normalize(raw: Partial<AppData>): AppData {
  return {
    schema: 1,
    vehicles: list<Vehicle & { cover?: string }>(raw.vehicles).map(withoutCover).map(cleanVehicle),
    fuel: list<FuelLog>(raw.fuel).map(safePhoto).map(cleanFuel),
    services: list<ServiceLog>(raw.services).map(safePhoto),
    expenses: list<ExpenseLog>(raw.expenses).map(safePhoto),
    trips: list<Trip>(raw.trips).map(cleanTrip),
    docs: list<RideDocument>(raw.docs).filter((d) => typeof d?.id === 'string' && typeof d.kind === 'string'),
    deleted: raw.deleted && typeof raw.deleted === 'object' ? raw.deleted : {},
    settings: cleanSettings(raw.settings),
    updatedAt: raw.updatedAt ?? Date.now(),
  }
}

function commit(next: AppData, opts: { silent?: boolean } = {}) {
  state = next
  emit()
  set(KEY, state).catch((e) => console.error('Failed to save', e))
  if (!opts.silent) changeHooks.forEach((h) => h(state))
}

function update(fn: (d: AppData) => Partial<AppData>) {
  commit({ ...state, ...fn(state), updatedAt: Date.now() })
}

export const getState = () => state
export const isReady = () => ready

export function subscribe(l: () => void) {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function onDataChange(h: (d: AppData) => void) {
  changeHooks.add(h)
  return () => changeHooks.delete(h)
}

export function useStore<T>(selector: (d: AppData) => T): T {
  return useSyncExternalStore(subscribe, () => selector(state))
}

export const uid = () =>
  (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 16)

/* ---------- actions ---------- */

type Collection = 'vehicles' | 'fuel' | 'services' | 'expenses' | 'trips' | 'docs'
type Rec = { id: string; createdAt: number; updatedAt?: number }

const upsert = <T extends Rec>(items: T[], item: T): T[] => {
  const stamped = { ...item, updatedAt: Date.now() }
  return items.some((x) => x.id === item.id) ? items.map((x) => (x.id === item.id ? stamped : x)) : [...items, stamped]
}

const tombstones = (d: AppData, ids: string[]) => {
  const now = Date.now()
  return { ...d.deleted, ...Object.fromEntries(ids.map((id) => [id, now])) }
}

function saveTo<K extends Collection>(key: K, item: AppData[K][number]) {
  update((d) => ({ [key]: upsert(d[key] as Rec[], item as Rec) }))
}

function removeFrom(key: Collection, id: string) {
  update((d) => ({ [key]: (d[key] as Rec[]).filter((x) => x.id !== id), deleted: tombstones(d, [id]) }))
}

export function saveVehicle(v: Vehicle) {
  update((d) => {
    const prev = d.vehicles.find((x) => x.id === v.id)
    const settings = d.settings.activeVehicleId && prev ? d.settings : { ...d.settings, activeVehicleId: v.id }
    // Older fill-ups have no fuel of their own, so they follow the vehicle.
    // The first time that vehicle is named as something other than petrol
    // (or later, when a petrol car is converted to CNG), pin those fills to
    // what they were, so they are not rewritten as the new fuel.
    const prevFuel = prev ? (prev.fuelType ?? 'petrol') : undefined
    const nextFuel = v.fuelType ?? 'petrol'
    const fuel =
      prev && prevFuel !== nextFuel
        ? d.fuel.map((f) => (f.vehicleId === v.id && !f.fuelType ? { ...f, fuelType: prevFuel, updatedAt: Date.now() } : f))
        : d.fuel
    return { vehicles: upsert(d.vehicles, v), settings, fuel }
  })
}

export function deleteVehicle(id: string) {
  update((d) => {
    const vehicles = d.vehicles.filter((v) => v.id !== id)
    const owned = <T extends { id: string; vehicleId: string }>(xs: T[]) => xs.filter((x) => x.vehicleId === id).map((x) => x.id)
    return {
      vehicles,
      fuel: d.fuel.filter((f) => f.vehicleId !== id),
      services: d.services.filter((s) => s.vehicleId !== id),
      expenses: d.expenses.filter((x) => x.vehicleId !== id),
      trips: d.trips.filter((x) => x.vehicleId !== id),
      // The files stay in Drive, so keep their records as personal papers rather than orphaning them.
      docs: d.docs.map((x) => (x.vehicleId === id ? { ...x, vehicleId: undefined, updatedAt: Date.now() } : x)),
      deleted: tombstones(d, [id, ...owned(d.fuel), ...owned(d.services), ...owned(d.expenses), ...owned(d.trips)]),
      settings: {
        ...d.settings,
        activeVehicleId: d.settings.activeVehicleId === id ? vehicles[0]?.id : d.settings.activeVehicleId,
      },
    }
  })
}

export const saveFuel = (f: FuelLog) => saveTo('fuel', f)
export const deleteFuel = (id: string) => removeFrom('fuel', id)
export const saveService = (s: ServiceLog) => saveTo('services', s)
export const deleteService = (id: string) => removeFrom('services', id)
export const saveExpense = (x: ExpenseLog) => saveTo('expenses', x)
export const deleteExpense = (id: string) => removeFrom('expenses', id)
export const saveTrip = (t: Trip) => saveTo('trips', t)
export const deleteTrip = (id: string) => removeFrom('trips', id)
export const saveDoc = (doc: RideDocument) => saveTo('docs', doc)
export const deleteDoc = (id: string) => removeFrom('docs', id)

export function updateSettings(patch: Partial<Settings>) {
  update((d) => ({ settings: { ...d.settings, ...patch } }))
}

/** Replace everything (restore). Does not trigger an auto-backup. */
export function replaceAll(data: AppData) {
  commit(normalize(data), { silent: true })
}

/* ---------- merge ---------- */

const stamp = (x: Rec) => x.updatedAt ?? x.createdAt ?? 0

function mergeList<T extends Rec>(local: T[], remote: T[], deleted: Record<string, number>): T[] {
  const byId = new Map<string, T>()
  // Local goes last so it wins a tie.
  for (const x of [...remote, ...local]) {
    const cur = byId.get(x.id)
    if (!cur || stamp(x) >= stamp(cur)) byId.set(x.id, x)
  }
  // An edit made after the deletion (on another device) keeps the record alive.
  return [...byId.values()].filter((x) => !(deleted[x.id] >= stamp(x)))
}

/**
 * Combines two copies of the log, record by record: the newer edit wins and
 * deletions on either side stick. Settings stay this device's own, unless the
 * device is still empty.
 */
export function mergeData(local: AppData, remote: AppData): AppData {
  const deleted = { ...remote.deleted }
  for (const [id, t] of Object.entries(local.deleted)) deleted[id] = Math.max(t, deleted[id] ?? 0)
  const vehicles = mergeList(local.vehicles, remote.vehicles, deleted)
  const settings = local.vehicles.length ? local.settings : remote.settings
  return {
    schema: 1,
    vehicles,
    fuel: mergeList(local.fuel, remote.fuel, deleted),
    services: mergeList(local.services, remote.services, deleted),
    expenses: mergeList(local.expenses, remote.expenses, deleted),
    trips: mergeList(local.trips, remote.trips, deleted),
    docs: mergeList(local.docs, remote.docs, deleted),
    deleted,
    settings: vehicles.some((v) => v.id === settings.activeVehicleId) ? settings : { ...settings, activeVehicleId: vehicles[0]?.id },
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  }
}

/** True when merging changed anything that lives on this device. */
export function differs(a: AppData, b: AppData) {
  const keys: (keyof AppData)[] = ['vehicles', 'fuel', 'services', 'expenses', 'trips', 'docs', 'deleted']
  return keys.some((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]))
}
