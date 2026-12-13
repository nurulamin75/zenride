import { Capacitor } from '@capacitor/core'
import type { AppData } from '../types'
import { estimatedDueDate, oilReminder, otherReminders } from './calc'
import { addDays, docLabel, serviceLabel } from './format'
import { t } from './i18n'
import { getState, onDataChange, updateSettings } from './store'

interface Planned {
  key: string
  at: Date
  title: string
  body: string
  route: string
}

const IDLE_DAYS = 14
// Android allows a few hundred pending alarms per app; stay well clear.
const MAX = 60

export const notificationsSupported = () => Capacitor.isNativePlatform()

const plugin = () => import('@capacitor/local-notifications')

const at = (date: string, hour: number) => {
  const [y, m, d] = date.split('-').map(Number)
  return new Date(y, m - 1, d, hour)
}

/** Stable 31-bit ID per reminder, so rescheduling replaces rather than duplicates. */
const idOf = (key: string) => {
  let h = 0
  for (let i = 0; i < key.length; i++) h = (Math.imul(31, h) + key.charCodeAt(i)) | 0
  return Math.abs(h) || 1
}

function plan(d: AppData, now = new Date()): Planned[] {
  const out: Planned[] = []
  for (const v of d.vehicles) {
    for (const r of [oilReminder(d, v), ...otherReminders(d, v)]) {
      if (r.state === 'unknown') continue
      const due = [r.dueDate, estimatedDueDate(d, r)].filter((x): x is string => Boolean(x)).sort()[0]
      if (!due) continue
      const vars = { service: serviceLabel(r.kind), name: v.name }
      const route = `/service/new?kind=${r.kind}`
      out.push({ key: `svc:${v.id}:${r.kind}:soon`, at: at(addDays(due, -3), 9), title: t('{service} due soon', vars), body: t('{name} needs it in about 3 days.', vars), route })
      out.push({ key: `svc:${v.id}:${r.kind}`, at: at(due, 9), title: t('{service} due today', vars), body: t('Time to look after {name}.', vars), route })
    }
    const lastFill = d.fuel
      .filter((f) => f.vehicleId === v.id)
      .map((f) => f.date)
      .sort()
      .at(-1)
    if (lastFill) {
      out.push({
        key: `idle:${v.id}`,
        at: at(addDays(lastFill, IDLE_DAYS), 19),
        title: t('No fill-up logged in 2 weeks'),
        body: t('Filled up {name} lately? Log it to keep your mileage accurate.', { name: v.name }),
        route: '/fuel/new',
      })
    }
  }
  for (const doc of d.docs) {
    if (!doc.expiresOn) continue
    const vars = { doc: doc.title || docLabel(doc.kind) }
    const route = `/document/${doc.id}`
    out.push({ key: `doc:${doc.id}:soon`, at: at(addDays(doc.expiresOn, -14), 10), title: t('{doc} expires in 2 weeks', vars), body: t('Renew it before the date to avoid a fine.'), route })
    out.push({ key: `doc:${doc.id}`, at: at(doc.expiresOn, 10), title: t('{doc} expires today', vars), body: t('Renew it today to avoid a fine.'), route })
  }
  return out
    .filter((p) => p.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, MAX)
}

async function reschedule(d: AppData) {
  const { LocalNotifications: ln } = await plugin()
  const pending = await ln.getPending()
  if (pending.notifications.length) await ln.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) })
  if (!d.settings.notifications) return
  const list = plan(d)
  if (!list.length) return
  await ln.schedule({
    notifications: list.map((p) => ({
      id: idOf(p.key),
      title: p.title,
      body: p.body,
      schedule: { at: p.at },
      // Exact alarms need a special Android permission and the plugin opens system settings to ask for it.
      isExactNotification: false,
      channelId: 'reminders',
      smallIcon: 'ic_stat_zenride',
      extra: { route: p.route },
    })),
  })
}

/** Asks for permission and turns reminders on. Returns false if the rider declined. */
export async function enableNotifications() {
  const { LocalNotifications: ln } = await plugin()
  let { display } = await ln.checkPermissions()
  if (display !== 'granted') display = (await ln.requestPermissions()).display
  if (display !== 'granted') return false
  updateSettings({ notifications: true })
  return true
}

let timer: ReturnType<typeof setTimeout> | undefined

/** Keeps scheduled reminders in step with the log, and opens the right screen when one is tapped. */
export async function startNotifications(open: (route: string) => void) {
  if (!notificationsSupported()) return
  const { LocalNotifications: ln } = await plugin()
  if (Capacitor.getPlatform() === 'android') {
    await ln.createChannel({ id: 'reminders', name: t('Reminders'), importance: 4 }).catch(() => {})
  }
  ln.addListener('localNotificationActionPerformed', (e) => {
    const route = e.notification.extra?.route
    if (typeof route === 'string') open(route)
  })
  const run = () => reschedule(getState()).catch((e) => console.error('Scheduling reminders failed', e))
  onDataChange(() => {
    clearTimeout(timer)
    timer = setTimeout(run, 2000)
  })
  // Estimated due dates move as the days pass, so refresh on every launch.
  run()
}
