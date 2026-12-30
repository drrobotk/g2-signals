// Draws the one animated tile (256x144) and the slow history strip (256x40). White on black; shown green.
// Brightness has a job: 15 live reading, 9 structure, 5 ticks, 3 trails.
import type { Hist, View } from './app.ts'
import type { Snap } from './types.ts'
import { aim } from './pool.ts'
export const W = 256, H = 144, SW = 256, SH = 40
const HI = '#fff', MID = '#999', LOW = '#555', DIM = '#333', TAU = Math.PI * 2, CX = W / 2, CY = H / 2
type C = CanvasRenderingContext2D
const rad = (deg: number) => ((deg - 90) * Math.PI) / 180
function text(c: C, s: string, x: number, y: number, size = 16, colour = HI, align: CanvasTextAlign = 'center') { c.font = `700 ${size}px sans-serif`; c.fillStyle = colour; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y) }
function arc(c: C, r: number, a: number, b: number, colour: string, w = 1, x = CX, y = CY) { c.beginPath(); c.arc(x, y, r, a, b); c.strokeStyle = colour; c.lineWidth = w; c.stroke() }
function line(c: C, x1: number, y1: number, x2: number, y2: number, colour: string, w = 1) { c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.strokeStyle = colour; c.lineWidth = w; c.stroke() }
function polar(c: C, deg: number, r1: number, r2: number, colour: string, w = 1) { const a = rad(deg), x = Math.cos(a), y = Math.sin(a); line(c, CX + x * r1, CY + y * r1, CX + x * r2, CY + y * r2, colour, w) }
function dot(c: C, x: number, y: number, r: number, colour: string, hollow = false) { c.beginPath(); c.arc(x, y, r, 0, TAU); if (hollow) { c.strokeStyle = colour; c.lineWidth = 1; c.stroke() } else { c.fillStyle = colour; c.fill() } }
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
  const rel = s.press?.rel ?? 0, x = 62 // height ladder, 5 m a step
  line(c, x, 12, x, 132, LOW); for (let m = Math.ceil((rel - 13) / 5) * 5; m <= rel + 13; m += 5) { const y = CY - (m - rel) * 4.4; line(c, x - 8, y, x, y, MID); text(c, String(m), x - 13, y, 12, MID, 'right') }
  c.beginPath(); c.moveTo(x + 3, CY); c.lineTo(x + 12, CY - 6); c.lineTo(x + 12, CY + 6); c.closePath(); c.fillStyle = HI; c.fill(); text(c, 'm', x + 22, CY, 13, MID)
  const l = Math.min(1, Math.log10((s.lux ?? 0) + 1) / 5), n = Math.round(l * 24) // light dial, log scale
  for (let i = 0; i < 24; i++) { const a = rad(i * 15), r1 = 30, r2 = i < n ? 42 : 34; line(c, 182 + Math.cos(a) * r1, CY + Math.sin(a) * r1, 182 + Math.cos(a) * r2, CY + Math.sin(a) * r2, i < n ? HI : LOW, i < n ? 2 : 1) }
  text(c, s.lux == null ? '--' : s.lux >= 1000 ? `${(s.lux / 1000).toFixed(1)}k` : String(Math.round(s.lux)), 182, CY - 3, 18); text(c, 'lux', 182, CY + 14, 12, MID)
}
function sound(c: C, v: View) { for (let i = 0; i < 24; i++) { const x = 21 + i * 9, h = Math.round(v.sound!.bands[i] * 11); for (let j = 0; j < Math.max(1, h); j++) line(c, x, 122 - j * 9, x + 6, 122 - j * 9, j === h - 1 ? HI : j > h - 4 ? MID : LOW, 2) } text(c, '80 Hz', 20, 134, 11, MID, 'left'); text(c, '7.6 kHz', 236, 134, 11, MID, 'right') }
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
function pool(c: C, v: View, s: Snap) {
  const yaw = s.att?.yaw
  if (v.zeroYaw == null || yaw == null) { line(c, CX, 100, CX, 34, HI, 3); line(c, CX, 30, CX - 8, 44, HI, 3); line(c, CX, 30, CX + 8, 44, HI, 3); return text(c, 'AIM AT POCKET, TAP', CX, 122, 15) }
  const p = aim(yaw, v.zeroYaw), t = (p.cut * Math.PI) / 180, R = 13, x = 66, y = 58
  line(c, x, 6, x, y - R, MID, 2); dot(c, x, y, R, HI); dot(c, x, y + 2 * R, R, MID, true)
  line(c, x - Math.sin(t) * 48, y + 2 * R + Math.cos(t) * 48, x, y + 2 * R, HI, 2)
  if (!p.possible) return text(c, 'TOO WIDE', 188, CY, 18)
  const ox = 188, br = 24
  dot(c, ox, 70, br, LOW); arc(c, br, 0, TAU, HI, 2, ox, 70); arc(c, br, 0, TAU, HI, 2, ox + Math.sin(t) * 2 * br, 70)
  dot(c, ox + Math.sin(t) * 2 * br, 70, 3, HI); text(c, `${Math.abs(p.cut).toFixed(0)} deg`, ox, 122, 20)
}
export function render(c: C, v: View) {
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H); brackets(c)
  if (v.notice) { const [a, b] = v.notice.split('|'); text(c, a, CX, b ? CY - 12 : CY, 20); if (b) text(c, b, CX, CY + 14, 16, MID); return }
  const s = v.s
  if (v.boot < 3) { arc(c, 20 + v.boot * 20, 0, TAU, MID); text(c, 'SIGNALS', CX, CY, 18 + v.boot); return }
  if (v.mode === 'sound') return v.sound ? sound(c, v) : undefined
  if (!s) return
  ;({ overview: () => overview(c, v, s), field: () => field(c, v, s), rf: () => rf(c, v, s), sky: () => sky(c, s), motion: () => motion(c, s), air: () => air(c, s), pool: () => pool(c, v, s) })[v.mode]()
}
const METRIC: Record<string, [keyof Hist, string, number]> = { overview: ['ut', 'uT', 4], field: ['ut', 'uT', 4], rf: ['rf', 'dBm', 10], motion: ['g', 'g', 0.3], air: ['hpa', 'hPa', 0.5], sound: ['db', 'dB', 12] }
/** Last 96 seconds of the page's main reading, or signal per satellite on the sky page. */
export function strip(c: C, v: View) {
  c.fillStyle = '#000'; c.fillRect(0, 0, SW, SH); line(c, 0, SH - 1, 196, SH - 1, LOW)
  if (v.mode === 'pool') { const yaw = v.s?.att?.yaw; if (v.zeroYaw == null || yaw == null) return
    const p = aim(yaw, v.zeroYaw); [['thin', 0], ['1/4', 0.25], ['half', 0.5], ['3/4', 0.75], ['full', 1]].forEach(([n, o]) => { const x = 16 + (o as number) * 200; line(c, x, 2, x, 14, MID, 2); text(c, n as string, x, 28, 12, MID) })
    line(c, 16, 14, 216, 14, LOW); if (p.possible) dot(c, 16 + p.overlap * 200, 8, 6, HI); return }
  if (v.mode === 'sky') { const sats = [...(v.s?.gnss?.sats ?? [])].sort((a, b) => b[3] - a[3]).slice(0, 32); sats.forEach((x, i) => line(c, i * 6 + 2, SH - 2, i * 6 + 2, SH - 2 - Math.max(1, (x[3] / 50) * 34), x[4] ? HI : LOW, 2)); return text(c, 'C/N0', SW, 20, 12, MID, 'right') }
  const [key, unit, min] = METRIC[v.mode], pts = v.hist.map((h) => h[key]), ok = pts.filter((x): x is number => x != null)
  if (ok.length < 3) return text(c, 'history starts now', 98, 20, 12, LOW)
  let lo = Math.min(...ok), hi = Math.max(...ok); if (hi - lo < min) { const m = (hi + lo) / 2; lo = m - min / 2; hi = m + min / 2 }
  if (key === 'g' && lo < 0) { hi -= lo; lo = 0 }
  c.beginPath(); let up = true; pts.forEach((p, i) => { const x = 194 - (pts.length - 1 - i) * 2; if (p == null) { up = true; return } const y = SH - 5 - ((p - lo) / (hi - lo)) * 30; if (up) c.moveTo(x, y); else c.lineTo(x, y); up = false }); c.strokeStyle = MID; c.lineWidth = 1.5; c.stroke()
  const dp = min < 2 ? 1 : 0; text(c, hi.toFixed(dp), SW, 8, 12, MID, 'right'); text(c, `${lo.toFixed(dp)} ${unit}`, SW, 31, 12, MID, 'right')
}
/** To 16 levels, as on the glasses. Faint edges go to black. Returns lit pixels. */
export function quantise(c: C, w: number, h: number): number { const d = c.getImageData(0, 0, w, h), p = d.data; let lit = 0; for (let i = 0; i < p.length; i += 4) { let v = Math.round(p[i] / 17); if (v < 2) v = 0; if (v) lit++; p[i] = p[i + 1] = p[i + 2] = v * 17 } c.putImageData(d, 0, 0); return lit }
