import { useId } from 'react'
import type { EconomySegment, MonthBucket } from '../lib/calc'
import { fmtDate, fmtMonth, num } from '../lib/format'

const W = 340

/**
 * Stacked monthly bars: fuel (slate) under service (rose), each column topped up
 * with a hatched "empty" capsule to the max so the scale reads at a glance.
 * The selected month gets a black value tag.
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
  const max = Math.max(1, ...data.map((d) => d.fuel + d.service))
  const slot = W / data.length
  const bw = Math.min(56, slot - 8)
  const r = Math.min(16, bw / 2.4)
  const ih = H - top - bottom
  const scale = (v: number) => (v / max) * ih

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
        const hf = scale(d.fuel)
        const hs = scale(d.service)
        const used = hf + hs + (hf > 0 && hs > 0 ? gap : 0)
        const rest = ih - used - (used > 0 ? gap : 0)
        const yFuel = top + ih - hf
        const yServ = yFuel - (hf > 0 ? gap : 0) - hs
        const sel = i === selected
        const total = d.fuel + d.service
        return (
          <g key={d.key} onClick={() => onSelect(i)} style={{ cursor: 'pointer' }}>
            {rest > 6 && <rect x={x} y={top} width={bw} height={rest} rx={r} fill={`url(#h${pid})`} />}
            {hs > 0 && <rect x={x} y={yServ} width={bw} height={Math.max(hs, 4)} rx={Math.min(r, hs / 2)} fill={`url(#s${pid})`} />}
            {hf > 0 && <rect x={x} y={yFuel} width={bw} height={Math.max(hf, 4)} rx={Math.min(r, hf / 2)} fill="var(--sky-bar)" />}
            {sel && total > 0 && (
              <g>
                <rect x={x + bw / 2 - 26} y={(hs > 0 ? yServ : yFuel) + 8} width="52" height="24" rx="12" fill="var(--solid)" />
                <text x={x + bw / 2} y={(hs > 0 ? yServ : yFuel) + 24} textAnchor="middle" style={{ fill: 'var(--on-solid)', fontWeight: 500 }}>
                  {format(total)}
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
      <caption>Spending per month</caption>
      <thead>
        <tr>
          <th scope="col">Month</th>
          <th scope="col">Fuel</th>
          <th scope="col">Service</th>
          <th scope="col">Total</th>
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
            <td>{money(d.fuel + d.service)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  )
}

/** Mileage per full-to-full segment, with the average as a dashed rule. */
export function EconomyLine({ data, avg, unit }: { data: EconomySegment[]; avg: number | null; unit: string }) {
  const H = 150
  const pad = { t: 30, r: 10, b: 22, l: 10 }
  if (data.length < 2) {
    return (
      <p className="small muted" style={{ textAlign: 'center', padding: '22px 8px 8px' }}>
        {data.length === 0 ? 'Log two full-tank fills to see your mileage trend.' : 'One more full-tank fill to draw the trend.'}
      </p>
    )
  }
  const vals = data.map((d) => d.economy)
  let lo = Math.min(...vals)
  let hi = Math.max(...vals)
  const span = hi - lo || hi * 0.2 || 1
  lo = Math.max(0, lo - span * 0.3)
  hi = hi + span * 0.3
  const iw = W - pad.l - pad.r
  const ih = H - pad.t - pad.b
  const x = (i: number) => pad.l + (i / (data.length - 1)) * iw
  const y = (v: number) => pad.t + ih - ((v - lo) / (hi - lo)) * ih
  const d = data.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.economy).toFixed(1)}`).join(' ')
  const lastI = data.length - 1
  const lx = x(lastI)
  const ly = y(data[lastI].economy)

  return (
    <svg
      className="chart"
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={`Mileage trend over the last ${data.length} full-tank fills, from ${fmtDate(data[0].date)} to ${fmtDate(data[lastI].date)}. Lowest ${num(Math.min(...vals), 1)}, highest ${num(Math.max(...vals), 1)}, latest ${num(data[lastI].economy, 1)} ${unit}${avg != null ? `, average ${num(avg, 1)}` : ''}.`}
    >
      {avg != null && <line x1={pad.l} x2={W - pad.r} y1={y(avg)} y2={y(avg)} stroke="var(--faint)" strokeDasharray="4 5" />}
      <path d={d} fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((p, i) => (
        <circle key={p.endId} cx={x(i)} cy={y(p.economy)} r={i === lastI ? 5 : 3} fill={i === lastI ? 'var(--solid)' : 'var(--bg)'} stroke="var(--ink)" strokeWidth="1.75" />
      ))}
      <rect x={Math.min(lx - 24, W - 52)} y={ly - 32} width="48" height="22" rx="11" fill="var(--solid)" />
      <text x={Math.min(lx, W - 28)} y={ly - 17} textAnchor="middle" style={{ fill: 'var(--on-solid)', fontWeight: 500 }}>
        {num(data[lastI].economy, 1)}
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
