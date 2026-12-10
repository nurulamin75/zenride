import { Capacitor } from '@capacitor/core'

/**
 * drive.file: the app can only see files it created itself. That's the
 * narrowest scope that still lets the user see the backup inside their Drive.
 */
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'

const WEB_CLIENT_ID = import.meta.env.VITE_GOOGLE_WEB_CLIENT_ID as string | undefined
const IOS_CLIENT_ID = import.meta.env.VITE_GOOGLE_IOS_CLIENT_ID as string | undefined

export const isNative = () => Capacitor.isNativePlatform()
export const googleConfigured = () =>
  Boolean(WEB_CLIENT_ID) && (Capacitor.getPlatform() !== 'ios' || Boolean(IOS_CLIENT_ID))

interface Token {
  value: string
  expiresAt: number
}

const TOKEN_KEY = 'zenride:gtoken'
let token: Token | null = (() => {
  try {
    const t = JSON.parse(sessionStorage.getItem(TOKEN_KEY) || 'null') as Token | null
    return t && t.expiresAt > Date.now() + 60_000 ? t : null
  } catch {
    return null
  }
})()

function keep(value: string, ttlSec = 3500) {
  token = { value, expiresAt: Date.now() + ttlSec * 1000 }
  try {
    sessionStorage.setItem(TOKEN_KEY, JSON.stringify(token))
  } catch {
    /* ignore */
  }
  return value
}

export function cachedToken() {
  return token && token.expiresAt > Date.now() + 60_000 ? token.value : null
}

export function clearToken() {
  token = null
  sessionStorage.removeItem(TOKEN_KEY)
}

/* ---------------- Web: Google Identity Services ---------------- */

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient(cfg: {
            client_id: string
            scope: string
            callback: (r: { access_token?: string; expires_in?: number; error?: string }) => void
            error_callback?: (e: { type: string; message?: string }) => void
          }): { requestAccessToken(o?: { prompt?: string; login_hint?: string }): void }
          revoke(token: string, done: () => void): void
        }
      }
    }
  }
}

let gisLoading: Promise<void> | null = null
function loadGis() {
  if (window.google?.accounts?.oauth2) return Promise.resolve()
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => {
      gisLoading = null
      reject(new Error('Could not load Google sign-in. Check your connection.'))
    }
    document.head.appendChild(s)
  })
  return gisLoading
}

/** Preload so the popup opens synchronously inside the user's tap. */
export function warmUp() {
  if (!isNative() && WEB_CLIENT_ID) loadGis().catch(() => {})
}

async function webToken(interactive: boolean, hint?: string): Promise<string> {
  if (!WEB_CLIENT_ID) throw new Error('Google client ID is not configured.')
  await loadGis()
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: WEB_CLIENT_ID,
      scope: DRIVE_SCOPE,
      callback: (r) => {
        if (r.access_token) resolve(keep(r.access_token, r.expires_in))
        else reject(new Error(r.error || 'Google sign-in was cancelled.'))
      },
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'Sign-in window was closed.' : e.message || e.type)),
    })
    client.requestAccessToken({ prompt: interactive ? '' : 'none', login_hint: hint })
  })
}

/* ---------------- Native: @capgo/capacitor-social-login ---------------- */

let nativeInit: Promise<void> | null = null
async function social() {
  const { SocialLogin } = await import('@capgo/capacitor-social-login')
  nativeInit ??= SocialLogin.initialize({
    google: { webClientId: WEB_CLIENT_ID, iOSClientId: IOS_CLIENT_ID, iOSServerClientId: WEB_CLIENT_ID, mode: 'online' },
  })
  await nativeInit
  return SocialLogin
}

async function nativeToken(interactive: boolean): Promise<{ token: string; email?: string }> {
  const SL = await social()
  if (!interactive) {
    const { isLoggedIn } = await SL.isLoggedIn({ provider: 'google' })
    if (!isLoggedIn) throw new Error('Not signed in')
    const code = await SL.getAuthorizationCode({ provider: 'google' })
    if (!code.accessToken) throw new Error('No access token')
    return { token: keep(code.accessToken) }
  }
  const res = await SL.login({ provider: 'google', options: { scopes: [DRIVE_SCOPE] } })
  const r = res.result as { accessToken: { token: string } | null; profile?: { email: string | null } }
  if (!r.accessToken?.token) throw new Error('Google did not return an access token.')
  return { token: keep(r.accessToken.token), email: r.profile?.email ?? undefined }
}

/* ---------------- public ---------------- */

/** Interactive sign-in. Must be called from a user gesture on the web. */
export async function signIn(hint?: string): Promise<{ token: string; email?: string }> {
  if (isNative()) return nativeToken(true)
  const t = await webToken(true, hint)
  return { token: t, email: await fetchEmail(t) }
}

/** Try to get a token without showing UI. Returns null if not possible. */
export async function silentToken(hint?: string): Promise<string | null> {
  const c = cachedToken()
  if (c) return c
  try {
    if (isNative()) return (await nativeToken(false)).token
    // GIS can only refresh silently if the browser allows it; it may still need a popup.
    return await Promise.race([
      webToken(false, hint),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000)),
    ])
  } catch {
    return null
  }
}

export async function signOut() {
  const t = cachedToken()
  clearToken()
  try {
    if (isNative()) {
      const SL = await social()
      await SL.logout({ provider: 'google' })
    } else if (t && window.google) {
      window.google.accounts.oauth2.revoke(t, () => {})
    }
  } catch {
    /* ignore */
  }
}

async function fetchEmail(t: string): Promise<string | undefined> {
  try {
    const r = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {
      headers: { Authorization: `Bearer ${t}` },
    })
    if (!r.ok) return undefined
    const j = await r.json()
    return j.user?.emailAddress
  } catch {
    return undefined
  }
}
