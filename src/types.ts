export const MODES = ['overview', 'finder', 'field', 'rf', 'sky', 'motion', 'vib', 'climb', 'air', 'walk', 'sound'] as const
export type Mode = (typeof MODES)[number]
export const NAMES: Record<Mode, string> = { overview: 'OVERVIEW', finder: 'FINDER', vib: 'VIBRATION', climb: 'CLIMB', walk: 'SIGNAL WALK', field: 'FIELD', rf: 'RF RADAR', sky: 'SKY', motion: 'MOTION', air: 'AIR + LIGHT', sound: 'SOUND' }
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
  v?: number; find?: [number, number, number, string][]; link?: N
  vib?: { fill: number; fs?: number; hz?: N; mg?: N; top?: number; bands?: number[] }
  dev: { batt: N; temp: N; hot: N } | null
}
export type Live = { seq: number; age: N; rate: number; trend: N; s: Snap | null }
export type Sound = { bands: number[]; db: number; peakHz: number; wave?: number[]; swing?: number; peaks?: number[]; fall?: number[][] }
export const SOUND_VIEWS = ['bars', 'waterfall', 'waveform'] as const
export type SoundView = (typeof SOUND_VIEWS)[number]
export type Link = 'start' | 'nokey' | 'badkey' | 'down' | 'nodata' | 'ok'
