import { Capacitor } from '@capacitor/core'

/** Match the native status bar to the app theme (Android/iOS only). */
export async function setStatusBar(dark: boolean) {
  if (!Capacitor.isNativePlatform()) return
  try {
    const { StatusBar, Style } = await import('@capacitor/status-bar')
    await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    if (Capacitor.getPlatform() === 'android') {
      await StatusBar.setBackgroundColor({ color: dark ? '#0E0F11' : '#FFFFFF' })
    }
  } catch {
    /* plugin missing on this platform */
  }
}

/** Opens the share sheet with plain text; on desktops without one, copies it. Returns 'copied' in that case. */
export async function shareText(title: string, text: string) {
  if (Capacitor.isNativePlatform()) {
    const { Share } = await import('@capacitor/share')
    await Share.share({ title, text, dialogTitle: title })
    return 'shared'
  }
  if (navigator.share) {
    try {
      await navigator.share({ title, text })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') throw e
    }
    return 'shared'
  }
  await navigator.clipboard.writeText(text)
  return 'copied'
}

const SCHEME = 'zenride://'

/** Home-screen shortcuts and the widget open zenride://fuel/new and the like. */
export async function wireDeepLinks(open: (route: string) => void) {
  if (!Capacitor.isNativePlatform()) return
  const { App } = await import('@capacitor/app')
  const handle = (url?: string) => url?.startsWith(SCHEME) && open(`/${url.slice(SCHEME.length)}`)
  App.addListener('appUrlOpen', ({ url }) => handle(url))
  handle((await App.getLaunchUrl())?.url)
}

/** Android hardware back: go back in history, or leave the app from a root tab. */
export async function wireBackButton() {
  if (Capacitor.getPlatform() !== 'android') return
  const { App } = await import('@capacitor/app')
  App.addListener('backButton', () => {
    // An open sheet, dialog or menu closes first, like a native app.
    if (document.querySelector('.sheet, .add-menu')) {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      return
    }
    const d = (history.state as { d?: number } | null)?.d ?? 0
    if (d > 0) history.back()
    else App.exitApp()
  })
}
