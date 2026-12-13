import { useMemo, useState } from 'react'
import { FormFooter, PhotoField, RowField, ToggleRow, TopBar, VehicleTabs, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { checkOdometer, currentOdometer, economySegments, estimatedOdometer, fuelFor, lastStation } from '../lib/calc'
import { econUnit, num, odoWarning, today, toNum } from '../lib/format'
import { t } from '../lib/i18n'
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
  const [full, setFull] = useState(existing?.full ?? history.at(-1)?.full ?? false)
  const [station, setStation] = useState(existing?.station ?? (vehicle ? (lastStation(getState(), vehicle.id) ?? '') : ''))
  const [note, setNote] = useState(existing?.note ?? '')
  const [photo, setPhoto] = useState(existing?.photo)
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const lastOdo = vehicle ? currentOdometer({ ...data, fuel: data.fuel.filter((f) => f.id !== id) }, vehicle) : 0
  const guess = vehicle && !existing ? estimatedOdometer(data, vehicle) : null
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
    const tt = toNum(x)
    const p = toNum(price)
    const v = toNum(vol)
    if (tt > 0 && p > 0) setVol(str(tt / p))
    else if (tt > 0 && v > 0) setPrice(str(tt / v))
  }

  const nOdo = toNum(odo)
  const nVol = toNum(vol)
  const nTotal = toNum(total)
  const errors = {
    odo: !(nOdo >= 0) ? t('Required') : undefined,
    vol: !(nVol > 0) ? t('Required') : undefined,
    total: !(nTotal >= 0) ? t('Required') : undefined,
  }
  const valid = vehicle && !errors.odo && !errors.vol && !errors.total
  const odoWarn = vehicle ? odoWarning(checkOdometer(data, vehicle.id, nOdo, date, existing?.id), s.distanceUnit) : undefined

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
      photo,
      createdAt,
    })
    toast(existing ? t('Fill-up updated') : t('Fill-up saved'))
    back()
  }

  const remove = async () => {
    if (!existing) return
    if (await confirm({ title: t('Delete this fill-up?'), text: t('This cannot be undone.'), confirm: t('Delete'), danger: true })) {
      deleteFuel(existing.id)
      toast(t('Fill-up deleted'))
      back()
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? t('Edit fuel log') : t('New fuel log')} />
      {!existing && (
        <p className="small muted" style={{ textAlign: 'center', margin: '14px 24px 22px' }}>
          {t('Log a fill-up to track your real mileage and what each kilometre costs.')}
        </p>
      )}
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: existing ? 16 : 0 }}>
        {!existing && <VehicleTabs vehicles={data.vehicles} value={vehicleId} onChange={setVehicleId} />}

        <RowField icon="pin" label={t('Station')} hint={t('Optional')} value={station} onChange={setStation} placeholder={t('e.g. Padma Oil')} />
        <RowField
          icon="odo"
          label={t('Odometer')}
          error={tried ? errors.odo : undefined}
          warn={odoWarn}
          hint={guess ? t('About {n} today', { n: num(guess) }) : lastOdo ? t('Last {n}', { n: num(lastOdo) }) : undefined}
          numeric
          value={odo}
          onChange={setOdo}
          placeholder={String(guess ?? (lastOdo || 0))}
          suffix={s.distanceUnit}
        />
        <RowField icon={<b>{cur}</b>} label={t('Price / {u}', { u: s.volumeUnit })} numeric value={price} onChange={onPrice} placeholder="0.00" />
        <RowField icon="drop" label={t('Fuel added')} error={tried ? errors.vol : undefined} numeric value={vol} onChange={onVol} placeholder="0.00" suffix={s.volumeUnit} />
        <RowField icon={<b>{cur}</b>} label={t('Total price')} error={tried ? errors.total : undefined} numeric value={total} onChange={onTotal} placeholder="0" />
        <RowField icon="calendar" label={t('Date')} type="date" value={date} onChange={setDate} max={today()} />

        <ToggleRow
          icon="fuel"
          title={t('Filled the tank to full')}
          sub={t('Optional. Mileage works either way; full fills make it exact.')}
          checked={full}
          onChange={setFull}
        />

        {preview && (
          <div className="computed">
            <span>{preview.exact ? t('Mileage since last full tank') : t('Mileage since last fill (estimate)')}</span>
            <span className="tag num">
              {num(preview.economy, 1)} {econUnit(s)}
            </span>
          </div>
        )}

        <PhotoField value={photo} onChange={setPhoto} />
        <textarea className="textbox" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t('Note (optional)')} />

        <FormFooter editing={Boolean(existing)} onDelete={remove} />
      </form>
    </div>
  )
}

export function Missing() {
  return (
    <div className="screen bare">
      <TopBar />
      <div className="empty" style={{ marginTop: 20 }}>
        <div className="empty-title">{t('Entry not found')}</div>
        {t('It may have been deleted.')}
      </div>
    </div>
  )
}
