import { useState } from 'react'
import { Icon } from '../components/Icon'
import { FormFooter, RowField, Tabs, TopBar, VehicleTabs, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { checkOdometer, currentOdometer } from '../lib/calc'
import { TRIP_PURPOSES, num, odoWarning, today, toNum, translated } from '../lib/format'
import { t } from '../lib/i18n'
import { back, go } from '../lib/router'
import { deleteTrip, saveTrip, uid, useStore } from '../lib/store'
import type { TripPurpose } from '../types'
import { Missing } from './FuelForm'
import { TripRoute } from './RideRecorder'

export function TripForm({ id }: { id?: string }) {
  const data = useStore((d) => d)
  const s = data.settings
  const active = useActiveVehicle()
  const existing = id ? data.trips.find((x) => x.id === id) : undefined

  const [vehicleId, setVehicleId] = useState(existing?.vehicleId ?? active?.id ?? '')
  const vehicle = data.vehicles.find((v) => v.id === vehicleId)
  const [date, setDate] = useState(existing?.date ?? today())
  const [start, setStart] = useState(existing ? String(existing.startOdometer) : vehicle ? String(currentOdometer(data, vehicle)) : '')
  const [end, setEnd] = useState(existing ? String(existing.endOdometer) : '')
  const [purpose, setPurpose] = useState<TripPurpose>(existing?.purpose ?? 'work')
  const [note, setNote] = useState(existing?.note ?? '')
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const nStart = toNum(start)
  const nEnd = toNum(end)
  const errors = {
    start: !(nStart >= 0) ? t('Required') : undefined,
    end: !(nEnd > 0) ? t('Required') : nEnd <= nStart ? t('Must be above start') : undefined,
  }
  const endWarn = vehicle ? odoWarning(checkOdometer(data, vehicle.id, nEnd, date, existing?.id), s.distanceUnit) : undefined

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (errors.start || errors.end || !vehicle) return
    saveTrip({
      // Keep the GPS route and its numbers when the odometer or note is edited.
      ...existing,
      id: existing?.id ?? uid(),
      vehicleId: vehicle.id,
      date,
      startOdometer: nStart,
      endOdometer: nEnd,
      purpose,
      note: note.trim() || undefined,
      createdAt,
    })
    toast(existing ? t('Trip updated') : t('Trip saved'))
    back()
  }

  const remove = async () => {
    if (!existing) return
    if (await confirm({ title: t('Delete this trip?'), text: t('This cannot be undone.'), confirm: t('Delete'), danger: true })) {
      deleteTrip(existing.id)
      toast(t('Trip deleted'))
      back()
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? t('Edit trip') : t('New trip')} />
      {existing?.route && <TripRoute trip={existing} s={s} />}
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: 18 }}>
        {!existing && (
          <button type="button" className="btn btn-secondary btn-block" onClick={() => go('/trip/record', { replace: true })}>
            <Icon name="gps" size={19} /> {t('Record with GPS instead')}
          </button>
        )}
        {!existing && (
          <VehicleTabs
            vehicles={data.vehicles}
            value={vehicleId}
            onChange={(v) => {
              setVehicleId(v)
              const next = data.vehicles.find((x) => x.id === v)
              if (next) setStart(String(currentOdometer(data, next)))
            }}
          />
        )}

        <Tabs label={t('Purpose')} value={purpose} onChange={setPurpose} options={translated(TRIP_PURPOSES)} />
        <RowField icon="odo" label={t('Start')} error={tried ? errors.start : undefined} numeric value={start} onChange={setStart} placeholder="0" suffix={s.distanceUnit} />
        <RowField icon="flag" label={t('End')} error={tried ? errors.end : undefined} warn={endWarn} numeric value={end} onChange={setEnd} placeholder="0" suffix={s.distanceUnit} />
        <RowField icon="calendar" label={t('Date')} type="date" value={date} onChange={setDate} max={today()} />

        {nEnd > nStart && nStart >= 0 && (
          <div className="computed">
            <span>{t('Trip distance')}</span>
            <span className="tag num">
              {num(nEnd - nStart, 1)} {s.distanceUnit}
            </span>
          </div>
        )}

        <textarea className="textbox" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t('Where to, or why (optional)')} />

        <FormFooter editing={Boolean(existing)} onDelete={remove} />
      </form>
    </div>
  )
}
