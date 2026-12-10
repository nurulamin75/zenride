import { get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import type { AppData, FuelLog, ServiceLog, Settings, Vehicle } from '../types'

const KEY = 'zenride:data'

export const defaultSettings: Settings = {
  currency: '৳',
  distanceUnit: 'km',
  volumeUnit: 'L',
  theme: 'system',
  autoBackup: true,
}

export const emptyData = (): AppData => ({
  schema: 1,
  vehicles: [],
  fuel: [],
  services: [],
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

export function normalize(raw: Partial<AppData>): AppData {
  return {
    schema: 1,
    // Covers must be real image data (a backup file is untrusted input).
    vehicles: (Array.isArray(raw.vehicles) ? raw.vehicles : []).map((v) =>
      v.cover && !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v.cover) ? { ...v, cover: undefined } : v,
    ),
    fuel: Array.isArray(raw.fuel) ? raw.fuel : [],
    services: Array.isArray(raw.services) ? raw.services : [],
    settings: { ...defaultSettings, ...(raw.settings ?? {}) },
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

export function saveVehicle(v: Vehicle) {
  update((d) => {
    const exists = d.vehicles.some((x) => x.id === v.id)
    const vehicles = exists ? d.vehicles.map((x) => (x.id === v.id ? v : x)) : [...d.vehicles, v]
    const settings = d.settings.activeVehicleId && exists ? d.settings : { ...d.settings, activeVehicleId: v.id }
    return { vehicles, settings }
  })
}

export function deleteVehicle(id: string) {
  update((d) => {
    const vehicles = d.vehicles.filter((v) => v.id !== id)
    return {
      vehicles,
      fuel: d.fuel.filter((f) => f.vehicleId !== id),
      services: d.services.filter((s) => s.vehicleId !== id),
      settings: {
        ...d.settings,
        activeVehicleId: d.settings.activeVehicleId === id ? vehicles[0]?.id : d.settings.activeVehicleId,
      },
    }
  })
}

export function saveFuel(f: FuelLog) {
  update((d) => ({
    fuel: d.fuel.some((x) => x.id === f.id) ? d.fuel.map((x) => (x.id === f.id ? f : x)) : [...d.fuel, f],
  }))
}

export function deleteFuel(id: string) {
  update((d) => ({ fuel: d.fuel.filter((f) => f.id !== id) }))
}

export function saveService(s: ServiceLog) {
  update((d) => ({
    services: d.services.some((x) => x.id === s.id)
      ? d.services.map((x) => (x.id === s.id ? s : x))
      : [...d.services, s],
  }))
}

export function deleteService(id: string) {
  update((d) => ({ services: d.services.filter((s) => s.id !== id) }))
}

export function updateSettings(patch: Partial<Settings>) {
  update((d) => ({ settings: { ...d.settings, ...patch } }))
}

/** Replace everything (restore). Does not trigger an auto-backup. */
export function replaceAll(data: AppData) {
  commit(normalize(data), { silent: true })
}
