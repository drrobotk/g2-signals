// Draws the one animated tile (256x144) and the slow history strip (256x40). White on black; shown green.
// Brightness has a job: 15 live reading, 9 structure, 5 ticks, 3 trails.
import type { Hist, View } from './app.ts'
import type { Snap } from './types.ts'
import { arc, CX, CY, DIM, dot, H, HI, line, LOW, MID, polar, rad, SH, SW, TAU, text, W, type C } from './pen.ts'
import { climb, finder, vib, walk, walkStrip } from './scenes.ts'
export { H, SH, SW, W }
function brackets(c: C) { for (const [x, y, sx, sy] of [[1, 1, 1, 1], [W - 1, 1, -1, 1], [1, H - 1, 1, -1], [W - 1, H - 1, -1, -1]]) { line(c, x, y, x + sx * 12, y, MID, 2); line(c, x, y, x, y + sy * 12, MID, 2) } }
/** Compass ring turned so the phone's heading is at the top. */
function compass(c: C, az: number, r: number, letters = true) {
  for (let d = 0; d < 360; d += 15) polar(c, d - az, r - (d % 90 ? 4 : 8), r, d % 90 ? LOW : MID, d % 90 ? 1 : 2)
  if (letters) for (const [d, t] of [[0, 'N'], [90, 'E'], [180, 'S'], [270, 'W']] as const) { const a = rad(d - az); text(c, t, CX + Math.cos(a) * (r - 16), CY + Math.sin(a) * (r - 16), 13, t === 'N' ? HI : MID) }
  c.beginPath(); c.moveTo(CX, CY - r + 1); c.lineTo(CX - 5, CY - r - 7); c.lineTo(CX + 5, CY - r - 7); c.closePath(); c.fillStyle = HI; c.fill()
}
const ring = (dbm: number) => Math.min(1, Math.max(0.12, (-35 - dbm) / 70)) // strong is close to the centre
function field(c: C, v: View, s: Snap) {
  const ut = s.mag!.ut!, a = (u: number) => ((-225 + Math.min(1, Math.max(0, u / 150)) * 270) * Math.PI) / 180
  if (s.att?.az != null) compass(c, s.att.az, 50, false)
  arc(c, 64, a(0), a(150), LOW); for (const u of [0, 25, 50, 75, 100, 125, 150]) { const x = Math.cos(a(u)), y = Math.sin(a(u)); line(c, CX + x * 60, CY + y * 60, CX + x * 64, CY + y * 64, LOW) }
  const [lo, hi] = [a(Math.min(ut, v.base)), a(Math.max(ut, v.base))]; arc(c, 64, lo, hi, HI, 4); if (Math.abs(ut - v.base) > 25) arc(c, 70, a(0), a(150), v.sweep % 2 ? HI : MID, 2)
  const b = a(v.base); line(c, CX + Math.cos(b) * 58, CY + Math.sin(b) * 58, CX + Math.cos(b) * 69, CY + Math.sin(b) * 69, MID, 2)
  const n = a(ut); dot(c, CX + Math.cos(n) * 64, CY + Math.sin(n) * 64, 4, HI)
  text(c, ut.toFixed(ut < 100 ? 1 : 0), CX, CY - 2, 28); text(c, 'uT', CX, CY + 21, 13, MID)
}
function rf(c: C, v: View, s: Snap) {
  for (const r of [22, 44, 66]) arc(c, r, 0, TAU, r === 66 ? LOW : DIM)
  if (!v.dim) for (let i = 3; i >= 0; i--) polar(c, (v.sweep - i) * 30, 6, 66, i ? DIM : MID, i ? 1 : 2)
  const at = (h: number, dbm: number): [number, number] => { const a = (h / 65536) * TAU, r = ring(dbm) * 66; return [CX + Math.cos(a) * r, CY + Math.sin(a) * r] }
  for (const [h, dbm] of s.wifi?.aps ?? []) { const [x, y] = at(h, dbm); c.strokeStyle = MID; c.lineWidth = 1; c.strokeRect(x - 2.5, y - 2.5, 5, 5) }
  const top = Math.max(...(s.ble?.blips ?? []).map((b) => b[1]), -999)
  for (const [h, dbm, age] of s.ble?.blips ?? []) { const [x, y] = at(h, dbm); dot(c, x, y, dbm === top ? 4 : 2.5, age > 8 ? LOW : HI); if (dbm === top) arc(c, 8, 0, TAU, MID, 1, x, y) }
  if (s.cell?.dbm != null) arc(c, ring(s.cell.dbm) * 66, 0, TAU, MID, 2)
  dot(c, CX, CY, 2, HI)
  dot(c, 14, 118, 2.5, HI); text(c, 'BLE', 22, 119, 12, MID, 'left'); c.strokeStyle = MID; c.lineWidth = 1; c.strokeRect(195.5, 115.5, 5, 5); text(c, 'Wi-Fi', 207, 119, 12, MID, 'left')
}
/** One shape per system: circle GPS, square Galileo, triangle GLONASS, diamond BeiDou. */
function sat(c: C, k: number, x: number, y: number, r: number, hollow: boolean, colour = hollow ? MID : HI) {
  if (![3, 5, 6].includes(k)) return dot(c, x, y, r, colour, hollow)
  const p = k === 6 ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : k === 3 ? [[0, -1.3], [1.2, 1], [-1.2, 1]] : [[0, -1.4], [1.4, 0], [0, 1.4], [-1.4, 0]]
  c.beginPath(); p.forEach(([a, b], i) => (i ? c.lineTo(x + a * r, y + b * r) : c.moveTo(x + a * r, y + b * r))); c.closePath()
  if (hollow) { c.strokeStyle = colour; c.lineWidth = 1; c.stroke() } else { c.fillStyle = colour; c.fill() }
}
function sky(c: C, s: Snap) {
  arc(c, 64, 0, TAU, LOW); arc(c, 32, 0, TAU, DIM); line(c, CX - 64, CY, CX + 64, CY, DIM); line(c, CX, CY - 64, CX, CY + 64, DIM)
  text(c, 'N', CX + 10, CY - 56, 13, MID)
  for (const [k, az, el, cn, used] of s.gnss!.sats) { const r = (1 - el / 90) * 64, a = rad(az); sat(c, k, CX + Math.cos(a) * r, CY + Math.sin(a) * r, used ? 2 + Math.min(2.5, cn / 16) : 3, !used) }
  for (const [k, t, x, y] of [[1, 'GPS', 14, 30], [6, 'GAL', 14, 114], [3, 'GLO', 208, 30], [5, 'BDS', 208, 114]] as const) { sat(c, k, x, y, 3, false, MID); text(c, t, x + 8, y + 1, 12, MID, 'left') }
  if (s.gnss!.brg != null && (s.gnss!.speed ?? 0) > 1) polar(c, s.gnss!.brg, 66, 71, HI, 3)
}
function motion(c: C, s: Snap) {
  const roll = ((s.att!.roll ?? 0) * Math.PI) / 180, p = Math.max(-40, Math.min(40, s.att!.pitch!)) * 1.4
  c.save(); c.beginPath(); c.arc(CX, CY, 62, 0, TAU); c.clip(); c.translate(CX, CY); c.rotate(-roll); c.translate(0, p)
  line(c, -70, 0, 70, 0, HI, 2); for (const d of [-40, -30, -20, -10, 10, 20, 30, 40]) line(c, d % 20 ? -9 : -18, -d * 1.4, d % 20 ? 9 : 18, -d * 1.4, d > 0 ? MID : LOW)
  c.restore(); for (const d of [-60, -45, -30, 0, 30, 45, 60]) polar(c, d, 63, d ? 67 : 70, LOW); polar(c, (-roll * 180) / Math.PI, 58, 66, HI, 3)
  line(c, CX - 34, CY, CX - 12, CY, HI, 3); line(c, CX + 12, CY, CX + 34, CY, HI, 3); dot(c, CX, CY, 2.5, HI)
  const g = Math.min(1, (s.lin?.g ?? 0) / 1); arc(c, 71, Math.PI * (0.5 - g * 0.3), Math.PI * (0.5 + g * 0.3), HI, 2)
}
function air(c: C, s: Snap) {
  const hpa = s.press?.hpa, x = 70, ang = (p: number) => ((-225 + Math.min(1, Math.max(0, (p - 960) / 90)) * 270) * Math.PI) / 180 // barometer dial, 960 to 1050 hPa
  for (let p = 960; p <= 1050; p += 5) { const k = ang(p), big = p % 30 === 0; line(c, x + Math.cos(k) * (big ? 44 : 48), CY + Math.sin(k) * (big ? 44 : 48), x + Math.cos(k) * 53, CY + Math.sin(k) * 53, big ? MID : LOW, big ? 2 : 1) }
  if (hpa != null) { const k = ang(hpa); line(c, x + Math.cos(k) * 26, CY + Math.sin(k) * 26, x + Math.cos(k) * 46, CY + Math.sin(k) * 46, HI, 4); text(c, hpa.toFixed(0), x, CY, 19) } text(c, 'hPa', x, CY + 44, 12, MID)
  const l = Math.min(1, Math.log10((s.lux ?? 0) + 1) / 5), n = Math.round(l * 24) // light dial, log scale
  for (let i = 0; i < 24; i++) { const a = rad(i * 15), r1 = 30, r2 = i < n ? 42 : 34; line(c, 182 + Math.cos(a) * r1, CY + Math.sin(a) * r1, 182 + Math.cos(a) * r2, CY + Math.sin(a) * r2, i < n ? HI : LOW, i < n ? 2 : 1) }
  text(c, s.lux == null ? '--' : s.lux >= 1000 ? `${(s.lux / 1000).toFixed(1)}k` : String(Math.round(s.lux)), 182, CY - 3, 18); text(c, 'lux', 182, CY + 14, 12, MID)
}
function sound(c: C, v: View) {
  const s = v.sound!
  if (v.soundView === 'waterfall') {
    const fall = s.fall ?? []
    fall.forEach((col, i) => { const x = 228 - (fall.length - i) * 4; col.forEach((b, row) => { const g = Math.min(15, Math.round(b * 17)); if (g < 3) return; c.fillStyle = `rgb(${g * 17},${g * 17},${g * 17})`; c.fillRect(x, 121 - row * 5, 4, 5) }) })
    line(c, 35, 127, 228, 127, LOW)
    // Heights of 200 Hz, 1 kHz and 5 kHz on the 80 Hz to 7.6 kHz log scale.
    for (const [hz, label] of [[200, '200'], [1000, '1k'], [5000, '5k']] as const) { const y = 126 - (Math.log(hz / 80) / Math.log(7600 / 80)) * 120; line(c, 29, y, 34, y, MID); text(c, label, 27, y, 11, MID, 'right') }
    text(c, '12 s ago', 36, 136, 11, MID, 'left'); return text(c, 'now', 228, 136, 11, MID, 'right')
  }
  if (v.soundView === 'waveform') {
    const w = s.wave ?? []
    line(c, 16, 66, 240, 66, DIM); for (let i = 0; i <= 7; i++) line(c, 16 + i * 32, 122, 16 + i * 32, 126, LOW)
    c.beginPath(); w.forEach((y, i) => { if (i) c.lineTo(16 + i, 66 - y * 52); else c.moveTo(16, 66 - y * 52) }); c.strokeStyle = HI; c.lineWidth = 2; c.stroke()
    text(c, '2 ms a tick', 16, 136, 11, MID, 'left'); return text(c, `peak ${Math.round((s.swing ?? 0) * 100)}%`, 240, 136, 11, MID, 'right')
  }
  for (let i = 0; i < 24; i++) {
    const x = 21 + i * 9, h = Math.round(s.bands[i] * 11), top = Math.round((s.peaks?.[i] ?? 0) * 11)
    for (let j = 0; j < Math.max(1, h); j++) line(c, x, 122 - j * 9, x + 6, 122 - j * 9, j === h - 1 ? MID : LOW, 2)
    if (top > 0) line(c, x, 122 - (top - 1) * 9, x + 6, 122 - (top - 1) * 9, HI, 3)
  }
  text(c, '80 Hz', 20, 134, 11, MID, 'left'); text(c, '7.6 kHz', 236, 134, 11, MID, 'right')
}
function overview(c: C, v: View, s: Snap) {
  if (s.att?.az != null) compass(c, s.att.az, 60)
  const seg = (r: number, frac: number, a: number, span: number) => { arc(c, r, (a * Math.PI) / 180, ((a + span) * Math.PI) / 180, DIM, 1); arc(c, r, (a * Math.PI) / 180, ((a + span * Math.min(1, Math.max(0.03, frac))) * Math.PI) / 180, HI, 3) }
  seg(30, (s.mag?.ut ?? 0) / 150, 100, 160); const r = [...(s.ble?.blips ?? []).map((b) => b[1]), s.cell?.dbm ?? -200]; seg(30, 1 - ring(Math.max(...r)), 280, 160)
  text(c, s.att?.az == null ? '--' : String(Math.round(s.att.az)).padStart(3, '0'), CX, CY, 22)
  for (let i = 0; i < 4; i++) polar(c, (v.sweep + i * 3) * 30, 35, 38, LOW, 2)
  text(c, 'uT', 78 - 30, 128, 12, MID); text(c, 'RF', 208, 128, 12, MID)
  const u = s.gnss?.used; if (u != null) { text(c, String(u), 224, 22, 15); text(c, 'sats', 224, 37, 11, MID) } if (s.ble?.n != null) { text(c, String(s.ble.n), 32, 22, 15); text(c, 'BLE', 32, 37, 11, MID) }
}
/** Left: the table seen from above, pocket straight up. Right: what you see looking down the shot. */
export function render(c: C, v: View) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H); brackets(c)
  if (v.notice) { const [a, b] = v.notice.split('|'); text(c, a, CX, b ? CY - 12 : CY, 20); if (b) text(c, b, CX, CY + 14, 16, MID); return }
  const s = v.s
  if (v.boot < 3) { arc(c, 20 + v.boot * 20, 0, TAU, MID); text(c, 'SIGNALS', CX, CY, 18 + v.boot); return }
  if (v.mode === 'sound') return v.sound ? sound(c, v) : undefined
  if (!s) return
  ;({ overview: () => overview(c, v, s), field: () => field(c, v, s), rf: () => rf(c, v, s), sky: () => sky(c, s), motion: () => motion(c, s), finder: () => finder(c, v), vib: () => vib(c, s), climb: () => climb(c, v), walk: () => walk(c, v), air: () => air(c, s) })[v.mode]()
}
const METRIC: Record<string, [keyof Hist, string, number]> = { overview: ['ut', 'uT', 4], field: ['ut', 'uT', 4], rf: ['rf', 'dBm', 10], motion: ['g', 'g', 0.3], air: ['hpa', 'hPa', 0.5], sound: ['db', 'dB', 12], finder: ['find', 'dBm', 12], vib: ['mg', 'mg', 2], climb: ['up', 'm', 3] }
/** Last 96 seconds of the page's main reading, or signal per satellite on the sky page. */
export function strip(c: C, v: View) {
  c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH); line(c, 0, SH - 1, 196, SH - 1, LOW)
  if (v.mode === 'walk') return walkStrip(c, v, SW, SH)
  if (v.mode === 'finder' && !v.finder.target) return
  if (v.mode === 'sky') { const sats = [...(v.s?.gnss?.sats ?? [])].sort((a, b) => b[3] - a[3]).slice(0, 32); sats.forEach((x, i) => line(c, i * 6 + 2, SH - 2, i * 6 + 2, SH - 2 - Math.max(1, (x[3] / 50) * 34), x[4] ? HI : LOW, 2)); return text(c, 'C/N0', SW, 20, 12, MID, 'right') }
  const [key, unit, min] = METRIC[v.mode], pts = v.hist.map((h) => h[key]), ok = pts.filter((x): x is number => x != null)
  if (ok.length < 3) return text(c, 'history starts now', 98, 20, 12, LOW)
  let lo = Math.min(...ok), hi = Math.max(...ok); if (hi - lo < min) { const m = (hi + lo) / 2; lo = m - min / 2; hi = m + min / 2 }
  if (key === 'g' && lo < 0) { hi -= lo; lo = 0 }
  c.beginPath(); let up = true; pts.forEach((p, i) => { const x = 194 - (pts.length - 1 - i) * 2; if (p == null) { up = true; return } const y = SH - 5 - ((p - lo) / (hi - lo)) * 30; if (up) c.moveTo(x, y); else c.lineTo(x, y); up = false }); c.strokeStyle = MID; c.lineWidth = 1.5; c.stroke()
  const dp = min < 2 ? 1 : 0; text(c, hi.toFixed(dp), SW, 8, 12, MID, 'right'); text(c, lo.toFixed(dp).length > 5 ? lo.toFixed(dp) : `${lo.toFixed(dp)} ${unit}`, SW, 31, 12, MID, 'right')
}
/** To 16 levels, as on the glasses. Faint edges go to black. Returns lit pixels. */
export function quantise(c: C, w: number, h: number): number { const d = c.getImageData(0, 0, w, h), p = d.data; let lit = 0; for (let i = 0; i < p.length; i += 4) { let v = Math.round(p[i] / 17); if (v < 2) v = 0; if (v) lit++; p[i] = p[i + 1] = p[i + 2] = v * 17 } c.putImageData(d, 0, 0); return lit }
