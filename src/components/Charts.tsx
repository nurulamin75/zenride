import { useId } from 'react'
import type { MonthBucket } from '../lib/calc'
import { fmtDate, fmtMonth, num } from '../lib/format'
import { t } from '../lib/i18n'

const W = 340

type Series = 'fuel' | 'service' | 'expense'
const SERIES: Series[] = ['fuel', 'service', 'expense']

/**
 * Stacked monthly bars: fuel (slate), service (striped rose) and other expenses
 * (lilac), each column topped up with a hatched "empty" capsule to the max so
 * the scale reads at a glance. The selected month gets a black value tag.
 */
export function SpendBars({
  data,
  format,
  money,
  selected,
  onSelect,
}: {
  data: MonthBucket[]
  format: (n: number) => string
  money: (n: number) => string
  selected: number
  onSelect: (i: number) => void
}) {
  const pid = useId().replace(/:/g, '')
  const H = 220
  const top = 6
  const bottom = 26
  const gap = 4
  const total = (d: MonthBucket) => d.fuel + d.service + d.expense
  const max = Math.max(1, ...data.map(total))
  const slot = W / data.length
  const bw = Math.min(56, slot - 8)
  const r = Math.min(16, bw / 2.4)
  const ih = H - top - bottom
  const fills: Record<Series, string> = { fuel: 'var(--sky-bar)', service: `url(#s${pid})`, expense: 'var(--lilac-bar)' }

  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
        <defs>
          <pattern id={`h${pid}`} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="var(--soft)" />
            <line x1="0" y1="0" x2="0" y2="7" stroke="var(--soft-2)" strokeWidth="3" />
          </pattern>
          {/* Service bars carry stripes so they differ from fuel by more than colour. */}
          <pattern id={`s${pid}`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="var(--rose-bar)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--bg)" strokeOpacity="0.45" strokeWidth="2" />
          </pattern>
        </defs>
        {data.map((d, i) => {
          const x = i * slot + (slot - bw) / 2
          const sel = i === selected
          let y = top + ih
          const parts = SERIES.filter((k) => d[k] > 0).map((k) => {
            const h = Math.max((d[k] / max) * ih, 4)
            y -= h
            const part = { k, y, h }
            y -= gap
            return part
          })
          const rest = y - top
          const peak = parts.at(-1)?.y ?? top + ih
          return (
            <g key={d.key} onClick={() => onSelect(i)} style={{ cursor: 'pointer' }}>
              {rest > 6 && <rect x={x} y={top} width={bw} height={rest} rx={r} fill={`url(#h${pid})`} />}
              {parts.map((p) => (
                <rect key={p.k} x={x} y={p.y} width={bw} height={p.h} rx={Math.min(r, p.h / 2)} fill={fills[p.k]} />
              ))}
              {sel && total(d) > 0 && (
                <g>
                  <rect x={x + bw / 2 - 26} y={peak + 8} width="52" height="24" rx="12" fill="var(--solid)" />
                  <text x={x + bw / 2} y={peak + 24} textAnchor="middle" style={{ fill: 'var(--on-solid)', fontWeight: 500 }}>
                    {format(total(d))}
                  </text>
                </g>
              )}
              <text x={x + bw / 2} y={H - 6} textAnchor="middle" style={sel ? { fill: 'var(--ink)', fontWeight: 500 } : undefined}>
                {fmtMonth(d.key).short}
              </text>
              <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
            </g>
          )
        })}
      </svg>
      <table className="sr-only">
        <caption>{t('Spending per month')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('Month')}</th>
            <th scope="col">{t('Fuel')}</th>
            <th scope="col">{t('Service')}</th>
            <th scope="col">{t('Other')}</th>
            <th scope="col">{t('Total')}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.key}>
              <th scope="row">
                {fmtMonth(d.key).short} {fmtMonth(d.key).year}
              </th>
              <td>{money(d.fuel)}</td>
              <td>{money(d.service)}</td>
              <td>{money(d.expense)}</td>
              <td>{money(total(d))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}

export interface TrendPoint {
  id: string
  date: string
  value: number
}

/** A value over time (mileage per fill, price per litre…), with an optional average as a dashed rule. */
export function TrendLine({
  data,
  avg,
  label,
  digits = 1,
  empty,
}: {
  data: TrendPoint[]
  avg?: number | null
  /** Spoken summary prefix, e.g. "Mileage trend". */
  label: string
  digits?: number
  empty: [none: string, one: string]
}) {
  const H = 150
  const pad = { t: 30, r: 10, b: 22, l: 10 }
  if (data.length < 2) {
    return (
      <p className="small muted" style={{ textAlign: 'center', padding: '22px 8px 8px' }}>
        {data.length === 0 ? empty[0] : empty[1]}
      </p>
    )
  }
  const vals = data.map((d) => d.value)
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  const span = hi - lo || hi * 0.2 || 1
  lo = Math.max(0, lo - span * 0.3)
  hi = hi + span * 0.3
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const x = (i: number) => pad.l + (i / (data.length - 1)) * iw
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih
  const d = data.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const lastI = data.length - 1
  const lx = x(lastI)
  const ly = y(data[lastI].value)
  const f = (n: number) => num(n, digits)

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={t('{label}: {n} points from {a} to {b}. Lowest {lo}, highest {hi}, latest {last}.', {
        label,
        n: data.length,
        a: fmtDate(data[0].date),
        b: fmtDate(data[lastI].date),
        lo: f(Math.min(...vals)),
        hi: f(Math.max(...vals)),
        last: f(data[lastI].value),
      })}
    >
      {avg != null && <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} stroke="var(--faint)" strokeDasharray="4 5" />}
      <path d={d} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((p, i) => (
        <circle key={p.id} cx={x(i)} cy={y(p.value)} r={i === lastI ? 5 : 3} fill={i === lastI ? 'var(--solid)' : 'var(--bg)'} stroke="var(--ink)" strokeWidth="1.75" />
      ))}
      <rect x={Math.min(lx - 24, W - 52)} y={ly - 32} width="48" height="22" rx="11" fill="var(--solid)" />
      <text x={Math.min(lx, W - 28)} y={ly - 17} textAnchor="middle" style={{ fill: 'var(--on-solid)', fontWeight: 500 }}>
        {f(data[lastI].value)}
      </text>
      <text x={x(0)} y={H - 4} textAnchor="start">
        {fmtDate(data[0].date)}
      </text>
      <text x={x(lastI)} y={H - 4} textAnchor="end">
        {fmtDate(data[lastI].date)}
      </text>
    </svg>
  )
}
