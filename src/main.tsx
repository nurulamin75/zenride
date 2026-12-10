import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import App from './App'
import './index.css'
import { startAutoBackup } from './lib/backup'
import { warmUp } from './lib/google-auth'
import { wireBackButton } from './lib/native'
import { loadStore } from './lib/store'

loadStore().then(async () => {
  if (import.meta.env.DEV && location.search.includes('demo')) {
    const { seedDemo } = await import('./lib/demo')
    seedDemo(location.search.includes('system') ? 'system' : location.search.includes('dark') ? 'dark' : 'light')
  }
  startAutoBackup()
  warmUp()
})
wireBackButton()

// Service worker only for the hosted PWA — the native app ships its files locally.
if (!Capacitor.isNativePlatform() && import.meta.env.PROD) {
  import('virtual:pwa-register').then(({ registerSW }) => registerSW({ immediate: true }))
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
