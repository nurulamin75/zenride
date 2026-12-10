import { useMemo, useState } from 'react'
import { EntryRow, sortEntries, type Entry } from '../components/Entries'
import { Tabs } from '../components/ui'
import { TabHeader, useActiveVehicle } from '../components/VehiclePicker'
import { economySegments, fuelFor, servicesFor } from '../lib/calc'
import { fmtMonth, money } from '../lib/format'
import { useStore } from '../lib/store'

type Filter = 'all' | 'fuel' | 'service'

export function History() {
  const data = useStore((d) => d)
  const v = useActiveVehicle()
  const s = data.settings
  const [filter, setFilter] = useState<Filter>('all')

  const { groups, counts } = useMemo(() => {
    if (!v) return { groups: [], counts: { fuel: 0, service: 0 } }
    const fuel = fuelFor(data, v.id)
    const services = servicesFor(data, v.id)
    const econ = new Map(economySegments(fuel).map((x) => [x.endId, x.economy]))
    const list = sortEntries([
      ...(filter !== 'service' ? fuel.map((e): Entry => ({ t: 'fuel', e })) : []),
      ...(filter !== 'fuel' ? services.map((e): Entry => ({ t: 'service', e })) : []),
    ])
    const out: { key: string; total: number; items: Entry[]; econ: Map<string, number> }[] = []
    for (const item of list) {
      const key = item.e.date.slice(0, 7)
      let g = out.at(-1)
      if (!g || g.key !== key) out.push((g = { key, total: 0, items: [], econ }))
      g.items.push(item)
      g.total += item.t === 'fuel' ? item.e.total : item.e.cost
    }
    return { groups: out, counts: { fuel: fuel.length, service: services.length } }
  }, [data, v, filter])

  return (
    <div className="screen">
      <TabHeader title="Log" />
      <h1 className="headline">
        Ride <b>Log</b>
      </h1>
      <Tabs
        label="Filter"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All', count: counts.fuel + counts.service },
          { value: 'fuel', label: 'Fuel', count: counts.fuel },
          { value: 'service', label: 'Service', count: counts.service },
        ]}
      />

      {groups.length === 0 ? (
        <div className="empty" style={{ marginTop: 18 }}>
          <div className="empty-title">No entries yet</div>
          Fill-ups and services you log will show up here.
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
                  <span className="sr-only">total </span>
                  {money(g.total, s)}
                </span>
              </h2>
              <div className="entries">
                {g.items.map((item) => (
                  <EntryRow key={item.e.id} item={item} s={s} economy={item.t === 'fuel' ? g.econ.get(item.e.id) : undefined} />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
