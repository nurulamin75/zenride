/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __APP_VERSION__: string

interface ImportMetaEnv {
  readonly VITE_GOOGLE_WEB_CLIENT_ID?: string
  readonly VITE_GOOGLE_IOS_CLIENT_ID?: string
}
