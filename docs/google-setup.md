# Google Auth Platform setup — ধাপে ধাপে

> `DOMAIN` = তোমার Vercel ঠিকানা, যেমন `zenride.vercel.app`। আগে Vercel-এ deploy করে নিলে ধাপ ৬-এ এটা লাগবে।

## ধাপ ১ — Project configuration (তুমি এখন এখানে আছো)

1. **App Information**
   - App name: `ZenRide`
   - User support email: dropdown থেকে তোমার Gmail সিলেক্ট করো
   - **Next**
2. **Audience** → **External** সিলেক্ট করো → **Next**
3. **Contact Information** → তোমার ইমেইল দাও → **Next**
4. **Finish** → "I agree to the Google API Services: User Data Policy" টিক দাও → **Continue** → **Create**

## ধাপ ২ — Google Drive API চালু করো

উপরের সার্চবারে লেখো **Google Drive API** → রেজাল্টে ক্লিক → **Enable**।

## ধাপ ৩ — Data Access (scope)

বাম মেনু → **Data Access** → **Add or remove scopes**
- ফিল্টারে লেখো `drive.file`
- টিক দাও: `.../auth/drive.file` — *See, edit, create, and delete only the specific Google Drive files you use with this app*
- **Update** → নিচে **Save**

(এটা "non-sensitive" scope — তাই Google-এর security review লাগে না।)

## ধাপ ৪ — Audience (টেস্ট ইউজার)

বাম মেনু → **Audience** → Test users → **+ Add users** → তোমার Gmail দাও → **Save**।

## ধাপ ৫ — Clients (৩টা OAuth client)

বাম মেনু → **Clients** → **+ Create client**

**ক) Web** (PWA ও Android দুটোর জন্যই লাগে)
- Application type: **Web application**
- Name: `ZenRide Web`
- Authorized JavaScript origins → **+ Add URI**:
  - `http://localhost:5174`
  - `https://DOMAIN`
- Authorized redirect URIs: খালি রাখো
- **Create** → **Client ID** কপি করো → আমাকে পাঠাও

**খ) Android**
- Application type: **Android**
- Name: `ZenRide Android`
- Package name: `com.zenride.app`
- SHA-1 certificate fingerprint:
  ```
  1D:CC:F6:32:90:8E:9A:DA:B0:51:A6:5B:19:8C:27:F4:E2:EC:DE:16
  ```
- **Create** (এর ID কোডে লাগে না)

**গ) iOS**
- Application type: **iOS**
- Name: `ZenRide iOS`
- Bundle ID: `com.zenride.app` (Xcode-এ বদলাতে হলে সেটাই দিও)
- **Create** → **Client ID** কপি করো → আমাকে পাঠাও

## ধাপ ৬ — Branding (Vercel deploy হওয়ার পর)

বাম মেনু → **Branding**
- App logo: **আপাতত খালি রাখো।** লোগো দিলে Google brand verification চায় (কয়েক দিন লাগে)। পরে দিতে চাইলে: `branding/google-consent-logo-120.png`
- Application home page: `https://DOMAIN/`
- Application privacy policy link: `https://DOMAIN/privacy`
- Application terms of service link: `https://DOMAIN/terms`
- Authorized domains → **+ Add domain**: `DOMAIN`
- Developer contact: তোমার ইমেইল
- **Save**

## ধাপ ৭ — সবার জন্য খুলে দাও (চাইলে)

**Audience** → **Publish app** → Confirm। তখন যেকোনো Google অ্যাকাউন্ট দিয়ে লগইন করা যাবে (Testing অবস্থায় শুধু টেস্ট ইউজাররা পারে)।

---

### Vercel deploy (ধাপ ৬-এর আগে)

**অপশন ১ — GitHub দিয়ে:** ফোল্ডারটা GitHub-এ push করো → vercel.com → **Add New → Project** → repo import → Environment Variables:
- `VITE_GOOGLE_WEB_CLIENT_ID` = Web client ID
- `VITE_GOOGLE_IOS_CLIENT_ID` = iOS client ID
- `VITE_CONTACT_EMAIL` = যে ইমেইল ওয়েবসাইটে দেখাবে

→ **Deploy**।

**অপশন ২ — CLI দিয়ে:** প্রজেক্ট ফোল্ডারে `npx vercel` চালাও, ব্রাউজারে লগইন করো, তারপর Vercel ড্যাশবোর্ডে env vars বসিয়ে `npx vercel --prod`।
