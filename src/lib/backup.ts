import { useSyncExternalStore } from 'react'
import type { AppData } from '../types'
import { DriveAuthError, download, findBackup, upload } from './drive'
import { cachedToken, clearToken, googleConfigured, isNative, signIn, signOut, silentToken } from './google-auth'
import { getState, normalize, onDataChange, replaceAll } from './store'
import { today } from './format'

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

/** Upload the current data. `interactive` must be true only inside a user tap on the web. */
export async function backupNow(interactive = true) {
  if (!sync.connected || sync.busy) return false
  const data = getState()
  setSync({ busy: true, error: undefined })
  try {
    let token = await tokenFor(interactive)
    if (!token) {
      setSync({ busy: false })
      return false
    }
    let info
    try {
      info = await upload(token, JSON.stringify(data), sync.fileId)
    } catch (e) {
      if (!(e instanceof DriveAuthError) || !interactive) throw e
      token = (await signIn(sync.email)).token
      info = await upload(token, JSON.stringify(data), sync.fileId)
    }
    setSync({ busy: false, fileId: info.id, lastBackupAt: Date.now(), syncedDataAt: data.updatedAt })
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
    if (!token) throw new Error('Not signed in')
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

export function applyRestore(data: AppData) {
  replaceAll(data)
  setSync({ syncedDataAt: data.updatedAt, lastBackupAt: sync.lastBackupAt })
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

export async function exportToDevice() {
  const json = JSON.stringify(getState(), null, 2)
  const name = backupFileName()
  if (isNative()) {
    const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
      import('@capacitor/filesystem'),
      import('@capacitor/share'),
    ])
    const res = await Filesystem.writeFile({ path: name, data: json, directory: Directory.Cache, encoding: Encoding.UTF8 })
    await Share.share({ title: 'ZenRide backup', files: [res.uri], dialogTitle: 'Save backup' })
    return
  }
  const file = new File([json], name, { type: 'application/json' })
  const coarse = matchMedia('(pointer: coarse)').matches
  if (coarse && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'ZenRide backup' })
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

export async function readBackupFile(file: File): Promise<AppData> {
  const text = await file.text()
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('That file is not a valid backup.')
  }
  return validate(raw)
}

function validate(raw: unknown): AppData {
  const r = raw as Partial<AppData> | null
  if (!r || typeof r !== 'object' || !Array.isArray(r.vehicles) || !Array.isArray(r.fuel)) {
    throw new Error('That file is not a ZenRide backup.')
  }
  return normalize(r)
}

function msg(e: unknown) {
  return e instanceof Error ? e.message : String(e)
}

export { googleConfigured }
