import { useSyncExternalStore } from 'react'
import type { AppData } from '../types'
import { DriveAuthError, DriveNotFoundError, download, findBackup, upload } from './drive'
import { cachedToken, clearToken, googleConfigured, isNative, signIn, signOut, silentToken } from './google-auth'
import { differs, getState, isDemo, mergeData, normalize, onDataChange, replaceAll } from './store'
import { today } from './format'
import { t } from './i18n'

/* ---------- sync state (device-local, never backed up) ---------- */

export interface SyncState {
  connected: boolean
  email?: string
  fileId?: string
  lastBackupAt?: number
  /** updatedAt of the data that was last uploaded */
  syncedDataAt?: number
  busy: boolean
  error?: string
}

const META_KEY = 'zenride:sync'
let sync: SyncState = { busy: false, connected: false }
try {
  sync = { ...sync, ...JSON.parse(localStorage.getItem(META_KEY) || '{}'), busy: false, error: undefined }
} catch {
  /* ignore */
}

const listeners = new Set<() => void>()
function setSync(patch: Partial<SyncState>) {
  sync = { ...sync, ...patch }
  const { busy: _b, error: _e, ...persist } = sync
  localStorage.setItem(META_KEY, JSON.stringify(persist))
  listeners.forEach((l) => l())
}

export const getSync = () => sync

export function useSync() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => sync,
  )
}

export const hasPendingChanges = (d: AppData = getState()) =>
  sync.connected && d.updatedAt > 0 && d.updatedAt !== sync.syncedDataAt

/* ---------- Google Drive ---------- */

export async function connectDrive() {
  if (isDemo()) return { remoteExists: false }
  setSync({ busy: true, error: undefined })
  try {
    const { token, email } = await signIn(sync.email)
    const remote = await findBackup(token)
    setSync({ connected: true, email: email ?? sync.email, fileId: remote?.id, busy: false })
    return { remoteExists: Boolean(remote), remoteModified: remote?.modifiedTime }
  } catch (e) {
    setSync({ busy: false, error: msg(e) })
    throw e
  }
}

export async function disconnectDrive() {
  await signOut()
  setSync({ connected: false, email: undefined, fileId: undefined, lastBackupAt: undefined, syncedDataAt: undefined, error: undefined })
}

async function tokenFor(interactive: boolean) {
  const t = cachedToken() ?? (isNative() ? await silentToken() : null)
  if (t) return t
  if (!interactive) return null
  return (await signIn(sync.email)).token
}

/** Runs a Drive call with a token, signing in again once if the session lapsed (taps only). */
export async function withDrive<T>(fn: (token: string) => Promise<T>, interactive = true): Promise<T | null> {
  const token = await tokenFor(interactive)
  if (!token) return null
  try {
    return await fn(token)
  } catch (e) {
    if (!(e instanceof DriveAuthError) || !interactive) throw e
    return fn((await signIn(sync.email)).token)
  }
}

/**
 * Pulls in whatever another device backed up, then uploads the combined log.
 * `interactive` must be true only inside a user tap on the web.
 */
export async function backupNow(interactive = true) {
  if (isDemo() || !sync.connected || sync.busy) return false
  setSync({ busy: true, error: undefined })
  try {
    const info = await withDrive(async (token) => {
      let data = getState()
      if (sync.fileId) {
        try {
          const merged = mergeData(data, validate(await download(token, sync.fileId)))
          if (differs(merged, data)) replaceAll(merged)
          data = getState()
        } catch (e) {
          if (!(e instanceof DriveNotFoundError)) throw e
        }
      }
      return { ...(await upload(token, JSON.stringify(data), sync.fileId)), dataAt: data.updatedAt }
    }, interactive)
    if (!info) {
      setSync({ busy: false })
      return false
    }
    setSync({ busy: false, fileId: info.id, lastBackupAt: Date.now(), syncedDataAt: info.dataAt })
    return true
  } catch (e) {
    // A background attempt whose Google sign-in has lapsed isn't a failure the
    // rider needs to be alarmed about: keep the changes pending and retry when
    // they next tap Back up. Only real failures raise the error badge.
    if (!interactive && e instanceof DriveAuthError) {
      clearToken()
      setSync({ busy: false })
      return false
    }
    setSync({ busy: false, error: msg(e) })
    return false
  }
}

export async function fetchRemote(): Promise<{ data: AppData; modifiedTime: string } | null> {
  setSync({ busy: true, error: undefined })
  try {
    const token = await tokenFor(true)
    if (!token) throw new Error(t('Not signed in'))
    const remote = await findBackup(token)
    if (!remote) {
      setSync({ busy: false })
      return null
    }
    const raw = await download(token, remote.id)
    const data = validate(raw)
    setSync({ busy: false, fileId: remote.id })
    return { data, modifiedTime: remote.modifiedTime }
  } catch (e) {
    setSync({ busy: false, error: msg(e) })
    throw e
  }
}

/** Combines a backup with this device; nothing logged here is lost. */
export function applyRestore(data: AppData) {
  const merged = mergeData(getState(), data)
  // Anything only this device had still needs to reach Drive, so it stays pending.
  if (differs(merged, data)) {
    replaceAll({ ...merged, updatedAt: Date.now() })
    return
  }
  replaceAll(merged)
  setSync({ syncedDataAt: merged.updatedAt })
}

/* ---------- auto backup ---------- */

let timer: ReturnType<typeof setTimeout> | undefined

export function startAutoBackup() {
  const schedule = () => {
    clearTimeout(timer)
    timer = setTimeout(() => {
      const d = getState()
      if (d.settings.autoBackup && hasPendingChanges(d)) backupNow(false)
    }, 3000)
  }
  onDataChange(schedule)
  // Flush when the app goes to background — the most reliable moment on mobile.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      const d = getState()
      if (d.settings.autoBackup && hasPendingChanges(d)) backupNow(false)
    }
  })
  schedule()
}

/* ---------- device file ---------- */

export function backupFileName() {
  return `zenride-backup-${today()}.json`
}

export const exportToDevice = () => saveTextFile(JSON.stringify(getState(), null, 2), backupFileName(), 'application/json', 'ZenRide backup')

/** Hands a text file to the share sheet (phones) or downloads it (desktop). */
export async function saveTextFile(text: string, name: string, type: string, title: string) {
  if (isNative()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ])
    const res = await Filesystem.writeFile({ path: name, data: text, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title, files: [res.uri], dialogTitle: title })
    return
  }
  const file = new File([text], name, { type })
  const coarse = matchMedia('(pointer: coarse)').matches
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

/**
 * One vehicle and its whole log, for a second rider. Importing it on their
 * phone merges it in; sending it back and forth keeps both logs in step.
 */
export function shareVehicle(vehicleId: string) {
  const d = getState()
  const v = d.vehicles.find((x) => x.id === vehicleId)
  if (!v) return Promise.resolve()
  const mine = <T extends { vehicleId?: string }>(xs: T[]) => xs.filter((x) => x.vehicleId === vehicleId)
  const data: AppData = {
    ...d,
    vehicles: [v],
    fuel: mine(d.fuel),
    services: mine(d.services),
    expenses: mine(d.expenses),
    trips: mine(d.trips),
    // Attached files live in the sender's Drive, which the other rider can't open.
    docs: [],
    settings: { ...d.settings, activeVehicleId: v.id },
  }
  const slug = v.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'vehicle'
  return saveTextFile(JSON.stringify(data), `zenride-${slug}-${today()}.json`, 'application/json', `ZenRide · ${v.name}`)
}

export async function readBackupFile(file: File): Promise<AppData> {
  const text = await file.text()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error(t('That file is not a valid backup.'))
  }
  return validate(raw)
}

function validate(raw: unknown): AppData {
  const r = raw as Partial<AppData> | null
  if (!r || typeof r !== 'object' || !Array.isArray(r.vehicles) || !Array.isArray(r.fuel)) {
    throw new Error(t('That file is not a ZenRide backup.'))
  }
  return normalize(r)
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}

export { googleConfigured }
