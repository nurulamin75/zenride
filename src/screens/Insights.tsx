import { useMemo, useState } from 'react'
import { SpendBars, TrendLine } from '../components/Charts'
import { Icon } from '../components/Icon'
import { toast } from '../components/ui'
import { TabHeader, useActiveVehicle } from '../components/VehiclePicker'
import { monthProjection, monthlySpend, priceTrend, stationStats, vehicleStats, yearSummary, type YearSummary } from '../lib/calc'
import { compact, econUnit, fmtMonth, fuelLabel, mainFuel, money, num, volUnit } from '../lib/format'
import { t, tn } from '../lib/i18n'
import { shareText } from '../lib/native'
import { useStore } from '../lib/store'
import type { Settings, Vehicle } from '../types'

type Range = 3 | 6 | 12

export function Insights() {
  const data = useStore((d) => d)
  const v = useActiveVehicle()
  const s = data.settings
  const [range, setRange] = useState<Range>(6)
  const [sel, setSel] = useState<number | null>(null)

  const view = useMemo(() => {
    if (!v) return null
    const months = monthlySpend(data, v.id, range)
    const now = months.at(-1)!
    return {
      stats: vehicleStats(data, v),
      months,
      projected: monthProjection(now.fuel + now.service + now.expense),
      prices: priceTrend(data, v.id).slice(-12),
      stations: stationStats(data, v.id),
      year: yearSummary(data, v),
      compare: data.vehicles.length > 1 ? data.vehicles.map((x) => ({ v: x, stats: vehicleStats(data, x), month: monthlySpend(data, x.id, 1)[0] })) : [],
    }
  }, [data, v, range])
  if (!v || !view) return null
  const { stats, months, projected, prices, stations, year, compare } = view
  const unit = econUnit(s, stats.fuelType)
  const vu = volUnit(s, stats.fuelType)
  const tracked = stats.segments.reduce((a, x) => a + x.distance, 0)
  const total = months.reduce((a, m) => a + m.fuel + m.service + m.expense, 0)
  const selected = sel != null && sel < months.length ? sel : months.length - 1
  const first = fmtMonth(months[0].key)
  const last = fmtMonth(months.at(-1)!.key)
  const pick = months[selected]

  return (
    <div className="screen">
      <TabHeader title={t('Fuel Insights')} />
      <h1 className="headline">
        {t('Fuel')} <b>{t('Insights')}</b>
      </h1>

      <section className="pcard plain">
        <div className="chart-head">
          <h2 className="title">{t('Spending')}</h2>
          <div className="pills" role="group" aria-label={t('Range')} style={{ minWidth: 168 }}>
            {([3, 6, 12] as Range[]).map((r) => (
              <button
                key={r}
                aria-pressed={range === r}
                onClick={() => {
                  setRange(r)
                  setSel(null)
                }}
              >
                {t('{n}M', { n: r })}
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
          {t('{m}: fuel {f} · service {sv} · other {o}', {
            m: fmtMonth(pick.key).short,
            f: money(pick.fuel, s, 0),
            sv: money(pick.service, s, 0),
            o: money(pick.expense, s, 0),
          })}
        </div>
        <SpendBars data={months} format={compact} money={(n) => money(n, s, 0)} selected={selected} onSelect={setSel} />
        <div className="legend">
          <span>
            <i style={{ background: 'var(--sky-bar)' }} aria-hidden="true" /> {t('Fuel')}
          </span>
          <span>
            <i className="striped" style={{ background: 'var(--rose-bar)' }} aria-hidden="true" /> {t('Service')}
          </span>
          <span>
            <i style={{ background: 'var(--lilac-bar)' }} aria-hidden="true" /> {t('Other')}
          </span>
        </div>
        {projected != null && (
          <p className="small muted" style={{ marginTop: 12 }}>
            {t('On pace for {n} this month.', { n: money(projected, s, 0) })}
          </p>
        )}
      </section>

      <section className="pcard lilac" style={{ marginTop: 10 }}>
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name="drop" size={22} />
          </span>
          <h2 className="title">{t('Mileage')}</h2>
          {stats.avgEconomy != null && <span className="tag num">{t('{n} avg', { n: num(stats.avgEconomy, 1) })}</span>}
        </div>
        <div className="chips2" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <Chip k={t('Best {u}', { u: unit })} v={stats.bestEconomy == null ? null : num(stats.bestEconomy, 1)} />
          <Chip k={t('Last {u}', { u: unit })} v={stats.lastEconomy == null ? null : num(stats.lastEconomy, 1)} />
          <Chip k={t('Per {u}', { u: s.distanceUnit })} v={stats.costPerDistance == null ? null : money(stats.costPerDistance, s, 2)} />
        </div>
        <div style={{ marginTop: 14 }}>
          <TrendLine
            data={stats.segments.slice(-12).map((x) => ({ id: x.endId, date: x.date, value: x.economy }))}
            avg={stats.avgEconomy}
            label={t('Mileage trend')}
            empty={[t('Log two fill-ups to see your mileage trend.'), t('One more fill-up to draw the trend.')]}
          />
        </div>
        {stats.range != null && (
          <p className="small muted" style={{ marginTop: 10 }}>
            {t('A full tank takes you about {n} {u}.', { n: num(stats.range, 0), u: s.distanceUnit })}
          </p>
        )}
      </section>

      <section className="pcard sky" style={{ marginTop: 10 }}>
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name="chartLine" size={22} />
          </span>
          <h2 className="title">{t('{fuel} price', { fuel: fuelLabel(stats.fuelType) })}</h2>
          {stats.lastPrice != null && <span className="tag num">{money(stats.lastPrice, s, 2)}</span>}
        </div>
        <div style={{ marginTop: 14 }}>
          <TrendLine
            data={prices}
            avg={stats.avgPrice}
            digits={2}
            label={t('Price per {u}', { u: vu })}
            empty={[t('Log fill-ups with a price to see how it moves.'), t('One more fill-up to draw the trend.')]}
          />
        </div>
      </section>

      <YearCard y={year} v={v} s={s} />

      {stations.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">{t('Stations')}</h2>
          </div>
          <div className="list-rows">
            {stations.map((st) => (
              <div className="kv" key={st.name}>
                <span className="kv-label">
                  {st.name}
                  <small>
                    {tn(st.fills, '{n} fill', '{n} fills')} · {t('{n}/{u}', { n: money(st.avgPrice, s, 2), u: vu })}
                  </small>
                </span>
                <span className="num">{st.economy == null ? '—' : `${num(st.economy, 1)} ${unit}`}</span>
              </div>
            ))}
          </div>
          <p className="group-foot">{t('Average price, and the mileage you got on fuel bought there.')}</p>
        </section>
      )}

      {compare.length > 0 && (
        <section className="section">
          <div className="section-head">
            <h2 className="section-title">{t('Your vehicles')}</h2>
          </div>
          <div className="list-rows">
            {compare.map((c) => (
              <div className="kv" key={c.v.id}>
                <span className="kv-label">
                  {c.v.name}
                  <small>
                    {c.stats.avgEconomy == null || c.stats.costPerDistance == null
                      ? t('Not enough fill-ups yet')
                      : `${num(c.stats.avgEconomy, 1)} ${econUnit(s, c.stats.fuelType)} · ${t('{n}/{u}', { n: money(c.stats.costPerDistance, s, 2), u: s.distanceUnit })}`}
                  </small>
                </span>
                <span className="num">{money(c.month.fuel + c.month.service + c.month.expense, s, 0)}</span>
              </div>
            ))}
          </div>
          <p className="group-foot">{t('Average mileage · fuel cost per distance · spent this month.')}</p>
        </section>
      )}

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">{t('All time')}</h2>
        </div>
        <div className="list-rows">
          <Line label={t('Fuel spend')} value={money(stats.fuelSpend, s)} />
          <Line label={t('Service spend')} value={money(stats.serviceSpend, s)} />
          <Line label={t('Other expenses')} value={money(stats.expenseSpend, s)} />
          {stats.totalCostPerDistance != null && <Line label={t('Total cost per {u}', { u: s.distanceUnit })} value={money(stats.totalCostPerDistance, s, 2)} />}
          <Line label={t('Fuel bought')} value={`${num(stats.totalVolume, 1)} ${vu}`} />
          <Line label={t('Fill-ups')} value={num(stats.fills)} />
          <Line label={t('Avg price / {u}', { u: vu })} value={stats.avgPrice == null ? '—' : money(stats.avgPrice, s, 2)} />
          <Line label={t('Distance measured')} value={`${num(tracked)} ${s.distanceUnit}`} />
        </div>
      </section>
    </div>
  )
}

function YearCard({ y, v, s }: { y: YearSummary; v: Vehicle; s: Settings }) {
  if (y.fills === 0 && y.service === 0 && y.expense === 0) return null
  const spent = y.fuel + y.service + y.expense
  const best = y.bestMonth ? fmtMonth(y.bestMonth) : null
  const share = async () => {
    const lines = [
      t('{name} · {year} on ZenRide', { name: v.name, year: y.year }),
      t('{n} {u} ridden', { n: num(y.distance), u: s.distanceUnit }),
      t('{n} spent ({f} on fuel)', { n: money(spent, s, 0), f: money(y.fuel, s, 0) }),
      t('{n} fill-ups, {v} {u}', { n: y.fills, v: num(y.volume, 1), u: volUnit(s, mainFuel(v)) }),
      y.economy != null ? t('Average mileage {n} {u}', { n: num(y.economy, 1), u: econUnit(s, mainFuel(v)) }) : '',
      best ? t('Best month: {m}', { m: best.short }) : '',
    ]
    try {
      if ((await shareText(t('Year in review'), lines.filter(Boolean).join('\n'))) === 'copied') toast(t('Copied to clipboard'))
    } catch (e) {
      toast((e as Error).message, false)
    }
  }
  return (
    <section className="pcard rose" style={{ marginTop: 10 }}>
      <div className="pcard-head">
        <span className="bubble" aria-hidden="true">
          <Icon name="calendar" size={22} />
        </span>
        <h2 className="title">{t('{year} so far', { year: y.year })}</h2>
        <button className="circle-btn" onClick={share} aria-label={t('Share year in review')}>
          <Icon name="share" size={20} />
        </button>
      </div>
      <div className="chips2" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        <Chip k={t('Ridden')} v={`${num(y.distance)} ${s.distanceUnit}`} />
        <Chip k={t('Spent')} v={money(spent, s, 0)} />
        <Chip k={t('Fill-ups')} v={num(y.fills)} />
        <Chip k={t('Best month')} v={best ? best.short : null} />
      </div>
    </section>
  )
}

function Chip({ k, v }: { k: string; v: string | null }) {
  return (
    <div className="chip2">
      <div className="k">{k}</div>
      <div className={`v${v == null ? ' dim' : ''}`}>{v ?? '—'}</div>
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
