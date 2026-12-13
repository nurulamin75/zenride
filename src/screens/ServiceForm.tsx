import { useState } from 'react'
import { FormFooter, PhotoField, RowField, RowSelect, TopBar, VehicleTabs, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { checkOdometer, currentOdometer } from '../lib/calc'
import { SERVICE_KINDS, addMonths, fmtDate, num, odoWarning, today, toNum, translated } from '../lib/format'
import { t } from '../lib/i18n'
import { back, query } from '../lib/router'
import { deleteService, saveService, uid, useStore } from '../lib/store'
import type { ServiceKind } from '../types'
import { Missing } from './FuelForm'

export function ServiceForm({ id }: { id?: string }) {
  const data = useStore((d) => d)
  const s = data.settings
  const active = useActiveVehicle()
  const existing = id ? data.services.find((x) => x.id === id) : undefined

  const [vehicleId, setVehicleId] = useState(existing?.vehicleId ?? active?.id ?? '')
  const vehicle = data.vehicles.find((v) => v.id === vehicleId)
  const initialKind = (query().get('kind') as ServiceKind | null) ?? 'engine_oil'

  const [kind, setKind] = useState<ServiceKind>(existing?.kind ?? initialKind)
  const [title, setTitle] = useState(existing?.title ?? '')
  const [date, setDate] = useState(existing?.date ?? today())
  const [odo, setOdo] = useState(existing ? String(existing.odometer) : '')
  const [cost, setCost] = useState(existing?.cost ? String(existing.cost) : '')
  const [nextOdo, setNextOdo] = useState(existing?.nextDueDistance != null ? String(existing.nextDueDistance) : '')
  const [nextDate, setNextDate] = useState(existing?.nextDueDate ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [photo, setPhoto] = useState(existing?.photo)
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const lastOdo = vehicle ? currentOdometer(data, vehicle) : 0
  const nOdo = toNum(odo)
  const isOil = kind === 'engine_oil'

  const suggestOdo = isOil && vehicle?.oilIntervalDistance && nOdo >= 0 ? nOdo + vehicle.oilIntervalDistance : undefined
  const suggestDate = isOil && vehicle?.oilIntervalMonths ? addMonths(date, vehicle.oilIntervalMonths) : undefined

  const odoError = !(nOdo >= 0) ? t('Required') : undefined
  const odoWarn = vehicle ? odoWarning(checkOdometer(data, vehicle.id, nOdo, date, existing?.id), s.distanceUnit) : undefined

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (odoError || !vehicle) return
    const nNext = toNum(nextOdo)
    saveService({
      id: existing?.id ?? uid(),
      vehicleId: vehicle.id,
      kind,
      title: title.trim() || undefined,
      date,
      odometer: nOdo,
      cost: toNum(cost) > 0 ? toNum(cost) : 0,
      nextDueDistance: nNext > 0 ? nNext : undefined,
      nextDueDate: nextDate || undefined,
      note: note.trim() || undefined,
      photo,
      createdAt,
    })
    toast(existing ? t('Service updated') : t('Service saved'))
    back()
  }

  const remove = async () => {
    if (!existing) return
    if (await confirm({ title: t('Delete this service?'), text: t('This cannot be undone.'), confirm: t('Delete'), danger: true })) {
      deleteService(existing.id)
      toast(t('Service deleted'))
      back()
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? t('Edit service') : t('New service')} />
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: 18 }}>
        {!existing && <VehicleTabs vehicles={data.vehicles} value={vehicleId} onChange={setVehicleId} />}

        <RowSelect icon="wrench" label={t('Service')} value={kind} onChange={setKind} options={translated(SERVICE_KINDS)} />
        {(kind === 'other' || kind === 'repair' || kind === 'general') && (
          <RowField icon="tag" label={t('Title')} hint={t('Optional')} value={title} onChange={setTitle} placeholder={t('Clutch plate')} />
        )}
        <RowField
          icon="odo"
          label={t('Odometer')}
          error={tried ? odoError : undefined}
          warn={odoWarn}
          hint={lastOdo ? t('Last {n}', { n: num(lastOdo) }) : undefined}
          numeric
          value={odo}
          onChange={setOdo}
          placeholder={lastOdo ? String(lastOdo) : '0'}
          suffix={s.distanceUnit}
        />
        <RowField icon={<b>{s.currency.trim()}</b>} label={t('Cost')} hint={t('Optional')} numeric value={cost} onChange={setCost} placeholder="0" />
        <RowField icon="calendar" label={t('Date')} type="date" value={date} onChange={setDate} max={today()} />

        <div className="form-group-label">{isOil ? t('Next oil change') : t('Remind me next time')}</div>
        <RowField
          icon="gauge"
          label={t('At odometer')}
          hint={isOil ? t('Auto from interval') : t('Optional')}
          numeric
          value={nextOdo}
          onChange={setNextOdo}
          placeholder={suggestOdo ? num(suggestOdo) : '—'}
          suffix={s.distanceUnit}
        />
        <RowField
          icon="clock"
          label={t('Or by date')}
          hint={isOil && suggestDate ? t('Auto · {d}', { d: fmtDate(suggestDate) }) : t('Optional')}
          type="date"
          value={nextDate}
          onChange={setNextDate}
          min={date}
        />
        {isOil && vehicle && (
          <p className="field-help">
            {vehicle.oilIntervalMonths
              ? t("Leave empty to use this vehicle's interval: every {n} {u} or {m} months, whichever comes first.", {
                  n: num(vehicle.oilIntervalDistance),
                  u: s.distanceUnit,
                  m: vehicle.oilIntervalMonths,
                })
              : t("Leave empty to use this vehicle's interval: every {n} {u}.", { n: num(vehicle.oilIntervalDistance), u: s.distanceUnit })}
          </p>
        )}

        <PhotoField value={photo} onChange={setPhoto} />
        <textarea
          className="textbox"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder={isOil ? t('Brand & grade, e.g. 10W-40 semi-synthetic') : t('Note (optional)')}
        />

        <FormFooter editing={Boolean(existing)} onDelete={remove} />
      </form>
    </div>
  )
}
