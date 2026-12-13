import { useEffect, useRef, useState } from 'react'
import { haptic } from '../lib/haptics'
import { go } from '../lib/router'
import { Icon, type IconName } from './Icon'
import { t } from '../lib/i18n'

export interface Tab {
  path: string
  label: string
  icon: IconName
  /** Filled glyph for the selected state (Apple prefers filled tab icons). */
  iconOn: IconName
  /** Red badge for critical information only. */
  badge?: string
}

const PAD = 5 // inner padding of the capsule, px

/**
 * Liquid Glass tab bar. Tap a tab, or press and slide across the bar: the glass
 * lens follows your finger, lifts slightly, and snaps to the tab you release on.
 */
export function TabBar({ tabs, path }: { tabs: Tab[]; path: string }) {
  const bar = useRef<HTMLDivElement>(null)
  const active = Math.max(
    0,
    tabs.findIndex((t) => t.path === path),
  )
  const [drag, setDrag] = useState<{ x: number; hover: number } | null>(null)
  const gesture = useRef<{ x0: number; moved: boolean; hover: number } | null>(null)
  const [stretch, setStretch] = useState(0)
  const prev = useRef(active)

  // Squash-and-stretch the lens whenever the selection moves (a gel-like hop).
  useEffect(() => {
    if (prev.current !== active) {
      setStretch((n) => n + 1)
      prev.current = active
    }
  }, [active])

  const geometry = () => {
    const r = bar.current!.getBoundingClientRect()
    const slot = (r.width - PAD * 2) / tabs.length
    return { r, slot }
  }
  const indexAt = (clientX: number) => {
    const { r, slot } = geometry()
    return Math.min(tabs.length - 1, Math.max(0, Math.floor((clientX - r.left - PAD) / slot)))
  }

  const select = (i: number) => {
    if (tabs[i].path === path) return
    haptic.tap()
    go(tabs[i].path, { replace: true })
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return
    gesture.current = { x0: e.clientX, moved: false, hover: indexAt(e.clientX) }
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const g = gesture.current
    if (!g) return
    if (!g.moved && Math.abs(e.clientX - g.x0) < 6) return
    if (!g.moved) {
      g.moved = true
      bar.current?.setPointerCapture(e.pointerId)
    }
    const { r, slot } = geometry()
    const x = Math.min(r.width - PAD - slot / 2, Math.max(PAD + slot / 2, e.clientX - r.left))
    const hover = indexAt(e.clientX)
    if (hover !== g.hover) haptic.select()
    g.hover = hover
    setDrag({ x: x - PAD - slot / 2, hover })
  }
  const end = (e: React.PointerEvent, cancelled = false) => {
    const g = gesture.current
    gesture.current = null
    setDrag(null)
    if (!g || cancelled) return
    select(g.moved ? g.hover : indexAt(e.clientX))
  }

  const lensIndex = drag ? drag.hover : active
  const lensStyle: React.CSSProperties = drag
    ? { width: `calc((100% - ${PAD * 2}px) / ${tabs.length})`, transform: `translateX(${drag.x}px)`, transition: 'none' }
    : { width: `calc((100% - ${PAD * 2}px) / ${tabs.length})`, transform: `translateX(${active * 100}%)` }

  return (
    <nav className="tabbar" aria-label={t('Main')}>
      <div
        className={`tabbar-inner${drag ? ' dragging' : ''}`}
        ref={bar}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => end(e)}
        onPointerCancel={(e) => end(e, true)}
      >
        <span className="tab-lens" style={lensStyle} aria-hidden="true">
          <span className="tab-lens-blob" key={stretch} />
        </span>
        {tabs.map((t, i) => {
          const on = t.path === path
          const lit = i === lensIndex
          return (
            <button
              key={t.path}
              className={`tab${lit ? ' lit' : ''}`}
              aria-current={on ? 'page' : undefined}
              // Pointer taps are handled by the bar (so a slide can end anywhere);
              // keyboard and screen-reader activation arrive as a click with detail 0.
              onClick={(e) => {
                if (e.detail === 0) select(i)
              }}
            >
              <span className="tab-icon">
                <Icon name={on ? t.iconOn : t.icon} size={24} stroke={1.8} />
                {t.badge && (
                  <span className="tab-badge" aria-hidden="true">
                    {t.badge}
                  </span>
                )}
              </span>
              <span className="tab-label">{t.label}</span>
              {t.badge && <span className="sr-only">, needs attention</span>}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
