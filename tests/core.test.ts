import assert from 'node:assert/strict'
import { createApp, agoText, STALE_MS } from '../src/app.ts'
import { demoSnap } from '../src/demo.ts'
import { analyser } from '../src/sound.ts'
import { createClimb } from '../src/tools.ts'
import { MODES, type Mode, type Snap } from '../src/types.ts'
let n = 0, bad = 0; const test = (name: string, f: () => void) => { n++; try { f() } catch (e) { bad++; console.log('FAIL', name, (e as Error).message) } }
const make = (demo = false) => { let now = 1e6, exits = 0; const app = createApp({ now: () => now, exit: () => exits++, saveDemo: () => {} }, demo); return { app, tick: (ms: number) => { now += ms }, get exits() { return exits }, get now() { return now } } }
const snap = (over: Partial<Snap> = {}): Snap => ({ ...demoSnap(1), ...over }), live = (s: Snap | null, age = 100) => ({ seq: 1, age, rate: 4, trend: null, s })
const lines = (t: string) => t.split('\n')
test('every page: short lines, no micro sign, all bytes ASCII', () => { for (const demo of [true, false]) for (const mode of MODES) for (const hold of [false, true]) { const { app } = make(demo); app.receive(live(snap())); app.go(mode); if (hold) app.input('tap'); const v = app.view(); for (const l of [...lines(v.left), ...lines(v.right)]) assert.ok(l.length <= 12, `${mode}: ${l}`); assert.ok(lines(v.left).length <= 4 && lines(v.right).length <= 4); assert.match(v.header + v.left + v.right + v.footer + v.notice, /^[\x20-\x7e\n]*$/); assert.ok(v.header.length < 40 && v.footer.length < 44) } })
test('swipes go round all pages and back', () => { const { app } = make(true), seen: Mode[] = []; for (let i = 0; i < MODES.length; i++) { seen.push(app.mode); app.input('down') } assert.deepEqual(seen, [...MODES]); assert.equal(app.mode, 'overview'); app.input('up'); assert.equal(app.mode, 'sound') })
test('demo is labelled on every page', () => { const { app } = make(true); for (const m of MODES) { app.go(m); assert.match(app.view().header, /DEMO/); app.input('tap'); assert.match(app.view().header, /DEMO/) } })
test('double press exits from anywhere', () => { const x = make(true); x.app.input('double'); assert.equal(x.exits, 1) })
test('tap holds the reading, tap again resumes', () => { const x = make(); x.app.receive(live(snap())); x.app.go('field'); x.app.input('tap'); x.app.receive(live(snap({ mag: { ut: 90, x: 1, y: 1, z: 1, acc: 3 } }))); assert.notEqual(x.app.view().s?.mag?.ut, 90); assert.match(x.app.view().header, /HOLD/); x.app.input('tap'); assert.equal(x.app.view().s?.mag?.ut, 90) })
test('link problems explain themselves', () => { const { app } = make(); for (const [l, r] of [['nokey', /NOT PAIRED/], ['badkey', /KEY REFUSED/], ['down', /COMPANION/], ['start', /CONNECTING/]] as const) { app.setLink(l); assert.match(app.view().notice, r); assert.ok(app.view().dim) } app.receive(live(null)); assert.match(app.view().notice, /companion/) })
test('old data is never shown as live', () => { const x = make(); x.app.receive(live(snap())); assert.match(x.app.view().header, /LIVE/); x.tick(STALE_MS + 1); assert.match(x.app.view().notice, /SIGNAL LOST/); assert.doesNotMatch(x.app.view().header, / LIVE$/) })
test('missing permission, no satellites', () => { const { app } = make(); app.receive(live(snap({ ble: null, cell: null, wifi: null, gnss: null, state: { ble: 'denied', gnss: 'denied' } }))); app.go('rf'); assert.match(app.view().notice, /BLUETOOTH NOT ALLOWED/); app.go('sky'); assert.match(app.view().notice, /LOCATION NOT ALLOWED/); app.receive(live(snap({ gnss: null, state: { gnss: 'on' } }))); assert.match(app.view().notice, /SEARCHING/) })
test('microphone only on the sound page, stops by itself and on hold', () => { const x = make(); x.app.receive(live(snap())); for (const m of MODES) { x.app.go(m); assert.equal(x.app.micOn(), m === 'sound') } x.app.go('sound'); x.app.input('tap'); assert.equal(x.app.micOn(), false); x.app.input('tap'); assert.equal(x.app.micOn(), true); x.tick(120_001); assert.equal(x.app.micOn(), false); assert.match(x.app.view().notice, /MIC OFF/); x.app.input('tap'); assert.equal(x.app.micOn(), true); x.app.setDemo(true); assert.equal(x.app.micOn(), false) })
test('RF page says what the ring means', () => { const { app } = make(true); app.go('rf'); assert.match(app.view().right, /RING =\nSTRENGTH/) })
test('field zero', () => { const { app } = make(); app.receive(live(snap())); app.go('field'); app.input('long'); assert.match(app.view().right, /ZERO/); assert.match(app.view().right, /\+0\.0/); app.input('long'); assert.match(app.view().right, /REF 49/) })
test('empty snapshot does not throw', () => { const { app } = make(); const none = { mag: null, att: null, lin: null, steps: null, cadence: null, move: null, press: null, lux: null, near: null, ble: null, wifi: null, cell: null, gnss: null, state: null, dev: null } as Snap; app.receive(live(none)); for (const m of MODES) { app.go(m); app.view() } })
test('menu fits the glasses', () => { const { app } = make(); const m = app.menu(); assert.ok(m.length <= 10); for (const [t] of m) assert.ok(Buffer.byteLength(t) <= 16, t) })
test('spectrum finds a 1 kHz tone', () => { const a = analyser(), pcm = new Int16Array(1600).map((_, i) => Math.sin((2 * Math.PI * 1000 * i) / 16000) * 16384); a.feed(new Uint8Array(pcm.buffer)); const r = a.read()!; assert.ok(Math.abs(r.peakHz - 1000) < 32); assert.ok(Math.abs(r.db + 9) < 0.5, String(r.db)); a.clear(); assert.equal(a.read(), null) })
test('ages', () => { assert.equal(agoText(200), '<1 s'); assert.equal(agoText(61_000), '61 s'); assert.equal(agoText(7.2e6), '2 h') })
const found = (rows: [number, number, number, string][]) => snap({ find: rows })
test('finder: named first, tracks the highlighted device, says closer and further', () => {
  const { app, tick } = make(); app.go('finder'); const show = (a: number, b = -70) => { app.receive(live(found([[1, -40, 0, ''], [2, a, 0, 'Buds'], [3, b, 0, 'Tag']]))); tick(250); return app.view() }
  let v = show(-80); assert.equal(v.finder.list.at(-1)!.name, 'Unnamed 00'); assert.equal(v.finder.list[v.finder.cursor].name, 'Tag'); app.input('long'); v = show(-80); assert.equal(v.finder.list[v.finder.cursor].name, 'Buds')
  for (let i = 0; i < 20; i++) show(-50, -90); app.input('tap'); assert.equal(app.view().finder.target!.name, 'Buds')
  for (let i = 0; i < 24; i++) v = show(-80); assert.equal(v.finder.target!.trend, 0); for (let i = 0; i < 12; i++) v = show(-60); assert.equal(v.finder.target!.trend, 1); assert.equal(v.finder.target!.best, -50)
  for (let i = 0; i < 40; i++) v = show(-60); for (let i = 0; i < 12; i++) v = show(-78); assert.equal(v.finder.target!.trend, -1); assert.equal(v.finder.target!.best, -50)
  for (let i = 0; i < 80; i++) { app.receive(live(found([[3, -70, 0, 'Tag']]))); tick(250); v = app.view() } assert.ok(v.finder.target!.lost); app.input('tap'); assert.equal(app.view().finder.target, null) })
test('finder: a tap just after the top row changed picks the one still on show', () => { const { app, tick } = make(); app.go('finder'); const show = (a: number) => { app.receive(live(found([[2, a, 0, 'Buds'], [3, -70, 0, 'Tag']]))); app.view() }; show(-80); tick(3200); show(-50); tick(400); app.input('tap'); assert.equal(app.view().finder.target!.name, 'Tag'); app.input('tap'); tick(2000); app.input('tap'); assert.equal(app.view().finder.target!.name, 'Buds') })
test('finder: two devices with one name are told apart; old companion is named', () => { const { app } = make(); app.go('finder'); app.receive(live(found([[0x1200, -50, 0, 'Tag'], [0xab00, -60, 0, 'Tag']]))); assert.deepEqual(app.view().finder.list.map((f) => f.name), ['Tag 12', 'Tag AB']); app.receive(live(snap({ v: undefined, find: undefined }))); assert.match(app.view().notice, /UPDATE COMPANION/) })
const gauss = (() => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647; return () => Math.sqrt(-2 * Math.log(r())) * Math.cos(6.283185 * r()) })()
/** hPa for a height profile, with barometer noise passed through the companion's smoothing. */
const ride = (secs: number, height: (t: number) => number, weather = 0) => { const c = createClimb(); let p = 1013; for (let i = 0; i < secs * 4; i++) { const t = i / 4; p += (1013 - height(t) / 8.32 + (weather * t) / 3600 + gauss() * 0.03 - p) * 0.4; c.add(t * 1000, Math.round(p * 100) / 100) } return c.view() }
test('climb: an hour of fast-falling weather is not a climb', () => { for (const w of [-2, 0, 2]) { const v = ride(3600, () => 0, w); assert.equal(v.floors, 0); assert.ok(Math.abs(v.net) < 1 && v.up < 1.5 && v.down < 1.5, JSON.stringify(v)) } })
test('climb: stairs and a lift are counted, up and down', () => { const stairs = ride(120, (t) => Math.min(9, Math.max(0, (t - 20) * 0.35))); assert.equal(stairs.floors, 3); assert.ok(Math.abs(stairs.net - 9) < 1, String(stairs.net)); const lift = ride(120, (t) => (t < 60 ? Math.min(30, Math.max(0, (t - 10) * 1.5)) : Math.max(0, 30 - (t - 60) * 1.5))); assert.equal(lift.floors, 0); assert.ok(Math.abs(lift.up - 30) < 2 && Math.abs(lift.down - 30) < 2, JSON.stringify(lift)) })
test('walk: finds the weakest spot, keeps recording on other pages, clears', () => { const { app, tick } = make(); app.go('walk'); app.input('tap'); for (let i = 0; i < 60; i++) { app.receive(live(snap({ steps: 500 + i * 2, link: i > 40 ? null : -60, cell: { rat: 'LTE', dbm: i === 30 ? -119 : -90, band: 3, near: [] } }))); tick(1000); if (i === 10) app.go('sky') } app.go('walk'); const v = app.view().walk; assert.equal(v.worst!.steps, 60); assert.equal(v.worst!.cell, -119); assert.ok(v.on); app.input('tap'); assert.ok(!app.view().walk.on); app.input('long'); assert.equal(app.view().walk.pts.length, 0) })
console.log(bad ? `FAIL core ${n - bad}/${n}` : `PASS core ${n}/${n}`); process.exit(bad ? 1 : 0)

test('sound: long press cycles the views, peaks hold then fall, waterfall is bounded', () => {
  const x = make(); x.app.go('sound')
  for (const v of ['waterfall', 'waveform', 'bars']) { x.app.input('long'); assert.equal(x.app.view().soundView, v) }
  const frame = (b: number) => ({ bands: Array(24).fill(b), db: -20, peakHz: 440 })
  x.app.heard(frame(1)); x.tick(1000); x.app.heard(frame(0))
  assert.ok(Math.abs(x.app.view().sound!.peaks![0] - 0.8) < 1e-9)
  for (let i = 0; i < 80; i++) { x.tick(250); x.app.heard(frame(0.5)) }
  assert.equal(x.app.view().sound!.fall!.length, 48)
  x.app.go('rf'); x.app.go('sound'); assert.equal(x.app.view().sound, null)
})
