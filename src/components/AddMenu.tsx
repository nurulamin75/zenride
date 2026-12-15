import { useEffect, useRef, useState } from 'react'
import { haptic } from '../lib/haptics'
import { t } from '../lib/i18n'
import { go } from '../lib/router'
import { Icon, type IconName } from './Icon'

const ITEMS: { label: string; icon: IconName; to: string }[] = [
  { label: 'Add fuel', icon: 'fuel', to: '/fuel/new' },
  { label: 'Add service', icon: 'wrench', to: '/service/new' },
  { label: 'Add expense', icon: 'receipt', to: '/expense/new' },
  { label: 'Record trip (GPS)', icon: 'gps', to: '/trip/record' },
  { label: 'Add trip', icon: 'route', to: '/trip/new' },
  { label: 'Add document', icon: 'doc', to: '/document/new' },
  { label: 'Add vehicle', icon: 'bike', to: '/vehicle/new' },
]

/**
 * The toolbar "+" (Apple puts actions in the toolbar, not the tab bar).
 * Opens a Liquid Glass menu that grows out of the button.
 */
export function AddMenu() {
  const [open, setOpen] = useState(false)
  const btn = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    menu.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
    const onDown = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !btn.current?.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      const items = [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])]
      const i = items.indexOf(document.activeElement as HTMLElement)
      if (e.key === 'Escape') {
        setOpen(false)
        btn.current?.focus()
      } else if (e.key === 'ArrowDown') {
        e.preventDefault()
        items[(i + 1) % items.length]?.focus()
      } else if (e.key === 'ArrowUp') {
        e.preventDefault()
        items[(i - 1 + items.length) % items.length]?.focus()
      } else if (e.key === 'Tab') {
        setOpen(false)
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className="add-menu-wrap">
      <button
        ref={btn}
        className={`circle-btn add-btn${open ? ' open' : ''}`}
        aria-label={t('Add')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="add-menu"
        onClick={() => {
          haptic.tap()
          setOpen((o) => !o)
        }}
      >
        <Icon name="plus" size={24} stroke={2} />
      </button>
      {open && (
        <div className="add-menu" id="add-menu" role="menu" aria-label={t('Add')} ref={menu}>
          {ITEMS.map((it) => (
            <button
              key={it.to}
              role="menuitem"
              className="add-item"
              onClick={() => {
                haptic.select()
                setOpen(false)
                go(it.to)
              }}
            >
              <span>{t(it.label)}</span>
              <Icon name={it.icon} size={20} />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
