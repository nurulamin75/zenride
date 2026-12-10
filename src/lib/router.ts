import { useSyncExternalStore } from 'react'

// Hash routing: works on Vercel, inside the Capacitor WebView, and gives
// Android's hardware back button real history for free.

const read = () => (location.hash.replace(/^#/, '') || '/').split('?')[0]

function subscribe(cb: () => void) {
  window.addEventListener('hashchange', cb)
  return () => window.removeEventListener('hashchange', cb)
}

export function useRoute() {
  return useSyncExternalStore(subscribe, read)
}

/** Query params of the current hash route, e.g. #/service/new?kind=engine_oil */
export function query() {
  return new URLSearchParams(location.hash.split('?')[1] ?? '')
}

const depth = () => (history.state as { d?: number } | null)?.d ?? 0

/** How the last navigation happened, so screens can animate like iOS push/pop. */
export type NavKind = 'push' | 'pop' | 'swap'
let lastNav: NavKind = 'swap'
export const navKind = () => lastNav
window.addEventListener('popstate', () => {
  lastNav = 'pop'
})

export function go(path: string, opts: { replace?: boolean } = {}) {
  lastNav = opts.replace ? 'swap' : 'push'
  if (opts.replace) history.replaceState({ d: depth() }, '', `#${path}`)
  else history.pushState({ d: depth() + 1 }, '', `#${path}`)
  window.dispatchEvent(new HashChangeEvent('hashchange'))
}

/** Go back within the app; if we were deep-linked, land on the fallback instead of leaving. */
export function back(fallback = '/') {
  if (depth() > 0) history.back()
  else go(fallback, { replace: true })
}

export function match(pattern: string, path: string): Record<string, string> | null {
  const p = pattern.split('/')
  const a = path.split('/')
  if (p.length !== a.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i])
    else if (p[i] !== a[i]) return null
  }
  return params
}
