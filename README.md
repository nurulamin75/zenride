# ZenRide — ride log

Fuel, mileage and service log for motorcycles, scooters and cars. One codebase ships as:

| Target | How |
| --- | --- |
| **PWA** (anyone, incl. iPhone users) | Hosted on Vercel → open in Safari/Chrome → *Add to Home Screen* |
| **Android** | Signed APK (`ZenRide.apk`) |
| **iOS** (personal) | Xcode → run on your iPhone with a free Apple ID (re-sign every 7 days) |

Site map (one Vercel deploy):

| Path | What |
| --- | --- |
| `/` | Landing page (`index.html`) |
| `/app/` | The app / PWA (`app/index.html`) |
| `/privacy`, `/terms` | Legal pages (needed for the Google consent screen) |
| `/download/ZenRide.apk` | Android APK |

Branding assets (consent-screen logo, icons, wordmarks, screenshots, OG image) are in `branding/`.
Regenerate with `node scripts/icons.mjs` and `node scripts/branding.mjs <screenshotsDir>`.

Stack: React 19 + Vite + TypeScript, `vite-plugin-pwa`, Capacitor 9. No backend. Data lives in IndexedDB on the device and is backed up to the user's own Google Drive (`ZenRide/zenride-backup.json`, scope `drive.file`).

## Features

- Multiple vehicles, switch from the title bar
- Fuel log: litres / price / total (any two fill the third), full vs. partial fills
- Mileage by the full-to-full method (partial fills are carried into the next full fill)
- Engine oil reminder by distance **or** months, whichever comes first; per-vehicle interval
- Optional reminders for any other service (chain, tyres, brakes…)
- Insights: mileage trend, 6-month spend (fuel vs. service), cost per km
- Backup: Google Drive (auto after changes) + export/import a `.json` file
- Light/dark, km/mi, L/gal, currency (default ৳)

## Development

```bash
npm install
cp .env.example .env      # add your Google client IDs + contact email
npm run dev               # site at http://localhost:5174, app at /app/
```

Capacitor CLI 9 needs Node ≥ 24. If your default Node is older:

```bash
export PATH=/opt/homebrew/opt/node@24/bin:$PATH
```

## Google Drive setup (one time)

Step-by-step (Bangla): [docs/google-setup.md](docs/google-setup.md)

1. [Google Cloud Console](https://console.cloud.google.com/) → create a project.
2. **APIs & Services → Library** → enable **Google Drive API**.
3. **OAuth consent screen** → External → add scope `.../auth/drive.file`. While the app is in *Testing*, add your Google account(s) as test users. To let anyone use it, click *Publish app* (`drive.file` is a non-sensitive scope, so no security review is needed).
4. **Credentials → Create OAuth client ID**, three times:
   - **Web application** — Authorized JavaScript origins: `http://localhost:5174` and your Vercel URL (`https://zen.thenurulamin.com`). Its client ID goes in `VITE_GOOGLE_WEB_CLIENT_ID`.
   - **Android** — package `com.zenride.app`, SHA-1 of the release key:
     ```
     1D:CC:F6:32:90:8E:9A:DA:B0:51:A6:5B:19:8C:27:F4:E2:EC:DE:16
     ```
   - **iOS** — bundle ID `com.thenurulamin.zenride` (Android stays `com.zenride.app`). Its client ID goes in `VITE_GOOGLE_IOS_CLIENT_ID`, and its *reversed* client ID must be added as a URL scheme in `ios/App/App/Info.plist`.

## Deploy the PWA on Vercel

1. Push this folder to GitHub, import it in Vercel (framework: Vite; `vercel.json` already sets the build).
2. Add the env vars `VITE_GOOGLE_WEB_CLIENT_ID`, `VITE_CONTACT_EMAIL` (and optionally `VITE_GOOGLE_IOS_CLIENT_ID`).
3. Add the Vercel domain to the Web client's *Authorized JavaScript origins*.

## Android APK

```bash
npm run apk        # → ZenRide.apk in the root and public/download/ (served by the site)
```

Signed with `android/zenride-release.keystore` (password in `android/keystore.properties`). **Back both files up** — losing them means you can't ship updates over the installed app and the SHA-1 above changes. Both are git-ignored.

## iOS (free Apple ID, 7-day signing)

```bash
npm run build && npx cap sync ios
npx cap open ios
```

In Xcode: *Signing & Capabilities* → pick your Personal Team, change the bundle ID if Xcode asks for a unique one (then use that ID in the iOS OAuth client too), plug in the iPhone, Run. Repeat Run every 7 days to re-sign.

## Data & backup notes

- Restore always **replaces** what's on the device (after a confirmation showing what the backup contains).
- Google Drive keeps revision history of the backup file for ~30 days, so an accidental overwrite can be recovered from Drive's *Manage versions*.
- On the web, Google tokens last ~1 hour. Auto-backup uses the token silently while it's valid; after that the home-screen dot turns amber and one tap on *Back up* in Settings refreshes it.
