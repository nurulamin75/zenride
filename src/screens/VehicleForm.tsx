import { useState } from 'react'
import { Icon, vehicleIcon } from '../components/Icon'
import { FormFooter, RowField, RowSelect, TopBar, confirm, toast } from '../components/ui'
import { shareVehicle } from '../lib/backup'
import { currentOdometer } from '../lib/calc'
import { FUEL_TYPES, VEHICLE_TYPES, mainFuel, num, toNum, translated, volUnit } from '../lib/format'
import { t, tn } from '../lib/i18n'
import { back, go } from '../lib/router'
import { deleteVehicle, getState, saveVehicle, uid, useStore } from '../lib/store'
import type { FuelType, VehicleType } from '../types'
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
  const [fuelType, setFuelType] = useState<FuelType>(mainFuel(existing))
  const [fuelType2, setFuelType2] = useState<FuelType | ''>(existing?.fuelType2 ?? '')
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
  const nameError = !name.trim() && !fallbackName ? t('Give it a name') : undefined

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
      fuelType,
      fuelType2: fuelType2 && fuelType2 !== fuelType ? fuelType2 : undefined,
      oilIntervalDistance: toNum(oilKm) > 0 ? toNum(oilKm) : 0,
      oilIntervalMonths: toNum(oilMonths) > 0 ? Math.round(toNum(oilMonths)) : 0,
      createdAt,
    })
    toast(existing ? t('Vehicle updated') : t('Vehicle added'))
    if (first) go('/', { replace: true })
    else back()
  }

  const remove = async () => {
    if (!existing) return
    const n = [data.fuel, data.services, data.expenses, data.trips].reduce((a, xs) => a + xs.filter((x) => x.vehicleId === existing.id).length, 0)
    const ok = await confirm({
      title: t('Delete {name}?', { name: existing.name }),
      text: n ? tn(n, 'This also deletes {n} log entry. This cannot be undone.', 'This also deletes {n} log entries. This cannot be undone.') : t('This cannot be undone.'),
      confirm: t('Delete vehicle'),
      danger: true,
    })
    if (ok) {
      deleteVehicle(existing.id)
      toast(t('Vehicle deleted'))
      go(data.vehicles.length > 1 ? '/vehicles' : '/', { replace: true })
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? t('Edit vehicle') : first ? '' : t('New vehicle')} />
      {first && (
        <h1 className="headline">
          {t('What do')} <b>{t('you ride?')}</b>
        </h1>
      )}
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: first ? 0 : 18 }}>
        {/* Three-way segmented control: all three types always fit (chips cut "Car" off). */}
        <div className="pills on-white type-seg" role="group" aria-label={t('Vehicle type')}>
          {VEHICLE_TYPES.map((vt) => (
            <button type="button" key={vt.value} aria-pressed={type === vt.value} onClick={() => onType(vt.value)}>
              <Icon name={vehicleIcon(vt.value)} size={18} />
              {t(vt.label)}
            </button>
          ))}
        </div>

        <div className="form-group-label">{t('Details')}</div>
        <RowField icon="tag" label={t('Name')} error={tried ? nameError : undefined} value={name} onChange={setName} placeholder={type === 'car' ? t('Family car') : t('Daily rider')} />
        <RowField icon={vehicleIcon(type)} label={t('Make')} hint={t('Optional')} value={make} onChange={setMake} placeholder={type === 'car' ? 'Toyota' : 'Yamaha'} />
        <RowField icon="info" label={t('Model')} hint={t('Optional')} value={model} onChange={setModel} placeholder={type === 'car' ? 'Axio' : 'FZ-S V3'} />
        <RowField icon="calendar" label={t('Year')} hint={t('Optional')} numeric inputMode="numeric" value={year} onChange={setYear} placeholder="2023" />
        <RowField icon="hash" label={t('Plate')} hint={t('Optional')} value={plate} onChange={setPlate} placeholder="DHA-LA 12-3456" />
        <RowField icon="odo" label={t('Odometer')} hint={t('Reading today')} numeric value={odo} onChange={setOdo} placeholder="0" suffix={s.distanceUnit} />

        <div className="form-group-label">{t('Fuel')}</div>
        <RowSelect<FuelType> icon="fuel" label={t('Fuel type')} value={fuelType} onChange={setFuelType} options={translated(FUEL_TYPES)} />
        <RowSelect<FuelType | ''>
          icon="drop"
          label={t('Also runs on')}
          value={fuelType2 === fuelType ? '' : fuelType2}
          onChange={setFuelType2}
          options={[{ value: '', label: t('Nothing else') }, ...translated(FUEL_TYPES).filter((o) => o.value !== fuelType)]}
        />
        <RowField icon="fuel" label={fuelType === 'cng' ? t('Cylinder size') : t('Tank size')} hint={t('Optional')} numeric value={tank} onChange={setTank} placeholder="—" suffix={volUnit(s, fuelType)} />
        <p className="field-help">{t('Set once; fill-ups, prices and mileage use it everywhere. Pick a second fuel for dual-fuel vehicles, like a CNG car that also takes petrol.')}</p>

        <div className="form-group-label">{t('Engine oil interval')}</div>
        <RowField
          icon="drop"
          label={t('Every')}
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
          label={t('Or every')}
          numeric
          inputMode="numeric"
          value={oilMonths}
          onChange={(v) => {
            setTouchedOil(true)
            setOilMonths(v)
          }}
          suffix={t('months')}
        />
        <p className="field-help">{t('Whichever comes first. Mineral oil usually needs changing sooner than synthetic; check your manual.')}</p>

        {existing && (
          <>
            <button type="button" className="btn btn-secondary btn-block" style={{ marginTop: 18 }} onClick={() => shareVehicle(existing.id).catch((e) => toast((e as Error).message, false))}>
              <Icon name="share" size={19} /> {t('Share this vehicle')}
            </button>
            <p className="field-help">{t('Sends its whole log as a file. When another rider imports it, it is combined with their log; send it back and forth to stay in step.')}</p>
          </>
        )}

        <FormFooter editing={Boolean(existing)} onDelete={remove} saveLabel={existing ? undefined : t('Add vehicle')} />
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
        title={t('Vehicles')}
        right={
          <button className="circle-btn solid" onClick={() => go('/vehicle/new')} aria-label={t('Add vehicle')}>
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
                  {[`${num(currentOdometer(getState(), v))} ${s.distanceUnit}`, v.plate, tn(fills, '{n} fill-up', '{n} fill-ups')].filter(Boolean).join(' · ')}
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
