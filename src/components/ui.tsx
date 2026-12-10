import { useEffect, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { haptic } from '../lib/haptics'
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
    <header className={`navbar${scrolled ? ' scrolled' : ''}${inline ? ' inline' : ''}`}>
      {left}
      <span className="spacer" />
      {title && <span className="nav-title">{title}</span>}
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
        <button className="circle-btn" onClick={onBack ?? (() => back())} aria-label="Back">
          <Icon name="back" />
        </button>
      }
      right={right}
    />
  )
}

/** Round icon bubble used at the start of rows. Accepts an icon name or any node (e.g. a currency sign). */
export function Bubble({ icon, className = 'rf-icon' }: { icon: IconName | ReactNode; className?: string }) {
  return <span className={className}>{typeof icon === 'string' ? <Icon name={icon as IconName} size={20} /> : icon}</span>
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
  return (
    <label className={`rowfield${error ? ' invalid' : ''}`}>
      <Bubble icon={icon} />
      <span className="rf-label">
        {label}
        {error ? <span className="err">{error}</span> : warn ? <span className="warn">{warn}</span> : hint ? <span className="hint">{hint}</span> : null}
      </span>
      <input
        className="rf-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={numeric ? 'decimal' : undefined}
        autoComplete="off"
        {...rest}
      />
      {suffix != null && <span className="rf-suffix">{suffix}</span>}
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
  return (
    <label className="rowfield" style={{ cursor: 'pointer' }}>
      <Bubble icon={icon} />
      <span className="rf-label">{label}</span>
      <select className="rf-input" value={value} onChange={(e) => onChange(e.target.value as T)}>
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

export function Sheet({ open, onClose, children }: { open: boolean; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  return createPortal(
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true">
        <div className="grabber" />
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
    <Sheet open={!!req} onClose={() => close(false)}>
      {req && (
        <>
          <div className="sheet-title">{req.title}</div>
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
              Cancel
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
    <div className="toast" key={msg.key} role="status">
      {msg.ok ? (
        <span className="ok">
          <Icon name="check" size={15} stroke={2.6} />
        </span>
      ) : (
        <span className="ok" style={{ background: 'var(--ios-red)' }}>
          <Icon name="close" size={13} stroke={2.6} />
        </span>
      )}
      {msg.text}
    </div>
  ) : null
}
