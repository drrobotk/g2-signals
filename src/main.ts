import { AudioInputSource, OsEventTypeList as Ev, waitForEvenAppBridge, type EvenAppBridge } from '@evenrealities/even_hub_sdk'
import { createApp, type Gesture } from './app.ts'
import { createGlasses, stats } from './glasses.ts'
import { live, pair } from './net.ts'
import { H, W, quantise, render } from './render.ts'
import { analyser } from './sound.ts'
import { createStore, timeout } from './store.ts'
import './style.css'
const K = { key: 'signals.key', demo: 'signals.demo' }
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function main() {
  const hosted = typeof (window as any).flutter_inappwebview?.callHandler === 'function'
  const bridge: EvenAppBridge | null = hosted ? await waitForEvenAppBridge() : null
  let problem = '', stopped = false, micState = false, micBusy = false, key = '', lastType: number | undefined, lastAt = 0
  const memory = new Map<string, string>() // outside the Even app nothing is kept
  const store = createStore(bridge ? { get: (k) => bridge.getLocalStorage(k), set: (k, v) => bridge.setLocalStorage(k, v) } : { get: async (k) => memory.get(k) ?? '', set: async (k, v) => { memory.set(k, v); return true } }, 2500, (t) => { problem = t })
  const ears = analyser(), queued: (() => void)[] = []
  let app: ReturnType<typeof createApp> | null = null, glasses: ReturnType<typeof createGlasses> | null = null
  const when = (f: () => void) => { if (app) { f(); changed() } else queued.push(f) }
  const gesture = (g: Gesture) => when(() => app!.input(g))

  // The microphone follows the app state: open only on the Sound page, never in demo or on hold.
  async function mic() {
    if (!bridge || micBusy || !glasses?.ready) return
    const want = !stopped && !!app?.micOn()
    if (want === micState) return
    micBusy = true
    const ok = await timeout(want ? bridge.audioControl(true, AudioInputSource.Glasses) : bridge.audioControl(false), 4000, false)
    if (ok) micState = want; else if (want) problem = 'The glasses microphone did not start.'
    ears.clear(); micBusy = false
    if (!!app?.micOn() !== micState && ok) void mic()
  }
  function changed() { void mic(); glasses?.flush(); phone() }
  function stop() { stopped = true; if (bridge && micState) void timeout(bridge.audioControl(false), 3000, false); micState = false; ears.clear(); glasses?.stop() }

  bridge?.onEvenHubEvent((e) => {
    if (e.audioEvent) { if (app?.micOn() && e.audioEvent.audioPcm) { ears.feed(e.audioEvent.audioPcm); app.heard(ears.read()) } return }
    const src = e.textEvent ?? e.sysEvent ?? e.listEvent, type = src ? src.eventType ?? Ev.CLICK_EVENT : undefined // the SDK omits a zero value
    if (type === Ev.SYSTEM_EXIT_EVENT || type === Ev.ABNORMAL_EXIT_EVENT) return stop()
    if (e.menuItemClickEvent) { const id = e.menuItemClickEvent.itemID ?? 0; return when(() => app!.menu()[id - 1]?.[1]()) }
    if (type !== undefined && type === lastType && Date.now() - lastAt < 150) return // one action can arrive twice
    lastType = type; lastAt = Date.now()
    const g = ({ [Ev.CLICK_EVENT]: 'tap', [Ev.DOUBLE_CLICK_EVENT]: 'double', [Ev.SCROLL_TOP_EVENT]: 'up', [Ev.SCROLL_BOTTOM_EVENT]: 'down', [Ev.LONG_PRESS_EVENT]: 'long' } as Record<number, Gesture>)[type ?? -1]
    if (g) { if (g !== 'double') glasses?.resume(); gesture(g) }
    else if (type === Ev.FOREGROUND_ENTER_EVENT) glasses?.again()
    else if (type === Ev.FOREGROUND_EXIT_EVENT) glasses?.redraw() // also sent when the exit dialog or menu closes
  })

  key = String(await store.read(K.key, '') || '')
  const demoSaved = await store.read(K.demo, null)
  // Until it is paired the app runs on the labelled demo feed, so it is never a blank page.
  app = createApp({ now: () => Date.now(), exit: () => { glasses?.pause(); void bridge?.shutDownPageContainer(1) }, saveDemo: (on) => void store.write(K.demo, JSON.stringify(on)) }, typeof demoSaved === 'boolean' ? demoSaved : !key)
  if (!key) app.setLink('nokey')

  const pc = $<HTMLCanvasElement>('preview').getContext('2d', { willReadFrequently: true })!
  function phone() {
    const v = app!.view(); render(pc, v); quantise(pc, W, H)
    $('head').textContent = v.header; $('foot').textContent = v.footer
    $('status').textContent = problem || (app!.demo ? 'Showing the demo feed' : { start: 'Connecting', nokey: 'Not paired yet', badkey: 'Key refused: pair again', down: 'Press Start in Signals Companion', nodata: '', ok: v.dim ? 'Paired, waiting for the companion phone' : 'Live' }[app!.link])
    $<HTMLInputElement>('demo').checked = app!.demo
    $('paired').hidden = !key
  }
  $('demo').onchange = () => { app!.setDemo($<HTMLInputElement>('demo').checked); changed() }
  $('pair').onclick = async () => {
    const b = $<HTMLButtonElement>('pair'), code = $<HTMLInputElement>('code').value.replace(/\D/g, '')
    if (code.length !== 8) { problem = 'The code has 8 digits.'; return phone() }
    b.disabled = true; problem = 'Pairing'; phone()
    try {
      const k = await pair(code); key = k.key
      const saved = await store.write(K.key, JSON.stringify(k.key))
      problem = saved ? '' : 'Paired, but saving failed: pair again next time.'; $<HTMLInputElement>('code').value = ''; app!.setLink('start'); app!.setDemo(false)
    } catch (e) { problem = (e as Error).message }
    b.disabled = false; changed()
  }
  $('copy').onclick = async () => {
    const t = $('link').textContent!.trim(), range = document.createRange(); range.selectNodeContents($('link'))
    const sel = window.getSelection()!; sel.removeAllRanges(); sel.addRange(range)
    let ok = false; try { await navigator.clipboard.writeText(t); ok = true } catch { ok = document.execCommand('copy') }
    $('copy').textContent = ok ? 'Link copied' : 'Press and hold the link to copy'
  }
  $('unpair').onclick = async () => { key = ''; await store.write(K.key, ''); app!.setLink('nokey'); app!.setDemo(true); changed() }
  document.querySelectorAll<HTMLButtonElement>('[data-g]').forEach((b) => { b.onclick = () => gesture(b.dataset.g as Gesture) })

  if (bridge) { glasses = createGlasses(bridge, () => app!.view()); void glasses.create().then(() => mic()) }
  queued.splice(0).forEach((f) => f()); changed()
  setInterval(() => { if (!stopped && (app!.demo || app!.mode === 'sound')) changed() }, 250)
  setInterval(() => { if (!stopped && !app!.demo && app!.mode !== 'sound') changed() }, 1000)
  // Each reply draws one frame, so a locked phone with slowed timers still updates.
  void (async () => {
    let seq = 0
    while (!stopped) {
      if (app!.demo || !key) { await sleep(400); continue }
      const used = key, r = await live(used, seq, app!.mode)
      if (used !== key || app!.demo) continue
      if (typeof r === 'string') { app!.setLink(r); changed(); await sleep(r === 'badkey' ? 10_000 : 2000); continue }
      if (r.seq < seq) seq = 0; else seq = r.seq
      app!.receive(r); changed()
      if (!r.s) await sleep(1000)
    }
  })()
  ;(window as any).__signals = { stats }
}
void main()
