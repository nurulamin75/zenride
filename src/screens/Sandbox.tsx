import { useEffect, useMemo, useState } from 'react'
import { EntryRow, entryCost, vehicleEntries, type Entry } from '../components/Entries'
import { Icon, vehicleIcon } from '../components/Icon'
import { SummaryCard } from '../components/SummaryCard'
import { NavBar } from '../components/ui'
import { VehicleSwitcher, useActiveVehicle } from '../components/VehiclePicker'
import { distanceIn, economyById, mileageDrop, monthlySpend, oilReminder, otherReminders, vehicleStats, type Reminder, type VehicleStats } from '../lib/calc'
import { econUnit, fmtDate, fmtMonth, money, num } from '../lib/format'
import { t } from '../lib/i18n'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { RideDocument, Settings, Vehicle } from '../types'
import { DocRow } from './Documents'
import { ReminderCard } from './Home'

const TONES = ['sky', 'rose', 'lilac'] as const

const DIRECTIONS = [
  { name: 'Odometer card', note: 'The card you have now, then maintenance, papers, recent.' },
  { name: 'Buttons first', note: 'Log something before any numbers. The card comes second.' },
  { name: 'All pills', note: 'No card. Every figure is a row, like the log totals.' },
  { name: 'Oil first', note: 'The next service is the page. Mileage sits in a small card under it.' },
  { name: 'This month', note: 'Kilometres ridden this month is the big number, not the odometer.' },
  { name: 'Log first', note: 'The latest entries open the page. Numbers are two rows under them.' },
  { name: 'Odometer, then rows', note: 'The big number stands alone. Mileage and spend are rows under it.' },
  { name: 'One line', note: 'Odometer, mileage and spend share the subtitle. Then the buttons and the log.' },
  { name: 'Coming up', note: 'Buttons, then whatever is due, then the month, then the log.' },
  { name: 'Three figures', note: 'No big number. The month is a card of average, last fill and spend.' },
  { name: 'Balance plate', note: 'One deep card for the odometer, a month pill, and fuel or service underneath.' },
  { name: 'Arc', note: 'Oil progress as an arc, the kilometres left in the middle, then the latest entries.' },
  { name: 'Big type', note: 'The odometer as a huge figure, with mileage and spend in ruled rows.' },
  { name: 'Overview', note: 'A title, the odometer, actions, how much of the oil interval is left, then recent.' },
]

/** Homepage layouts. Open /app/#/sandbox */
export function Sandbox() {
  const data = useStore((d) => d)
  const v = useActiveVehicle()
  const [n, setN] = useState(10)
  const s = data.settings

  const view = useMemo(() => {
    if (!v) return null
    const stats = vehicleStats(data, v)
    const month = monthlySpend(data, v.id, 1)[0]
    const econById = economyById(data, v)
    const recent = vehicleEntries(data, v.id).slice(0, 4)
    const docs = data.docs
      .filter((x) => !x.vehicleId || x.vehicleId === v.id)
      .sort((a, b) => (a.expiresOn ?? '9999').localeCompare(b.expiresOn ?? '9999'))
      .slice(0, 3)
    return {
      stats,
      month,
      ridden: distanceIn(data, v, month.key),
      spent: month.fuel + month.service + month.expense,
      econById,
      recent,
      docs,
      drop: mileageDrop(stats.segments),
      oil: oilReminder(data, v),
      others: otherReminders(data, v),
    }
  }, [data, v])

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [n])

  if (!v || !view) return null
  const m: Model = { v, s, vehicles: data.vehicles, ...view }

  return (
    <div className="screen">
      <NavBar title={v.name} />
      <div className="try-pick" role="tablist" aria-label="Homepage directions">
        {DIRECTIONS.map((d, i) => (
          <button key={d.name} role="tab" aria-selected={n === i} aria-pressed={n === i} onClick={() => setN(i)}>
            {i + 1}
          </button>
        ))}
      </div>
      <p className="try-note">
        <b>{n + 1}. {DIRECTIONS[n].name}.</b> {DIRECTIONS[n].note}
      </p>
      {n < 10 && <Title v={v} extra={n === 7 ? factLine(m) : undefined} />}
      {n === 0 && <CardFirst {...m} />}
      {n === 1 && <ButtonsFirst {...m} />}
      {n === 2 && <AllPills {...m} />}
      {n === 3 && <OilFirst {...m} />}
      {n === 4 && <MonthFirst {...m} />}
      {n === 5 && <LogFirst {...m} />}
      {n === 6 && <NumberThenRows {...m} />}
      {n === 7 && <OneLine {...m} />}
      {n === 8 && <ComingUp {...m} />}
      {n === 9 && <ThreeFigures {...m} />}
      {n === 10 && <BalancePlate {...m} />}
      {n === 11 && <ArcHome {...m} />}
      {n === 12 && <BigType {...m} />}
      {n === 13 && <Overview {...m} />}
    </div>
  )
}

interface Model {
  v: Vehicle
  s: Settings
  vehicles: Vehicle[]
  stats: VehicleStats
  month: { key: string; fuel: number; service: number; expense: number }
  ridden: number
  spent: number
  econById: Map<string, number>
  recent: Entry[]
  docs: RideDocument[]
  drop: number | null
  oil: Reminder
  others: Reminder[]
}

function CardFirst(m: Model) {
  return (
    <>
      <Hero m={m} />
      <Range m={m} />
      <Drop m={m} />
      <Actions />
      <Maintenance m={m} />
      <Docs m={m} />
      <Recent m={m} />
    </>
  )
}

function ButtonsFirst(m: Model) {
  return (
    <>
      <Actions />
      <Hero m={m} />
      <Drop m={m} />
      <Maintenance m={m} />
      <Recent m={m} />
      <Docs m={m} />
    </>
  )
}

function AllPills(m: Model) {
  const unit = econUnit(m.s, m.stats.fuelType)
  return (
    <>
      <div className="list-rows">
        <Row k={t('Odometer')} v={`${num(m.stats.odometer)} ${m.s.distanceUnit}`} />
        <Row k={fmtMonth(m.month.key).long} v={m.ridden > 0 ? `${num(m.ridden)} ${m.s.distanceUnit}` : '—'} />
        <Row k={m.stats.estimated ? t('Avg. mileage ≈') : t('Avg. mileage')} v={m.stats.avgEconomy == null ? '—' : `${num(m.stats.avgEconomy, 1)} ${unit}`} />
        <Row k={t('Last mileage')} v={m.stats.lastEconomy == null ? '—' : `${num(m.stats.lastEconomy, 1)} ${unit}`} />
        <Row k={t('This month')} v={money(m.spent, m.s)} />
        <button className="kv" onClick={() => go(`/service/new?kind=${m.oil.kind}`)}>
          <span>{t('Oil change')}</span>
          <span className="num">{oilText(m)}</span>
        </button>
      </div>
      <Actions />
      <Docs m={m} />
      <Recent m={m} />
    </>
  )
}

function OilFirst(m: Model) {
  return (
    <>
      <ReminderCard r={m.oil} s={m.s} tone="sky" />
      <Chips m={m} tone="rose" />
      <Actions />
      <Docs m={m} />
      <Recent m={m} />
    </>
  )
}

function MonthCard({ m }: { m: Model }) {
  const label = fmtMonth(m.month.key)
  return (
    <section className="pcard sky">
      <div className="pcard-head">
        <span className="bubble" aria-hidden="true">
          <Icon name="route" size={22} />
        </span>
        <span className="title">
          {label.long} {label.year}
        </span>
        <span className="tag light">{money(m.spent, m.s)}</span>
      </div>
      <div className="big">
        <span className="n">{num(m.ridden)}</span>
        <span className="of">{m.s.distanceUnit}</span>
      </div>
      <div className="meta">
        <span>
          {t('Odometer')} {num(m.stats.odometer)}
        </span>
        <span>{m.stats.avgEconomy == null ? '—' : `${num(m.stats.avgEconomy, 1)} ${econUnit(m.s, m.stats.fuelType)}`}</span>
      </div>
    </section>
  )
}

function MonthFirst(m: Model) {
  return (
    <>
      <MonthCard m={m} />
      <Range m={m} />
      <Actions />
      <Maintenance m={m} />
      <Recent m={m} />
      <Docs m={m} />
    </>
  )
}

function LogFirst(m: Model) {
  return (
    <>
      <Recent m={m} />
      <div className="list-rows" style={{ marginTop: 10 }}>
        <Row k={t('Odometer')} v={`${num(m.stats.odometer)} ${m.s.distanceUnit}`} />
        <Row k={t('This month')} v={money(m.spent, m.s)} />
      </div>
      <Actions />
      <Maintenance m={m} />
      <Docs m={m} />
    </>
  )
}

function NumberThenRows(m: Model) {
  const unit = econUnit(m.s, m.stats.fuelType)
  return (
    <>
      <section className="pcard lilac" aria-label={t('Odometer')}>
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name="odo" size={22} />
          </span>
          <span className="title">{fmtMonth(m.month.key).long}</span>
          {m.ridden > 0 && (
            <span className="tag light">
              {num(m.ridden)} {m.s.distanceUnit}
            </span>
          )}
        </div>
        <div className="big">
          <span className="n">{num(m.stats.odometer)}</span>
          <span className="of">{m.s.distanceUnit}</span>
        </div>
      </section>
      <div className="list-rows" style={{ marginTop: 8 }}>
        <Row k={m.stats.estimated ? t('Avg. mileage ≈') : t('Avg. mileage')} v={m.stats.avgEconomy == null ? '—' : `${num(m.stats.avgEconomy, 1)} ${unit}`} />
        <Row k={t('Last mileage')} v={m.stats.lastEconomy == null ? '—' : `${num(m.stats.lastEconomy, 1)} ${unit}`} />
        <Row k={t('Spent')} v={money(m.spent, m.s)} />
      </div>
      <Actions />
      <Maintenance m={m} />
      <Docs m={m} />
      <Recent m={m} />
    </>
  )
}

function OneLine(m: Model) {
  return (
    <>
      <Actions />
      <Recent m={m} />
      <Maintenance m={m} />
      <Docs m={m} />
    </>
  )
}

function ComingUp(m: Model) {
  const next = m.docs[0]
  return (
    <>
      <Actions />
      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t('Maintenance')}</h2>
        </div>
        <ReminderCard r={m.oil} s={m.s} tone="sky" />
        {next && (
          <div className="choice-list" style={{ marginTop: 10 }}>
            <DocRow doc={next} vehicles={m.vehicles} />
          </div>
        )}
      </section>
      <MonthCard m={m} />
      <Recent m={m} />
    </>
  )
}

function ThreeFigures(m: Model) {
  return (
    <>
      <Chips m={m} tone="lilac" title={fmtMonth(m.month.key).long} tag={`${num(m.stats.odometer)} ${m.s.distanceUnit}`} />
      <Range m={m} />
      <Actions />
      <Maintenance m={m} />
      <Recent m={m} />
      <Docs m={m} />
    </>
  )
}

function BalancePlate(m: Model) {
  const month = fmtMonth(m.month.key)
  const avg = m.stats.avgEconomy == null ? '—' : num(m.stats.avgEconomy, 1)
  const last = m.stats.lastEconomy == null ? '—' : num(m.stats.lastEconomy, 1)
  return (
    <>
      <section className="plate" aria-label={t('Odometer')}>
        <div className="plate-top">
          <button className="plate-round" onClick={() => go(`/vehicle/${m.v.id}`)} aria-label={m.v.name}>
            <Icon name={vehicleIcon(m.v.type)} size={20} />
          </button>
          <button className="plate-round" onClick={() => go('/fuel/new')} aria-label={t('Add fuel')}>
            <Icon name="plus" size={20} />
          </button>
        </div>
        <div className="plate-mid">
          <div className="k">{t('Odometer')}</div>
          <div className="n">
            {num(m.stats.odometer)}
            <small>{m.s.distanceUnit}</small>
          </div>
          <span className="plate-pill">
            {num(m.ridden)} {m.s.distanceUnit} · {month.long}
          </span>
        </div>
        <div className="plate-stack" aria-hidden="true">
          <i />
          <i />
          <b>
            <span>
              <small>{t('Avg. mileage')}</small>
              {avg}
            </span>
            <span>
              <small>{t('Last mileage')}</small>
              {last}
            </span>
            <span>
              <small>{t('This month')}</small>
              {money(m.spent, m.s)}
            </span>
          </b>
        </div>
      </section>
      <div className="plate-actions">
        <button onClick={() => go('/fuel/new')}>
          <Icon name="fuel" size={18} /> {t('Add fuel')}
        </button>
        <button className="round" onClick={() => go('/insights')} aria-label={t('Insights')}>
          <Icon name="route" size={18} />
        </button>
        <button onClick={() => go('/service/new')}>
          <Icon name="wrench" size={18} /> {t('Service')}
        </button>
      </div>
      <Recent m={m} />
    </>
  )
}

function ArcHome(m: Model) {
  const month = fmtMonth(m.month.key)
  const left = m.oil.remainingDistance
  const known = m.oil.state !== 'unknown' && left != null
  const unit = m.s.distanceUnit
  return (
    <>
      <section className="arc-card">
        <Arc progress={known ? m.oil.progress : 0} />
        <div className="arc-copy">
          <div className="k">{month.long}</div>
          <div className="n">{known ? num(Math.abs(left)) : num(m.stats.odometer)}</div>
          <div className="u">{known ? (left >= 0 ? t('{u} left', { u: unit }) : t('{u} over', { u: unit })) : unit}</div>
          <div className="g">{known ? t('{n}% used', { n: Math.round(m.oil.progress * 100) }) : t('Not set')}</div>
        </div>
        <button className="arc-add" onClick={() => go('/fuel/new')} aria-label={t('Add fuel')}>
          <Icon name="plus" size={22} />
        </button>
      </section>
      {m.recent.length === 0 ? (
        <div className="empty" style={{ marginTop: 16 }}>
          <div className="empty-title">{t('Nothing logged yet')}</div>
          {t('Start with your next fill-up.')}
        </div>
      ) : (
        <div className="meals">
          {m.recent.slice(0, 2).map((item) => (
            <Meal key={item.e.id} item={item} m={m} />
          ))}
          {m.recent.length > 2 && (
            <button className="link" style={{ alignSelf: 'center' }} onClick={() => go('/log')}>
              {t('See all')}
            </button>
          )}
        </div>
      )}
    </>
  )
}

function Arc({ progress }: { progress: number }) {
  const count = 13
  const on = Math.round(Math.max(0, Math.min(1, progress)) * count)
  return (
    <div className="arc" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <i key={i} className={i < on ? 'on' : ''} style={{ ['--r' as string]: `${-78 + (156 / (count - 1)) * i}deg` }} />
      ))}
    </div>
  )
}

function Meal({ item, m }: { item: Entry; m: Model }) {
  const meta =
    item.t === 'fuel'
      ? { to: `/fuel/${item.e.id}`, icon: 'fuel' as const, title: item.e.station || t('Fuel') }
      : item.t === 'service'
        ? { to: `/service/${item.e.id}`, icon: 'wrench' as const, title: t('Service') }
        : item.t === 'expense'
          ? { to: `/expense/${item.e.id}`, icon: 'receipt' as const, title: t('Expense') }
          : { to: `/trip/${item.e.id}`, icon: 'route' as const, title: t('Trip') }
  const economy = item.t === 'fuel' ? m.econById.get(item.e.id) : undefined
  return (
    <button className="meal" onClick={() => go(meta.to)}>
      <span className="bubble">
        <Icon name={meta.icon} size={20} />
      </span>
      <span className="grow">
        <b>{meta.title}</b>
        <small>{fmtDate(item.e.date)}</small>
      </span>
      <span className="meal-n">
        {item.t === 'trip' ? `${num(item.e.endOdometer - item.e.startOdometer)} ${m.s.distanceUnit}` : money(entryCost(item), m.s)}
        {economy != null && (
          <small>
            {num(economy, 1)} {econUnit(m.s, m.stats.fuelType)}
          </small>
        )}
      </span>
    </button>
  )
}

function BigType(m: Model) {
  const month = fmtMonth(m.month.key)
  const unit = econUnit(m.s, m.stats.fuelType)
  const rows = [
    { k: t('Avg. mileage'), v: m.stats.avgEconomy == null ? '—' : num(m.stats.avgEconomy, 1), u: unit },
    { k: t('Last mileage'), v: m.stats.lastEconomy == null ? '—' : num(m.stats.lastEconomy, 1), u: unit },
    { k: t('This month'), v: money(m.spent, m.s), u: '' },
  ]
  return (
    <>
      <section className="poster">
        <div className="poster-top">
          <div>
            <div className="k">{month.long}</div>
            <div className="y">{month.year}</div>
          </div>
          <div className="n">
            {num(m.stats.odometer)}
            <small>{m.s.distanceUnit}</small>
          </div>
        </div>
        {rows.map((row) => (
          <div className="poster-row" key={row.k}>
            <span>{row.k}</span>
            <span className="n">
              {row.v}
              {row.u && <small>{row.u}</small>}
            </span>
          </div>
        ))}
        <div className="poster-oil">
          <span>{oilText(m)}</span>
          <span className="bar">
            <i style={{ width: `${Math.round(m.oil.progress * 100)}%` }} />
          </span>
        </div>
      </section>
      <Actions />
      <Recent m={m} />
    </>
  )
}

function Overview(m: Model) {
  const month = fmtMonth(m.month.key)
  const sub = [m.v.plate, m.v.make].filter(Boolean).join(' · ')
  const known = m.oil.state !== 'unknown'
  const pct = Math.round(m.oil.progress * 100)
  return (
    <>
      <div className="ov-head">
        <div className="k">{t('Ride')}</div>
        <h1>{month.long}</h1>
      </div>
      <button className="ov-account" onClick={() => go(`/vehicle/${m.v.id}`)}>
        <span className="ov-mark">
          <Icon name={vehicleIcon(m.v.type)} size={18} />
        </span>
        <span className="grow">
          <b>{m.v.name}</b>
          {sub && <small>{sub}</small>}
        </span>
        <span className="ov-caret" aria-hidden="true">›</span>
      </button>
      <section className="ov-card">
        <div className="k">{t('Odometer')}</div>
        <div className="ov-amount">
          {num(m.stats.odometer)}
          <small>{m.s.distanceUnit}</small>
        </div>
        <div className="ov-aside">
          <span>
            {num(m.ridden)} {m.s.distanceUnit}
          </span>
          <span className="up">
            {m.stats.avgEconomy == null ? '—' : num(m.stats.avgEconomy, 1)} {econUnit(m.s, m.stats.fuelType)}
          </span>
        </div>
        <div className="ov-actions">
          <button onClick={() => go(`/vehicle/${m.v.id}`)}>{t('Details')}</button>
          <button onClick={() => go('/insights')} aria-label={t('Insights')}>
            <Icon name="route" size={18} />
          </button>
          <button className="go" onClick={() => go('/fuel/new')}>
            <Icon name="plus" size={16} /> {t('Add fuel')}
          </button>
        </div>
      </section>
      <section className="ov-card ov-progress">
        <div className="ov-prog">
          <span>{known ? t('{n}% used', { n: pct }) : t('Not set')}</span>
          <span>{oilText(m)}</span>
        </div>
        <span className="ov-bar">
          <i style={{ width: known ? `${pct}%` : '0%' }} />
        </span>
      </section>
      <Recent m={m} />
    </>
  )
}

function Hero({ m }: { m: Model }) {
  return (
    <SummaryCard
      monthKey={m.month.key}
      fuel={m.month.fuel}
      service={m.month.service}
      expense={m.month.expense}
      ridden={m.ridden}
      stats={m.stats}
      oil={m.oil}
      s={m.s}
    />
  )
}

function Chips({ m, tone, title, tag }: { m: Model; tone: string; title?: string; tag?: string }) {
  return (
    <section className={`pcard ${tone}`}>
      {(title || tag) && (
        <div className="pcard-head" style={{ marginBottom: 14 }}>
          <span className="title">{title}</span>
          {tag && <span className="tag light">{tag}</span>}
        </div>
      )}
      <div className="chips2 summary-chips" style={{ marginTop: 0 }}>
        <div className="chip2">
          <div className="k">{m.stats.estimated ? t('Avg. mileage ≈') : t('Avg. mileage')}</div>
          <div className={`v${m.stats.avgEconomy == null ? ' dim' : ''}`}>{m.stats.avgEconomy == null ? '—' : num(m.stats.avgEconomy, 1)}</div>
          <small>{econUnit(m.s, m.stats.fuelType)}</small>
        </div>
        <div className="chip2">
          <div className="k">{t('Last mileage')}</div>
          <div className={`v${m.stats.lastEconomy == null ? ' dim' : ''}`}>{m.stats.lastEconomy == null ? '—' : num(m.stats.lastEconomy, 1)}</div>
          <small>{econUnit(m.s, m.stats.fuelType)}</small>
        </div>
        <div className="chip2">
          <div className="k">{t('This month')}</div>
          <div className="v">{money(m.spent, m.s)}</div>
          <small>{t('spent')}</small>
        </div>
      </div>
    </section>
  )
}

function Title({ v, extra }: { v: Vehicle; extra?: string }) {
  const subtitle = [[v.make, v.model].filter(Boolean).join(' '), v.plate].filter(Boolean).join(' · ')
  const [first, ...rest] = v.name.split(' ')
  return (
    <h1 className="headline">
      <VehicleSwitcher>
        <span>
          {rest.length ? (
            <>
              {first} <b>{rest.join(' ')}</b>
            </>
          ) : (
            <>
              {t('My')} <b>{v.name}</b>
            </>
          )}
        </span>
      </VehicleSwitcher>
      {(extra ?? subtitle) && <span className="sub">{extra ?? subtitle}</span>}
    </h1>
  )
}

function factLine(m: Model) {
  const avg = m.stats.avgEconomy == null ? '—' : `${num(m.stats.avgEconomy, 1)} ${econUnit(m.s, m.stats.fuelType)}`
  return `${num(m.stats.odometer)} ${m.s.distanceUnit} · ${avg} · ${money(m.spent, m.s)}`
}

function Actions() {
  return (
    <div className="actions">
      <button className="btn btn-primary" onClick={() => go('/fuel/new')}>
        <Icon name="fuel" size={19} /> {t('Add fuel')}
      </button>
      <button className="btn btn-secondary" onClick={() => go('/service/new')}>
        <Icon name="wrench" size={19} /> {t('Service')}
      </button>
    </div>
  )
}

function Range({ m }: { m: Model }) {
  if (m.stats.avgEconomy == null || m.stats.range == null) return null
  return (
    <p className="field-help" style={{ marginTop: 8, padding: '0 6px' }}>
      {t('A full tank takes you about {n} {u}.', { n: num(m.stats.range, 0), u: m.s.distanceUnit })}
    </p>
  )
}

function Drop({ m }: { m: Model }) {
  if (m.drop == null) return null
  return (
    <div className="alert-card" role="status">
      <span className="bubble" aria-hidden="true">
        <Icon name="trendDown" size={22} />
      </span>
      <span>
        <b>{t('Mileage dropped {n}%', { n: Math.round(m.drop * 100) })}</b>
        <br />
        {t('Check tyre pressure, chain tension and the air filter.')}
      </span>
    </div>
  )
}

function Maintenance({ m }: { m: Model }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">{t('Maintenance')}</h2>
      </div>
      <ReminderCard r={m.oil} s={m.s} tone="sky" />
      {m.others.map((r, i) => (
        <ReminderCard key={r.kind} r={r} s={m.s} tone={TONES[(i + 1) % TONES.length]} />
      ))}
    </section>
  )
}

function Docs({ m }: { m: Model }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">{t('Documents')}</h2>
        <button className="link" onClick={() => go('/documents')}>
          {m.docs.length ? t('See all') : t('Open')}
        </button>
      </div>
      {m.docs.length === 0 ? (
        <button className="empty" style={{ width: '100%' }} onClick={() => go('/documents')}>
          <div className="empty-title">{t('Keep your papers here')}</div>
          {t('Licence, registration, insurance, with a reminder before they expire.')}
        </button>
      ) : (
        <div className="choice-list" style={{ marginTop: 0 }}>
          {m.docs.map((doc) => (
            <DocRow key={doc.id} doc={doc} vehicles={m.vehicles} />
          ))}
        </div>
      )}
    </section>
  )
}

function Recent({ m }: { m: Model }) {
  return (
    <section className="section">
      <div className="section-head">
        <h2 className="section-title">{t('Recent')}</h2>
        {m.recent.length > 0 && (
          <button className="link" onClick={() => go('/log')}>
            {t('See all')}
          </button>
        )}
      </div>
      {m.recent.length === 0 ? (
        <div className="empty">
          <div className="empty-title">{t('Nothing logged yet')}</div>
          {t('Start with your next fill-up.')}
        </div>
      ) : (
        <div className="entries">
          {m.recent.map((item) => (
            <EntryRow key={item.e.id} item={item} s={m.s} economy={item.t === 'fuel' ? m.econById.get(item.e.id) : undefined} />
          ))}
        </div>
      )}
    </section>
  )
}

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="kv">
      <span>{k}</span>
      <span className="num">{v}</span>
    </div>
  )
}

function oilText(m: Model) {
  const left = m.oil.remainingDistance
  if (m.oil.state === 'unknown') return t('Not set')
  if (left == null) return `${Math.abs(m.oil.remainingDays ?? 0)} ${t('days left')}`
  return `${num(Math.abs(left))} ${left >= 0 ? t('{u} left', { u: m.s.distanceUnit }) : t('{u} over', { u: m.s.distanceUnit })}`
}
