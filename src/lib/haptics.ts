import { Capacitor } from '@capacitor/core'

// Native taptic feedback on iOS/Android. Silent on the web.
const native = Capacitor.isNativePlatform()
let mod: Promise<typeof import('@capacitor/haptics')> | null = null
const H = () => (mod ??= import('@capacitor/haptics'))

export const haptic = {
  /** Light tap: tab change, toggles, segmented controls. */
  tap() {
    if (native) H().then(({ Haptics, ImpactStyle }) => Haptics.impact({ style: ImpactStyle.Light })).catch(() => {})
  },
  /** Selection tick: pickers, chips. */
  select() {
    if (native) H().then(({ Haptics }) => Haptics.selectionChanged()).catch(() => {})
  },
  /** Saved / done. */
  success() {
    if (native) H().then(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Success })).catch(() => {})
  },
  /** Destructive confirm. */
  warn() {
    if (native) H().then(({ Haptics, NotificationType }) => Haptics.notification({ type: NotificationType.Warning })).catch(() => {})
  },
}
