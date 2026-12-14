import { Capacitor } from '@capacitor/core'

const KEY = 'zenride:pwa-counted'

function isAppleTouch() {
  const ua = navigator.userAgent
  const iPadOnDesktopUA = navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1
  return /iPhone|iPad|iPod/.test(ua) || iPadOnDesktopUA
}

function isHomeScreen() {
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia('(display-mode: standalone)').matches || nav.standalone === true
}

/** Count this phone once, the first time ZenRide is opened from the iPhone home screen. */
export function countHomeScreenInstall() {
  if (Capacitor.isNativePlatform() || import.meta.env.DEV) return
  if (!isAppleTouch() || !isHomeScreen()) return
  if (localStorage.getItem(KEY)) return
  fetch('/api/install', { method: 'POST', keepalive: true })
    .then((res) => {
      if (res.ok) localStorage.setItem(KEY, '1')
    })
    .catch(() => {})
}
