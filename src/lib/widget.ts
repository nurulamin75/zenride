import { Capacitor, registerPlugin } from '@capacitor/core'
import type { AppData } from '../types'
import { oilReminder, vehicleStats } from './calc'
import { econUnit, num } from './format'
import { t } from './i18n'
import { getState, onDataChange } from './store'

interface WidgetData {
  title: string
  odometer: string
  line1: string
  line2: string
  action: string
}

/** Native side: android/app/src/main/java/com/zenride/app/WidgetPlugin.java */
const ZenWidget = registerPlugin<{ update(data: WidgetData): Promise<void> }>('ZenWidget')

function summary(d: AppData): WidgetData | null {
  const v = d.vehicles.find((x) => x.id === d.settings.activeVehicleId) ?? d.vehicles[0]
  if (!v) return null
  const s = d.settings
  const stats = vehicleStats(d, v)
  const oil = oilReminder(d, v)
  const left = oil.remainingDistance
  return {
    title: v.name,
    odometer: `${num(stats.odometer)} ${s.distanceUnit}`,
    line1:
      oil.state === 'unknown'
        ? t('Oil change not logged')
        : oil.state === 'due'
          ? t('Oil change due')
          : left != null
            ? t('Oil: {n} {u} left', { n: num(left), u: s.distanceUnit })
            : t('Oil: {n} days left', { n: oil.remainingDays ?? 0 }),
    line2: stats.avgEconomy != null ? t('Avg {n} {u}', { n: num(stats.avgEconomy, 1), u: econUnit(s, stats.fuelType) }) : '',
    action: t('+ Fuel'),
  }
}

let timer: ReturnType<typeof setTimeout> | undefined

export function startWidget() {
  if (Capacitor.getPlatform() !== 'android') return
  const push = () => {
    const data = summary(getState())
    if (data) ZenWidget.update(data).catch(() => {})
  }
  onDataChange(() => {
    clearTimeout(timer)
    timer = setTimeout(push, 1000)
  })
  push()
}
