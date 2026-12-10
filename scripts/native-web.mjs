// Native apps should open straight into the app, not the marketing site.
// Copies dist → dist-native with app/index.html as the root page.
import { cpSync, rmSync, renameSync, existsSync } from 'node:fs'

rmSync('dist-native', { recursive: true, force: true })
cpSync('dist', 'dist-native', { recursive: true })
rmSync('dist-native/index.html')
renameSync('dist-native/app/index.html', 'dist-native/index.html')
for (const p of ['dist-native/app', 'dist-native/privacy', 'dist-native/terms', 'dist-native/download', 'dist-native/site', 'dist-native/branding']) {
  if (existsSync(p)) rmSync(p, { recursive: true, force: true })
}
console.log('dist-native ready')
