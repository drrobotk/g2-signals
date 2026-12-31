// Synthetic feed for the simulator and for trying the app without the companion. Always labelled DEMO.
import type { Snap, Sound } from './types.ts'
const wave = (t: number, s: number, a = 1) => Math.sin(t / s) * a
const lift = (t: number) => { const p = t % 60; return p < 6 ? 0 : p < 18 ? ((p - 6) / 12) * 15 : p < 34 ? 15 : p < 43 ? 15 - ((p - 34) / 9) * 9 : 6 - Math.min(6, Math.max(0, (p - 50) * 0.9)) }
const NAMES = ['My earbuds', 'Apple Find My', 'Tile tag', 'Kitchen speaker', '', 'Samsung device', '']
export function demoSnap(t: number): Snap {
  const spin = 23.3 + wave(t, 6, 0.4), hump = Math.exp(-(((t % 80) - 40) ** 2) / 90)
  const spike = t % 40 > 30 && t % 40 < 34 ? 38 : 0, ut = 48.6 + wave(t, 7, 1.4) + spike, az = (t * 4) % 360
  return {
    mag: { ut: +ut.toFixed(1), x: +(18 + wave(t, 5, 6) + spike / 2).toFixed(1), y: +(-9 + wave(t, 4, 5)).toFixed(1), z: +(-43 + wave(t, 9, 3) - spike / 2).toFixed(1), acc: 3 },
    att: { pitch: +wave(t, 6, 14).toFixed(1), roll: +wave(t, 4, 22).toFixed(1), az: Math.round(az), yaw: +((wave(t, 5, 50) + 360) % 360).toFixed(1) }, lin: { g: +(0.12 + Math.abs(wave(t, 1.3, 0.3))).toFixed(2), peak: 0.62 },
    steps: 1240 + Math.floor(t * 1.8), cadence: 108, move: 'walking', press: { hpa: +(1013.4 - lift(t) / 8.32).toFixed(2), rel: +lift(t).toFixed(1) }, lux: Math.round(10 ** (2.4 + wave(t, 15, 0.9))), near: false,
    ble: { n: 14, blips: Array.from({ length: 14 }, (_, i) => [(i * 9973 + 1200) % 65536, Math.round(-52 - ((i * 17) % 45) + wave(t + i * 3, 3, 4)), i % 5] as [number, number, number]) },
    wifi: { n: 9, age: Math.round(t % 35), aps: Array.from({ length: 9 }, (_, i) => [(i * 14741 + 5000) % 65536, -48 - i * 5, i % 3 === 0 ? 2 : 5] as [number, number, number]) },
    cell: { rat: 'NR', dbm: Math.round(-88 + wave(t, 4, 4) - hump * 30), band: 78, near: [-101, -106, -112] },
    gnss: { fix: true, used: 17, view: 24, acc: 4, speed: 1.4, brg: Math.round(az), sats: Array.from({ length: 24 }, (_, i) => [[1, 6, 3, 5][i % 4], (i * 137) % 360, 8 + ((i * 29) % 78), 18 + ((i * 7) % 28), i < 17 ? 1 : 0] as [number, number, number, number, number]) },
    v: 11, link: Math.round(-54 + wave(t, 9, 7) - Math.min(28, (t % 80) * 0.4)),
    find: NAMES.map((n, i) => [i * 7919 + 4660, Math.round(i ? -58 - i * 6 + wave(t + i * 2, 3, 3) : -72 + wave(t, 7, 24)), i === 3 ? 6 : 0, n] as [number, number, number, string]),
    vib: { fill: 1, fs: 400, hz: +spin.toFixed(2), mg: +(28 + wave(t, 3, 4)).toFixed(1), top: 50, bands: Array.from({ length: 60 }, (_, i) => { const hz = (i + 0.5) * (50 / 60), at = (c: number, a: number) => a * Math.exp(-(((hz - c) / 0.7) ** 2)); return Math.round(Math.min(100, at(spin, 100) + at(spin * 2, 34) + 5 + 4 * Math.abs(wave(t * 5 + i * 7, 1.1)))) }) },
    state: { ble: 'on', wifi: 'on', cell: 'on', gnss: 'on', steps: 'on', mag: 'on', press: 'on', light: 'on' }, dev: { batt: 81, temp: 31.5, hot: 0 },
  }
}
const frame = (t: number): Sound => ({ bands: Array.from({ length: 24 }, (_, i) => Math.max(0.03, Math.exp(-(((i - 8 - wave(t, 2, 4)) / 5) ** 2)) * (0.6 + wave(t, 0.7, 0.3)) + 0.12 * Math.abs(wave(t + i, 0.9)))), db: -34 + wave(t, 1.1, 7), peakHz: 640 })
export function demoSound(t: number): Sound {
  const now = frame(t), fall = Array.from({ length: 48 }, (_, i) => frame(t - (47 - i) * 0.25).bands)
  const peaks = now.bands.map((_, b) => Math.max(...fall.slice(-12).map((c) => c[b])))
  const wave = Array.from({ length: 224 }, (_, i) => 0.75 * Math.sin((i / 64) * Math.PI * 2) + 0.25 * Math.sin((i / 16) * Math.PI * 2 + t))
  return { ...now, peaks, fall, wave, swing: 0.32 }
}
