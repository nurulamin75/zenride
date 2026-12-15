import { Capacitor, registerPlugin } from '@capacitor/core'
import type { BackgroundGeolocationPlugin, Location } from '@capacitor-community/background-geolocation'
import { del, get, set } from 'idb-keyval'
import { useSyncExternalStore } from 'react'
import type { Trip, TripPurpose } from '../types'
import { currentOdometer } from './calc'
import { fromMetres, pad } from './format'
import { encodeRoute, haversine, judgeFix, simplify, type Fix, type RoutePoint } from './geo'
import { t } from './i18n'
import { getState, isDemo, saveTrip, uid } from './store'

/**
 * Records a trip with the phone's GPS.
 *
 * Android: a foreground service (with its ongoing notification) keeps fixes
 * coming with the screen off. Browser/PWA: the Geolocation API with a screen
 * wake lock, so it only records while ZenRide stays open.
 *
 * The ride in progress is saved to IndexedDB every few seconds; if the app is
 * killed mid-ride it comes back paused, ready to resume or finish.
 */

export type RideStatus = 'idle' | 'starting' | 'recording' | 'paused'
export type RideError = 'denied' | 'unavailable' | 'unsupported'

export interface RideState {
  status: RideStatus
  vehicleId?: string
  purpose: TripPurpose
  /** ms since epoch; point times are seconds after this. */
  startedAt?: number
  points: RoutePoint[]
  /** Metres. */
  distance: number
  /** Seconds spent moving. */
  movingTime: number
  /** m/s */
  maxSpeed: number
  /** Current speed, m/s, when known. */
  speed: number | null
  /** Accuracy of the last fix, metres. */
  accuracy: number | null
  error?: RideError
  /** Restored after the app was closed mid-ride. */
  interrupted?: boolean
  /** Bumped on every change, so views can redraw cheaply. */
  rev: number
}

const KEY = isDemo() ? 'zenride:ride-demo' : 'zenride:ride'
const BG = registerPlugin<BackgroundGeolocationPlugin>('BackgroundGeolocation')

const fresh = (purpose: TripPurpose = 'personal'): RideState => ({
  status: 'idle',
  purpose,
  points: [],
  distance: 0,
  movingTime: 0,
  maxSpeed: 0,
  speed: null,
  accuracy: null,
  rev: 0,
})

let state: RideState = fresh()
let lastKept: Fix | null = null
/** The next kept point follows a pause: draw it, but don't count the jump as distance. */
let afterPause = false
let recentSpeeds: number[] = []
let stopWatch: (() => void) | null = null
let savedAt = 0
const listeners = new Set<() => void>()

function emit(patch: Partial<RideState>) {
  state = { ...state, ...patch, rev: state.rev + 1 }
  listeners.forEach((l) => l())
}

export const getRide = () => state
export function useRide() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => state,
  )
}

export const isRecording = () => state.status === 'recording' || state.status === 'starting'
export const hasRide = () => state.status !== 'idle'

/* ---------- draft ---------- */

interface Draft {
  vehicleId?: string
  purpose: TripPurpose
  startedAt: number
  points: RoutePoint[]
  distance: number
  movingTime: number
  maxSpeed: number
  lastKept: Fix | null
}

function persist(force = false) {
  if (!state.startedAt) return
  const now = Date.now()
  if (!force && now - savedAt < 8000) return
  savedAt = now
  const draft: Draft = {
    vehicleId: state.vehicleId,
    purpose: state.purpose,
    startedAt: state.startedAt,
    points: state.points,
    distance: state.distance,
    movingTime: state.movingTime,
    maxSpeed: state.maxSpeed,
    lastKept,
  }
  set(KEY, draft).catch(() => {})
}

/** Brings back a ride the app was closed in the middle of. */
export async function loadRecorder() {
  try {
    const d = await get<Draft>(KEY)
    if (!d?.startedAt || !Array.isArray(d.points)) return
    lastKept = d.lastKept ?? null
    afterPause = true
    emit({
      ...fresh(d.purpose),
      status: 'paused',
      vehicleId: d.vehicleId,
      startedAt: d.startedAt,
      points: d.points,
      distance: d.distance || 0,
      movingTime: d.movingTime || 0,
      maxSpeed: d.maxSpeed || 0,
      interrupted: true,
    })
  } catch {
    /* no draft */
  }
}

/* ---------- fixes ---------- */

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

function onFix(fix: Fix) {
  if (state.status !== 'recording' && state.status !== 'starting') return
  const verdict = judgeFix(lastKept, fix)
  const patch: Partial<RideState> = { status: 'recording', accuracy: fix.accuracy, error: undefined }
  const chipSpeed = fix.speed != null && fix.speed >= 0 ? fix.speed : null

  if (verdict === 'ok') {
    const startedAt = state.startedAt ?? fix.time
    if (lastKept && !afterPause) {
      const d = haversine(lastKept, fix)
      const dt = (fix.time - lastKept.time) / 1000
      patch.distance = state.distance + d
      // A long silence before this fix was mostly standing still: count only
      // the time it takes to cover the distance at walking-plus pace.
      patch.movingTime = state.movingTime + (dt <= 30 ? dt : Math.min(dt, d / 2))
      const v = chipSpeed != null && fix.accuracy <= 20 ? chipSpeed : d / dt
      // Median of the last three readings, so one wild fix can't set a record.
      recentSpeeds = [...recentSpeeds.slice(-2), v]
      if (recentSpeeds.length === 3) patch.maxSpeed = Math.max(state.maxSpeed, median(recentSpeeds))
      patch.speed = chipSpeed ?? d / dt
    }
    afterPause = false
    state.points.push({ lat: fix.lat, lng: fix.lng, t: Math.max(0, (fix.time - startedAt) / 1000) })
    lastKept = fix
  } else if (verdict === 'still') {
    patch.speed = chipSpeed != null && chipSpeed > 1 ? chipSpeed : 0
  }
  emit(patch)
  persist()
}

const fromLocation = (l: Location): Fix => ({ lat: l.latitude, lng: l.longitude, accuracy: l.accuracy, speed: l.speed, time: l.time ?? Date.now() })

async function watchNative(): Promise<() => void> {
  // Android 13+ hides the "recording" notification without this permission.
  try {
    const { LocalNotifications } = await import('@capacitor/local-notifications')
    if ((await LocalNotifications.checkPermissions()).display === 'prompt') await LocalNotifications.requestPermissions()
  } catch {
    /* not fatal */
  }
  const id = await BG.addWatcher(
    {
      backgroundTitle: t('Recording your trip'),
      backgroundMessage: t('Tap to open ZenRide. Finish the trip there to stop.'),
      requestPermissions: true,
      stale: false,
      distanceFilter: 5,
    },
    (loc, err) => {
      if (err) {
        if (err.code === 'NOT_AUTHORIZED') {
          stopWatching()
          emit({ status: state.points.length ? 'paused' : 'idle', error: 'denied' })
        }
        return
      }
      if (loc) onFix(fromLocation(loc))
    },
  )
  return () => {
    BG.removeWatcher({ id }).catch(() => {})
  }
}

function watchBrowser(): () => void {
  if (!('geolocation' in navigator)) {
    emit({ status: 'idle', error: 'unsupported' })
    return () => {}
  }
  const id = navigator.geolocation.watchPosition(
    (p) => onFix({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy, speed: p.coords.speed, time: p.timestamp || Date.now() }),
    (e) => {
      if (e.code === e.PERMISSION_DENIED) {
        stopWatching()
        emit({ status: state.points.length ? 'paused' : 'idle', error: 'denied' })
      } else emit({ error: 'unavailable' })
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
  )
  // Keep the screen on: browsers stop GPS when the page is hidden.
  let lock: WakeLockSentinel | null = null
  const grab = () => {
    if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').then((l) => (lock = l), () => {})
  }
  grab()
  document.addEventListener('visibilitychange', grab)
  return () => {
    navigator.geolocation.clearWatch(id)
    document.removeEventListener('visibilitychange', grab)
    lock?.release().catch(() => {})
  }
}

async function startWatching() {
  stopWatching()
  try {
    stopWatch = Capacitor.isNativePlatform() ? await watchNative() : watchBrowser()
  } catch {
    emit({ status: state.points.length ? 'paused' : 'idle', error: 'unavailable' })
  }
}

function stopWatching() {
  stopWatch?.()
  stopWatch = null
}

/** Opens the phone's app settings, to allow location after a denial. */
export const openLocationSettings = () => (Capacitor.isNativePlatform() ? BG.openSettings() : Promise.resolve())

/* ---------- actions ---------- */

export function startRide(vehicleId: string, purpose: TripPurpose) {
  lastKept = null
  afterPause = false
  recentSpeeds = []
  emit({ ...fresh(purpose), status: 'starting', vehicleId, startedAt: Date.now(), points: [] })
  persist(true)
  return startWatching()
}

export function pauseRide() {
  if (!isRecording()) return
  stopWatching()
  afterPause = true
  recentSpeeds = []
  emit({ status: 'paused', speed: null })
  persist(true)
}

export function resumeRide() {
  if (state.status !== 'paused') return
  emit({ status: 'recording', interrupted: false, error: undefined })
  return startWatching()
}

export function setRidePurpose(purpose: TripPurpose) {
  emit({ purpose })
  persist(true)
}

export function setRideVehicle(vehicleId: string) {
  emit({ vehicleId })
  persist(true)
}

function reset() {
  stopWatching()
  lastKept = null
  afterPause = false
  recentSpeeds = []
  emit(fresh(state.purpose))
  del(KEY).catch(() => {})
}

export const discardRide = reset

const localDate = (ms: number) => {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/**
 * Saves the ride as a trip and returns it. The odometer runs on from the
 * vehicle's latest reading by the GPS distance; the rider can correct it.
 */
export function finishRide(): Trip | null {
  const d = getState()
  const vehicle = d.vehicles.find((v) => v.id === state.vehicleId) ?? d.vehicles.find((v) => v.id === d.settings.activeVehicleId) ?? d.vehicles[0]
  if (!vehicle || !state.startedAt) return null
  stopWatching()
  const now = Date.now()
  // Forgot to stop after parking? End the trip where the movement ended.
  const endedAt = lastKept && now - lastKept.time > 3 * 60_000 ? lastKept.time : now
  const start = currentOdometer(d, vehicle)
  const ridden = Math.max(0.1, Math.round(fromMetres(state.distance, d.settings) * 10) / 10)
  const trip: Trip = {
    id: uid(),
    vehicleId: vehicle.id,
    date: localDate(state.startedAt),
    startOdometer: start,
    endOdometer: Math.round((start + ridden) * 10) / 10,
    purpose: state.purpose,
    route: encodeRoute(simplify(state.points)),
    startedAt: state.startedAt,
    endedAt,
    movingTime: Math.round(state.movingTime),
    gpsDistance: Math.round(state.distance),
    maxSpeed: Math.round(state.maxSpeed * 10) / 10,
    createdAt: now,
  }
  saveTrip(trip)
  reset()
  return trip
}
