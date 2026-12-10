import { useRef, type ReactNode } from 'react'
import { Icon, Logo, type IconName } from '../components/Icon'
import { NavBar, Switch, confirm, toast } from '../components/ui'
import { haptic } from '../lib/haptics'
import {
  applyRestore,
  backupNow,
  connectDrive,
  disconnectDrive,
  exportToDevice,
  fetchRemote,
  getSync,
  googleConfigured,
  hasPendingChanges,
  readBackupFile,
  useSync,
} from '../lib/backup'
import { CURRENCIES } from '../lib/format'
import { go } from '../lib/router'
import { getState, updateSettings, useStore } from '../lib/store'
import type { AppData, DistanceUnit, Theme, VolumeUnit } from '../types'

const ago = (t?: number) => {
  if (!t) return 'never'
  const m = Math.round((Date.now() - t) / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m} min ago`
  const h = Math.round(m / 60)
  if (h < 24) return `${h} h ago`
  return new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

const summary = (d: AppData) =>
  `${d.vehicles.length} vehicle${d.vehicles.length === 1 ? '' : 's'}, ${d.fuel.length} fill-ups, ${d.services.length} services`

/** Restore helpers shared with the welcome screen. */
export function useRestore() {
  const fileRef = useRef<HTMLInputElement>(null)

  const confirmAndApply = async (data: AppData, source: string) => {
    const current = getState()
    const hasLocal = current.vehicles.length > 0
    const ok = await confirm({
      title: `Restore from ${source}?`,
      text: `Backup contains ${summary(data)}.${hasLocal ? ' Everything currently on this device will be replaced.' : ''}`,
      confirm: 'Restore',
      danger: hasLocal,
    })
    if (!ok) return false
    applyRestore(data)
    toast('Restored')
    return true
  }

  const fromDrive = async () => {
    try {
      if (!getSync().connected) {
        const r = await connectDrive()
        if (!r.remoteExists) {
          toast('No backup found in your Drive yet', false)
          return false
        }
      }
      const remote = await fetchRemote()
      if (!remote) {
        toast('No backup found in your Drive yet', false)
        return false
      }
      return confirmAndApply(remote.data, 'Google Drive')
    } catch (e) {
      toast((e as Error).message, false)
      return false
    }
  }

  const fromFile = () => fileRef.current?.click()

  const fileInput = (
    <input
      ref={fileRef}
      type="file"
      accept="application/json,.json"
      hidden
      onChange={async (e) => {
        const f = e.target.files?.[0]
        e.target.value = ''
        if (!f) return
        try {
          const data = await readBackupFile(f)
          await confirmAndApply(data, 'file')
        } catch (err) {
          toast((err as Error).message, false)
        }
      }}
    />
  )

  return { fromDrive, fromFile, fileInput }
}

export function Settings() {
  const s = useStore((d) => d.settings)
  const data = useStore((d) => d)
  const sync = useSync()
  const { fromDrive, fromFile, fileInput } = useRestore()
  const pending = hasPendingChanges(data)
  const configured = googleConfigured()

  const connect = async () => {
    try {
      const r = await connectDrive()
      if (r.remoteExists && getState().updatedAt === 0) {
        await fromDrive()
      } else if (r.remoteExists) {
        const ok = await confirm({
          title: 'A backup already exists',
          text: 'Your Drive already has a ZenRide backup. Restore it to this device, or overwrite it with what is on this device?',
          confirm: 'Restore from Drive',
        })
        if (ok) await fromDrive()
        else if (await backupNow()) toast('Backed up to Google Drive')
      } else if (await backupNow()) toast('Backed up to Google Drive')
    } catch (e) {
      toast((e as Error).message, false)
    }
  }

  const status = !sync.connected
    ? 'Not connected'
    : sync.busy
      ? 'Syncing…'
      : sync.error
        ? sync.error
        : pending
          ? 'Changes waiting to back up'
          : `Backed up ${ago(sync.lastBackupAt)}`

  return (
    <div className="screen">
      <NavBar title="Settings" left={<Logo height={24} />} />
      <h1 className="headline">
        App <b>Settings</b>
      </h1>
      {fileInput}

      <section className="pcard sky">
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name="cloud" size={22} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <div className="title" style={{ display: 'block' }}>
              {sync.connected ? 'Google Drive' : 'Back up to Drive'}
            </div>
            <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {sync.connected ? sync.email || 'Connected' : configured ? 'Keep your log safe if you lose your phone' : 'Not configured in this build'}
            </div>
          </span>
          {sync.connected && (
            <span className={`tag${sync.error ? ' due' : ''}`}>{sync.busy ? 'Syncing' : sync.error ? 'Error' : pending ? 'Pending' : 'Synced'}</span>
          )}
        </div>
        {sync.connected && !sync.error && (
          <p className="small muted" style={{ marginTop: 14 }}>
            {status}
          </p>
        )}
        {sync.error && (
          <p className="drive-error" role="alert">
            <Icon name="alert" size={18} />
            <span>{sync.error}</span>
          </p>
        )}
        <div className="row-actions">
          {sync.connected ? (
            <>
              <button className="btn btn-dark" disabled={sync.busy} onClick={async () => (await backupNow()) && toast('Backed up')}>
                Back up now
              </button>
              <button className="btn btn-secondary" disabled={sync.busy} onClick={fromDrive}>
                Restore
              </button>
            </>
          ) : (
            <button className="btn btn-dark" disabled={!configured || sync.busy} onClick={connect}>
              Connect Google Drive
            </button>
          )}
        </div>
      </section>

      {sync.connected && (
        <Group foot="Saved as ZenRide/zenride-backup.json in your Drive. ZenRide can only see files it created.">
          <div className="ios-row" onClick={() => updateSettings({ autoBackup: !s.autoBackup })} role="presentation">
            <Ico icon="upload" bg="#248A3D" />
            <span className="grow">
              <div className="t">Back up automatically</div>
            </span>
            <Switch checked={s.autoBackup} onChange={(v) => updateSettings({ autoBackup: v })} label="Back up automatically" />
          </div>
          <button
            className="ios-row danger"
            onClick={async () => {
              if (await confirm({ title: 'Disconnect Google Drive?', text: 'Your backup stays in Drive. This device will stop backing up.', confirm: 'Disconnect', danger: true })) {
                await disconnectDrive()
                toast('Disconnected')
              }
            }}
          >
            <Ico icon="logout" bg="#D70015" />
            <span className="grow">
              <div className="t">Disconnect Google Drive</div>
            </span>
          </button>
        </Group>
      )}

      <Group label="On this device" foot="A backup file is a plain .json copy of everything. Importing replaces what's on this device.">
        <Row icon="upload" bg="#0062CC" title="Export backup file" onClick={() => exportToDevice().catch((e) => toast((e as Error).message, false))} />
        <Row icon="download" bg="#5856D6" title="Import backup file" onClick={fromFile} />
      </Group>

      <Group label="Units & display" foot="Changing units relabels your numbers; it does not convert past entries.">
        <PickRow icon={<b>{s.currency.trim()}</b>} bg="#248A3D" label="Currency" value={s.currency} options={CURRENCIES} onChange={(v) => updateSettings({ currency: v })} />
        <PickRow<DistanceUnit>
          icon="ruler"
          bg="#C93400"
          label="Distance"
          value={s.distanceUnit}
          options={[
            { value: 'km', label: 'Kilometres' },
            { value: 'mi', label: 'Miles' },
          ]}
          onChange={(v) => updateSettings({ distanceUnit: v })}
        />
        <PickRow<VolumeUnit>
          icon="drop"
          bg="#0062CC"
          label="Fuel volume"
          value={s.volumeUnit}
          options={[
            { value: 'L', label: 'Litres' },
            { value: 'gal', label: 'Gallons' },
          ]}
          onChange={(v) => updateSettings({ volumeUnit: v })}
        />
        <PickRow<Theme>
          icon="palette"
          bg="#8944AB"
          label="Appearance"
          value={s.theme}
          options={[
            { value: 'system', label: 'Automatic' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
          ]}
          onChange={(v) => updateSettings({ theme: v })}
        />
      </Group>

      <Group label="Garage">
        <Row icon="bike" bg="#111111" title="Vehicles" value={String(data.vehicles.length)} onClick={() => go('/vehicles')} />
      </Group>

      <Group label="About">
        <Row icon="info" bg="#6C6C70" title="Website" value="zen.thenurulamin.com" onClick={() => window.open('https://zen.thenurulamin.com', '_blank')} />
        <Row icon="note" bg="#6C6C70" title="Privacy policy" onClick={() => window.open('https://zen.thenurulamin.com/privacy', '_blank')} />
      </Group>

      <p className="small muted" style={{ marginTop: 28, textAlign: 'center' }}>
        ZenRide {__APP_VERSION__}
        <br />
        Your data stays on your device and in your own Drive.
      </p>
    </div>
  )
}

function Group({ label, foot, children }: { label?: string; foot?: string; children: ReactNode }) {
  return (
    <section className="group">
      {label && <h2 className="group-label">{label}</h2>}
      <div className="ios-group">{children}</div>
      {foot && <p className="group-foot">{foot}</p>}
    </section>
  )
}

/** iOS Settings-style coloured icon square. */
function Ico({ icon, bg }: { icon: IconName | ReactNode; bg: string }) {
  return (
    <span className="ico" style={{ background: bg }} aria-hidden="true">
      {typeof icon === 'string' ? <Icon name={icon as IconName} size={18} stroke={1.9} /> : icon}
    </span>
  )
}

function Row({ icon, bg, title, value, onClick }: { icon: IconName; bg: string; title: string; value?: string; onClick: () => void }) {
  return (
    <button className="ios-row" onClick={onClick}>
      <Ico icon={icon} bg={bg} />
      <span className="grow">
        <div className="t">{title}</div>
      </span>
      <span className="value">
        {value}
        <span className="chev">
          <Icon name="chevRight" size={18} />
        </span>
      </span>
    </button>
  )
}

function PickRow<T extends string>({
  icon,
  bg,
  label,
  value,
  options,
  onChange,
}: {
  icon: IconName | ReactNode
  bg: string
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
}) {
  return (
    <label className="ios-row">
      <Ico icon={icon} bg={bg} />
      <span className="grow">
        <div className="t">{label}</div>
      </span>
      <span className="value">
        {options.find((o) => o.value === value)?.label}
        <span className="chev">
          <Icon name="chevDown" size={16} />
        </span>
      </span>
      <select
        value={value}
        onChange={(e) => {
          haptic.select()
          onChange(e.target.value as T)
        }}
        aria-label={label}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
