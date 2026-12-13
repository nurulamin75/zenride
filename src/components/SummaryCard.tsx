import type { Reminder, VehicleStats } from '../lib/calc'
import { compact, econUnit, fmtMonth, num } from '../lib/format'
import { t } from '../lib/i18n'
import { go } from '../lib/router'
import type { Settings } from '../types'
import { Icon } from './Icon'

interface Props {
  monthKey: string
  spent: number
  ridden: number
  stats: VehicleStats
  oil: Reminder
  s: Settings
}

/** This month at a glance: mileage, spend and the next oil change. */
export function SummaryCard({ monthKey, spent, ridden, stats, oil, s }: Props) {
  const month = fmtMonth(monthKey)
  const du = s.distanceUnit

  return (
    <section className="summary" aria-labelledby="summary-title">
      <div className="summary-head">
        <div className="grow">
          <h2 id="summary-title">
            {month.long} {month.year}
          </h2>
          <p className="sub num">
            {t('Odometer')} {num(stats.odometer)} {du}
          </p>
        </div>
        {ridden > 0 && (
          <span className="summary-pill">
            <Icon name="route" size={18} /> {t('Ridden {n} {u}', { n: num(ridden), u: du })}
          </span>
        )}
      </div>

      <div className="summary-cols">
        <div className="summary-col">
          <span className="k">{stats.estimated ? t('Average ≈') : t('Average')}</span>
          <span className={`v ${stats.avgEconomy == null ? 'dim' : 'good'}`}>{stats.avgEconomy == null ? '—' : num(stats.avgEconomy, 1)}</span>
          <span className="u">{econUnit(s)}</span>
        </div>
        <div className="summary-col">
          <span className="k">{t('Spent')}</span>
          <span className="v">
            {s.currency}
            {compact(spent)}
          </span>
          <span className="u">{t('This month')}</span>
        </div>
        <OilColumn r={oil} du={du} />
      </div>
    </section>
  )
}

function OilColumn({ r, du }: { r: Reminder; du: string }) {
  const open = () => go(`/service/new?kind=${r.kind}`)
  if (r.state === 'unknown') {
    return (
      <button className="summary-col" onClick={open}>
        <span className="k">{t('Oil change')}</span>
        <span className="v dim">—</span>
        <span className="u">{t('Not set')}</span>
      </button>
    )
  }

  const interval = r.dueDistance != null && r.last ? r.dueDistance - r.last.odometer : null
  const byDistance = r.remainingDistance != null
  const left = byDistance ? (r.remainingDistance ?? 0) : (r.remainingDays ?? 0)
  const value = byDistance ? `${compact(Math.abs(left))} ${du}` : t('{n} days', { n: Math.abs(left) })

  return (
    <button className={`summary-col ${r.state}`} onClick={open}>
      <span className="k">{left < 0 ? t('Oil overdue') : t('Oil change in')}</span>
      <span className="v">{value}</span>
      <span className="bar" aria-hidden="true">
        <i style={{ width: `${Math.min(100, Math.round(r.progress * 100))}%` }} />
      </span>
      <span className="u">{byDistance && interval ? t('of {n} {u}', { n: num(interval), u: du }) : t('{n}% used', { n: Math.round(r.progress * 100) })}</span>
    </button>
  )
}
