import { useEffect, useSyncExternalStore } from 'react'
import { TabBar, type Tab } from './components/TabBar'
import { ConfirmHost, ToastHost } from './components/ui'
import { setStatusBar } from './lib/native'
import { useSync } from './lib/backup'
import { match, navKind, useRoute } from './lib/router'
import { t } from './lib/i18n'
import { isReady, subscribe, useStore } from './lib/store'
import { DocumentForm, Documents } from './screens/Documents'
import { ExpenseForm } from './screens/ExpenseForm'
import { FuelForm } from './screens/FuelForm'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Insights } from './screens/Insights'
import { RideBanner, RideRecorder } from './screens/RideRecorder'
import { Sandbox } from './screens/Sandbox'
import { ServiceForm } from './screens/ServiceForm'
import { BackupSettings, Configuration, Settings } from './screens/Settings'
import { TripForm } from './screens/TripForm'
import { Garage, VehicleForm } from './screens/VehicleForm'
import { Welcome } from './screens/Welcome'

const tabList = (): Tab[] => [
  { path: '/', label: t('Home'), icon: 'home', iconOn: 'homeFilled' },
  { path: '/log', label: t('Log'), icon: 'list', iconOn: 'listFilled' },
  { path: '/insights', label: t('Insights'), icon: 'pie', iconOn: 'pieFilled' },
  { path: '/documents', label: t('Files'), icon: 'docs', iconOn: 'docsFilled' },
  { path: '/settings', label: t('Settings'), icon: 'settings', iconOn: 'settingsFilled' },
]

function useTheme() {
  const theme = useStore((d) => d.settings.theme)
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'system') root.removeAttribute('data-theme')
    else root.setAttribute('data-theme', theme)
    const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', dark ? '#0E0F11' : '#FFFFFF'))
    setStatusBar(dark)
  }, [theme])
}

function useLanguage() {
  const lang = useStore((d) => d.settings.language)
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
  return lang
}

export default function App() {
  const ready = useSyncExternalStore(subscribe, isReady)
  const hasVehicles = useStore((d) => d.vehicles.length > 0)
  const path = useRoute()
  const sync = useSync()
  useTheme()
  const lang = useLanguage()
  // Badge only for critical information (Apple HIG): a failed backup.
  const tabsWithBadge = tabList().map((x) => (sync.error && x.path === '/settings' ? { ...x, badge: '!' } : x))

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])

  if (!ready) return null

  let screen: React.ReactNode
  let tabs = false
  let p: Record<string, string> | null

  if (path === '/settings/configuration') {
    screen = <Configuration />
  } else if (path === '/settings/backup') {
    screen = <BackupSettings />
  } else if (path === '/settings') {
    screen = <Settings />
    tabs = hasVehicles
  } else if (path === '/vehicle/first' || (!hasVehicles && path === '/vehicle/new')) {
    screen = <VehicleForm first />
  } else if (!hasVehicles) {
    screen = <Welcome />
  } else if (path === '/sandbox') {
    screen = <Sandbox />
    tabs = true
  } else if (path === '/') {
    screen = <Home />
    tabs = true
  } else if (path === '/log') {
    screen = <History />
    tabs = true
  } else if (path === '/insights') {
    screen = <Insights />
    tabs = true
  } else if (path === '/documents') {
    screen = <Documents />
    tabs = true
  } else if (path === '/document/new') {
    screen = <DocumentForm key={`new${location.hash}`} />
  } else if ((p = match('/document/:id', path))) {
    screen = <DocumentForm key={p.id} id={p.id} />
  } else if (path === '/vehicles') {
    screen = <Garage />
  } else if (path === '/vehicle/new') {
    screen = <VehicleForm key="new" />
  } else if ((p = match('/vehicle/:id', path))) {
    screen = <VehicleForm key={p.id} id={p.id} />
  } else if (path === '/fuel/new') {
    screen = <FuelForm key="new" />
  } else if ((p = match('/fuel/:id', path))) {
    screen = <FuelForm key={p.id} id={p.id} />
  } else if (path === '/service/new') {
    screen = <ServiceForm key={`new${location.hash}`} />
  } else if ((p = match('/service/:id', path))) {
    screen = <ServiceForm key={p.id} id={p.id} />
  } else if (path === '/expense/new') {
    screen = <ExpenseForm key={`new${location.hash}`} />
  } else if ((p = match('/expense/:id', path))) {
    screen = <ExpenseForm key={p.id} id={p.id} />
  } else if (path === '/trip/record') {
    screen = <RideRecorder />
  } else if (path === '/trip/new') {
    screen = <TripForm key="new" />
  } else if ((p = match('/trip/:id', path))) {
    screen = <TripForm key={p.id} id={p.id} />
  } else {
    screen = <Home />
    tabs = true
  }

  return (
    <div className={`app${tabs ? ' with-tabs' : ''}`}>
      <main key={`${path}:${lang}`} className={navKind()}>
        {screen}
      </main>
      {hasVehicles && path !== '/trip/record' && <RideBanner />}
      {tabs && <TabBar tabs={tabsWithBadge} path={path} />}
      <ConfirmHost />
      <ToastHost />
    </div>
  )
}
