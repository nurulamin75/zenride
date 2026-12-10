import { useMemo, useState } from 'react'
import { EconomyLine, SpendBars } from '../components/Charts'
import { Icon } from '../components/Icon'
import { TabHeader, useActiveVehicle } from '../components/VehiclePicker'
import { monthlySpend, vehicleStats } from '../lib/calc'
import { econUnit, fmtMonth, money, num } from '../lib/format'
import { useStore } from '../lib/store'

type Range = 3 | 6 | 12

export function Insights() {
  const data = useStore((d) => d)
  const v = useActiveVehicle()
  const s = data.settings
  const [range, setRange] = useState<Range>(6)
  const [sel, setSel] = useState<number | null>(null)

  const view = useMemo(() => {
    if (!v) return null
    return { stats: vehicleStats(data, v), months: monthlySpend(data, v.id, range) }
  }, [data, v, range])
  if (!v || !view) return null
  const { stats, months } = view
  const unit = econUnit(s)
  const tracked = stats.segments.reduce((a, x) => a + x.distance, 0)
  const compact = (n: number) => (n >= 10000 ? `${num(n / 1000, 0)}k` : n >= 1000 ? `${num(n / 1000, 1)}k` : num(n))
  const total = months.reduce((a, m) => a + m.fuel + m.service, 0)
  const selected = sel != null && sel < months.length ? sel : months.length - 1
  const first = fmtMonth(months[0].key)
  const last = fmtMonth(months.at(-1)!.key)
  const pick = months[selected]

  return (
    <div className="screen">
      <TabHeader title="Insights" />
      <h1 className="headline">
        Fuel <b>Insights</b>
      </h1>

      <section className="pcard plain">
        <div className="chart-head">
          <h2 className="title">Spending</h2>
          <div className="pills" role="group" aria-label="Range" style={{ minWidth: 168 }}>
            {([3, 6, 12] as Range[]).map((r) => (
              <button
                key={r}
                aria-pressed={range === r}
                onClick={() => {
                  setRange(r)
                  setSel(null)
                }}
              >
                {r}M
              </button>
            ))}
          </div>
        </div>
        <div className="small muted" style={{ marginTop: 14 }}>
          {first.short} {first.year} – {last.short} {last.year}
        </div>
        <div className="big" style={{ marginTop: 4 }}>
          <span className="n" style={{ fontSize: 44 }}>
            {money(total, s, 0)}
          </span>
        </div>
        <div className="small muted" style={{ margin: '4px 0 16px' }}>
          {fmtMonth(pick.key).short}: fuel {money(pick.fuel, s, 0)} · service {money(pick.service, s, 0)}
        </div>
        <SpendBars data={months} format={compact} money={(n) => money(n, s, 0)} selected={selected} onSelect={setSel} />
        <div className="legend">
          <span>
            <i style={{ background: 'var(--sky-bar)' }} aria-hidden="true" /> Fuel
          </span>
          <span>
            <i className="striped" style={{ background: 'var(--rose-bar)' }} aria-hidden="true" /> Service
          </span>
        </div>
      </section>

      <section className="pcard lilac" style={{ marginTop: 10 }}>
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name="drop" size={22} />
          </span>
          <h2 className="title">Mileage</h2>
          {stats.avgEconomy != null && <span className="tag num">{num(stats.avgEconomy, 1)} avg</span>}
        </div>
        <div className="chips2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <Chip k={`Best ${unit}`} v={stats.bestEconomy} />
          <Chip k={`Last ${unit}`} v={stats.lastEconomy} />
          <div className="chip2">
            <div className="k">Per {s.distanceUnit}</div>
            <div className={`v${stats.costPerDistance == null ? ' dim' : ''}`}>
              {stats.costPerDistance == null ? '—' : money(stats.costPerDistance, s, 2)}
            </div>
          </div>
        </div>
        <div style={{ marginTop: 14 }}>
          <EconomyLine data={stats.segments.slice(-12)} avg={stats.avgEconomy} unit={unit} />
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">All time</h2>
        </div>
        <div className="list-rows">
          <Line label="Fuel spend" value={money(stats.fuelSpend, s)} />
          <Line label="Service spend" value={money(stats.serviceSpend, s)} />
          <Line label="Fuel bought" value={`${num(stats.totalVolume, 1)} ${s.volumeUnit}`} />
          <Line label="Fill-ups" value={num(stats.fills)} />
          <Line label={`Avg price / ${s.volumeUnit}`} value={stats.avgPrice == null ? '—' : money(stats.avgPrice, s, 2)} />
          <Line label="Distance measured" value={`${num(tracked)} ${s.distanceUnit}`} />
        </div>
      </section>
    </div>
  )
}

function Chip({ k, v }: { k: string; v: number | null }) {
  return (
    <div className="chip2">
      <div className="k">{k}</div>
      <div className={`v${v == null ? ' dim' : ''}`}>
        {v == null ? '—' : num(v, 1)}
      </div>
    </div>
  )
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="kv">
      <span>{label}</span>
      <span className="num">{value}</span>
    </div>
  )
}
