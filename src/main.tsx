import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App'
import './index.css'
import { startAutoBackup } from './lib/backup'
import { warmUp } from './lib/google-auth'
import { wireBackButton, wireDeepLinks } from './lib/native'
import { startNotifications } from './lib/notify'
import { countHomeScreenInstall } from './lib/install'
import { go } from './lib/router'
import { loadRecorder } from './lib/recorder'
import { loadStore } from './lib/store'
import { startWidget } from './lib/widget'

const demo = location.pathname.startsWith('/app') && new URLSearchParams(location.search).has('demo')

loadStore().then(async () => {
  if (demo) {
    const { seedDemo } = await import('./lib/demo')
    const q = location.search
    seedDemo(q.includes('dark') ? 'dark' : q.includes('light') ? 'light' : 'system')
    return
  }
  loadRecorder()
  startAutoBackup()
  warmUp()
  startNotifications(go)
  startWidget()
  wireDeepLinks(go)
})
wireBackButton()
if (!demo) countHomeScreenInstall()

// Service worker only for the hosted PWA — the native app ships its files locally.
if (!Capacitor.isNativePlatform() && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
