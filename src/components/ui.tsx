import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { fmtDate } from '../lib/format'
import { haptic } from '../lib/haptics'
import { t } from '../lib/i18n'
import { compressReceipt } from '../lib/image'
import { back } from '../lib/router'
import { Icon, type IconName } from './Icon'

/**
 * iOS navigation bar. Sticky; turns into Liquid Glass once content scrolls under it.
 * `inline` keeps the small centred title visible (pushed screens); otherwise the
 * title only fades in after the large title has scrolled away.
 */
export function NavBar({ title, left, right, inline }: { title?: string; left?: ReactNode; right?: ReactNode; inline?: boolean }) {
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (inline ? 4 : 44))
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [inline])
  return (
    <header className={`navbar${scrolled ? ' scrolled' : ''}${inline ? ' inline' : ''}${!left && !right ? ' bare' : ''}`}>
      {left}
      <span className="spacer" />
      {title &&
        (inline ? (
          // Pushed screens have no large title, so the bar title is the page heading.
          <h1 className="nav-title">{title}</h1>
        ) : (
          // Tab screens already have a large <h1>; this copy is visual only.
          <span className="nav-title" aria-hidden="true">
            {title}
          </span>
        ))}
      <div className="nav-end">{right}</div>
    </header>
  )
}

export function TopBar({ title, onBack, right }: { title?: string; onBack?: () => void; right?: ReactNode }) {
  return (
    <NavBar
      inline
      title={title}
      left={
        <button className="circle-btn" onClick={onBack ?? (() => back())} aria-label={t('Back')}>
          <Icon name="back" />
        </button>
      }
      right={right}
    />
  )
}

/** Round icon bubble used at the start of rows. Accepts an icon name or any node (e.g. a currency sign). */
export function Bubble({ icon, className = 'rf-icon' }: { icon: IconName | ReactNode; className?: string }) {
  return (
    <span className={className} aria-hidden="true">
      {typeof icon === 'string' ? <Icon name={icon as IconName} size={20} /> : icon}
    </span>
  )
}

interface RowFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'prefix'> {
  icon: IconName | ReactNode
  label: string
  hint?: string
  error?: string
  warn?: string
  value: string
  onChange: (v: string) => void
  numeric?: boolean
  suffix?: ReactNode
}

/** Pill-shaped form row: [icon] Label ............ value suffix */
export function RowField({ icon, label, hint, error, warn, value, onChange, numeric, suffix, ...rest }: RowFieldProps) {
  const id = useId()
  const note = error ?? warn ?? hint
  const unit = typeof suffix === 'string' ? suffix : undefined
  return (
    <label className={`rowfield${error ? ' invalid' : ''}`} htmlFor={`${id}-in`}>
      <Bubble icon={icon} />
      <span className="rf-label">
        <span id={`${id}-l`}>{label}</span>
        {note && (
          <span id={`${id}-d`} className={error ? 'err' : warn ? 'warn' : 'hint'} role={error ? 'alert' : undefined}>
            {note}
          </span>
        )}
      </span>
      {rest.type === 'date' ? (
        // Browsers draw dates in the phone's locale ("12/15/2026", "mm/dd/yyyy"). Show the app's own
        // format instead, with the real date input laid invisibly on top so tapping opens the picker.
        <span className="rf-date">
          <span className={`rf-date-text${value ? '' : ' empty'}`} aria-hidden="true">
            {value ? fmtDate(value, true) : t('Not set')}
          </span>
          <input
            id={`${id}-in`}
            className="rf-input"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onClick={(e) => (e.currentTarget as HTMLInputElement & { showPicker?: () => void }).showPicker?.()}
            aria-labelledby={`${id}-l`}
            aria-describedby={note ? `${id}-d` : undefined}
            aria-invalid={error ? true : undefined}
            {...rest}
          />
        </span>
      ) : (
        <input
          id={`${id}-in`}
          className="rf-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          inputMode={numeric ? 'decimal' : undefined}
          autoComplete="off"
          aria-labelledby={`${id}-l`}
          aria-describedby={[note ? `${id}-d` : '', unit ? `${id}-u` : ''].filter(Boolean).join(' ') || undefined}
          aria-invalid={error ? true : undefined}
          {...rest}
        />
      )}
      {suffix != null && (
        <span className="rf-suffix" id={`${id}-u`}>
          {suffix}
        </span>
      )}
    </label>
  )
}

export function RowSelect<T extends string>({
  icon,
  label,
  value,
  onChange,
  options,
}: {
  icon: IconName | ReactNode
  label: string
  value: T
  onChange: (v: T) => void
  options: { value: T; label: string }[]
}) {
  const id = useId()
  return (
    <label className="rowfield" style={{ cursor: 'pointer' }}>
      <Bubble icon={icon} />
      <span className="rf-label" id={id}>
        {label}
      </span>
      <select className="rf-input" value={value} onChange={(e) => onChange(e.target.value as T)} aria-labelledby={id}>
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <span className="rf-chev">
        <Icon name="chevDown" size={18} />
      </span>
    </label>
  )
}

/** Optional receipt photo: a thumbnail that opens full size, or a button to add one. */
export function PhotoField({ value, onChange }: { value?: string; onChange: (v?: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [viewing, setViewing] = useState(false)
  const [busy, setBusy] = useState(false)

  const pick = async (file?: File) => {
    if (!file) return
    setBusy(true)
    try {
      onChange(await compressReceipt(file))
    } catch (e) {
      toast((e as Error).message, false)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="photo-field">
      {value ? (
        <>
          <button type="button" className="photo-thumb" onClick={() => setViewing(true)} aria-label={t('View receipt photo')}>
            <img src={value} alt="" />
          </button>
          <span className="grow">{t('Receipt photo')}</span>
          <button type="button" className="link" onClick={() => onChange(undefined)}>
            {t('Remove')}
          </button>
        </>
      ) : (
        <button type="button" className="pill-btn" onClick={() => ref.current?.click()} disabled={busy}>
          <Icon name="camera" size={20} /> {busy ? t('Adding…') : t('Add receipt photo')}
        </button>
      )}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          pick(f)
        }}
      />
      <Sheet open={viewing} onClose={() => setViewing(false)} label={t('Receipt photo')}>
        <img className="photo-full" src={value} alt={t('Receipt photo')} />
        <div className="sheet-actions">
          <button className="btn btn-secondary btn-block" onClick={() => setViewing(false)}>
            {t('Close')}
          </button>
        </div>
      </Sheet>
    </div>
  )
}

export function Switch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      className="switch"
      onClick={(e) => {
        e.stopPropagation()
        haptic.tap()
        onChange(!checked)
      }}
    />
  )
}

export function ToggleRow({
  icon,
  title,
  sub,
  checked,
  onChange,
}: {
  icon: IconName | ReactNode
  title: string
  sub?: string
  checked: boolean
  onChange: (v: boolean) => void
}) {
  return (
    <div
      className="toggle-row"
      onClick={() => {
        haptic.tap()
        onChange(!checked)
      }}
      role="presentation"
    >
      <Bubble icon={icon} />
      <span className="grow">
        <div className="t">{title}</div>
        {sub && <div className="s">{sub}</div>}
      </span>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
  )
}

export function Tabs<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  label?: string
}) {
  return (
    <div className="tabs" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          aria-pressed={value === o.value}
          onClick={() => {
            if (value !== o.value) haptic.select()
            onChange(o.value)
          }}
        >
          {o.label}
          {o.count != null && <span className="count">{o.count}</span>}
        </button>
      ))}
    </div>
  )
}

/** Delete (when editing) + primary save button at the bottom of a form. */
export function FormFooter({ editing, onDelete, saveLabel, busy }: { editing: boolean; onDelete: () => void; saveLabel?: string; busy?: boolean }) {
  return (
    <div className="form-footer">
      {editing && (
        <button type="button" className="btn btn-danger" onClick={onDelete} disabled={busy}>
          {t('Delete')}
        </button>
      )}
      <button type="submit" className="btn btn-primary" style={{ flex: 1 }} disabled={busy}>
        {saveLabel ?? (editing ? t('Save changes') : t('Save'))}
      </button>
    </div>
  )
}

/** Vehicle chooser shown on new entries when the rider has more than one vehicle. */
export function VehicleTabs({ vehicles, value, onChange }: { vehicles: { id: string; name: string }[]; value: string; onChange: (id: string) => void }) {
  if (vehicles.length < 2) return null
  return (
    <div style={{ marginBottom: 6 }}>
      <Tabs label={t('Vehicle')} value={value} onChange={onChange} options={vehicles.map((v) => ({ value: v.id, label: v.name }))} />
    </div>
  )
}

const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])'

/**
 * Bottom sheet / dialog. Moves focus inside when it opens, keeps Tab inside,
 * closes on Escape and gives focus back to whatever opened it.
 */
export function Sheet({
  open,
  onClose,
  label,
  alert,
  children,
}: {
  open: boolean
  onClose: () => void
  label: string
  alert?: boolean
  children: ReactNode
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const node = ref.current
    const first = node?.querySelector<HTMLElement>(FOCUSABLE)
    ;(first ?? node)?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key !== 'Tab' || !node) return
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)]
      if (!items.length) return
      const a = items[0]
      const z = items[items.length - 1]
      if (e.shiftKey && document.activeElement === a) {
        e.preventDefault()
        z.focus()
      } else if (!e.shiftKey && document.activeElement === z) {
        e.preventDefault()
        a.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    // Hide the page behind the sheet from screen readers.
    const root = document.getElementById('root')
    root?.setAttribute('aria-hidden', 'true')
    root?.setAttribute('inert', '')
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      root?.removeAttribute('aria-hidden')
      root?.removeAttribute('inert')
      opener?.focus?.()
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} aria-hidden="true" />
      <div className="sheet" role={alert ? 'alertdialog' : 'dialog'} aria-modal="true" aria-label={label} ref={ref} tabIndex={-1}>
        <div className="grabber" aria-hidden="true" />
        {children}
      </div>
    </>,
    document.body,
  )
}

/* ---------- confirm ---------- */

type ConfirmOpts = { title: string; text?: string; confirm: string; danger?: boolean }
let confirmImpl: ((o: ConfirmOpts) => Promise<boolean>) | null = null
export const confirm = (o: ConfirmOpts) => confirmImpl?.(o) ?? Promise.resolve(window.confirm(o.title))

export function ConfirmHost() {
  const [req, setReq] = useState<(ConfirmOpts & { resolve: (v: boolean) => void }) | null>(null)
  useEffect(() => {
    confirmImpl = (o) => new Promise((resolve) => setReq({ ...o, resolve }))
    return () => {
      confirmImpl = null
    }
  }, [])
  const close = (v: boolean) => {
    req?.resolve(v)
    setReq(null)
  }
  return (
    <Sheet open={!!req} onClose={() => close(false)} label={req?.title ?? t('Confirm')} alert>
      {req && (
        <>
          <h2 className="sheet-title">{req.title}</h2>
          {req.text && <p className="sheet-text">{req.text}</p>}
          <div className="sheet-actions">
            <button
              className={`btn btn-block ${req.danger ? 'btn-dark' : 'btn-primary'}`}
              onClick={() => {
                if (req.danger) haptic.warn()
                close(true)
              }}
              style={req.danger ? { background: 'var(--ios-red)', color: '#fff' } : undefined}
            >
              {req.confirm}
            </button>
            <button className="btn btn-block btn-secondary" onClick={() => close(false)}>
              {t('Cancel')}
            </button>
          </div>
        </>
      )}
    </Sheet>
  )
}

/* ---------- toast ---------- */

let toastImpl: ((m: string, ok: boolean) => void) | null = null
/** Glass banner at the top. `ok` adds a green check and a success haptic. */
export const toast = (m: string, ok = true) => toastImpl?.(m, ok)

export function ToastHost() {
  const [msg, setMsg] = useState<{ text: string; key: number; ok: boolean } | null>(null)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    toastImpl = (text, ok) => {
      clearTimeout(t)
      if (ok) haptic.success()
      else haptic.warn()
      setMsg({ text, key: Date.now(), ok })
      t = setTimeout(() => setMsg(null), 2400)
    }
    return () => {
      toastImpl = null
      clearTimeout(t)
    }
  }, [])
  return msg ? (
    <div className="toast" key={msg.key} role={msg.ok ? 'status' : 'alert'} aria-live={msg.ok ? 'polite' : 'assertive'}>
      {msg.ok ? (
        <span className="ok" aria-hidden="true">
          <Icon name="check" size={15} stroke={2.6} />
        </span>
      ) : (
        <span className="ok" style={{ background: 'var(--ios-red)' }} aria-hidden="true">
          <Icon name="close" size={13} stroke={2.6} />
        </span>
      )}
      {msg.text}
    </div>
  ) : null
}
