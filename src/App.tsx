import { useEffect, useSyncExternalStore } from 'react'
import { TabBar, type Tab } from './components/TabBar'
import { ConfirmHost, ToastHost } from './components/ui'
import { setStatusBar } from './lib/native'
import { useSync } from './lib/backup'
import { match, navKind, useRoute } from './lib/router'
import { isReady, subscribe, useStore } from './lib/store'
import { FuelForm } from './screens/FuelForm'
import { History } from './screens/History'
import { Home } from './screens/Home'
import { Insights } from './screens/Insights'
import { ServiceForm } from './screens/ServiceForm'
import { Settings } from './screens/Settings'
import { Garage, VehicleForm } from './screens/VehicleForm'
import { Welcome } from './screens/Welcome'

const TABS: Tab[] = [
  { path: '/', label: 'Home', icon: 'home', iconOn: 'homeFilled' },
  { path: '/log', label: 'Log', icon: 'list', iconOn: 'listFilled' },
  { path: '/insights', label: 'Insights', icon: 'pie', iconOn: 'pieFilled' },
  { path: '/settings', label: 'Settings', icon: 'settings', iconOn: 'settingsFilled' },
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

export default function App() {
  const ready = useSyncExternalStore(subscribe, isReady)
  const hasVehicles = useStore((d) => d.vehicles.length > 0)
  const path = useRoute()
  const sync = useSync()
  useTheme()
  // Badge only for critical information (Apple HIG): a failed backup.
  const tabsWithBadge = sync.error ? TABS.map((t) => (t.path === '/settings' ? { ...t, badge: '!' } : t)) : TABS

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])

  if (!ready) return null

  let screen: React.ReactNode
  let tabs = false
  let p: Record<string, string> | null

  if (path === '/settings') {
    screen = <Settings />
    tabs = hasVehicles
  } else if (path === '/vehicle/first' || (!hasVehicles && path === '/vehicle/new')) {
    screen = <VehicleForm first />
  } else if (!hasVehicles) {
    screen = <Welcome />
  } else if (path === '/') {
    screen = <Home />
    tabs = true
  } else if (path === '/log') {
    screen = <History />
    tabs = true
  } else if (path === '/insights') {
    screen = <Insights />
    tabs = true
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
  } else {
    screen = <Home />
    tabs = true
  }

  return (
    <div className="app">
      <main key={path} className={navKind()}>
        {screen}
      </main>
      {tabs && <TabBar tabs={tabsWithBadge} path={path} />}
      <ConfirmHost />
      <ToastHost />
    </div>
  )
}
