// Drawings for Finder, Vibration, Climb and Signal walk, on the same 256x144 tile.
import type { View } from './app.ts'
import { HI, LOW, MID, DIM, W, H, CX, CY, dot, line, text, type C } from './pen.ts'
import { FLOOR, heat, heatWord, quality, type Step } from './tools.ts'
import type { Snap } from './types.ts'
const clip = (c: C, s: string, w: number) => { while (s.length > 1 && c.measureText(s).width > w) s = s.slice(0, -1); return s.trim() }
const chevron = (c: C, x: number, y: number, dir: number, colour: string, s = 9) => { c.beginPath(); c.moveTo(x - s, y + dir * s * 0.55); c.lineTo(x, y - dir * s * 0.55); c.lineTo(x + s, y + dir * s * 0.55); c.strokeStyle = colour; c.lineWidth = 3; c.stroke() }

export function finder(c: C, v: View) {
  const { list, cursor, target: t } = v.finder
  if (!t) {
    const top = Math.max(0, Math.min(cursor - 2, list.length - 5))
    list.slice(top, top + 5).forEach((f, i) => {
      const y = 16 + i * 28, on = top + i === cursor, k = Math.round(heat(f.dbm) * 5)
      if (on) { c.beginPath(); c.roundRect(2, y - 13, W - 4, 26, 6); c.strokeStyle = HI; c.lineWidth = 2; c.stroke() }
      c.font = '700 16px sans-serif'; text(c, clip(c, f.name, 186), 12, y + 1, 16, on ? HI : MID, 'left')
      for (let b = 0; b < 5; b++) { const h = 4 + b * 3; c.fillStyle = b < k ? (on ? HI : MID) : DIM; c.fillRect(212 + b * 7, y + 8 - h, 5, h) }
    })
    return
  }
  // A half dial that fills as you get closer. The outer mark is the best reading so far.
  const cy = 100, n = 25, lit = t.lost ? 0 : Math.round(heat(t.dbm) * n), best = Math.round(heat(t.best) * n)
  const at = (i: number, r: number): [number, number] => { const a = Math.PI * (1 + (i + 0.5) / n); return [CX + Math.cos(a) * r, cy + Math.sin(a) * r] }
  for (let i = 0; i < n; i++) { const [x1, y1] = at(i, 72), [x2, y2] = at(i, i < lit ? 94 : 82); line(c, x1, y1, x2, y2, i < lit ? HI : LOW, i < lit ? 5 : 2) }
  if (best > 0) { const [x, y] = at(best - 1, 99); dot(c, x, y, 3, HI) }
  if (t.lost) { text(c, 'NOT HEARD', CX, 72, 22); text(c, 'go back a few steps', CX, 98, 14, MID) }
  else { text(c, heatWord(t.dbm), CX, 74, 27); if (t.trend) { const s = v.sweep % 2; const w = t.trend > 0 ? 'getting closer' : 'moving away'; c.font = '700 13px sans-serif'; const half = c.measureText(w).width / 2; chevron(c, CX - half - 4, 101, t.trend, s ? HI : MID, 6); text(c, w, CX + 9, 101, 13, HI) } else text(c, 'keep walking', CX, 101, 14, MID) }
  c.font = '700 15px sans-serif'; text(c, clip(c, t.name, 240), CX, 131, 15, MID)
}

export function vib(c: C, s: Snap) {
  const v = s.vib!
  if (!v.bands) { text(c, 'LISTENING', CX, CY - 20, 20); c.strokeStyle = MID; c.lineWidth = 2; c.strokeRect(48, CY + 2, 160, 12); c.fillStyle = HI; c.fillRect(51, CY + 5, 154 * Math.min(1, v.fill * 4), 6); return text(c, 'rest the phone on it', CX, CY + 36, 14, MID) }
  const top = v.top ?? 50, x0 = 8, w = 240, base = 118, n = v.bands.length, pk = v.hz == null ? -9 : (v.hz / top) * n - 0.5
  v.bands.forEach((b, i) => { const h = Math.max(1, (b / 100) * 74), near = Math.abs(i - pk) < 1.6; c.fillStyle = near ? HI : LOW; c.fillRect(x0 + i * 4, base - h, 3, h) })
  line(c, x0, base + 2, x0 + w, base + 2, MID); for (let k = 0; k <= 5; k++) line(c, x0 + (w * k) / 5, base + 2, x0 + (w * k) / 5, base + 7, MID)
  text(c, '0', x0, 135, 12, MID, 'left'); text(c, `${top} Hz`, x0 + w, 135, 12, MID, 'right')
  if (v.hz == null) return text(c, 'no steady vibration', CX, 20, 17, MID)
  text(c, `${v.hz.toFixed(v.hz < 100 ? 1 : 0)} Hz`, CX, 18, 30)
}

export function climb(c: C, v: View) {
  const k = v.climb, gap = 30, y = (m: number) => CY + ((k.net - m) / FLOOR) * gap, x1 = 66, x2 = 128
  // The shaft slides past a fixed lift car, one line for every three metres.
  line(c, x1, 0, x1, H, LOW); line(c, x2, 0, x2, H, LOW)
  for (let f = k.floors - 3; f <= k.floors + 3; f++) { const fy = y(f * FLOOR); line(c, x1 - 8, fy, x2 + 8, fy, f === 0 ? HI : MID, f === 0 ? 2 : 1); if (fy > 8 && fy < H - 8) text(c, f > 0 ? `+${f}` : String(f), x1 - 14, fy, 15, f === k.floors ? HI : MID, 'right') }
  c.fillStyle = '#000'; c.fillRect(x1 + 9, CY - 13, x2 - x1 - 18, 26); c.beginPath(); c.roundRect(x1 + 10, CY - 12, x2 - x1 - 20, 24, 4); c.strokeStyle = HI; c.lineWidth = 3; c.stroke(); line(c, CX - 31, CY - 11, CX - 31, CY + 11, MID)
  const x = 200, up = k.speed >= 0 ? 1 : -1
  text(c, k.floors > 0 ? `+${k.floors}` : String(k.floors), x, 50, 46); text(c, Math.abs(k.floors) === 1 ? 'floor' : 'floors', x, 82, 15, MID)
  if (k.moving) { const q = Math.min(3, 1 + Math.floor(Math.abs(k.speed) / 0.6)); for (let i = 0; i < q; i++) chevron(c, x - 38 + i * 0, 112 - up * (i - (q - 1) / 2) * 10, up, (v.sweep + i) % 3 ? HI : MID, 9); text(c, `${Math.abs(k.speed).toFixed(1)} m/s`, x + 14, 112, 17) }
  else text(c, 'level', x, 112, 15, MID)
}

export function walk(c: C, v: View) {
  const k = v.walk
  if (!k.pts.length) { ;[10, 18, 26, 34, 42].forEach((h, i) => { c.fillStyle = i < 3 ? HI : LOW; c.fillRect(CX - 36 + i * 16, 70 - h, 10, h) }); text(c, 'FIND THE DEAD SPOTS', CX, 96, 16); return text(c, 'tap, walk around, tap again', CX, 120, 14, MID) }
  const x0 = 6, w = 244, y = (d: number) => 10 + ((-45 - Math.max(-130, Math.min(-45, d))) / 85) * 104, n = k.pts.length, x = (i: number) => x0 + (n < 2 ? 0 : (i / (n - 1)) * w)
  for (let i = 0; i < w; i += 8) line(c, x0 + i, y(-110), x0 + i + 3, y(-110), LOW)
  const trace = (key: 'cell' | 'wifi', colour: string, width: number) => { c.beginPath(); let up = true; k.pts.forEach((p, i) => { const d = p[key]; if (d == null) { up = true; return } if (up) c.moveTo(x(i), y(d)); else c.lineTo(x(i), y(d)); up = false }); c.strokeStyle = colour; c.lineWidth = width; c.stroke() }
  trace('wifi', MID, 1.5); trace('cell', HI, 3)
  const mark = (p: Step | null, key: 'cell' | 'wifi', colour: string) => { if (!p || n < 5) return; const i = k.pts.indexOf(p), px = Math.min(W - 10, Math.max(10, x(i))), py = y(p[key]!); c.beginPath(); c.arc(px, py, 7, 0, Math.PI * 2); c.strokeStyle = colour; c.lineWidth = 2; c.stroke() }
  mark(k.worstWifi, 'wifi', MID); if (k.dip) mark(k.worst, 'cell', HI)
  text(c, 'weak', x0, y(-110) - 8, 11, MID, 'left')
  const bad = k.worst; text(c, bad && n > 4 && !k.dip ? 'steady so far' : bad && n > 4 ? `weakest ${bad.steps ? `${bad.steps} steps` : `${bad.t.toFixed(0)} s`} in` : 'walking', x0, 133, 14, HI, 'left')
  if (k.on && v.sweep % 2) dot(c, W - 14, 133, 5, HI); text(c, `${Math.floor(k.secs / 60)}:${String(Math.floor(k.secs % 60)).padStart(2, '0')}`, W - 26, 133, 14, MID, 'right')
}
/** The walk as one bar: tall and bright where the mobile signal was good, gaps where there was none. */
export function walkStrip(c: C, v: View, w: number, h: number) {
  const p = v.walk.pts; if (!p.length) return
  for (let i = 0; i < w / 4; i++) { const from = Math.floor((i * p.length) / (w / 4)), part = p.slice(from, Math.max(from + 1, Math.floor(((i + 1) * p.length) / (w / 4)))), q = Math.min(...part.map((x) => quality(x.cell))); c.fillStyle = [DIM, LOW, MID, HI][q]; c.fillRect(i * 4, h - 6 - q * 8, 3, 4 + q * 8) }
}
