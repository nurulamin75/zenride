import { useState } from 'react'
import { hasPendingChanges, useSync } from '../lib/backup'
import { currentOdometer } from '../lib/calc'
import { num } from '../lib/format'
import { go } from '../lib/router'
import { getState, updateSettings, useStore } from '../lib/store'
import { Icon, vehicleIcon } from './Icon'
import { haptic } from '../lib/haptics'
import { NavBar, Sheet } from './ui'

/** Black round button with the active vehicle's icon; opens the switcher sheet. */
export function VehicleSwitcher() {
  const [open, setOpen] = useState(false)
  const vehicles = useStore((d) => d.vehicles)
  const activeId = useStore((d) => d.settings.activeVehicleId)
  const unit = useStore((d) => d.settings.distanceUnit)
  const active = vehicles.find((v) => v.id === activeId) ?? vehicles[0]
  if (!active) return null

  return (
    <>
      <button
        className="circle-btn solid"
        onClick={() => {
          haptic.tap()
          setOpen(true)
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${active.name}. Switch vehicle`}
      >
        <Icon name={vehicleIcon(active.type)} size={24} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} label="Your vehicles">
        <h2 className="sheet-title">Your vehicles</h2>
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
            <Icon name="plus" size={18} /> Add vehicle
          </button>
          <button
            className="btn btn-secondary btn-block"
            onClick={() => {
              setOpen(false)
              go('/vehicles')
            }}
          >
            Manage vehicles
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

/** Shared tab-screen header on a glass nav bar: [● vehicle]  title  [○ backup] [+ action] */
export function TabHeader({ title, action }: { title?: string; action?: { label: string; to: string } }) {
  return (
    <NavBar
      title={title}
      left={<VehicleSwitcher />}
      right={
        <>
          <BackupButton />
          {action && (
            <button className="pill-btn" onClick={() => go(action.to)} aria-label={action.label}>
              <Icon name="plus" size={20} /> {action.label}
            </button>
          )}
        </>
      }
    />
  )
}


function BackupButton() {
  const sync = useSync()
  const data = useStore((d) => d)
  const pending = hasPendingChanges(data)
  // State is shown by the icon shape (not colour alone) and spoken in the label.
  const state = sync.error
    ? { cls: 'err', icon: 'cloudX' as const, text: 'backup failed' }
    : !sync.connected
      ? { cls: '', icon: 'cloudOff' as const, text: 'backup off' }
      : pending || sync.busy
        ? { cls: 'warn', icon: 'cloudUpload' as const, text: 'changes waiting to back up' }
        : { cls: 'on', icon: 'cloudCheck' as const, text: 'backed up' }
  return (
    <button className="circle-btn outline" onClick={() => go('/settings')} aria-label={`Backup: ${state.text}. Open settings`}>
      <Icon name={state.icon} size={22} />
      <span className={`status ${state.cls}`} aria-hidden="true" />
    </button>
  )
}
