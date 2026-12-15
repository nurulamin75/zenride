import type { AppData, ExpenseLog, FuelLog, ServiceLog, Settings, Trip } from '../types'
import { clock, econUnit, expenseLabel, fmtDate, fuelLabel, fuelOf, fuelsOf, money, num, purposeLabel, serviceLabel, volUnit } from '../lib/format'
import { t } from '../lib/i18n'
import { go } from '../lib/router'
import { getState } from '../lib/store'
import { Icon, expenseIcon, serviceIcon, type IconName } from './Icon'

export type Entry =
  | { t: 'fuel'; e: FuelLog }
  | { t: 'service'; e: ServiceLog }
  | { t: 'expense'; e: ExpenseLog }
  | { t: 'trip'; e: Trip }

const odometerOf = (x: Entry) => (x.t === 'trip' ? x.e.endOdometer : (x.e.odometer ?? 0))

export const sortEntries = (list: Entry[]) =>
  list.sort((a, b) => b.e.date.localeCompare(a.e.date) || odometerOf(b) - odometerOf(a) || b.e.createdAt - a.e.createdAt)

/** Every logged entry for a vehicle, newest first. */
export const vehicleEntries = (d: AppData, vehicleId: string) => {
  const mine = <T extends { vehicleId: string }>(xs: T[]) => xs.filter((x) => x.vehicleId === vehicleId)
  return sortEntries([
    ...mine(d.fuel).map((e): Entry => ({ t: 'fuel', e })),
    ...mine(d.services).map((e): Entry => ({ t: 'service', e })),
    ...mine(d.expenses).map((e): Entry => ({ t: 'expense', e })),
    ...mine(d.trips).map((e): Entry => ({ t: 'trip', e })),
  ])
}

/** What an entry cost; trips cost nothing on their own. */
export const entryCost = (x: Entry) => (x.t === 'fuel' ? x.e.total : x.t === 'service' ? x.e.cost : x.t === 'expense' ? x.e.amount : 0)

export function EntryRow({ item, s, economy }: { item: Entry; s: Settings; economy?: number }) {
  const unit = s.distanceUnit
  if (item.t === 'fuel') {
    const f = item.e
    const v = getState().vehicles.find((x) => x.id === f.vehicleId)
    const fuel = fuelOf(f, v)
    const vu = volUnit(s, fuel)
    // Name the fuel only where it can differ between fill-ups.
    const fuelName = fuelsOf(v).length > 1 ? ` · ${fuelLabel(fuel)}` : ''
    return (
      <Row
        to={`/fuel/${f.id}`}
        icon="fuel"
        kind={t('Fuel')}
        title={money(f.total, s)}
        sub={`${num(f.volume, 2)} ${vu === 'L' ? t('Litre') : vu}${fuelName}${f.full ? '' : ` · ${t('partial')}`}`}
        date={f.date}
        end={economy != null ? `${num(economy, 1)} ${econUnit(s, fuel)}` : `${num(f.odometer)} ${unit}`}
        photo={Boolean(f.photo)}
      />
    )
  }
  if (item.t === 'service') {
    const v = item.e
    return (
      <Row
        to={`/service/${v.id}`}
        icon={serviceIcon(v.kind)}
        title={v.title?.trim() || serviceLabel(v.kind)}
        sub={v.cost ? money(v.cost, s) : t('No cost')}
        date={v.date}
        end={`${num(v.odometer)} ${unit}`}
        photo={Boolean(v.photo)}
      />
    )
  }
  if (item.t === 'expense') {
    const x = item.e
    return (
      <Row
        to={`/expense/${x.id}`}
        icon={expenseIcon(x.kind)}
        title={x.title?.trim() || expenseLabel(x.kind)}
        sub={money(x.amount, s)}
        date={x.date}
        end={x.odometer ? `${num(x.odometer)} ${unit}` : expenseLabel(x.kind)}
        photo={Boolean(x.photo)}
      />
    )
  }
  const tr = item.e
  const gps = Boolean(tr.route)
  const time = tr.startedAt && tr.endedAt ? clock((tr.endedAt - tr.startedAt) / 1000) : ''
  return (
    <Row
      to={`/trip/${tr.id}`}
      icon={gps ? 'map' : 'route'}
      kind={gps ? t('GPS trip') : t('Trip')}
      title={`${num(tr.endOdometer - tr.startOdometer, 1)} ${unit}`}
      sub={[tr.note?.trim() || (gps ? 'GPS' : purposeLabel(tr.purpose)), time].filter(Boolean).join(' · ')}
      date={tr.date}
      end={purposeLabel(tr.purpose)}
    />
  )
}

function Row({ to, icon, kind, title, sub, date, end, photo }: { to: string; icon: IconName; kind?: string; title: string; sub: string; date: string; end: string; photo?: boolean }) {
  return (
    <button className="entry" onClick={() => go(to)}>
      <span className="entry-icon" aria-hidden="true">
        <Icon name={icon} size={20} />
      </span>
      <span className="entry-main">
        <span className="t num">
          {kind && <span className="sr-only">{kind}, </span>}
          {title}
          {photo && (
            <span className="entry-photo" title={t('Has a receipt photo')}>
              <Icon name="photo" size={14} />
            </span>
          )}
        </span>
        <span className="s num">{sub}</span>
      </span>
      <span className="entry-end">
        <span className="t">{fmtDate(date)}</span>
        <span className="s num">{end}</span>
      </span>
    </button>
  )
}
