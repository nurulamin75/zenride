import { useState } from 'react'
import { FormFooter, PhotoField, RowField, RowSelect, TopBar, VehicleTabs, confirm, toast } from '../components/ui'
import { useActiveVehicle } from '../components/VehiclePicker'
import { checkOdometer } from '../lib/calc'
import { EXPENSE_KINDS, odoWarning, today, toNum, translated } from '../lib/format'
import { t } from '../lib/i18n'
import { back, query } from '../lib/router'
import { deleteExpense, saveExpense, uid, useStore } from '../lib/store'
import type { ExpenseKind } from '../types'
import { Missing } from './FuelForm'

export function ExpenseForm({ id }: { id?: string }) {
  const data = useStore((d) => d)
  const s = data.settings
  const active = useActiveVehicle()
  const existing = id ? data.expenses.find((x) => x.id === id) : undefined

  const [vehicleId, setVehicleId] = useState(existing?.vehicleId ?? active?.id ?? '')
  const [kind, setKind] = useState<ExpenseKind>(existing?.kind ?? (query().get('kind') as ExpenseKind | null) ?? 'parking')
  const [title, setTitle] = useState(existing?.title ?? '')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [date, setDate] = useState(existing?.date ?? today())
  const [odo, setOdo] = useState(existing?.odometer != null ? String(existing.odometer) : '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [photo, setPhoto] = useState(existing?.photo)
  const [tried, setTried] = useState(false)
  const [createdAt] = useState(() => existing?.createdAt ?? Date.now())

  const nAmount = toNum(amount)
  const nOdo = toNum(odo)
  const amountError = !(nAmount > 0) ? t('Required') : undefined
  const odoWarn = odoWarning(checkOdometer(data, vehicleId, nOdo, date, existing?.id), s.distanceUnit)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    setTried(true)
    if (amountError || !vehicleId) return
    saveExpense({
      id: existing?.id ?? uid(),
      vehicleId,
      kind,
      title: title.trim() || undefined,
      amount: nAmount,
      date,
      odometer: nOdo > 0 ? nOdo : undefined,
      note: note.trim() || undefined,
      photo,
      createdAt,
    })
    toast(existing ? t('Expense updated') : t('Expense saved'))
    back()
  }

  const remove = async () => {
    if (!existing) return
    if (await confirm({ title: t('Delete this expense?'), text: t('This cannot be undone.'), confirm: t('Delete'), danger: true })) {
      deleteExpense(existing.id)
      toast(t('Expense deleted'))
      back()
    }
  }

  if (id && !existing) return <Missing />

  return (
    <div className="screen bare">
      <TopBar title={existing ? t('Edit expense') : t('New expense')} />
      <form className="form" onSubmit={submit} noValidate style={{ marginTop: 18 }}>
        {!existing && <VehicleTabs vehicles={data.vehicles} value={vehicleId} onChange={setVehicleId} />}

        <RowSelect icon="receipt" label={t('Type')} value={kind} onChange={setKind} options={translated(EXPENSE_KINDS)} />
        <RowField icon="tag" label={t('Title')} hint={t('Optional')} value={title} onChange={setTitle} placeholder={kind === 'accessory' ? t('Helmet') : '—'} />
        <RowField
          icon={<b>{s.currency.trim()}</b>}
          label={t('Amount')}
          error={tried ? amountError : undefined}
          numeric
          value={amount}
          onChange={setAmount}
          placeholder="0"
        />
        <RowField icon="calendar" label={t('Date')} type="date" value={date} onChange={setDate} max={today()} />
        <RowField icon="odo" label={t('Odometer')} hint={t('Optional')} warn={odoWarn} numeric value={odo} onChange={setOdo} placeholder="—" suffix={s.distanceUnit} />

        <PhotoField value={photo} onChange={setPhoto} />
        <textarea className="textbox" value={note} onChange={(e) => setNote(e.target.value)} rows={3} placeholder={t('Note (optional)')} />

        <FormFooter editing={Boolean(existing)} onDelete={remove} />
      </form>
    </div>
  )
}
