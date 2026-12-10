// Renders assets/icon.svg into every PNG the PWA and native apps need.
import sharp from 'sharp'
import { mkdirSync, readFileSync, existsSync } from 'node:fs'

const svg = readFileSync('assets/icon.svg')
// Foreground for Android adaptive icons / maskable: the mark scaled into the safe zone.
const fg = Buffer.from(
  readFileSync('assets/icon.svg', 'utf8')
    .replace('<rect width="1024" height="1024" fill="#111111"/>', '')
    .replace('viewBox="0 0 1024 1024"', 'viewBox="-256 -256 1536 1536"'),
)
const png = (src, size, out, bg) => {
  let s = sharp(src, { density: 400 }).resize(size, size)
  if (bg) s = s.flatten({ background: bg })
  return s.png().toFile(out)
}

await png(svg, 192, 'public/pwa-192.png')
await png(svg, 512, 'public/pwa-512.png')
await png(svg, 180, 'public/apple-touch-icon.png')
await sharp(fg, { density: 400 }).resize(512, 512).flatten({ background: '#111111' }).png().toFile('public/pwa-maskable-512.png')

// Android launcher icons
if (existsSync('android')) {
  const dens = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 }
  for (const [d, k] of Object.entries(dens)) {
    const dir = `android/app/src/main/res/mipmap-${d}`
    mkdirSync(dir, { recursive: true })
    await png(svg, Math.round(48 * k), `${dir}/ic_launcher.png`)
    await sharp(svg, { density: 400 }).resize(Math.round(48 * k), Math.round(48 * k))
      .composite([{ input: Buffer.from(`<svg width="${Math.round(48 * k)}" height="${Math.round(48 * k)}"><circle cx="50%" cy="50%" r="50%" fill="#fff"/></svg>`), blend: 'dest-in' }])
      .png().toFile(`${dir}/ic_launcher_round.png`)
    await sharp(fg, { density: 400 }).resize(Math.round(108 * k), Math.round(108 * k)).png().toFile(`${dir}/ic_launcher_foreground.png`)
  }
}

// iOS app icon (single 1024 image, Xcode 14+)
const iosDir = 'ios/App/App/Assets.xcassets/AppIcon.appiconset'
if (existsSync(iosDir)) {
  const { readdirSync } = await import('node:fs')
  const existing = readdirSync(iosDir).find((f) => f.endsWith('.png'))
  await png(svg, 1024, `${iosDir}/${existing ?? 'AppIcon-512@2x.png'}`, '#111111')
}
// Splash screens: paper background with the mark centred.
const { readdirSync, statSync } = await import('node:fs')
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(`${d}/${f}`).isDirectory() ? walk(`${d}/${f}`) : [`${d}/${f}`]))
const splashes = [
  ...(existsSync('android/app/src/main/res') ? walk('android/app/src/main/res').filter((f) => f.endsWith('/splash.png')) : []),
  ...(existsSync('ios/App/App/Assets.xcassets/Splash.imageset') ? walk('ios/App/App/Assets.xcassets/Splash.imageset').filter((f) => f.endsWith('.png')) : []),
]
for (const f of splashes) {
  const { width, height } = await sharp(f).metadata()
  const m = Math.round(Math.min(width, height) * 0.16)
  const mark = await sharp(svg, { density: 400 }).resize(m, m)
    .composite([{ input: Buffer.from(`<svg width="${m}" height="${m}"><rect width="${m}" height="${m}" rx="${m * 0.24}" fill="#fff"/></svg>`), blend: 'dest-in' }])
    .png().toBuffer()
  const out = await sharp({ create: { width, height, channels: 3, background: '#FFFFFF' } })
    .composite([{ input: mark, gravity: 'center' }]).png().toBuffer()
  await sharp(out).toFile(f)
}
console.log('icons done', splashes.length, 'splashes')
