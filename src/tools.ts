// The three pages that remember things: Finder, Climb and Signal walk. No drawing and no clock here: time is passed in.
import type { Snap } from './types.ts'
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length

export type Found = { id: number; dbm: number; age: number; name: string }
export type FinderView = { list: Found[]; cursor: number; target: { name: string; dbm: number; best: number; trend: -1 | 0 | 1; age: number; lost: boolean } | null }
export const heat = (dbm: number) => Math.min(1, Math.max(0, (dbm + 100) / 55))
export const heatWord = (dbm: number) => (dbm >= -50 ? 'VERY HOT' : dbm >= -62 ? 'HOT' : dbm >= -75 ? 'WARM' : dbm >= -88 ? 'COOL' : 'COLD')
export function createFinder() {
  let found: Found[] = [], order: number[] = [], sortedAt = -Infinity, cursor: number | null = null, before: number | null = null, movedAt = -Infinity, chosen = false, target: { id: number; name: string } | null = null, best = -127, seen = 0, last = -127, hist: [number, number][] = []
  const list = () => order.map((id) => found.find((f) => f.id === id)).filter((f): f is Found => !!f)
  return {
    add(t: number, s: Snap | null) {
      if (!s?.find) return
      const twice = new Set<string>(), names = new Set<string>(); for (const [, , , n] of s.find) if (n) { if (names.has(n)) twice.add(n); names.add(n) }
      const hex = (id: number) => id.toString(16).toUpperCase().padStart(4, '0').slice(0, 2)
      found = s.find.map(([id, dbm, age, n]) => ({ id, dbm, age, name: !n ? `Unnamed ${hex(id)}` : twice.has(n) ? `${n} ${hex(id)}` : n }))
      // Strengths jitter, so the order settles for three seconds at a time. Named devices come first.
      if (t - sortedAt > 3000) { sortedAt = t; const plain = (f: Found) => (f.name.startsWith('Unnamed') ? 1 : 0); order = [...found].sort((a, b) => plain(a) - plain(b) || b.dbm - a.dbm).map((f) => f.id) }
      else for (const f of found) if (!order.includes(f.id)) order.push(f.id)
      // The highlight is the top row until you choose, then it stays on that device wherever it moves.
      if (!chosen || cursor == null || !order.includes(cursor)) { const top = list()[0]?.id ?? null; chosen = false; if (top !== cursor) { before = cursor; movedAt = t; cursor = top } }
      if (!target) return
      const f = found.find((x) => x.id === target!.id); if (!f) return
      seen = t - f.age * 1000; if (f.age < 4) { last = f.dbm; best = Math.max(best, f.dbm); hist.push([t, f.dbm]); hist = hist.filter(([at]) => t - at < 9000) }
    },
    next() { const l = list(); if (!l.length) return; const i = l.findIndex((f) => f.id === cursor); cursor = l[(Math.max(0, i) + 1) % l.length].id; chosen = true },
    toggle(t: number): 'locked' | 'open' | 'none' {
      if (target) { target = null; return 'open' }
      // The glasses run a little behind, so a tap just after the top row changed means the one still on show.
      const want = !chosen && t - movedAt < 1200 && before != null ? before : cursor, l = list(), f = l.find((x) => x.id === want) ?? l[0]; if (!f) return 'none'
      target = { id: f.id, name: f.name }; best = last = f.dbm; seen = t - f.age * 1000; hist = []; return 'locked'
    },
    view(t: number): FinderView {
      const l = list(), now = hist.filter(([at]) => t - at < 2500).map((h) => h[1]), before = hist.filter(([at]) => t - at >= 3000).map((h) => h[1]), d = now.length > 2 && before.length > 4 ? mean(now) - mean(before) : 0, age = Math.max(0, (t - seen) / 1000)
      return { list: l, cursor: Math.max(0, l.findIndex((f) => f.id === cursor)), target: target ? { name: target.name, dbm: last, best, trend: d > 2.5 ? 1 : d < -2.5 ? -1 : 0, age, lost: age > 15 } : null }
    },
    get locked() { return !!target }, get dbm() { return target ? last : null },
  }
}

/** Height from air pressure. Weather moves it by metres an hour, stairs by metres a minute, so only quick changes count. */
export const FLOOR = 3
export type ClimbView = { net: number; floors: number; up: number; down: number; speed: number; moving: boolean }
export function createClimb() {
  let pts: [number, number][] = [], ref: number | null = null, net = 0, up = 0, down = 0, mark = 0, still = true, stillSince = 0, speed = 0
  const alt = (hpa: number) => 44330 * (1 - (hpa / 1013.25) ** 0.1903)
  return {
    add(t: number, hpa: number | null | undefined) {
      if (hpa == null) return
      const a = alt(hpa), gap = pts.length ? t - pts[pts.length - 1][0] : 0
      if (ref == null || gap > 15_000) { ref = a - net; pts = []; still = true }
      pts.push([t, a]); while (pts.length > 2 && t - pts[0][0] > 4000) pts.shift()
      const mt = mean(pts.map((p) => p[0])), ma = mean(pts.map((p) => p[1])), v = pts.reduce((s, p) => s + (p[0] - mt) ** 2, 0)
      speed = v > 0 && t - pts[0][0] > 1500 ? (pts.reduce((s, p) => s + (p[0] - mt) * (p[1] - ma), 0) / v) * 1000 : 0
      if (Math.abs(speed) > 0.2) { still = false; stillSince = t } else if (!still && Math.abs(speed) < 0.12 && t - stillSince > 3000) { still = true; net = ma - ref; const d = net - mark; if (d > 1) up += d; else if (d < -1) down -= d; mark = net }
      if (still) ref = ma - net; else net = a - ref
    },
    reset() { net = up = down = mark = 0; ref = null; pts = []; still = true; speed = 0 },
    view: (): ClimbView => { const d = net - mark; return { net, floors: Math.round(net / FLOOR) + 0, up: up + (d > 1 ? d : 0), down: down + (d < -1 ? -d : 0), speed: still ? 0 : speed, moving: !still } },
  }
}

/** Signal strength along a walk, one point a second. Kept in memory only, never with a place. */
export type Step = { t: number; steps: number; cell: number | null; wifi: number | null }
export type WalkView = { on: boolean; pts: Step[]; worst: Step | null; worstWifi: Step | null; dip: boolean; secs: number; steps: number }
export const quality = (cell: number | null) => (cell == null ? 0 : cell < -110 ? 1 : cell < -95 ? 2 : 3)
export function createWalk() {
  let on = false, pts: Step[] = [], from = 0, base = 0, last: Step | null = null
  const low = (k: 'cell' | 'wifi') => pts.reduce<Step | null>((a, p) => (p[k] != null && (a == null || p[k]! < a[k]!) ? p : a), null)
  return {
    add(t: number, s: Snap | null) { if (!s) return; if (on && !pts.length) { from = t; base = s.steps ?? 0 } last = { t: (t - from) / 1000, steps: Math.max(0, (s.steps ?? 0) - base), cell: s.cell?.dbm ?? null, wifi: s.link ?? null }; if (!on || (pts.length && last.t - pts[pts.length - 1].t < 1)) return; pts.push(last); if (pts.length >= 3600) on = false },
    toggle() { on = !on; if (on) pts = [] }, clear() { on = false; pts = [] },
    view: (): WalkView => { const z = pts[pts.length - 1]; return { on, pts, worst: low('cell'), worstWifi: low('wifi'), dip: Math.max(...pts.map((p) => p.cell ?? -999)) - (low('cell')?.cell ?? 0) >= 6, secs: z?.t ?? 0, steps: z?.steps ?? 0 } },
    get now() { return last },
  }
}
