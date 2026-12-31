// State and wording. No drawing and no SDK here, so all of it runs under plain Node tests.
import { demoSnap, demoSound } from './demo.ts'
import { createClimb, createFinder, createWalk, type ClimbView, type FinderView, type WalkView } from './tools.ts'
import { MODES, NAMES, SOUND_VIEWS, type Link, type Live, type Mode, type Snap, type Sound , type SoundView } from './types.ts'
/** Waterfall columns, their spacing, and how fast a peak marker falls (full scale per second). */
export const COLUMNS = 48, COLUMN_MS = 250, PEAK_FALL = 0.2
export const REF = 49, STALE_MS = 6000, MIC_MS = 120_000
export type Hist = { ut: number | null; rf: number | null; hpa: number | null; lux: number | null; g: number | null; db: number | null; find: number | null; mg: number | null; up: number | null }
export type View = {
  mode: Mode; header: string; left: string; right: string; footer: string
  s: Snap | null; sound: Sound | null; soundView: SoundView; notice: string; dim: boolean; base: number; sweep: number; hist: Hist[]; boot: number; menu: string[]; micOff: boolean; finder: FinderView; climb: ClimbView; walk: WalkView
}
export type Gesture = 'up' | 'down' | 'tap' | 'double' | 'long'
const f = (v: number | null | undefined, dp = 0, unit = '') => (v == null ? '--' : `${v.toFixed(dp)}${unit}`)
const signed = (v: number | null, dp = 1) => (v == null ? '--' : `${+v.toFixed(dp) < 0 ? '-' : '+'}${Math.abs(v).toFixed(dp)}`)
export function strongest(s: Snap | null): [string, number] | null {
  const all: [string, number][] = [...(s?.ble?.blips ?? []).map((x) => ['BLE', x[1]] as [string, number]), ...(s?.wifi && (s.wifi.age ?? 999) < 180 ? s.wifi.aps.map((x) => ['Wi-Fi', x[1]] as [string, number]) : []), ...(s?.cell?.dbm != null ? [[s.cell.rat ?? 'Cell', s.cell.dbm] as [string, number]] : [])]
  return all.sort((a, b) => b[1] - a[1])[0] ?? null
}
const point = (az: number | null | undefined) => (az == null ? '--' : ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(az / 45) % 8])
export const agoText = (ms: number) => (ms < 1000 ? '<1 s' : ms < 90_000 ? `${Math.floor(ms / 1000)} s` : ms < 5_400_000 ? `${Math.floor(ms / 60_000)} min` : `${Math.floor(ms / 3_600_000)} h`)

const trendWord = (t: number) => { const a = Math.abs(t), d = t > 0 ? 'rising' : 'falling'; return a < 0.2 ? 'steady' : a <= 1.5 ? `${d} slow` : a <= 3.5 ? d : `${d} fast` }
export function createApp(deps: { now: () => number; exit: () => void; saveDemo: (on: boolean) => void }, demo = false) {
  let mode: Mode = 'overview', link: Link = 'start', live: Live | null = null, gotAt = 0, held: { s: Snap | null; sound: Sound | null; at: number; climb: ClimbView } | null = null
  const finder = createFinder(), climb = createClimb(), walk = createWalk(), learn = (s: Snap | null) => { const t = deps.now(); finder.add(t, s); climb.add(t, s?.press?.hpa); walk.add(t, s) }
  let base: number | null = null, hist: Hist[] = [], histAt = 0, sweep = 0, sound: Sound | null = null, micSince = 0, bootAt = 0, demoStart = deps.now(), said = '', saidUntil = 0
  const say = (t: string, ms = 2500) => { said = t; saidUntil = deps.now() + ms }
  const demoT = () => (deps.now() - demoStart) / 1000
  const snap = () => (demo ? demoSnap(demoT()) : live?.s ?? null)
  const age = () => (demo ? 0 : live?.age == null ? Infinity : live.age + (deps.now() - gotAt))
  let soundView: SoundView = 'bars', peakAt = 0, columnAt = 0, peaks: number[] = [], fall: number[][] = []
  const forget = () => { sound = null; peaks = []; fall = []; peakAt = columnAt = 0 }
  function hear(s: Sound | null) {
    if (!s) return
    const now = deps.now(), drop = peakAt ? ((now - peakAt) / 1000) * PEAK_FALL : 0; peakAt = now
    peaks = s.bands.map((b, i) => Math.max(b, (peaks[i] ?? 0) - drop))
    if (now - columnAt >= COLUMN_MS) { columnAt = now; fall = [...fall, s.bands].slice(-COLUMNS) }
    sound = { ...s, peaks, fall }
  }
  const stale = () => !demo && age() > STALE_MS
  const micOn = () => mode === 'sound' && !held && !demo && deps.now() - micSince < MIC_MS
  const heardSound = () => (demo ? demoSound(demoT()) : micOn() ? sound : null)
  function go(m: Mode) { mode = m; held = null; forget(); saidUntil = 0; if (m === 'sound') micSince = deps.now() }
  function record() {
    if (demo) learn(snap())
    if (deps.now() - histAt < 1000 || held) return
    histAt = deps.now(); const s = snap(); if (!s || stale()) return
    hist = [...hist, { ut: s.mag?.ut ?? null, rf: strongest(s)?.[1] ?? null, hpa: s.press?.hpa ?? null, lux: s.lux, g: s.lin?.g ?? null, db: heardSound()?.db ?? null, find: finder.dbm, mg: s.vib?.mg ?? null, up: climb.view().net }].slice(-96)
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
    if ((mode === 'finder' || mode === 'vib') && s && (s.v ?? 0) < 11) return 'UPDATE COMPANION|link on phone page'
    if (mode === 'finder' && !finder.view(deps.now()).list.length && !finder.locked) return bad(st?.ble, 'BLUETOOTH', 'BLUETOOTH IS OFF|turn it on') || 'SEARCHING'
    if (mode === 'vib' && !s?.vib) return 'STARTING SENSOR'
    if (mode === 'climb' && s?.press?.hpa == null) return bad(st?.press, 'PRESSURE', '') || 'WAITING FOR AIR'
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
      case 'finder': { const v = finder.view(deps.now()), x = v.target
        return x ? [['SIGNAL', `${x.dbm} dBm`, 'BEST', `${x.best} dBm`], ['HEARD', x.age < 2 ? 'just now' : `${agoText(x.age * 1000)} ago`, 'tap: list', '']] : [['NEARBY', `${v.list.length} found`, '', ''], ['PICK ONE', 'long: next', 'tap: track', '']] }
      case 'vib': { const v = s?.vib, hz = v?.hz
        return [['TURNING AT', hz ? `${(hz * 60).toFixed(0)} rpm` : '--', 'if one shake', 'per turn'], ['SIZE', v?.mg == null ? '--' : `${v.mg.toFixed(1)} mg`, 'SENSOR', `${f(v?.fs)}/s`]] }
      case 'climb': { const v = held?.climb ?? climb.view()
        return [['HEIGHT', `${signed(v.net)} m`, 'from start', ''], ['TOTAL UP', `${v.up.toFixed(0)} m`, 'TOTAL DOWN', `${v.down.toFixed(0)} m`]] }
      case 'walk': { const v = walk.view(), n = walk.now
        return [['MOBILE', f(n?.cell, 0, ' dBm'), v.worst ? 'WORST' : '', v.worst ? `${v.worst.cell} dBm` : ''], ['WI-FI', n?.wifi == null ? 'not joined' : `${n.wifi} dBm`, v.worstWifi ? 'WORST' : '', v.worstWifi ? `${v.worstWifi.wifi} dBm` : '']] }
      case 'air': { const t = demo ? 0.8 : live?.trend ?? null
        return [['PRESSURE', f(s?.press?.hpa, 1), t == null ? 'needs 20 min' : `${signed(t)}/3h`, t == null ? '' : trendWord(t)], [s?.near ? 'COVERED' : 'LIGHT', f(s?.lux, 0, ' lux'), 'PHONE', d ? f(s?.dev?.temp, 0, ' C') : f(s?.dev?.batt, 0, '%')]] }
      case 'sound': return [['LEVEL', f(snd?.db, 0, ' dBFS'), 'not SPL', ''], ['PEAK', snd ? `${snd.peakHz.toFixed(0)} Hz` : '--', 'audio not', 'kept']]
    }
  }
  function input(g: Gesture) {
    if (g === 'double') return deps.exit()
    if (g === 'up' || g === 'down') go(MODES[(MODES.indexOf(mode) + (g === 'down' ? 1 : MODES.length - 1)) % MODES.length])
    else if (g === 'tap' && mode === 'finder') { const r = finder.toggle(deps.now()); if (r !== 'none') say(r === 'locked' ? 'walk slowly and watch the dial' : 'pick another') ; hist = [] }
    else if (g === 'long' && mode === 'finder') { if (!finder.locked) finder.next() }
    else if (g === 'tap' && mode === 'walk') { walk.toggle(); say(walk.view().on ? 'recording: walk around' : 'stopped') }
    else if (g === 'long' && mode === 'walk') { walk.clear(); say('walk cleared') }
    else if (g === 'long' && mode === 'climb') { climb.reset(); held = null; say('counting from here') }
    else if (g === 'tap') { if (mode === 'sound' && !demo && !micOn() && !held) { micSince = deps.now(); forget() } else if (held) { held = null; if (mode === 'sound') micSince = deps.now() } else held = { s: snap(), sound: heardSound(), at: deps.now(), climb: climb.view() } }
    else if (g === 'long' && mode === 'field') zero()
    else if (g === 'long' && mode === 'sound') soundView = nextView()
  }
  const nextView = () => SOUND_VIEWS[(SOUND_VIEWS.indexOf(soundView) + 1) % SOUND_VIEWS.length]
  function zero() { const ut = snap()?.mag?.ut; if (ut == null || stale()) return say('no field reading'); base = base == null ? ut : null; say(base == null ? `ref back to ${REF} uT` : `zeroed at ${ut.toFixed(1)} uT`) }
  function setDemo(on: boolean) { if (on === demo) return; demo = on; demoStart = deps.now(); hist = []; held = null; base = null; climb.reset(); walk.clear(); if (finder.locked) finder.toggle(deps.now()); deps.saveDemo(on) }
  function menu(): [string, () => void][] {
    const j = (m: Mode, t: string): [string, () => void] => [t, () => go(m)]
    return [j('finder', 'Finder'), j('vib', 'Vibration'), j('climb', 'Climb'), j('walk', 'Signal walk'), j('field', 'Field'), j('rf', 'RF radar'), j('sky', 'Sky'), j('sound', 'Sound'), [base == null ? 'Zero the field' : 'Clear field zero', zero], [demo ? 'Demo: turn off' : 'Demo feed', () => setDemo(!demo)]]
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
      footer: deps.now() < saidUntil ? said : held ? `held ${agoText(deps.now() - held.at)}   tap: resume` : mode === 'finder' ? (finder.locked ? 'tap: back to the list' : 'long press: next   tap: track') : mode === 'walk' ? (walk.view().on ? 'recording   tap: stop' : walk.view().pts.length ? 'tap: new walk   long press: clear' : 'tap: start') : mode === 'climb' ? 'tap: hold   long press: count from here' : mode === 'sound' ? `tap: hold   long press: ${nextView()}` : `${where}   tap: hold`.trim(),
      s, sound: snd, soundView, notice: n, dim, base: base ?? REF, sweep, hist, boot: bootAt ? Math.min(3, Math.floor((deps.now() - bootAt) / 500)) : 3, menu: menu().map(([t]) => t), micOff: mode === 'sound' && !micOn(), finder: finder.view(deps.now()), climb: held?.climb ?? climb.view(), walk: walk.view(),
    }
  }
  return {
    view, input, menu, setDemo, micOn, go,
    receive(l: Live) { live = l; gotAt = deps.now(); link = 'ok'; if (!demo) learn(l.s) }, setLink(l: Link) { link = l }, heard(s: Sound | null) { hear(s) },
    get mode() { return mode }, get demo() { return demo }, get link() { return link },
  }
}
export type App = ReturnType<typeof createApp>
