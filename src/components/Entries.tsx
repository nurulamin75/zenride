import type { FuelLog, ServiceLog, Settings } from '../types'
import { fmtDate, money, num, serviceLabel } from '../lib/format'
import { go } from '../lib/router'
import { Icon, serviceIcon } from './Icon'

export type Entry = { t: 'fuel'; e: FuelLog } | { t: 'service'; e: ServiceLog }

export const sortEntries = (list: Entry[]) =>
  list.sort((a, b) => b.e.date.localeCompare(a.e.date) || b.e.odometer - a.e.odometer || b.e.createdAt - a.e.createdAt)

export function EntryRow({ item, s, economy }: { item: Entry; s: Settings; economy?: number }) {
  if (item.t === 'fuel') {
    const f = item.e
    return (
      <button
        className="entry"
        onClick={() => go(`/fuel/${f.id}`)}
      >
        <span className="entry-icon" aria-hidden="true">
          <Icon name="fuel" size={20} />
        </span>
        <span className="entry-main">
          <span className="t num">
            <span className="sr-only">Fuel, </span>
            {money(f.total, s)}
          </span>
          <span className="s num">
            {num(f.volume, 2)} {s.volumeUnit === 'L' ? 'Litre' : 'gal'}
            {!f.full && ' · partial'}
          </span>
        </span>
        <span className="entry-end">
          <span className="t">{fmtDate(f.date)}</span>
          <span className="s num">
            {economy != null ? `${num(economy, 1)} ${s.distanceUnit}/${s.volumeUnit}` : `${num(f.odometer)} ${s.distanceUnit}`}
          </span>
        </span>
      </button>
    )
  }
  const v = item.e
  return (
    <button
      className="entry"
      onClick={() => go(`/service/${v.id}`)}
    >
      <span className="entry-icon" aria-hidden="true">
        <Icon name={serviceIcon(v.kind)} size={20} />
      </span>
      <span className="entry-main">
        <span className="t">{v.title?.trim() || serviceLabel(v.kind)}</span>
        <span className="s num">{v.cost ? money(v.cost, s) : 'No cost'}</span>
      </span>
      <span className="entry-end">
        <span className="t">{fmtDate(v.date)}</span>
        <span className="s num">
          {num(v.odometer)} {s.distanceUnit}
        </span>
      </span>
    </button>
  )
}
