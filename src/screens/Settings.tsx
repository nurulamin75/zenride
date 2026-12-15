import { useRef, type ReactNode } from 'react'
import { Icon, Logo, type IconName } from '../components/Icon'
import { NavBar, Switch, TopBar, confirm, toast } from '../components/ui'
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
import { CONTACT_EMAIL } from '../config'
import { exportCsv } from '../lib/csv'
import { CURRENCIES, FUEL_TYPES, fuelLabel, mainFuel, translated } from '../lib/format'
import { t, tn } from '../lib/i18n'
import { enableNotifications, notificationsSupported } from '../lib/notify'
import { go } from '../lib/router'
import { getState, saveVehicle, updateSettings, useStore } from '../lib/store'
import { useActiveVehicle } from '../components/VehiclePicker'
import type { AppData, DistanceUnit, FuelType, Language, Theme, VolumeUnit } from '../types'

const feedbackMailto = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('ZenRide feedback')}`

const ago = (ts?: number) => {
  if (!ts) return t('never')
  const m = Math.round((Date.now() - ts) / 60000)
  if (m < 1) return t('just now')
  if (m < 60) return t('{n} min ago', { n: m })
  const h = Math.round(m / 60)
  if (h < 24) return t('{n} h ago', { n: h })
  return new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

const summary = (d: AppData) =>
  [
    tn(d.vehicles.length, '{n} vehicle', '{n} vehicles'),
    tn(d.fuel.length, '{n} fill-up', '{n} fill-ups'),
    tn(d.services.length + d.expenses.length, '{n} service or expense', '{n} services and expenses'),
  ].join(', ')

/** Restore helpers shared with the welcome screen. */
export function useRestore() {
  const fileRef = useRef<HTMLInputElement>(null)

  const confirmAndApply = async (data: AppData, source: string) => {
    const hasLocal = getState().vehicles.length > 0
    const ok = await confirm({
      title: t('Restore from {source}?', { source }),
      text: `${t('Backup contains {summary}.', { summary: summary(data) })}${hasLocal ? ` ${t('It is combined with this device. Nothing here is lost; the newest edit of each entry wins.')}` : ''}`,
      confirm: hasLocal ? t('Combine') : t('Restore'),
    })
    if (!ok) return false
    applyRestore(data)
    toast(t('Restored'))
    return true
  }

  const fromDrive = async () => {
    try {
      if (!getSync().connected) {
        const r = await connectDrive()
        if (!r.remoteExists) {
          toast(t('No backup found in your Drive yet'), false)
          return false
        }
      }
      const remote = await fetchRemote()
      if (!remote) {
        toast(t('No backup found in your Drive yet'), false)
        return false
      }
      return confirmAndApply(remote.data, t('Google Drive'))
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
          await confirmAndApply(data, t('file'))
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
  const { fromDrive } = useRestore()
  const pending = hasPendingChanges(data)
  const configured = googleConfigured()
  const fail = (e: unknown) => toast((e as Error).message, false)

  const connect = async () => {
    try {
      const r = await connectDrive()
      if (await backupNow()) toast(r.remoteExists ? t('Combined with your Drive backup') : t('Backed up to Google Drive'))
    } catch (e) {
      fail(e)
    }
  }

  const status = !sync.connected
    ? t('Not connected')
    : sync.busy
      ? t('Syncing…')
      : sync.error
        ? sync.error
        : pending
          ? t('Changes waiting to back up')
          : t('Backed up {when}', { when: ago(sync.lastBackupAt) })

  return (
    <div className="screen">
      <NavBar title={t('Settings')} left={<Logo height={24} />} />
      <h1 className="headline">
        {t('App')} <b>{t('Settings')}</b>
      </h1>
      <section className="pcard sky">
        <div className="pcard-head">
          <span className="bubble" aria-hidden="true">
            <Icon name="cloud" size={22} />
          </span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <div className="title" style={{ display: 'block' }}>
              {sync.connected ? t('Google Drive') : t('Back up to Drive')}
            </div>
            <div className="small muted" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {sync.connected ? sync.email || t('Connected') : configured ? t('Keep your log safe and in step across devices') : t('Not configured in this build')}
            </div>
          </span>
          {sync.connected && (
            <span className={`tag${sync.error ? ' due' : ''}`}>{sync.busy ? t('Syncing') : sync.error ? t('Error') : pending ? t('Pending') : t('Synced')}</span>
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
              <button className="btn btn-dark" disabled={sync.busy} onClick={async () => (await backupNow()) && toast(t('Synced'))}>
                {t('Sync now')}
              </button>
              <button className="btn btn-secondary" disabled={sync.busy} onClick={fromDrive}>
                {t('Restore')}
              </button>
            </>
          ) : (
            <button className="btn btn-dark" disabled={!configured || sync.busy} onClick={connect}>
              {t('Connect Google Drive')}
            </button>
          )}
        </div>
      </section>

      {sync.connected && (
        <Group>
          <SwitchRow icon="upload" bg="#248A3D" title={t('Back up automatically')} checked={s.autoBackup} onChange={(v) => updateSettings({ autoBackup: v })} />
          <button
            className="ios-row danger"
            onClick={async () => {
              if (await confirm({ title: t('Disconnect Google Drive?'), text: t('Your backup stays in Drive. This device will stop backing up.'), confirm: t('Disconnect'), danger: true })) {
                await disconnectDrive()
                toast(t('Disconnected'))
              }
            }}
          >
            <Ico icon="logout" bg="#D70015" />
            <span className="grow">
              <div className="t">{t('Disconnect Google Drive')}</div>
            </span>
          </button>
        </Group>
      )}

      <Group>
        <Row icon="settings" bg="#0062CC" title={t('Configuration')} onClick={() => go('/settings/configuration')} />
        <Row icon="download" bg="#5856D6" title={t('Backup')} onClick={() => go('/settings/backup')} />
      </Group>

      <Group label={t('Garage')}>
        <Row icon="bike" bg="#111111" title={t('Vehicles')} value={String(data.vehicles.length)} onClick={() => go('/vehicles')} />
        <Row icon="docs" bg="#0062CC" title={t('Documents')} value={String(data.docs.length)} onClick={() => go('/documents')} />
      </Group>

      <Group label={t('About')}>
        <Row icon="info" bg="#6C6C70" title={t('Website')} value="zen.thenurulamin.com" onClick={() => window.open('https://zen.thenurulamin.com', '_blank')} />
        <Row icon="note" bg="#6C6C70" title={t('Privacy policy')} onClick={() => window.open('https://zen.thenurulamin.com/privacy', '_blank')} />
        <Row
          icon="mail"
          bg="#0062CC"
          title={t('Send feedback')}
          value={CONTACT_EMAIL}
          onClick={() => window.open(feedbackMailto)}
        />
      </Group>

      <p className="small muted" style={{ marginTop: 28, textAlign: 'center' }}>
        ZenRide {__APP_VERSION__}
      </p>
    </div>
  )
}

export function Configuration() {
  const s = useStore((d) => d.settings)
  const vehicle = useActiveVehicle()

  const toggleNotifications = async (on: boolean) => {
    if (!on) return updateSettings({ notifications: false })
    if (!(await enableNotifications())) toast(t('Allow notifications for ZenRide in your phone settings.'), false)
  }

  return (
    <div className="screen bare">
      <TopBar title={t('Configuration')} />
      {vehicle && (
        <Group label={t('Fuel · {name}', { name: vehicle.name })}>
          <PickRow<FuelType>
            icon="fuel"
            bg="#C93400"
            label={t('Fuel type')}
            value={mainFuel(vehicle)}
            options={translated(FUEL_TYPES)}
            onChange={(v) => {
              saveVehicle({ ...vehicle, fuelType: v, fuelType2: vehicle.fuelType2 === v ? undefined : vehicle.fuelType2 })
              toast(t('{name} now runs on {fuel}', { name: vehicle.name, fuel: fuelLabel(v) }))
            }}
          />
          <PickRow<FuelType | ''>
            icon="drop"
            bg="#248A3D"
            label={t('Also runs on')}
            value={vehicle.fuelType2 ?? ''}
            options={[{ value: '', label: t('Nothing else') }, ...translated(FUEL_TYPES).filter((o) => o.value !== mainFuel(vehicle))]}
            onChange={(v) => saveVehicle({ ...vehicle, fuelType2: v || undefined })}
          />
        </Group>
      )}

      <Group label={t('Units & display')}>
        <PickRow<Language>
          icon="language"
          bg="#0062CC"
          label={t('Language')}
          value={s.language}
          options={[
            { value: 'en', label: 'English' },
            { value: 'bn', label: 'বাংলা' },
          ]}
          onChange={(v) => updateSettings({ language: v })}
        />
        <PickRow icon={<b>{s.currency.trim()}</b>} bg="#248A3D" label={t('Currency')} value={s.currency} options={translated(CURRENCIES)} onChange={(v) => updateSettings({ currency: v })} />
        <PickRow<DistanceUnit>
          icon="ruler"
          bg="#C93400"
          label={t('Distance')}
          value={s.distanceUnit}
          options={[
            { value: 'km', label: t('Kilometres') },
            { value: 'mi', label: t('Miles') },
          ]}
          onChange={(v) => updateSettings({ distanceUnit: v })}
        />
        <PickRow<VolumeUnit>
          icon="drop"
          bg="#0062CC"
          label={t('Fuel volume')}
          value={s.volumeUnit}
          options={[
            { value: 'L', label: t('Litres') },
            { value: 'gal', label: t('Gallons') },
          ]}
          onChange={(v) => updateSettings({ volumeUnit: v })}
        />
        <PickRow<Theme>
          icon="palette"
          bg="#8944AB"
          label={t('Appearance')}
          value={s.theme}
          options={[
            { value: 'system', label: t('Automatic') },
            { value: 'light', label: t('Light') },
            { value: 'dark', label: t('Dark') },
          ]}
          onChange={(v) => updateSettings({ theme: v })}
        />
      </Group>

      {notificationsSupported() && (
        <Group label={t('Reminders')} foot={t('Service due dates (estimated from how much you ride), paper renewals, and a nudge if you forget to log fuel.')}>
          <SwitchRow icon="bell" bg="#D70015" title={t('Notifications')} checked={s.notifications} onChange={toggleNotifications} />
        </Group>
      )}
    </div>
  )
}

export function BackupSettings() {
  const { fromFile, fileInput } = useRestore()
  const fail = (e: unknown) => toast((e as Error).message, false)

  return (
    <div className="screen bare">
      <TopBar title={t('Backup')} />
      {fileInput}
      <Group label={t('On this device')}>
        <Row icon="upload" bg="#0062CC" title={t('Export backup file')} onClick={() => exportToDevice().catch(fail)} />
        <Row icon="download" bg="#5856D6" title={t('Import backup or shared vehicle')} onClick={fromFile} />
        <Row icon="table" bg="#248A3D" title={t('Export CSV')} onClick={() => exportCsv(getState()).catch(fail)} />
      </Group>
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

function SwitchRow({ icon, bg, title, checked, onChange }: { icon: IconName; bg: string; title: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="ios-row" onClick={() => onChange(!checked)} role="presentation">
      <Ico icon={icon} bg={bg} />
      <span className="grow">
        <div className="t">{title}</div>
      </span>
      <Switch checked={checked} onChange={onChange} label={title} />
    </div>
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
