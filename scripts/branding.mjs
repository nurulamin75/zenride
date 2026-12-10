// Builds branding/ (Google consent screen logo, store-style assets) and the site's OG image.
// Usage: node scripts/branding.mjs [screenshotsDir]
import sharp from 'sharp'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'

const icon = readFileSync('assets/icon.svg')
mkdirSync('branding', { recursive: true })
mkdirSync('public/site', { recursive: true })

const round = (s, r) => Buffer.from(`<svg width="${s}" height="${s}"><rect width="${s}" height="${s}" rx="${r}" fill="#fff"/></svg>`)
const iconPng = (s) => sharp(icon, { density: 600 }).resize(s, s).png()

// Google Auth Platform → Branding → App logo: square, 120×120, PNG, < 1 MB.
await iconPng(120).toFile('branding/google-consent-logo-120.png')
for (const s of [512, 1024]) await iconPng(s).toFile(`branding/icon-${s}.png`)
await sharp(icon, { density: 600 }).resize(512, 512).composite([{ input: round(512, 116), blend: 'dest-in' }]).png().toFile('branding/icon-rounded-512.png')

// Wordmark (SVG — scales anywhere)
const wordmark = (ink, paper) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 120" width="520" height="120">
  <rect x="0" y="0" width="120" height="120" rx="28" fill="${ink}"/>
  <path d="M35.3 76.2a29.3 29.3 0 1 1 49.4 0" fill="none" stroke="${paper}" stroke-width="6.6" stroke-linecap="round"/>
  <path d="M60 67.5 77.3 46.9" stroke="#E8521B" stroke-width="6.6" stroke-linecap="round"/>
  <circle cx="60" cy="67.5" r="5.4" fill="${paper}"/>
  <text x="152" y="80" font-family="IBM Plex Sans, Helvetica Neue, Arial, sans-serif" font-size="60" font-weight="600" letter-spacing="-2" fill="${ink}">ZenRide</text>
</svg>`
const { writeFileSync } = await import('node:fs')
writeFileSync('branding/wordmark-light.svg', wordmark('#111111', '#FFFFFF'))
writeFileSync('branding/wordmark-dark.svg', wordmark('#EDEBE6', '#111110').replace('fill="#EDEBE6"/>\n  <path d="M35', 'fill="#EDEBE6"/>\n  <path d="M35'))
writeFileSync('branding/icon.svg', readFileSync('assets/icon.svg'))
// public/site/mark.svg is hand-written (adapts to dark mode)

// Screenshots → WebP for the landing page
const shots = process.argv[2]
const home = shots && `${shots}/home.png`
if (home && existsSync(home)) {
  for (const n of ['home', 'insights', 'log', 'homedark']) {
    if (!existsSync(`${shots}/${n}.png`)) continue
    await sharp(`${shots}/${n}.png`).resize(780).webp({ quality: 86 }).toFile(`public/site/${n}.webp`)
    await sharp(`${shots}/${n}.png`).resize(1170).png().toFile(`branding/screenshot-${n}.png`)
  }
}

// Open Graph / social preview, 1200×630
if (existsSync('public/site/home.webp')) {
  const phone = await sharp('public/site/home.webp').resize(360).composite([{ input: Buffer.from(`<svg width="360" height="779"><rect width="360" height="779" rx="36" fill="#fff"/></svg>`), blend: 'dest-in' }]).png().toBuffer()
  // Let the phone bleed off the bottom edge.
  const cropped = await sharp(phone).extract({ left: 0, top: 0, width: 360, height: 570 }).png().toBuffer()
  const meta = await sharp(phone).metadata()
  const bg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
    <rect width="1200" height="630" fill="#FFFFFF"/>
    <rect x="80" y="84" width="72" height="72" rx="17" fill="#111111"/>
    <path d="M101.2 129.7a17.6 17.6 0 1 1 29.6 0" fill="none" stroke="#FFFFFF" stroke-width="4" stroke-linecap="round"/>
    <path d="M116 124.5l10.4-12.4" stroke="#E8521B" stroke-width="4" stroke-linecap="round"/>
    <circle cx="116" cy="124.5" r="3.3" fill="#FFFFFF"/>
    <text x="80" y="268" font-family="Helvetica Neue, Arial, sans-serif" font-size="70" font-weight="700" letter-spacing="-2.5" fill="#111111">Every litre,</text>
    <text x="80" y="348" font-family="Helvetica Neue, Arial, sans-serif" font-size="70" font-weight="700" letter-spacing="-2.5" fill="#111111">every kilometre.</text>
    <text x="80" y="420" font-family="Helvetica Neue, Arial, sans-serif" font-size="28" fill="#84827C">Fuel, mileage and service log for your ride.</text>
    <text x="80" y="540" font-family="Menlo, monospace" font-size="22" fill="#111111">ZenRide · Android · iPhone · Web</text>
  </svg>`)
  await sharp(bg).composite([{ input: cropped, left: 760, top: 60 }]).png().toFile('public/site/og.png')
  await sharp('public/site/og.png').toFile('branding/og-image-1200x630.png')
  void meta
}
console.log('branding done')
