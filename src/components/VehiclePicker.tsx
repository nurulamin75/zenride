import { useState } from 'react'
import { currentOdometer } from '../lib/calc'
import { num } from '../lib/format'
import { go } from '../lib/router'
import { getState, updateSettings, useStore } from '../lib/store'
import { Icon, vehicleIcon } from './Icon'
import { haptic } from '../lib/haptics'
import { AddMenu } from './AddMenu'
import { NavBar, Sheet } from './ui'
import { t } from '../lib/i18n'

/**
 * Opens the vehicle switcher sheet. Renders as a black round button by default,
 * or wraps `children` (e.g. the large title) when given.
 */
export function VehicleSwitcher({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  const vehicles = useStore((d) => d.vehicles)
  const activeId = useStore((d) => d.settings.activeVehicleId)
  const unit = useStore((d) => d.settings.distanceUnit)
  const active = vehicles.find((v) => v.id === activeId) ?? vehicles[0]
  if (!active) return null

  return (
    <>
      <button
        className={children ? 'title-switch' : 'circle-btn solid'}
        onClick={() => {
          haptic.tap()
          setOpen(true)
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={children ? undefined : t('{name}. Switch vehicle', { name: active.name })}
      >
        {children ?? <Icon name={vehicleIcon(active.type)} size={24} />}
        {children && (
          <span className="title-chev" aria-hidden="true">
            <Icon name="chevDown" size={22} stroke={2.2} />
          </span>
        )}
        {children && <span className="sr-only">. {t('Switch vehicle')}</span>}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label={t('Your vehicles')}>
        <h2 className="sheet-title">{t('Your vehicles')}</h2>
        <div className="choice-list">
          {vehicles.map((v) => (
            <button
              key={v.id}
              className="choice"
              aria-current={v.id === active.id ? 'true' : undefined}
              onClick={() => {
                if (v.id !== active.id) haptic.select()
                updateSettings({ activeVehicleId: v.id })
                setOpen(false)
              }}
            >
              <span className="rf-icon">
                <Icon name={vehicleIcon(v.type)} size={22} />
              </span>
              <span className="grow">
                <div className="t">{v.name}</div>
                <div className="s num">
                  {num(currentOdometer(getState(), v))} {unit}
                  {v.plate ? ` · ${v.plate}` : ''}
                </div>
              </span>
              {v.id === active.id && <Icon name="check" size={20} />}
            </button>
          ))}
        </div>
        <div className="sheet-actions" style={{ marginTop: 16 }}>
          <button
            className="btn btn-primary btn-block"
            onClick={() => {
              setOpen(false)
              go('/vehicle/new')
            }}
          >
            <Icon name="plus" size={18} /> {t('Add vehicle')}
          </button>
          <button
            className="btn btn-secondary btn-block"
            onClick={() => {
              setOpen(false)
              go('/vehicles')
            }}
          >
            {t('Manage vehicles')}
          </button>
        </div>
      </Sheet>
    </>
  )
}

export function useActiveVehicle() {
  const vehicles = useStore((d) => d.vehicles)
  const activeId = useStore((d) => d.settings.activeVehicleId)
  return vehicles.find((v) => v.id === activeId) ?? vehicles[0] ?? null
}

/** Shared tab-screen header on a glass nav bar: [● vehicle]  title  [+ add] */
export function TabHeader({ title }: { title?: string }) {
  return (
    <NavBar
      title={title}
      left={<VehicleSwitcher />}
      right={<AddMenu />}
    />
  )
}

