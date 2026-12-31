// Contact sheet of glasses screens in chosen states, drawn by the app's own code. Text is set in a stand-in font. SHEET=file.png
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const cache = path.join(os.homedir(), '.cache/ms-playwright'), find = () => { for (const d of fs.readdirSync(cache).filter((x) => /^chromium-\d+$/.test(x)).sort().reverse()) for (const s of fs.readdirSync(path.join(cache, d))) { const p = path.join(cache, d, s, 'chrome'); if (fs.existsSync(p)) return p } }
const s = await createServer({ server: { port: 4398, host: '127.0.0.1', hmr: false }, logLevel: 'error' }); await s.listen()
const b = await chromium.launch({ executablePath: process.env.CHROME || find(), args: ['--no-sandbox'] }), p = await b.newPage({ viewport: { width: 1748, height: 900 } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log('CON', m.text()))
await p.route('**/sheet.html', (r) => r.fulfill({ contentType: 'text/html', body: '<body style="margin:0;background:#333;display:grid;grid-template-columns:repeat(3,576px);gap:10px"></body>' })); await p.goto('http://127.0.0.1:4398/sheet.html')
await p.evaluate(async () => {
  const { createApp } = await import('/src/app.ts'), { render, strip, quantise, W, H, SW, SH } = await import('/src/render.ts')
  // [page, seconds of demo to run, gestures at given seconds]
  const cases = [['overview', 8], ['finder', 5], ['finder', 6, { 3: ['long'] }], ['finder', 13, { 3: ['tap'] }], ['finder', 26, { 3: ['tap'] }], ['vib', 12], ['climb', 14], ['climb', 26], ['climb', 40], ['walk', 4], ['walk', 40, { 2: ['tap'] }], ['walk', 76, { 2: ['tap'], 75: ['tap'] }], ['air', 20], ['motion', 9], ['field', 33], ['rf', 9], ['sky', 9], ['sound', 6]]
  for (const [mode, secs, at = {}] of cases) {
    let now = 1e6; const app = createApp({ now: () => now, exit() {}, saveDemo() {} }, true); app.go(mode); let v
    for (let i = 0; i <= secs * 4; i++) { now = 1e6 + i * 250; if (i % 4 === 0) for (const g of at[i / 4] ?? []) app.input(g); v = app.view() }
    const e = document.createElement('canvas'); e.width = 576; e.height = 288; const c = e.getContext('2d'); c.fillStyle = '#000'; c.fillRect(0, 0, 576, 288)
    const tile = (w, h, f, x, y) => { const t = document.createElement('canvas'); t.width = w; t.height = h; const k = t.getContext('2d', { willReadFrequently: true }); f(k, v); quantise(k, w, h); c.drawImage(t, x, y) }
    tile(W, H, render, 160, 48); tile(SW, SH, strip, 160, 202)
    c.font = '20px sans-serif'; c.fillStyle = '#fff'; c.textBaseline = 'top'; const put = (t, x, y) => t.split('\n').forEach((l, i) => c.fillText(l, x, y + i * 27))
    put(v.header, 32, 8); put(v.left, 14, 62); put(v.right, 428, 62); put(v.footer, 32, 254)
    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#4dff88'; c.fillRect(0, 0, 576, 288); document.body.append(e)
  }
})
await p.screenshot({ path: process.env.SHEET || 'shots/sheet.png', fullPage: true }); await b.close(); await s.close(); process.exit(0)
