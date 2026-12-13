import type { VehicleStats } from '../lib/calc'
import { econUnit, fmtMonth, money, num } from '../lib/format'
import { t } from '../lib/i18n'
import type { Settings } from '../types'
import { Icon } from './Icon'

interface Props {
  monthKey: string
  spent: number
  ridden: number
  stats: VehicleStats
  s: Settings
}

/** Odometer as the big number, with this month's mileage and spend inside the card. */
export function SummaryCard({ monthKey, spent, ridden, stats, s }: Props) {
  const month = fmtMonth(monthKey)
  return (
    <section className="pcard lilac" aria-label={t('Odometer')}>
      <div className="pcard-head">
        <span className="bubble" aria-hidden="true">
          <Icon name="odo" size={22} />
        </span>
        <span className="title">
          {month.long} {month.year}
        </span>
        {ridden > 0 && (
          <span className="tag light">
            {num(ridden)} {s.distanceUnit}
          </span>
        )}
      </div>
      <div className="big">
        <span className="n">{num(stats.odometer)}</span>
        <span className="of">{s.distanceUnit}</span>
      </div>
      <div className="chips2 summary-chips">
        <div className="chip2">
          <div className="k">{stats.estimated ? t('Avg. mileage ≈') : t('Avg. mileage')}</div>
          <div className={`v${stats.avgEconomy == null ? ' dim' : ''}`}>{stats.avgEconomy == null ? '—' : num(stats.avgEconomy, 1)}</div>
          <small>{econUnit(s)}</small>
        </div>
        <div className="chip2">
          <div className="k">{t('Last mileage')}</div>
          <div className={`v${stats.lastEconomy == null ? ' dim' : ''}`}>{stats.lastEconomy == null ? '—' : num(stats.lastEconomy, 1)}</div>
          <small>{econUnit(s)}</small>
        </div>
        <div className="chip2">
          <div className="k">{t('This month')}</div>
          <div className="v">{money(spent, s)}</div>
          <small>{t('spent')}</small>
        </div>
      </div>
    </section>
  )
}
