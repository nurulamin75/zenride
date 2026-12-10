import { useState } from 'react'
import { Icon, vehicleIcon } from '../components/Icon'
import { RowField, TopBar, confirm, toast } from '../components/ui'
import { currentOdometer } from '../lib/calc'
import { VEHICLE_TYPES, num, toNum } from '../lib/format'
import { back, go } from '../lib/router'
import { deleteVehicle, getState, saveVehicle, uid, useStore } from '../lib/store'
import type { VehicleType } from '../types'
import { Missing } from './FuelForm'

// Sensible starting points; the rider can change them.
const OIL_DEFAULTS: Record<VehicleType, { km: number; months: number }> = {
  motorcycle: { km: 2000, months: 3 },
  scooter: { km: 2000, months: 3 },
  car: { km: 5000, months: 6 },
}

export function VehicleForm({ id, first }: { id?: string; first?: boolean }) {
  const data = useStore((d) => d)
  const s = data.settings
  const existing = id ? data.vehicles.find((v) => v.id === id) : undefined

  const [type, setType] = useState<VehicleType>(existing?.type ?? 'motorcycle')
  const [name, setName] = useState(existing?.name ?? '')
  const [make, setMake] = useState(existing?.make ?? '')
  const [model, setModel] = useState(existing?.model ?? '')
  const [year, setYear] = useState(existing?.year ? String(existing.year) : '')
  const [plate, setPlate] = useState(existing?.plate ?? '')
  const [odo, setOdo] = useState(existing ? String(existing.startOdometer) : '')
  const [tank, setTank] = useState(existing?.tankCapacity ? String(existing.tankCapacity) : '')
  const [oilKm, setOilKm] = useState(String(existing?.oilIntervalDistance ?? OIL_DEFAULTS.motorcycle.km))
  const [oilMonths, setOilMonths] = useState(String(existing?.oilIntervalMonths ?? OIL_DEFAULTS.motorcycle.months))
  const [touchedOil, setTouchedOil] = useState(Boolean(existing))
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const onType = (t: VehicleType) => {
    setType(t)
    if (!touchedOil) {
      setOilKm(String(OIL_DEFAULTS[t].km))
      setOilMonths(String(OIL_DEFAULTS[t].months))
    }
  }

  const fallbackName = [make, model].filter(Boolean).join(' ').trim()
  const nameError = !name.trim() && !fallbackName ? 'Give it a name' : undefined

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (nameError) return
    const y = toNum(year)
    saveVehicle({
      id: existing?.id ?? uid(),
      name: name.trim() || fallbackName,
      type,
      make: make.trim() || undefined,
      model: model.trim() || undefined,
      year: y > 1900 ? Math.round(y) : undefined,
      plate: plate.trim() || undefined,
      startOdometer: toNum(odo) >= 0 ? toNum(odo) : 0,
      tankCapacity: toNum(tank) > 0 ? toNum(tank) : undefined,
      oilIntervalDistance: toNum(oilKm) > 0 ? toNum(oilKm) : 0,
      oilIntervalMonths: toNum(oilMonths) > 0 ? Math.round(toNum(oilMonths)) : 0,
      cover: existing?.cover,
      createdAt,
    })
    toast(existing ? 'Vehicle updated' : 'Vehicle added')
    if (first) go('/', { replace: true })
    else back()
  }

  const remove = async () => {
    if (!existing) return
    const n = data.fuel.filter((f) => f.vehicleId === existing.id).length + data.services.filter((x) => x.vehicleId === existing.id).length
    const ok = await confirm({
      title: `Delete ${existing.name}?`,
      text: n ? `This also deletes ${n} log ${n === 1 ? 'entry' : 'entries'}. This cannot be undone.` : 'This cannot be undone.',
      confirm: 'Delete vehicle',
      danger: true,
    })
    if (ok) {
      deleteVehicle(existing.id)
      toast('Vehicle deleted')
      go(data.vehicles.length > 1 ? '/vehicles' : '/', { replace: true })
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? 'Edit vehicle' : first ? '' : 'New vehicle'} />
      {first && (
        <h1 className="headline">
          What do <b>you ride?</b>
        </h1>
      )}
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: first ? 0 : 18 }}>
        <div className="type-chips" role="group" aria-label="Vehicle type">
          {VEHICLE_TYPES.map((t) => (
            <button type="button" key={t.value} className="type-chip" aria-pressed={type === t.value} onClick={() => onType(t.value)}>
              <span className="rf-icon">
                <Icon name={vehicleIcon(t.value)} size={20} />
              </span>
              {t.label}
            </button>
          ))}
        </div>

        <div className="form-group-label">Details</div>
        <RowField icon="tag" label="Name" error={tried ? nameError : undefined} value={name} onChange={setName} placeholder={type === 'car' ? 'Family car' : 'Daily rider'} />
        <RowField icon={vehicleIcon(type)} label="Make" hint="Optional" value={make} onChange={setMake} placeholder={type === 'car' ? 'Toyota' : 'Yamaha'} />
        <RowField icon="info" label="Model" hint="Optional" value={model} onChange={setModel} placeholder={type === 'car' ? 'Axio' : 'FZ-S V3'} />
        <RowField icon="calendar" label="Year" hint="Optional" numeric inputMode="numeric" value={year} onChange={setYear} placeholder="2023" />
        <RowField icon="hash" label="Plate" hint="Optional" value={plate} onChange={setPlate} placeholder="DHA-LA 12-3456" />
        <RowField icon="odo" label="Odometer" hint="Reading today" numeric value={odo} onChange={setOdo} placeholder="0" suffix={s.distanceUnit} />
        <RowField icon="fuel" label="Tank size" hint="Optional" numeric value={tank} onChange={setTank} placeholder="—" suffix={s.volumeUnit} />

        <div className="form-group-label">Engine oil interval</div>
        <RowField
          icon="drop"
          label="Every"
          numeric
          value={oilKm}
          onChange={(v) => {
            setTouchedOil(true)
            setOilKm(v)
          }}
          suffix={s.distanceUnit}
        />
        <RowField
          icon="clock"
          label="Or every"
          numeric
          inputMode="numeric"
          value={oilMonths}
          onChange={(v) => {
            setTouchedOil(true)
            setOilMonths(v)
          }}
          suffix="months"
        />
        <p className="field-help">Whichever comes first. Mineral oil usually needs changing sooner than synthetic — check your manual.</p>

        <div className="form-footer">
          {existing && (
            <button type="button" className="btn btn-danger" onClick={remove}>
              Delete
            </button>
          )}
          <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
            {existing ? 'Save changes' : 'Add vehicle'}
          </button>
        </div>
      </form>
    </div>
  )
}

export function Garage() {
  const data = useStore((d) => d)
  const s = data.settings
  return (
    <div className="screen bare">
      <TopBar
        title="Vehicles"
        right={
          <button className="circle-btn solid" onClick={() => go('/vehicle/new')} aria-label="Add vehicle">
            <Icon name="plus" />
          </button>
        }
      />
      <div className="choice-list" style={{ marginTop: 18 }}>
        {data.vehicles.map((v) => {
          const fills = data.fuel.filter((f) => f.vehicleId === v.id).length
          return (
            <button key={v.id} className="choice" aria-current={v.id === s.activeVehicleId ? 'true' : undefined} onClick={() => go(`/vehicle/${v.id}`)}>
              <span className="rf-icon">
                <Icon name={vehicleIcon(v.type)} size={22} />
              </span>
              <span className="grow">
                <div className="t">{v.name}</div>
                <div className="s num">
                  {[`${num(currentOdometer(getState(), v))} ${s.distanceUnit}`, v.plate, `${fills} fill-ups`].filter(Boolean).join(' · ')}
                </div>
              </span>
              <Icon name="chevRight" size={18} />
            </button>
          )
        })}
      </div>
    </div>
  )
}
