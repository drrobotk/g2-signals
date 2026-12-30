// State and wording. No drawing and no SDK here, so all of it runs under plain Node tests.
import { demoSnap, demoSound } from './demo.ts'
import { aim } from './pool.ts'
import { MODES, NAMES, type Link, type Live, type Mode, type Snap, type Sound } from './types.ts'
export const REF = 49, STALE_MS = 6000, MIC_MS = 120_000
export type Hist = { ut: number | null; rf: number | null; hpa: number | null; lux: number | null; g: number | null; db: number | null }
export type View = {
  mode: Mode; header: string; left: string; right: string; footer: string
  s: Snap | null; sound: Sound | null; zeroYaw: number | null; notice: string; dim: boolean; base: number; sweep: number; hist: Hist[]; boot: number; menu: string[]; micOff: boolean
}
export type Gesture = 'up' | 'down' | 'tap' | 'double' | 'long'
const f = (v: number | null | undefined, dp = 0, unit = '') => (v == null ? '--' : `${v.toFixed(dp)}${unit}`)
const signed = (v: number | null, dp = 1) => (v == null ? '--' : `${v >= 0 ? '+' : '-'}${Math.abs(v).toFixed(dp)}`)
export function strongest(s: Snap | null): [string, number] | null {
  const all: [string, number][] = [...(s?.ble?.blips ?? []).map((x) => ['BLE', x[1]] as [string, number]), ...(s?.wifi && (s.wifi.age ?? 999) < 180 ? s.wifi.aps.map((x) => ['Wi-Fi', x[1]] as [string, number]) : []), ...(s?.cell?.dbm != null ? [[s.cell.rat ?? 'Cell', s.cell.dbm] as [string, number]] : [])]
  return all.sort((a, b) => b[1] - a[1])[0] ?? null
}
const point = (az: number | null | undefined) => (az == null ? '--' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8])
export const agoText = (ms: number) => (ms < 1000 ? '<1 s' : ms < 90_000 ? `${Math.floor(ms / 1000)} s` : ms < 5_400_000 ? `${Math.floor(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h`)

export function createApp(deps: { now: () => number; exit: () => void; saveDemo: (on: boolean) => void }, demo = false) {
  let mode: Mode = 'overview', link: Link = 'start', live: Live | null = null, gotAt = 0, held: { s: Snap | null; sound: Sound | null; at: number } | null = null
  let zeroYaw: number | null = null
  let base: number | null = null, hist: Hist[] = [], histAt = 0, sweep = 0, sound: Sound | null = null, micSince = 0, bootAt = 0, demoStart = deps.now(), said = '', saidUntil = 0
  const say = (t: string, ms = 2500) => { said = t; saidUntil = deps.now() + ms }
  const demoT = () => (deps.now() - demoStart) / 1000
  const snap = () => (demo ? demoSnap(demoT()) : live?.s ?? null)
  const age = () => (demo ? 0 : live?.age == null ? Infinity : live.age + (deps.now() - gotAt))
  const stale = () => !demo && age() > STALE_MS
  const micOn = () => mode === 'sound' && !held && !demo && deps.now() - micSince < MIC_MS
  const heardSound = () => (demo ? demoSound(demoT()) : micOn() ? sound : null)
  function go(m: Mode) { mode = m; held = null; sound = null; saidUntil = 0; if (m === 'sound') micSince = deps.now() }
  function record() {
    if (deps.now() - histAt < 1000 || held) return
    histAt = deps.now(); const s = snap(); if (!s || stale()) return
    hist = [...hist, { ut: s.mag?.ut ?? null, rf: strongest(s)?.[1] ?? null, hpa: s.press?.hpa ?? null, lux: s.lux, g: s.lin?.g ?? null, db: heardSound()?.db ?? null }].slice(-96)
  }
  function notice(s: Snap | null): string {
    if (mode === 'sound') return demo ? '' : held ? '' : micOn() ? (sound ? '' : 'LISTENING...') : 'MIC OFF|tap to listen'
    if (!demo) {
      if (link === 'start') return 'CONNECTING'
      if (link === 'nokey') return 'NOT PAIRED|open Signals on phone'
      if (link === 'badkey') return 'KEY REFUSED|pair again on phone'
      if (link === 'down') return 'NO COMPANION|press Start in it'
      if (!live?.s) return 'NO PHONE DATA|start the companion'
      if (stale()) return `SIGNAL LOST|last ${agoText(age())} ago`
    }
    const st = s?.state, bad = (v: unknown, what: string, off: string) => (v === 'denied' ? `${what} NOT ALLOWED|allow it in companion` : v === 'missing' ? `NO ${what} SENSOR|this phone lacks it` : v === 'off' ? off : '')
    if (mode === 'field' && s?.mag?.ut == null) return bad(st?.mag, 'MAGNETIC', '') || 'WAITING FOR FIELD'
    if (mode === 'rf' && !s?.ble && !s?.cell && !s?.wifi) return bad(st?.ble, 'BLUETOOTH', 'BLUETOOTH IS OFF|turn it on') || 'SCANNING'
    if (mode === 'sky' && !s?.gnss?.sats.length) return bad(st?.gnss, 'LOCATION', 'LOCATION IS OFF|turn it on') || 'SEARCHING SKY|needs open sky'
    if (mode === 'pool' && s?.att?.yaw == null) return 'WAITING FOR MOTION'
    if (mode === 'motion' && s?.att?.pitch == null) return 'WAITING FOR MOTION'
    if (mode === 'air' && s?.press?.hpa == null && s?.lux == null) return bad(st?.press, 'PRESSURE', '') || 'WAITING FOR AIR'
    return ''
  }
  function sides(s: Snap | null, snd: Sound | null): [string[], string[]] {
    const d = !!held, m = s?.mag, rf = strongest(s), g = s?.gnss, anom = m?.ut == null ? null : m.ut - (base ?? REF)
    switch (mode) {
      case 'overview': return [['FIELD', f(m?.ut, 1, ' uT'), 'HEADING', `${f(s?.att?.az)} ${point(s?.att?.az)}`], ['STRONGEST', rf ? `${rf[0]} ${rf[1]}` : '--', 'PRESSURE', f(s?.press?.hpa, 0, ' hPa')]]
      case 'field': return d ? [['X', f(m?.x, 1), 'Y', f(m?.y, 1)], ['Z', f(m?.z, 1), 'SENSOR', ['poor', 'low', 'medium', 'good'][m?.acc ?? -1] ?? '--']]
        : [['HEADING', `${f(s?.att?.az)} ${point(s?.att?.az)}`, 'of phone', ''], [base == null ? `REF ${REF} uT` : `ZERO ${base.toFixed(0)} uT`, signed(anom), 'uT anomaly', '']]
      case 'rf': return d ? [['WI-FI', `${f(s?.wifi?.n)} seen`, 'scan age', f(s?.wifi?.age, 0, ' s')], ['CELL', s?.cell?.band ? `${s.cell.rat} b${s.cell.band}` : s?.cell?.rat ?? '--', 'neighbours', f(s?.cell?.near.length)]]
        : [['BLE', `${f(s?.ble?.n)} near`, 'WI-FI', `${f(s?.wifi?.n)} seen`], ['CELL', f(s?.cell?.dbm, 0, ' dBm'), 'RING =', 'STRENGTH']]
      case 'sky': { const c = [1, 6, 3, 5].map((k) => g?.sats.filter((x) => x[0] === k).length ?? 0)
        return d ? [['GPS', String(c[0]), 'GALILEO', String(c[1])], ['GLONASS', String(c[2]), 'BEIDOU', String(c[3])]] : [['IN USE', `${f(g?.used)} of ${f(g?.view)}`, 'ACCURACY', g?.fix ? f(g.acc, 0, ' m') : 'no fix'], ['SPEED', g?.speed == null ? '--' : `${(g.speed * 2.23694).toFixed(0)} mph`, 'COURSE', g?.speed != null && g.speed > 1 ? f(g.brg) : '--']] }
      case 'motion': return [['PITCH', f(s?.att?.pitch, 0), 'ROLL', f(s?.att?.roll, 0)], d ? ['PEAK', f(s?.lin?.peak, 2, ' g'), 'STEPS', f(s?.steps)] : [(s?.move ?? '--').toUpperCase(), f(s?.lin?.g, 2, ' g'), 'CADENCE', f(s?.cadence, 0, '/min')]]
      case 'air': { const t = demo ? 0.8 : live?.trend ?? null
        return [['PRESSURE', f(s?.press?.hpa, 1), t == null ? 'learning' : `${signed(t)}/3h`, `${signed(s?.press?.rel ?? null)} m`], [s?.near ? 'COVERED' : 'LIGHT', f(s?.lux, 0, ' lux'), 'PHONE', d ? f(s?.dev?.temp, 0, ' C') : f(s?.dev?.batt, 0, '%')]] }
      case 'pool': { const yaw = s?.att?.yaw
        if (zeroYaw == null || yaw == null) return [['STEP 1', 'phone along', 'ball-pocket,', 'then tap'], ['STEP 2', 'turn phone', 'to cue ball', 'path']]
        const p = aim(yaw, zeroYaw)
        return [['CUT', `${Math.abs(p.cut).toFixed(1)} deg`, 'OVERLAP', p.possible ? `${Math.round(p.overlap * 100)}%` : '--'], ['HIT', p.side === 'CENTRE' ? 'CENTRE' : `${p.side} side`, 'THICKNESS', p.name]] }
      case 'sound': return [['LEVEL', f(snd?.db, 0, ' dBFS'), 'not SPL', ''], ['PEAK', snd ? `${snd.peakHz.toFixed(0)} Hz` : '--', 'audio not', 'kept']]
    }
  }
  function input(g: Gesture) {
    if (g === 'double') return deps.exit()
    if (g === 'up' || g === 'down') go(MODES[(MODES.indexOf(mode) + (g === 'down' ? 1 : MODES.length - 1)) % MODES.length])
    else if (g === 'tap' && mode === 'pool' && zeroYaw == null) setLine()
    else if (g === 'long' && mode === 'pool') { zeroYaw = null; held = null; say('set the pocket line again') }
    else if (g === 'tap') { if (mode === 'sound' && !demo && !micOn() && !held) { micSince = deps.now(); sound = null } else if (held) { held = null; if (mode === 'sound') micSince = deps.now() } else held = { s: snap(), sound: heardSound(), at: deps.now() } }
    else if (g === 'long' && mode === 'field') zero()
  }
  function zero() { const ut = snap()?.mag?.ut; if (ut == null || stale()) return say('no field reading'); base = base == null ? ut : null; say(base == null ? `ref back to ${REF} uT` : `zeroed at ${ut.toFixed(1)} uT`) }
  function setLine() { const y = snap()?.att?.yaw; if (y == null || stale()) return say('no motion reading'); zeroYaw = y; held = null; say('line set: turn to the cue path') }
  function setDemo(on: boolean) { if (on === demo) return; demo = on; demoStart = deps.now(); hist = []; held = null; base = null; zeroYaw = null; deps.saveDemo(on) }
  function menu(): [string, () => void][] {
    const j = (m: Mode, t: string): [string, () => void] => [t, () => go(m)]
    return [j('field', 'Field'), j('rf', 'RF radar'), j('sky', 'Sky'), j('sound', 'Sound'), j('pool', 'Pool aimer'), [base == null ? 'Zero the field' : 'Clear field zero', zero], [demo ? 'Demo: turn off' : 'Demo feed', () => setDemo(!demo)]]
  }
  function view(): View {
    record()
    const s = held ? held.s : snap(), snd = held ? held.sound : heardSound(), n = notice(s), dim = !demo && mode !== 'sound' && (link !== 'ok' || !live?.s || stale())
    if (!held && !dim) sweep = (sweep + 1) % 12
    if (!n && s && !bootAt) bootAt = deps.now()
    const [l, r] = sides(s, snd), status = demo ? 'DEMO DATA' : held ? 'HOLD' : mode === 'sound' ? (micOn() ? 'MIC ON' : 'MIC OFF') : dim ? 'NO LIVE DATA' : 'LIVE'
    const where = demo ? 'synthetic feed' : mode === 'sound' ? 'glasses mic' : live?.age == null ? '' : `${live.rate.toFixed(0)}/s   age ${agoText(age())}`
    return {
      mode, header: `${NAMES[mode]}   ${MODES.indexOf(mode) + 1}/${MODES.length}   ${status}`, left: l.join('\n').trimEnd(), right: r.join('\n').trimEnd(),
      footer: deps.now() < saidUntil ? said : held ? `held ${agoText(deps.now() - held.at)}   tap: resume` : mode === 'pool' ? (zeroYaw == null ? 'tap: set pocket line' : 'tap: freeze   long press: new line') : `${where}   tap: hold`.trim(),
      s, sound: snd, zeroYaw, notice: n, dim, base: base ?? REF, sweep, hist, boot: bootAt ? Math.min(3, Math.floor((deps.now() - bootAt) / 500)) : 3, menu: menu().map(([t]) => t), micOff: mode === 'sound' && !micOn(),
    }
  }
  return {
    view, input, menu, setDemo, micOn, go,
    receive(l: Live) { live = l; gotAt = deps.now(); link = 'ok' }, setLink(l: Link) { link = l }, heard(s: Sound | null) { sound = s },
    get mode() { return mode }, get demo() { return demo }, get link() { return link },
  }
}
export type App = ReturnType<typeof createApp>
