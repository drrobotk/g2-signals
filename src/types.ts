export const MODES = ['overview', 'field', 'rf', 'sky', 'motion', 'air', 'sound', 'pool'] as const
export type Mode = (typeof MODES)[number]
export const NAMES: Record<Mode, string> = { overview: 'OVERVIEW', field: 'FIELD', rf: 'RF RADAR', sky: 'SKY', motion: 'MOTION', air: 'AIR + LIGHT', sound: 'SOUND', pool: 'POOL AIM' }
type N = number | null
export type Perm = 'on' | 'off' | 'denied' | 'missing' | null
export type Snap = {
  mag: { ut: N; x: N; y: N; z: N; acc: N } | null
  att: { pitch: N; roll: N; az: N; yaw?: N } | null
  lin: { g: N; peak: N } | null
  steps: N; cadence: N; move: string | null
  press: { hpa: N; rel: N } | null
  lux: N; near: boolean | null
  ble: { n: N; blips: [number, number, number][] } | null
  wifi: { n: N; age: N; aps: [number, number, number][] } | null
  cell: { rat: string | null; dbm: N; band: N; near: number[] } | null
  gnss: { fix: boolean; used: N; view: N; acc: N; speed: N; brg: N; sats: [number, number, number, number, number][] } | null
  state: Partial<Record<'ble' | 'wifi' | 'cell' | 'gnss' | 'steps' | 'mag' | 'press' | 'light', Perm>> | null
  dev: { batt: N; temp: N; hot: N } | null
}
export type Live = { seq: number; age: N; rate: number; trend: N; s: Snap | null }
export type Sound = { bands: number[]; db: number; peakHz: number }
export type Link = 'start' | 'nokey' | 'badkey' | 'down' | 'nodata' | 'ok'
