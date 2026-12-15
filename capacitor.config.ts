import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.zenride.app',
  appName: 'ZenRide',
  webDir: 'dist-native',
  // useLegacyBridge keeps GPS fixes reaching the web view after 5 min in the background
  // (capacitor-community/background-geolocation#89).
  android: { backgroundColor: '#FFFFFF', useLegacyBridge: true },
  plugins: {
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false } },
  },
}

export default config
