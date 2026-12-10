import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.zenride.app',
  appName: 'ZenRide',
  webDir: 'dist-native',
  android: { backgroundColor: '#FFFFFF' },
  plugins: {
    SocialLogin: { providers: { google: true, facebook: false, apple: false, twitter: false } },
  },
}

export default config
