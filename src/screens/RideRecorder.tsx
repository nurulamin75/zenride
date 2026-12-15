import { useEffect, useMemo, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { Icon } from '../components/Icon'
import { RouteMap } from '../components/RouteMap'
import { Tabs, TopBar, VehicleTabs, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { TRIP_PURPOSES, clock, duration, fromMetres, num, speedOf, speedUnit, timeOfDay, translated } from '../lib/format'
import { decodeRoute, MAX_ACCURACY } from '../lib/geo'
import { haptic } from '../lib/haptics'
import { t } from '../lib/i18n'
import {
  discardRide,
  finishRide,
  openLocationSettings,
  pauseRide,
  resumeRide,
  setRidePurpose,
  setRideVehicle,
  startRide,
  useRide,
  type RideState,
} from '../lib/recorder'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { Settings, Trip } from '../types'

/** Re-renders every second while `on`, for running clocks. */
function useTick(on: boolean) {
  const [, set] = useState(0)
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => set((n) => n + 1), 1000)
    return () => clearInterval(id)
  }, [on])
}

const elapsed = (r: RideState) => (r.startedAt ? (Date.now() - r.startedAt) / 1000 : 0)

export function RideRecorder() {
  const [showInfo, setShowInfo] = useState(false)
  const data = useStore((d) => d)
  const s = data.settings
  const active = useActiveVehicle()
  const r = useRide()
  const idle = r.status === 'idle'
  const recording = r.status === 'recording' || r.status === 'starting'
  const [vehicleId, setVehicleId] = useState(r.vehicleId ?? active?.id ?? '')
  const [purpose, setPurpose] = useState(r.purpose)
  useTick(recording)

  const native = Capacitor.isNativePlatform()
  const hasFix = r.points.length > 0
  const avg = r.movingTime > 20 ? r.distance / r.movingTime : null

  const start = async () => {
    haptic.tap()
    await startRide(vehicleId, purpose)
  }

  const finish = async () => {
    if (r.distance < 50) {
      if (await confirm({ title: t('Too short to save'), text: t('Less than 50 m was recorded. Discard this trip?'), confirm: t('Discard'), danger: true })) {
        discardRide()
        go('/', { replace: true })
      }
      return
    }
    const trip = finishRide()
    if (!trip) return toast(t('Add a vehicle first'), false)
    haptic.success()
    toast(t('Trip saved'))
    go(`/trip/${trip.id}`, { replace: true })
  }

  const discard = async () => {
    if (await confirm({ title: t('Discard this trip?'), text: t('The route recorded so far is deleted.'), confirm: t('Discard'), danger: true })) {
      discardRide()
      go('/', { replace: true })
    }
  }

  const gps = !recording
    ? null
    : !hasFix || r.accuracy == null
      ? { tone: 'wait', text: r.accuracy != null ? t('Finding GPS · ±{n} m', { n: Math.round(r.accuracy) }) : t('Finding GPS…') }
      : r.accuracy > MAX_ACCURACY
        ? { tone: 'weak', text: t('Weak GPS · ±{n} m', { n: Math.round(r.accuracy) }) }
        : { tone: 'ok', text: t('GPS · ±{n} m', { n: Math.round(r.accuracy) }) }

  return (
    <div className="screen bare">
      <TopBar title={idle ? t('Record a trip') : r.status === 'paused' ? t('Paused') : t('Recording')} />

      {r.error === 'denied' && (
        <div className="alert-card" role="alert" style={{ marginTop: 14 }}>
          <span className="bubble" aria-hidden="true">
            <Icon name="gps" size={22} />
          </span>
          <span>
            <b>{t('Location access is off')}</b>
            <br />
            {native ? t('Allow location for ZenRide, set to “While using the app” or “Allow all the time”.') : t('Allow location for this site in your browser settings.')}
            {native && (
              <>
                <br />
                <button className="link" onClick={() => openLocationSettings()}>
                  {t('Open settings')}
                </button>
              </>
            )}
          </span>
        </div>
      )}
      {r.error === 'unsupported' && <p className="drive-error">{t('This browser can’t share your location.')}</p>}
      {r.interrupted && r.status === 'paused' && (
        <div className="alert-card" role="status" style={{ marginTop: 14 }}>
          <span className="bubble" aria-hidden="true">
            <Icon name="pause" size={20} />
          </span>
          <span>
            <b>{t('Recording stopped when ZenRide closed')}</b>
            <br />
            {t('Resume to carry on, or finish to save what was recorded.')}
          </span>
        </div>
      )}

      {idle ? (
        <div className="form" style={{ marginTop: 18 }}>
          <VehicleTabs vehicles={data.vehicles} value={vehicleId} onChange={setVehicleId} />
          <Tabs label={t('Purpose')} value={purpose} onChange={setPurpose} options={translated(TRIP_PURPOSES)} />
          {/* One line, with the details behind an info button (the full box took half the screen). */}
          <div className="ride-hint">
            <Icon name="map" size={18} />
            <span>{t('ZenRide draws your route as you ride')}</span>
            <button type="button" className="ride-info-btn" aria-expanded={showInfo} aria-controls="ride-more" aria-label={t('More info')} onClick={() => setShowInfo((x) => !x)}>
              <Icon name="info" size={20} />
            </button>
          </div>
          {showInfo && (
            <p className="field-help ride-more" id="ride-more">
              {native
                ? t('Lock the phone and ride; a notification shows while it records. Distance, time and speed are saved with the trip, and the odometer moves on by the distance.')
                : t('Keep this screen open while you ride: browsers pause GPS in the background. The Android app keeps recording with the screen off.')}
            </p>
          )}
          <button className="btn btn-primary btn-block ride-start" onClick={start} disabled={!vehicleId}>
            <Icon name="play" size={20} /> {t('Start recording')}
          </button>
          <p className="field-help" style={{ textAlign: 'center' }}>
            {t('Your route stays on your phone and in your own Drive backup.')}
          </p>
        </div>
      ) : (
        <>
          <div style={{ marginTop: 14 }}>
            <RouteMap points={r.points} rev={r.rev} live s={s} height={300} />
          </div>
          {gps && (
            <p className={`gps-status ${gps.tone}`} role="status">
              <i aria-hidden="true" /> {gps.text}
            </p>
          )}

          <div className="ride-stats">
            <div className="ride-stat main">
              <span className="v num">{num(fromMetres(r.distance, s), 2)}</span>
              <span className="l">{s.distanceUnit}</span>
            </div>
            <div className="ride-stat">
              <span className="v num">{clock(elapsed(r))}</span>
              <span className="l">{t('Time')}</span>
            </div>
            <div className="ride-stat">
              <span className="v num">{r.speed == null || r.status === 'paused' ? '—' : Math.round(speedOf(r.speed, s))}</span>
              <span className="l">{t('Now')} · {speedUnit(s)}</span>
            </div>
            <div className="ride-stat">
              <span className="v num">{avg == null ? '—' : Math.round(speedOf(avg, s))}</span>
              <span className="l">{t('Avg')} · {speedUnit(s)}</span>
            </div>
            <div className="ride-stat">
              <span className="v num">{r.maxSpeed ? Math.round(speedOf(r.maxSpeed, s)) : '—'}</span>
              <span className="l">{t('Top')} · {speedUnit(s)}</span>
            </div>
          </div>

          <div className="form" style={{ marginTop: 6 }}>
            {data.vehicles.length > 1 && (
              <VehicleTabs
                vehicles={data.vehicles}
                value={r.vehicleId ?? ''}
                onChange={(id) => {
                  setVehicleId(id)
                  setRideVehicle(id)
                }}
              />
            )}
            <Tabs label={t('Purpose')} value={r.purpose} onChange={setRidePurpose} options={translated(TRIP_PURPOSES)} />
          </div>

          <div className="ride-controls">
            {r.status === 'paused' ? (
              <button className="btn btn-secondary" onClick={() => resumeRide()}>
                <Icon name="play" size={19} /> {t('Resume')}
              </button>
            ) : (
              <button className="btn btn-secondary" onClick={() => pauseRide()}>
                <Icon name="pause" size={19} /> {t('Pause')}
              </button>
            )}
            <button className="btn btn-primary" onClick={finish}>
              <Icon name="stop" size={19} /> {t('Finish')}
            </button>
          </div>
          <button className="link danger-link" onClick={discard}>
            {t('Discard trip')}
          </button>
        </>
      )}
    </div>
  )
}

/** Floating pill on every other screen while a ride is being recorded. */
export function RideBanner() {
  const r = useRide()
  const s = useStore((d) => d.settings)
  const recording = r.status === 'recording' || r.status === 'starting'
  useTick(recording)
  if (r.status === 'idle') return null
  return (
    <button className={`ride-banner${recording ? ' live' : ''}`} onClick={() => go('/trip/record')}>
      <i aria-hidden="true" />
      <span>{recording ? t('Recording') : t('Paused')}</span>
      <span className="num">
        {num(fromMetres(r.distance, s), 1)} {s.distanceUnit} · {clock(elapsed(r))}
      </span>
      <Icon name="chevRight" size={16} />
    </button>
  )
}

/** Map and numbers of a trip recorded with GPS. */
export function TripRoute({ trip, s }: { trip: Trip; s: Settings }) {
  const points = useMemo(() => decodeRoute(trip.route), [trip.route])
  const total = trip.startedAt && trip.endedAt ? (trip.endedAt - trip.startedAt) / 1000 : null
  const avg = trip.gpsDistance && trip.movingTime ? trip.gpsDistance / trip.movingTime : null
  const odoDist = trip.endOdometer - trip.startOdometer
  const gpsDist = trip.gpsDistance != null ? fromMetres(trip.gpsDistance, s) : null
  const u = speedUnit(s)
  return (
    <section className="trip-route">
      <RouteMap points={points} s={s} height={260} />
      <div className="list-rows" style={{ marginTop: 12 }}>
        {gpsDist != null && (
          <div className="kv">
            <span className="kv-label">
              {t('GPS distance')}
              {Math.abs(gpsDist - odoDist) > Math.max(0.3, gpsDist * 0.05) && <small>{t('Odometer says {n} {u}', { n: num(odoDist, 1), u: s.distanceUnit })}</small>}
            </span>
            <span className="num">
              {num(gpsDist, 2)} {s.distanceUnit}
            </span>
          </div>
        )}
        {trip.startedAt && trip.endedAt && (
          <div className="kv">
            <span className="kv-label">{t('When')}</span>
            <span className="num">
              {timeOfDay(trip.startedAt)} – {timeOfDay(trip.endedAt)}
            </span>
          </div>
        )}
        {total != null && (
          <div className="kv">
            <span className="kv-label">
              {t('Duration')}
              {trip.movingTime != null && <small>{t('{n} moving', { n: duration(trip.movingTime) })}</small>}
            </span>
            <span className="num">{duration(total)}</span>
          </div>
        )}
        {avg != null && (
          <div className="kv">
            <span className="kv-label">{t('Average speed')}</span>
            <span className="num">
              {Math.round(speedOf(avg, s))} {u}
            </span>
          </div>
        )}
        {trip.maxSpeed != null && trip.maxSpeed > 0 && (
          <div className="kv">
            <span className="kv-label">{t('Top speed')}</span>
            <span className="num">
              {Math.round(speedOf(trip.maxSpeed, s))} {u}
            </span>
          </div>
        )}
      </div>
    </section>
  )
}
