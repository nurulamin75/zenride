import { useMemo, useState } from 'react'
import { EntryRow, entryCost, vehicleEntries, type Entry } from '../components/Entries'
import { haptic } from '../lib/haptics'
import { TabHeader, useActiveVehicle } from '../components/VehiclePicker'
import { economyById } from '../lib/calc'
import { fmtMonth, money, num } from '../lib/format'
import { t } from '../lib/i18n'
import { useStore } from '../lib/store'

type Filter = 'all' | Entry['t']

export function History() {
  const data = useStore((d) => d)
  const v = useActiveVehicle()
  const s = data.settings
  const [filter, setFilter] = useState<Filter>('all')

  const { groups, counts, econ } = useMemo(() => {
    const counts = { all: 0, fuel: 0, service: 0, expense: 0, trip: 0 }
    if (!v) return { groups: [], counts, econ: new Map<string, number>() }
    const all = vehicleEntries(data, v.id)
    for (const x of all) counts[x.t]++
    counts.all = all.length
    const out: { key: string; total: number; distance: number; items: Entry[] }[] = []
    for (const item of all) {
      if (filter !== 'all' && item.t !== filter) continue
      const key = item.e.date.slice(0, 7)
      let g = out.at(-1)
      if (!g || g.key !== key) out.push((g = { key, total: 0, distance: 0, items: [] }))
      g.items.push(item)
      g.total += entryCost(item)
      if (item.t === 'trip') g.distance += item.e.endOdometer - item.e.startOdometer
    }
    return { groups: out, counts, econ: economyById(data, v) }
  }, [data, v, filter])

  const options: { value: Filter; label: string; count: number }[] = [
    { value: 'all', label: t('All'), count: counts.all },
    { value: 'fuel', label: t('Fuel'), count: counts.fuel },
    { value: 'service', label: t('Service'), count: counts.service },
    { value: 'expense', label: t('Expense'), count: counts.expense },
    { value: 'trip', label: t('Trip'), count: counts.trip },
  ]

  return (
    <div className="screen">
      <TabHeader title={t('Ride Log')} />
      <h1 className="headline">
        {t('Ride')} <b>{t('Log')}</b>
      </h1>
      {/* Segmented control that always fits the screen (chips used to scroll off at "Ex…"). */}
      <div className="pills log-filter" role="group" aria-label={t('Filter')}>
        {options
          .filter((o) => o.value === 'all' || o.value === filter || o.count > 0)
          .map((o) => (
            <button
              key={o.value}
              aria-pressed={filter === o.value}
              aria-label={`${o.label}, ${o.count}`}
              onClick={() => {
                if (filter !== o.value) haptic.select()
                setFilter(o.value)
              }}
            >
              {o.label}
            </button>
          ))}
      </div>

      {groups.length === 0 ? (
        <div className="empty" style={{ marginTop: 18 }}>
          <div className="empty-title">{t('No entries yet')}</div>
          {t('Fill-ups, services, expenses and trips you log will show up here.')}
        </div>
      ) : (
        groups.map((g) => {
          const m = fmtMonth(g.key)
          return (
            <section key={g.key}>
              <h2 className="month-label">
                <span>
                  {m.short} {m.year}
                </span>
                <span className="num">
                  <span className="sr-only">{t('total')} </span>
                  {filter === 'trip' ? `${num(g.distance)} ${s.distanceUnit}` : money(g.total, s)}
                </span>
              </h2>
              <div className="entries">
                {g.items.map((item) => (
                  <EntryRow key={item.e.id} item={item} s={s} economy={item.t === 'fuel' ? econ.get(item.e.id) : undefined} />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
