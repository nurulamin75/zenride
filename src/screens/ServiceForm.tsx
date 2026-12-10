import { useState } from 'react'
import { RowField, RowSelect, Tabs, TopBar, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { currentOdometer } from '../lib/calc'
import { SERVICE_KINDS, addMonths, fmtDate, num, today, toNum } from '../lib/format'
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
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const lastOdo = vehicle ? currentOdometer(data, vehicle) : 0
  const nOdo = toNum(odo)
  const isOil = kind === 'engine_oil'

  const suggestOdo = isOil && vehicle?.oilIntervalDistance && nOdo >= 0 ? nOdo + vehicle.oilIntervalDistance : undefined
  const suggestDate = isOil && vehicle?.oilIntervalMonths ? addMonths(date, vehicle.oilIntervalMonths) : undefined

  const odoError = !(nOdo >= 0) ? 'Required' : undefined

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
      createdAt,
    })
    toast(existing ? 'Service updated' : 'Service saved')
    back()
  }

  const remove = async () => {
    if (!existing) return
    if (await confirm({ title: 'Delete this service?', text: 'This cannot be undone.', confirm: 'Delete', danger: true })) {
      deleteService(existing.id)
      toast('Service deleted')
      back()
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? 'Edit service' : 'New service'} />
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: 18 }}>
        {data.vehicles.length > 1 && !existing && (
          <div style={{ marginBottom: 6 }}>
            <Tabs value={vehicleId} onChange={setVehicleId} options={data.vehicles.map((v) => ({ value: v.id, label: v.name }))} />
          </div>
        )}

        <RowSelect icon="wrench" label="Service" value={kind} onChange={setKind} options={SERVICE_KINDS} />
        {(kind === 'other' || kind === 'repair' || kind === 'general') && (
          <RowField icon="tag" label="Title" hint="Optional" value={title} onChange={setTitle} placeholder="Clutch plate" />
        )}
        <RowField
          icon="odo"
          label="Odometer"
          error={tried ? odoError : undefined}
          hint={lastOdo ? `Last ${num(lastOdo)}` : undefined}
          numeric
          value={odo}
          onChange={setOdo}
          placeholder={lastOdo ? String(lastOdo) : '0'}
          suffix={s.distanceUnit}
        />
        <RowField icon={<b>{s.currency.trim()}</b>} label="Cost" hint="Optional" numeric value={cost} onChange={setCost} placeholder="0" />
        <RowField icon="calendar" label="Date" type="date" value={date} onChange={setDate} max={today()} />

        <div className="form-group-label">{isOil ? 'Next oil change' : 'Remind me next time'}</div>
        <RowField
          icon="gauge"
          label="At odometer"
          hint={isOil ? 'Auto from interval' : 'Optional'}
          numeric
          value={nextOdo}
          onChange={setNextOdo}
          placeholder={suggestOdo ? num(suggestOdo) : '—'}
          suffix={s.distanceUnit}
        />
        <RowField
          icon="clock"
          label="Or by date"
          hint={isOil && suggestDate ? `Auto · ${fmtDate(suggestDate)}` : 'Optional'}
          type="date"
          value={nextDate}
          onChange={setNextDate}
          min={date}
        />
        {isOil && vehicle && (
          <p className="field-help">
            Leave empty to use this vehicle's interval — every {num(vehicle.oilIntervalDistance)} {s.distanceUnit}
            {vehicle.oilIntervalMonths ? ` or ${vehicle.oilIntervalMonths} months` : ''}, whichever comes first.
          </p>
        )}

        <textarea
          className="textbox"
          style={{ marginTop: 8 }}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={3}
          placeholder={isOil ? 'Brand & grade, e.g. 10W-40 semi-synthetic' : 'Note (optional)'}
        />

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
