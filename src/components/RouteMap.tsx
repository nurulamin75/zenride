import { useEffect, useRef, useState } from 'react'
import type * as Leaflet from 'leaflet'
import { speedOf, speedUnit } from '../lib/format'
import { speedRuns, type RoutePoint } from '../lib/geo'
import { t } from '../lib/i18n'
import type { Settings } from '../types'
import { Icon } from './Icon'

/** Speed bands in m/s (15, 30, 50, 70 km/h) and their colours, slow → fast. */
const BANDS = [15, 30, 50, 70].map((k) => k / 3.6)
const COLORS = ['#D64545', '#E8913A', '#D9B526', '#3FA66A', '#3A7BD5']
const colorOf = (mps: number) => {
  const i = BANDS.findIndex((b) => mps < b)
  return COLORS[i === -1 ? COLORS.length - 1 : i]
}

// OpenStreetMap's own tiles: free with attribution, fine for a personal log
// (https://operations.osmfoundation.org/policies/tiles/). For heavier use set
// VITE_MAP_TILES to a keyed provider's {z}/{x}/{y} URL (MapTiler, Stadia…).
const TILES = import.meta.env.VITE_MAP_TILES || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png'
const ATTRIBUTION = '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'

let leaflet: Promise<typeof Leaflet> | null = null
/** Leaflet and its CSS load the first time a map is shown, not with the app. */
const loadLeaflet = () =>
  (leaflet ??= Promise.all([import('leaflet'), import('leaflet/dist/leaflet.css')]).then(([m]) => (m as { default?: typeof Leaflet }).default ?? m))

const ll = (p: RoutePoint): [number, number] => [p.lat, p.lng]

/**
 * A trip's path on a map.
 * - Saved trips: coloured by speed, start and finish marked, tap to expand.
 * - `live`: the ride being recorded, following the rider.
 */
export function RouteMap({ points, rev = 0, live, s, height = 240 }: { points: RoutePoint[]; rev?: number; live?: boolean; s: Settings; height?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const map = useRef<Leaflet.Map | null>(null)
  const L = useRef<typeof Leaflet | null>(null)
  const layer = useRef<Leaflet.LayerGroup | null>(null)
  const follow = useRef(true)
  const [ready, setReady] = useState(false)
  const [full, setFull] = useState(false)
  const [followOn, setFollowOn] = useState(true)
  const [failed, setFailed] = useState(false)

  // Create the map once.
  useEffect(() => {
    let dead = false
    loadLeaflet().then(
      (lib) => {
        if (dead || !box.current) return
        L.current = lib
        const m = lib.map(box.current, {
          zoomControl: false,
          attributionControl: true,
          // Saved trips sit in a scrolling page: pan and zoom only when expanded.
          dragging: Boolean(live),
          touchZoom: Boolean(live),
          scrollWheelZoom: false,
          doubleClickZoom: Boolean(live),
          boxZoom: false,
          keyboard: false,
        })
        m.attributionControl.setPrefix(false)
        lib.tileLayer(TILES, { attribution: ATTRIBUTION, maxZoom: 19, className: 'map-tiles' }).addTo(m)
        layer.current = lib.layerGroup().addTo(m)
        m.setView([23.78, 90.4], 12) // replaced as soon as there is a route
        m.on('dragstart', () => {
          follow.current = false
          setFollowOn(false)
        })
        map.current = m
        setReady(true)
      },
      () => setFailed(true),
    )
    return () => {
      dead = true
      map.current?.remove()
      map.current = null
    }
  }, [live])

  // Turn panning and zooming on while expanded.
  useEffect(() => {
    const m = map.current
    if (!m || live) return
    const on = full
    for (const h of [m.dragging, m.touchZoom, m.doubleClickZoom]) {
      if (on) h.enable()
      else h.disable()
    }
    setTimeout(() => m.invalidateSize(), 50)
  }, [full, live, ready])

  // Draw the route.
  useEffect(() => {
    const m = map.current
    const lib = L.current
    const g = layer.current
    if (!ready || !m || !lib || !g) return
    g.clearLayers()
    if (!points.length) return
    const ink = getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || '#111'

    if (live) {
      lib.polyline(points.map(ll), { color: '#3A7BD5', weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' }).addTo(g)
      const here = ll(points.at(-1)!)
      lib.circleMarker(here, { radius: 9, color: '#fff', weight: 3, fillColor: '#3A7BD5', fillOpacity: 1 }).addTo(g)
      if (follow.current) m.setView(here, Math.max(m.getZoom(), 16), { animate: true })
      return
    }

    for (const run of speedRuns(points, BANDS)) {
      lib
        .polyline(run.pts.map(ll), run.gap
          ? { color: ink, weight: 3, opacity: 0.45, dashArray: '4 8', lineCap: 'round' }
          : { color: colorOf(run.speed), weight: 5, opacity: 0.95, lineCap: 'round', lineJoin: 'round' })
        .addTo(g)
    }
    lib.circleMarker(ll(points[0]), { radius: 7, color: '#fff', weight: 3, fillColor: '#3FA66A', fillOpacity: 1 }).bindTooltip(t('Start')).addTo(g)
    lib.circleMarker(ll(points.at(-1)!), { radius: 7, color: '#fff', weight: 3, fillColor: ink, fillOpacity: 1 }).bindTooltip(t('Finish')).addTo(g)
    if (points.length > 1) m.fitBounds(lib.latLngBounds(points.map(ll)), { padding: [28, 28], maxZoom: 17 })
    else m.setView(ll(points[0]), 16)
    // rev changes on every fix while recording.
  }, [points, rev, live, ready, full])

  const recenter = () => {
    follow.current = true
    setFollowOn(true)
    const last = points.at(-1)
    if (last) map.current?.setView(ll(last), Math.max(map.current.getZoom(), 16))
  }

  const u = speedUnit(s)
  const label = (mps: number) => Math.round(speedOf(mps, s))

  return (
    <div className={`route-map${full ? ' full' : ''}`} style={full ? undefined : { height }}>
      <div ref={box} className="route-map-canvas" role="img" aria-label={t('Map of the route')} />
      {failed && <div className="route-map-msg">{t('Map unavailable offline. The route is still saved.')}</div>}
      {live && !followOn && (
        <button type="button" className="map-btn" onClick={recenter} aria-label={t('Follow my position')}>
          <Icon name="gps" size={20} />
        </button>
      )}
      {!live && points.length > 1 && (
        <>
          <button type="button" className="map-btn" onClick={() => setFull((f) => !f)} aria-label={full ? t('Close map') : t('Expand map')}>
            <Icon name={full ? 'close' : 'map'} size={20} />
          </button>
          <div className="speed-legend" aria-label={t('Speed colours')}>
            {COLORS.map((c, i) => (
              <span key={c}>
                <i style={{ background: c }} />
                {i === 0 ? `<${label(BANDS[0])}` : i === COLORS.length - 1 ? `${label(BANDS.at(-1)!)}+` : `${label(BANDS[i - 1])}–${label(BANDS[i])}`}
              </span>
            ))}
            <b>{u}</b>
          </div>
        </>
      )}
    </div>
  )
}
