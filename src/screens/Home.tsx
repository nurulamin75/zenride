import { useMemo } from 'react'
import { EntryRow, sortEntries, type Entry } from '../components/Entries'
import { CoverCard } from '../components/CoverCard'
import { Icon, serviceIcon } from '../components/Icon'
import { NavBar } from '../components/ui'
import { VehicleSwitcher, useActiveVehicle } from '../components/VehiclePicker'
import { fuelFor, monthlySpend, oilReminder, otherReminders, servicesFor, vehicleStats, type Reminder } from '../lib/calc'
import { econUnit, fmtDate, money, num, relDays, serviceLabel } from '../lib/format'
import { go } from '../lib/router'
import { useStore } from '../lib/store'
import type { Settings } from '../types'

const TONES = ['sky', 'rose', 'lilac'] as const

export function Home() {
  const data = useStore((d) => d)
  const v = useActiveVehicle()
  const s = data.settings

  const view = useMemo(() => {
    if (!v) return null
    const stats = vehicleStats(data, v)
    const month = monthlySpend(data, v.id, 1)[0]
    const econById = new Map(stats.segments.map((x) => [x.endId, x.economy]))
    const recent = sortEntries([
      ...fuelFor(data, v.id).map((e): Entry => ({ t: 'fuel', e })),
      ...servicesFor(data, v.id).map((e): Entry => ({ t: 'service', e })),
    ]).slice(0, 4)
    return { stats, month, econById, recent, oil: oilReminder(data, v), others: otherReminders(data, v) }
  }, [data, v])

  if (!v || !view) return null
  const { stats, month, recent, oil, others, econById } = view
  const unit = econUnit(s)
  const subtitle = [[v.make, v.model].filter(Boolean).join(' '), v.plate].filter(Boolean).join(' · ')
  const [first, ...rest] = v.name.split(' ')

  return (
    <div className="screen">
      <NavBar title={v.name} />

      <h1 className="headline">
        <VehicleSwitcher>
          <span>
            {rest.length ? (
              <>
                {first} <b>{rest.join(' ')}</b>
              </>
            ) : (
              <>
                My <b>{v.name}</b>
              </>
            )}
          </span>
        </VehicleSwitcher>
        {subtitle && <span className="sub">{subtitle}</span>}
      </h1>

      <CoverCard v={v} odometer={stats.odometer} unit={s.distanceUnit} />

      <div className="mini-stats" role="group" aria-label="Mileage and spending">
        <div className="mini lilac">
          <div className="k">Average{stats.estimated ? ' ≈' : ''}</div>
          <div className={`v${stats.avgEconomy == null ? ' dim' : ''}`}>{stats.avgEconomy == null ? '—' : num(stats.avgEconomy, 1)}</div>
          <div className="u">{unit}</div>
        </div>
        <div className="mini sky">
          <div className="k">Last fill</div>
          <div className={`v${stats.lastEconomy == null ? ' dim' : ''}`}>{stats.lastEconomy == null ? '—' : num(stats.lastEconomy, 1)}</div>
          <div className="u">{unit}</div>
        </div>
        <div className="mini rose">
          <div className="k">This month</div>
          <div className="v">{money(month.fuel + month.service, s)}</div>
          <div className="u">spent</div>
        </div>
      </div>
      {stats.avgEconomy == null && (
        <p className="field-help" style={{ marginTop: 8, padding: '0 6px' }}>
          {stats.fills === 0 ? 'Log a fill-up to start tracking mileage.' : 'Mileage appears after your next fill-up — any amount works.'}
        </p>
      )}

      <div className="actions">
        <button className="btn btn-primary" onClick={() => go('/fuel/new')}>
          <Icon name="fuel" size={19} /> Add fuel
        </button>
        <button className="btn btn-secondary" onClick={() => go('/service/new')}>
          <Icon name="wrench" size={19} /> Service
        </button>
      </div>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Maintenance</h2>
        </div>
        <ReminderCard r={oil} s={s} tone="sky" />
        {others.map((r, i) => (
          <ReminderCard key={r.kind} r={r} s={s} tone={TONES[(i + 1) % TONES.length]} />
        ))}
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Recent</h2>
          {recent.length > 0 && (
            <button className="link" onClick={() => go('/log')} aria-label="See all entries">
              See all
            </button>
          )}
        </div>
        {recent.length === 0 ? (
          <div className="empty">
            <div className="empty-title">Nothing logged yet</div>
            Start with your next fill-up.
          </div>
        ) : (
          <div className="entries">
            {recent.map((item) => (
              <EntryRow key={item.e.id} item={item} s={s} economy={item.t === 'fuel' ? econById.get(item.e.id) : undefined} />
            ))}
          </div>
        )}
      </section>
    </div>
  )
}

const BLOCKS = 8

function ReminderCard({ r, s, tone }: { r: Reminder; s: Settings; tone: (typeof TONES)[number] }) {
  const open = () => go(`/service/new?kind=${r.kind}`)

  if (r.state === 'unknown') {
    return (
      <button className="pcard plain" onClick={open}>
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name={serviceIcon(r.kind)} size={22} />
          </span>
          <span className="title">{serviceLabel(r.kind)}</span>
          <span className="tag light">Not set</span>
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>
          Log your last oil change and ZenRide will tell you when the next one is due.
        </p>
      </button>
    )
  }

  const pct = Math.round(r.progress * 100)
  const filled = Math.min(BLOCKS, Math.max(r.progress > 0 ? 1 : 0, Math.round(r.progress * BLOCKS)))
  const interval = r.dueDistance != null && r.last ? r.dueDistance - r.last.odometer : null
  const left = r.remainingDistance

  let when = ''
  if (r.remainingDays != null) when = r.remainingDays >= 0 ? `due ${relDays(r.remainingDays)}` : `${-r.remainingDays} days late`

  return (
    <button
      className={`pcard ${tone}`}
      onClick={open}
    >
      <div className="pcard-head">
        <span className="bubble" aria-hidden="true">
          <Icon name={serviceIcon(r.kind)} size={22} />
        </span>
        <span className="title">{serviceLabel(r.kind)}</span>
        <span className={`tag${r.state === 'due' ? ' due' : ''}`}>{r.state === 'due' ? 'Due now' : `${pct}% used`}</span>
      </div>
      <div className="big">
        {left != null ? (
          <>
            <span className="n">{num(Math.abs(left))}</span>
            <span className="of">
              {left >= 0 ? (interval ? `/ ${num(interval)} ${s.distanceUnit} left` : `${s.distanceUnit} left`) : `${s.distanceUnit} over`}
            </span>
          </>
        ) : (
          <>
            <span className="n">{Math.abs(r.remainingDays ?? 0)}</span>
            <span className="of">{(r.remainingDays ?? 0) >= 0 ? 'days left' : 'days late'}</span>
          </>
        )}
      </div>
      <div
        className={`blocks${r.state === 'due' ? ' due' : ''}`}
        style={{ ['--n' as string]: BLOCKS }}
        aria-hidden="true"
      >
        {Array.from({ length: BLOCKS }, (_, i) => (
          <i key={i} className={i < filled ? 'on' : ''} />
        ))}
      </div>
      <div className="meta">
        <span className="num">
          Last {r.last && fmtDate(r.last.date)} · {num(r.last?.odometer ?? 0)}
        </span>
        <span>{left != null ? when : ''}</span>
      </div>
    </button>
  )
}
