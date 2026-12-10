import { useMemo, useState } from 'react'
import { RowField, Tabs, ToggleRow, TopBar, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { currentOdometer, economySegments, fuelFor } from '../lib/calc'
import { econUnit, num, today, toNum } from '../lib/format'
import { back } from '../lib/router'
import { deleteFuel, getState, saveFuel, uid, useStore } from '../lib/store'
import type { FuelLog } from '../types'

const str = (n: number | undefined, digits = 2) =>
  n == null || !Number.isFinite(n) || n === 0 ? '' : String(Math.round(n * 10 ** digits) / 10 ** digits)

export function FuelForm({ id }: { id?: string }) {
  const data = useStore((d) => d)
  const s = data.settings
  const active = useActiveVehicle()
  const existing = id ? data.fuel.find((f) => f.id === id) : undefined

  const [vehicleId, setVehicleId] = useState(existing?.vehicleId ?? active?.id ?? '')
  const vehicle = data.vehicles.find((v) => v.id === vehicleId)
  const history = useMemo(() => (vehicle ? fuelFor(getState(), vehicle.id) : []), [vehicle])
  const lastPrice = [...history].sort((a, b) => a.date.localeCompare(b.date)).at(-1)?.pricePerUnit

  const [date, setDate] = useState(existing?.date ?? today())
  const [odo, setOdo] = useState(existing ? String(existing.odometer) : '')
  const [vol, setVol] = useState(str(existing?.volume))
  const [price, setPrice] = useState(str(existing?.pricePerUnit ?? lastPrice))
  const [total, setTotal] = useState(str(existing?.total))
  // Default to whatever this rider did last time (most people don't fill to the brim).
  const [full, setFull] = useState(existing?.full ?? fuelFor(getState(), existing?.vehicleId ?? active?.id ?? '').at(-1)?.full ?? false)
  const [station, setStation] = useState(existing?.station ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const lastOdo = vehicle ? currentOdometer({ ...data, fuel: data.fuel.filter((f) => f.id !== id) }, vehicle) : 0
  const cur = s.currency.trim()

  // Any two of volume / price / total fill in the third.
  const onVol = (x: string) => {
    setVol(x)
    const v = toNum(x)
    const p = toNum(price)
    if (v > 0 && p > 0) setTotal(str(v * p))
  }
  const onPrice = (x: string) => {
    setPrice(x)
    const p = toNum(x)
    const v = toNum(vol)
    if (v > 0 && p > 0) setTotal(str(v * p))
  }
  const onTotal = (x: string) => {
    setTotal(x)
    const t = toNum(x)
    const p = toNum(price)
    const v = toNum(vol)
    if (t > 0 && p > 0) setVol(str(t / p))
    else if (t > 0 && v > 0) setPrice(str(t / v))
  }

  const nOdo = toNum(odo)
  const nVol = toNum(vol)
  const nTotal = toNum(total)
  const errors = {
    odo: !(nOdo >= 0) ? 'Required' : undefined,
    vol: !(nVol > 0) ? 'Required' : undefined,
    total: !(nTotal >= 0) ? 'Required' : undefined,
  }
  const valid = vehicle && !errors.odo && !errors.vol && !errors.total
  const lowOdo = nOdo >= 0 && !existing && nOdo < lastOdo

  const preview = useMemo(() => {
    if (!vehicle || !(nOdo > 0) || !(nVol > 0)) return null
    const draft: FuelLog = {
      id: existing?.id ?? '__draft',
      vehicleId: vehicle.id,
      date,
      odometer: nOdo,
      volume: nVol,
      pricePerUnit: toNum(price) || 0,
      total: nTotal || 0,
      full,
      createdAt,
    }
    const list = [...history.filter((f) => f.id !== draft.id), draft].sort((a, b) => a.odometer - b.odometer)
    return economySegments(list).find((x) => x.endId === draft.id) ?? null
  }, [vehicle, nOdo, nVol, full, date, price, nTotal, history, existing, createdAt])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (!valid || !vehicle) return
    const p = toNum(price)
    saveFuel({
      id: existing?.id ?? uid(),
      vehicleId: vehicle.id,
      date,
      odometer: nOdo,
      volume: nVol,
      pricePerUnit: p > 0 ? p : nTotal / nVol,
      total: nTotal,
      full,
      station: station.trim() || undefined,
      note: note.trim() || undefined,
      createdAt,
    })
    toast(existing ? 'Fill-up updated' : 'Fill-up saved')
    back()
  }

  const remove = async () => {
    if (!existing) return
    if (await confirm({ title: 'Delete this fill-up?', text: 'This cannot be undone.', confirm: 'Delete', danger: true })) {
      deleteFuel(existing.id)
      toast('Fill-up deleted')
      back()
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? 'Edit fuel log' : 'New fuel log'} />
      {!existing && <p className="small muted" style={{ textAlign: 'center', margin: '14px 24px 22px' }}>Log a fill-up to track your real mileage and what each kilometre costs.</p>}
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: existing ? 16 : 0 }}>
        {data.vehicles.length > 1 && !existing && (
          <div style={{ marginBottom: 6 }}>
            <Tabs value={vehicleId} onChange={setVehicleId} options={data.vehicles.map((v) => ({ value: v.id, label: v.name }))} />
          </div>
        )}

        <RowField icon="pin" label="Station" hint="Optional" value={station} onChange={setStation} placeholder="e.g. Padma Oil" />
        <RowField
          icon="odo"
          label="Odometer"
          error={tried ? errors.odo : undefined}
          warn={lowOdo ? `Below last ${num(lastOdo)}` : undefined}
          hint={lastOdo ? `Last ${num(lastOdo)}` : undefined}
          numeric
          value={odo}
          onChange={setOdo}
          placeholder={lastOdo ? String(lastOdo) : '0'}
          suffix={s.distanceUnit}
        />
        <RowField icon={<b>{cur}</b>} label={`Price / ${s.volumeUnit}`} numeric value={price} onChange={onPrice} placeholder="0.00" />
        <RowField icon="drop" label="Fuel added" error={tried ? errors.vol : undefined} numeric value={vol} onChange={onVol} placeholder="0.00" suffix={s.volumeUnit} />
        <RowField icon={<b>{cur}</b>} label="Total price" error={tried ? errors.total : undefined} numeric value={total} onChange={onTotal} placeholder="0" />
        <RowField icon="calendar" label="Date" type="date" value={date} onChange={setDate} max={today()} />

        <ToggleRow icon="fuel" title="Filled the tank to full" sub="Optional. Mileage works either way; full fills make it exact." checked={full} onChange={setFull} />

        {preview && (
          <div className="computed">
            <span>{preview.exact ? 'Mileage since last full tank' : 'Mileage since last fill (estimate)'}</span>
            <span className="tag num">
              {num(preview.economy, 1)} {econUnit(s)}
            </span>
          </div>
        )}

        <textarea className="textbox" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder="Note (optional)" />

        <div className="form-footer">
          {existing && (
            <button type="button" className="btn btn-danger" onClick={remove}>
              Delete
            </button>
          )}
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            {existing ? 'Save changes' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  )
}

export function Missing() {
  return (
    <div className="screen bare">
      <TopBar />
      <div className="empty" style={{ marginTop: 20 }}>
        <div className="empty-title">Entry not found</div>
        It may have been deleted.
      </div>
    </div>
  )
}
