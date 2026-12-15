import { useState, type ReactNode } from 'react'
import type { Reminder, VehicleStats } from '../lib/calc'
import { econUnit, fmtMonth, money, num } from '../lib/format'
import { t } from '../lib/i18n'
import { updateSettings, useStore } from '../lib/store'
import type { HomeFocus, HomeStyle, Settings } from '../types'
import { Icon } from './Icon'
import { Sheet } from './ui'

interface Props {
  monthKey: string
  fuel: number
  service: number
  expense: number
  ridden: number
  stats: VehicleStats
  oil: Reminder
  s: Settings
}

interface Figure {
  k: string
  v: string
}

interface Face {
  label: string
  value: string
  unit: string
  pill: string
  figures: Figure[]
  /** 0–1 when this view has a progress to draw. */
  meter: number | null
}

const FOCI: { id: HomeFocus; label: string }[] = [
  { id: 'odometer', label: 'Odometer' },
  { id: 'mileage', label: 'Mileage' },
  { id: 'month', label: 'This month' },
  { id: 'oil', label: 'Engine oil' },
]

const STYLES: { id: HomeStyle; label: string; swatch: string }[] = [
  { id: 'plate', label: 'Balance', swatch: 'linear-gradient(180deg, var(--lilac-bar), var(--sky-bar))' },
  { id: 'lilac', label: 'Lilac', swatch: 'var(--lilac)' },
  { id: 'sky', label: 'Sky', swatch: 'var(--sky)' },
  { id: 'rose', label: 'Rose', swatch: 'var(--rose)' },
  { id: 'sun', label: 'Sun', swatch: 'var(--sun)' },
  { id: 'arc', label: 'Arc', swatch: 'var(--rose-bar)' },
  { id: 'poster', label: 'Big type', swatch: 'var(--soft)' },
  { id: 'overview', label: 'Overview', swatch: 'var(--soft-2)' },
  { id: 'rows', label: 'Rows', swatch: 'var(--dot)' },
  { id: 'ink', label: 'Ink', swatch: 'var(--solid)' },
]

/** The home card. The round button swaps what it shows and which of the ten styles it uses. */
export function SummaryCard({ monthKey, fuel, service, expense, ridden, stats, oil, s }: Props) {
  const focus = useStore((d) => d.settings.homeFocus) || 'odometer'
  const style = useStore((d) => d.settings.homeStyle) || 'plate'
  const [open, setOpen] = useState(false)
  const face = buildFace(focus, { monthKey, fuel, service, expense, ridden, stats, oil, s })
  const tune = <Tune onClick={() => setOpen(true)} />

  return (
    <>
      {style === 'plate' && <Plate face={face} tune={tune} />}
      {style === 'lilac' && <Pastel face={face} tune={tune} tone="lilac" />}
      {style === 'sky' && <Pastel face={face} tune={tune} tone="sky" />}
      {style === 'rose' && <Pastel face={face} tune={tune} tone="rose" />}
      {style === 'sun' && <Pastel face={face} tune={tune} tone="sun" />}
      {style === 'arc' && <ArcCard face={face} tune={tune} />}
      {style === 'poster' && <Poster face={face} tune={tune} />}
      {style === 'overview' && <Overview face={face} tune={tune} />}
      {style === 'rows' && <Rows face={face} tune={tune} />}
      {style === 'ink' && <Ink face={face} tune={tune} />}
      <Sheet open={open} onClose={() => setOpen(false)} label={t('Customize card')}>
        <h2 className="sheet-title">{t('Customize card')}</h2>
        <div className="form-group-label">{t('Show')}</div>
        <div className="pick-grid">
          {FOCI.map((item) => (
            <button key={item.id} aria-pressed={focus === item.id} onClick={() => updateSettings({ homeFocus: item.id })}>
              {t(item.label)}
            </button>
          ))}
        </div>
        <div className="form-group-label">{t('Style')}</div>
        <div className="pick-grid">
          {STYLES.map((item) => (
            <button key={item.id} aria-pressed={style === item.id} onClick={() => updateSettings({ homeStyle: item.id })}>
              <i className="swatch" style={{ background: item.swatch }} />
              {t(item.label)}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  )
}

function Tune({ onClick }: { onClick: () => void }) {
  return (
    <button className="tune" onClick={onClick} aria-label={t('Customize card')}>
      <Icon name="tune" size={18} />
    </button>
  )
}

function Plate({ face, tune }: { face: Face; tune: ReactNode }) {
  return (
    <section className="plate" aria-label={face.label}>
      <div className="plate-top">{tune}</div>
      <div className="plate-mid">
        <div className="k">{face.label}</div>
        <Number face={face} />
        <span className="plate-pill">{face.pill}</span>
      </div>
      <div className="plate-stack">
        <i aria-hidden="true" />
        <i aria-hidden="true" />
        <b>
          {face.figures.map((f) => (
            <span key={f.k}>
              <small>{f.k}</small>
              {f.v}
            </span>
          ))}
        </b>
      </div>
    </section>
  )
}

function Pastel({ face, tune, tone }: { face: Face; tune: ReactNode; tone: string }) {
  return (
    <section className={`pcard ${tone}`} aria-label={face.label}>
      <div className="pcard-head">
        {tune}
        <span className="title">{face.label}</span>
        <span className="tag light">{face.pill}</span>
      </div>
      <div className="big">
        <span className="n">{face.value}</span>
        {face.unit && <span className="of">{face.unit}</span>}
      </div>
      <Figures face={face} />
    </section>
  )
}

function ArcCard({ face, tune }: { face: Face; tune: ReactNode }) {
  return (
    <section className="arc-card" aria-label={face.label}>
      <div className="plate-top">{tune}</div>
      <Arc progress={face.meter ?? 1} muted={face.meter == null} />
      <div className="arc-copy">
        <div className="k">{face.label}</div>
        <div className="n">{face.value}</div>
        {face.unit && <div className="u">{face.unit}</div>}
        <div className="g">{face.pill}</div>
      </div>
      <Figures face={face} />
    </section>
  )
}

function Arc({ progress, muted }: { progress: number; muted: boolean }) {
  const count = 13
  const on = Math.round(Math.max(0, Math.min(1, progress)) * count)
  return (
    <div className={`arc${muted ? ' muted' : ''}`} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < on ? 'on' : ''} style={{ ['--r' as string]: `${-78 + (156 / (count - 1)) * i}deg` }} />
      ))}
    </div>
  )
}

function Poster({ face, tune }: { face: Face; tune: ReactNode }) {
  return (
    <section className="poster" aria-label={face.label}>
      <div className="poster-top">
        <div>
          {tune}
          <div className="k">{face.label}</div>
        </div>
        <div className="n">
          {face.value}
          {face.unit && <small>{face.unit}</small>}
        </div>
      </div>
      {face.figures.map((f) => (
        <div className="poster-row" key={f.k}>
          <span>{f.k}</span>
          <span className="n">{f.v}</span>
        </div>
      ))}
      <div className="poster-oil">
        <span>{face.pill}</span>
        {face.meter != null && (
          <span className="bar">
            <i style={{ width: `${Math.round(face.meter * 100)}%` }} />
          </span>
        )}
      </div>
    </section>
  )
}

function Overview({ face, tune }: { face: Face; tune: ReactNode }) {
  return (
    <section className="ov-card" aria-label={face.label}>
      <div className="plate-top">{tune}</div>
      <div className="k">{face.label}</div>
      <div className="ov-amount">
        {face.value}
        {face.unit && <small>{face.unit}</small>}
      </div>
      <div className="ov-aside">
        <span>{face.pill}</span>
      </div>
      {face.meter != null && (
        <span className="ov-bar" style={{ marginTop: 14 }}>
          <i style={{ width: `${Math.round(face.meter * 100)}%` }} />
        </span>
      )}
      <Figures face={face} />
    </section>
  )
}

function Rows({ face, tune }: { face: Face; tune: ReactNode }) {
  return (
    <section className="pcard plain" aria-label={face.label}>
      <div className="pcard-head">
        <span className="title">{face.label}</span>
        {tune}
      </div>
      <div className="kv">
        <span>{face.pill}</span>
        <span className="num">
          {face.value}
          {face.unit ? ` ${face.unit}` : ''}
        </span>
      </div>
      {face.figures.map((f) => (
        <div className="kv" key={f.k}>
          <span>{f.k}</span>
          <span className="num">{f.v}</span>
        </div>
      ))}
    </section>
  )
}

function Ink({ face, tune }: { face: Face; tune: ReactNode }) {
  return (
    <section className="ink-card" aria-label={face.label}>
      <div className="plate-top">{tune}</div>
      <div className="plate-mid">
        <div className="k">{face.label}</div>
        <Number face={face} />
        <span className="plate-pill">{face.pill}</span>
      </div>
      <Figures face={face} />
    </section>
  )
}

function Number({ face }: { face: Face }) {
  return (
    <div className="n">
      {face.value}
      {face.unit && <small>{face.unit}</small>}
    </div>
  )
}

function Figures({ face }: { face: Face }) {
  return (
    <div className="chips2 summary-chips">
      {face.figures.map((f) => (
        <div className="chip2" key={f.k}>
          <div className="k">{f.k}</div>
          <div className="v">{f.v}</div>
        </div>
      ))}
    </div>
  )
}

function buildFace(focus: HomeFocus, p: Props): Face {
  const { monthKey, fuel, service, expense, ridden, stats, oil, s } = p
  const month = fmtMonth(monthKey)
  const unit = s.distanceUnit
  const econ = econUnit(s, stats.fuelType)
  const spent = fuel + service + expense
  if (focus === 'mileage') {
    const best = stats.bestEconomy
    return {
      label: stats.estimated ? t('Avg. mileage ≈') : t('Avg. mileage'),
      value: stats.avgEconomy == null ? '—' : num(stats.avgEconomy, 1),
      unit: econ,
      pill: stats.lastEconomy == null ? t('Not enough fill-ups yet') : `${t('Last mileage')} ${num(stats.lastEconomy, 1)}`,
      figures: [
        { k: t('Odometer'), v: num(stats.odometer) },
        { k: t('Best {u}', { u: econ }), v: best == null ? '—' : num(best, 1) },
        { k: t('Per {u}', { u: unit }), v: stats.costPerDistance == null ? '—' : money(stats.costPerDistance, s, 2) },
      ],
      meter: stats.avgEconomy != null && best ? Math.min(1, stats.avgEconomy / best) : null,
    }
  }
  if (focus === 'month') {
    return {
      label: month.long,
      value: money(spent, s),
      unit: '',
      pill: `${num(ridden)} ${unit}`,
      figures: [
        { k: t('Fuel'), v: money(fuel, s) },
        { k: t('Service'), v: money(service, s) },
        { k: t('Other'), v: money(expense, s) },
      ],
      meter: null,
    }
  }
  if (focus === 'oil') {
    const left = oil.remainingDistance
    const known = oil.state !== 'unknown' && left != null
    const span = oil.dueDistance != null && oil.last ? oil.dueDistance - oil.last.odometer : null
    return {
      label: t('Engine oil'),
      value: known ? num(Math.abs(left)) : '—',
      unit: known ? (left >= 0 ? t('{u} left', { u: unit }) : t('{u} over', { u: unit })) : '',
      pill: known ? t('{n}% used', { n: Math.round(oil.progress * 100) }) : t('Not set'),
      figures: [
        { k: t('Last'), v: oil.last ? num(oil.last.odometer) : '—' },
        { k: t('Every'), v: span != null ? num(span) : '—' },
        { k: t('This month'), v: money(spent, s) },
      ],
      meter: known ? oil.progress : null,
    }
  }
  return {
    label: t('Odometer'),
    value: num(stats.odometer),
    unit,
    pill: `${num(ridden)} ${unit} · ${month.long}`,
    figures: [
      { k: stats.estimated ? t('Avg. mileage ≈') : t('Avg. mileage'), v: stats.avgEconomy == null ? '—' : num(stats.avgEconomy, 1) },
      { k: t('Last mileage'), v: stats.lastEconomy == null ? '—' : num(stats.lastEconomy, 1) },
      { k: t('This month'), v: money(spent, s) },
    ],
    meter: null,
  }
}
