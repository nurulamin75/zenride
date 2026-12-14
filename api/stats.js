import { createHmac, timingSafeEqual } from 'node:crypto'
import { readCounts } from './redis.js'

const COOKIE = 'zenride_stats'

function password() {
  return process.env.STATS_PASSWORD || ''
}

function same(a, b) {
  const left = createHmac('sha256', 'zenride').update(String(a)).digest()
  const right = createHmac('sha256', 'zenride').update(String(b)).digest()
  return timingSafeEqual(left, right)
}

function seal(secret) {
  return createHmac('sha256', secret).update('zenride-stats').digest('hex')
}

function authed(req) {
  const secret = password()
  if (!secret) return false
  const raw = String(req.headers.cookie || '')
  const match = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))
  if (!match) return false
  return same(decodeURIComponent(match[1]), seal(secret))
}

function cookie(req, value, maxAge) {
  const parts = [`${COOKIE}=${value}`, 'HttpOnly', 'SameSite=Lax', 'Path=/api/stats', `Max-Age=${maxAge}`]
  if (req.headers['x-forwarded-proto'] === 'https' || process.env.VERCEL) parts.push('Secure')
  return parts.join('; ')
}

function posted(req) {
  const body = req.body
  if (body && typeof body === 'object') return body
  if (typeof body === 'string') return Object.fromEntries(new URLSearchParams(body))
  return {}
}

function format(n) {
  const value = Number(n)
  if (!Number.isFinite(value)) return String(n)
  return new Intl.NumberFormat('en').format(value)
}

function page({ wrong, counts, error }) {
  const board = counts
    ? `<main class="board">
        <header class="top">
          <a class="brand" href="/" aria-label="ZenRide home"><picture><source srcset="/logo-dark.svg" media="(prefers-color-scheme: dark)" /><img src="/logo.svg" alt="ZenRide" width="133" height="22" /></picture></a>
          <form method="post" action="/api/stats"><input type="hidden" name="action" value="logout" /><button class="text" type="submit">Sign out</button></form>
        </header>
        <p class="eyebrow">Private</p>
        <h1>How ZenRide <b>is reaching people.</b></h1>
        <section class="cards" aria-label="Totals">
          <article class="card sun">
            <p class="n">${format(counts.androidDownloads)}</p>
            <h2>Android downloads</h2>
            <p>Each tap on a Download button.</p>
          </article>
          <article class="card plate">
            <p class="n">${format(counts.iosHomeScreen)}</p>
            <h2>iPhone home screen</h2>
            <p>The first open from an icon on the home screen.</p>
          </article>
        </section>
        <p class="note">${error ? 'The totals could not be read just now.' : 'Two numbers. No names, no accounts.'}</p>
      </main>`
    : `<main class="gate">
        <a class="brand" href="/" aria-label="ZenRide home"><picture><source srcset="/logo-dark.svg" media="(prefers-color-scheme: dark)" /><img src="/logo.svg" alt="ZenRide" width="133" height="22" /></picture></a>
        <form class="panel" method="post" action="/api/stats">
          <p class="eyebrow">Private</p>
          <h1>This page <b>is just for you.</b></h1>
          <label for="password">Password</label>
          <input id="password" name="password" type="password" autocomplete="current-password" autofocus required />
          ${wrong ? '<p class="wrong" role="alert">That password didn’t match.</p>' : ''}
          <button class="go" type="submit">Open</button>
        </form>
      </main>`

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>ZenRide</title>
  <meta name="robots" content="noindex, nofollow" />
  <meta name="theme-color" content="#f4f4f2" media="(prefers-color-scheme: light)" />
  <meta name="theme-color" content="#0e0f11" media="(prefers-color-scheme: dark)" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;500;600&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f4f4f2;
      --ink: #111;
      --muted: #666662;
      --card: #fff;
      --line: #e8e8e5;
      --sun: #f6e27f;
      color-scheme: light;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: #0e0f11;
        --ink: #f3f3f0;
        --muted: #9a9ba0;
        --card: #1f2024;
        --line: #2a2b30;
        color-scheme: dark;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      background: var(--bg);
      color: var(--ink);
      font-family: Poppins, ui-sans-serif, system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    a { color: inherit; }
    h1, h2, p { margin: 0; }
    b { font-weight: 600; }
    .brand { display: inline-flex; }
    .brand img { width: 133px; height: 22px; }
    .eyebrow {
      display: inline-flex;
      align-items: center;
      height: 36px;
      margin: 28px 0 16px;
      padding: 0 16px;
      border-radius: 999px;
      background: color-mix(in srgb, var(--ink) 6%, transparent);
      font-size: 13px;
    }
    .gate, .board {
      margin: 0 auto;
      padding: 28px 0 80px;
    }
    .gate { width: min(440px, calc(100% - 40px)); }
    .board { width: min(920px, calc(100% - 40px)); }
    .gate { min-height: 100vh; display: flex; flex-direction: column; justify-content: center; }
    .panel, .card {
      border-radius: 32px;
    }
    .panel {
      max-width: 440px;
      margin-top: 36px;
      padding: 36px 32px 32px;
      background: var(--card);
      box-shadow: 0 24px 60px rgba(17, 17, 17, 0.06);
    }
    .panel h1, .board h1 {
      max-width: 12em;
      font-size: clamp(36px, 6vw, 56px);
      font-weight: 300;
      letter-spacing: -0.04em;
      line-height: 1.05;
    }
    label { display: block; margin: 28px 0 8px; font-size: 14px; color: var(--muted); }
    input {
      width: 100%;
      height: 60px;
      padding: 0 20px;
      border: 1px solid var(--line);
      border-radius: 18px;
      background: transparent;
      color: var(--ink);
      font: inherit;
      font-size: 16px;
    }
    input:focus { outline: 2px solid var(--ink); border-color: transparent; }
    .wrong { margin-top: 10px; color: #b94f74; font-size: 14px; }
    .go, .text {
      font: inherit;
      cursor: pointer;
    }
    .go {
      width: 100%;
      height: 60px;
      margin-top: 18px;
      border: 0;
      border-radius: 999px;
      background: var(--sun);
      color: #111;
      font-weight: 500;
    }
    .top { display: flex; align-items: center; justify-content: space-between; }
    .text {
      border: 0;
      background: transparent;
      color: var(--muted);
      font-size: 14px;
    }
    .cards {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 16px;
      margin-top: 36px;
    }
    .card { min-height: 280px; padding: 28px; display: flex; flex-direction: column; justify-content: flex-end; }
    .card .n {
      font-size: clamp(72px, 10vw, 112px);
      font-weight: 300;
      letter-spacing: -0.05em;
      line-height: 0.9;
      font-variant-numeric: tabular-nums;
    }
    .card h2 { margin-top: 18px; font-size: 18px; font-weight: 500; }
    .card p:last-child { margin-top: 4px; font-size: 14px; line-height: 1.45; }
    .sun { background: var(--sun); color: #111; }
    .sun p:last-child { color: #3b3b3b; }
    .plate {
      color: #fff;
      background: linear-gradient(180deg, #6672d6 0%, #5564c4 55%, #58809b 100%);
    }
    .plate p:last-child { color: rgba(255, 255, 255, 0.82); }
    .note { margin-top: 22px; color: var(--muted); font-size: 14px; }
    @media (max-width: 700px) {
      .cards { grid-template-columns: 1fr; }
      .card { min-height: 220px; }
      .panel { padding: 28px 22px 22px; }
    }
  </style>
</head>
<body>
  ${board}
</body>
</html>`
}

function send(res, status, html) {
  res.status(status)
  res.setHeader('Content-Type', 'text/html; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.send(html)
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST')
    res.status(405).end()
    return
  }

  if (req.method === 'POST') {
    const body = posted(req)
    if (body.action === 'logout') {
      res.setHeader('Set-Cookie', cookie(req, '', 0))
      res.redirect(303, '/api/stats')
      return
    }
    const secret = password()
    if (!secret || !same(body.password || '', secret)) {
      send(res, 401, page({ wrong: true }))
      return
    }
    res.setHeader('Set-Cookie', cookie(req, seal(secret), 60 * 60 * 24 * 30))
    res.redirect(303, '/api/stats')
    return
  }

  if (!authed(req)) {
    send(res, 200, page({}))
    return
  }

  try {
    const counts = await readCounts()
    if (!counts) {
      send(res, 503, page({ counts: { androidDownloads: '—', iosHomeScreen: '—' }, error: true }))
      return
    }
    send(res, 200, page({ counts }))
  } catch {
    send(res, 503, page({ counts: { androidDownloads: '—', iosHomeScreen: '—' }, error: true }))
  }
}
