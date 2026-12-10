import { useState } from 'react'
import { hasPendingChanges, useSync } from '../lib/backup'
import { currentOdometer } from '../lib/calc'
import { num } from '../lib/format'
import { go } from '../lib/router'
import { getState, updateSettings, useStore } from '../lib/store'
import { Icon, vehicleIcon } from './Icon'
import { Sheet } from './ui'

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
      <button className="circle-btn solid" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label={`Vehicle: ${active.name}. Switch vehicle`}>
        <Icon name={vehicleIcon(active.type)} size={24} />
      </button>
      <Sheet open={open} onClose={() => setOpen(false)}>
        <div className="sheet-title">Your vehicles</div>
        <div className="choice-list">
          {vehicles.map((v) => (
            <button
              key={v.id}
              className="choice"
              aria-current={v.id === active.id}
              onClick={() => {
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

/** Shared tab-screen header: [● vehicle]  ……  [○ backup]  [+ action] */
export function TabHeader({ action }: { action?: { label: string; to: string } }) {
  return (
    <header className="header-row">
      <VehicleSwitcher />
      <span className="spacer" />
      <BackupButton />
      {action && (
        <button className="pill-btn" onClick={() => go(action.to)}>
          <Icon name="plus" size={20} /> {action.label}
        </button>
      )}
    </header>
  )
}


function BackupButton() {
  const sync = useSync()
  const data = useStore((d) => d)
  const pending = hasPendingChanges(data)
  const cls = sync.error ? 'err' : !sync.connected ? '' : pending ? 'warn' : 'on'
  return (
    <button className="circle-btn outline" onClick={() => go('/settings')} aria-label="Backup and settings">
      <Icon name="cloud" size={22} />
      <span className={`status ${cls}`} />
    </button>
  )
}
