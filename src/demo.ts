// Synthetic feed for the simulator and for trying the app without the companion. Always labelled DEMO.
import type { Snap, Sound } from './types.ts'
const wave = (t: number, s: number, a = 1) => Math.sin(t / s) * a
export function demoSnap(t: number): Snap {
  const spike = t % 40 > 30 && t % 40 < 34 ? 38 : 0, ut = 48.6 + wave(t, 7, 1.4) + spike, az = (t * 4) % 360
  return {
    mag: { ut: +ut.toFixed(1), x: +(18 + wave(t, 5, 6) + spike / 2).toFixed(1), y: +(-9 + wave(t, 4, 5)).toFixed(1), z: +(-43 + wave(t, 9, 3) - spike / 2).toFixed(1), acc: 3 },
    att: { pitch: +wave(t, 6, 14).toFixed(1), roll: +wave(t, 4, 22).toFixed(1), az: Math.round(az), yaw: +((wave(t, 5, 50) + 360) % 360).toFixed(1) }, lin: { g: +(0.12 + Math.abs(wave(t, 1.3, 0.3))).toFixed(2), peak: 0.62 },
    steps: 1240 + Math.floor(t * 1.8), cadence: 108, move: 'walking', press: { hpa: +(1013.4 + wave(t, 60, 0.6)).toFixed(2), rel: +(wave(t, 20, 6)).toFixed(1) }, lux: Math.round(10 ** (2.4 + wave(t, 15, 0.9))), near: false,
    ble: { n: 14, blips: Array.from({ length: 14 }, (_, i) => [(i * 9973 + 1200) % 65536, Math.round(-52 - ((i * 17) % 45) + wave(t + i * 3, 3, 4)), i % 5] as [number, number, number]) },
    wifi: { n: 9, age: Math.round(t % 35), aps: Array.from({ length: 9 }, (_, i) => [(i * 14741 + 5000) % 65536, -48 - i * 5, i % 3 === 0 ? 2 : 5] as [number, number, number]) },
    cell: { rat: 'NR', dbm: Math.round(-92 + wave(t, 11, 5)), band: 78, near: [-101, -106, -112] },
    gnss: { fix: true, used: 17, view: 24, acc: 4, speed: 1.4, brg: Math.round(az), sats: Array.from({ length: 24 }, (_, i) => [[1, 6, 3, 5][i % 4], (i * 137) % 360, 8 + ((i * 29) % 78), 18 + ((i * 7) % 28), i < 17 ? 1 : 0] as [number, number, number, number, number]) },
    state: { ble: 'on', wifi: 'on', cell: 'on', gnss: 'on', steps: 'on', mag: 'on', press: 'on', light: 'on' }, dev: { batt: 81, temp: 31.5, hot: 0 },
  }
}
export const demoSound = (t: number): Sound => ({ bands: Array.from({ length: 24 }, (_, i) => Math.max(0.03, Math.exp(-(((i - 8 - wave(t, 2, 4)) / 5) ** 2)) * (0.6 + wave(t, 0.7, 0.3)) + 0.12 * Math.abs(wave(t + i, 0.9)))), db: -34 + wave(t, 1.1, 7), peakHz: 640 })
