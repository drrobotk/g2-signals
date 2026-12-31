// Level and spectrum from the glasses microphone. Samples are overwritten in memory and go nowhere else.
import type { Sound } from './types.ts'
const N = 512, RATE = 16000, BANDS = 24, WAVE = 224
export function analyser() {
  const ring = new Float32Array(N); let at = 0, seen = 0
  return {
    feed(pcm: Uint8Array) { const v = new DataView(pcm.buffer, pcm.byteOffset, pcm.byteLength & ~1); for (let i = 0; i < v.byteLength; i += 2) { ring[at] = v.getInt16(i, true) / 32768; at = (at + 1) % N; seen++ } },
    clear() { ring.fill(0); at = 0; seen = 0 },
    read(): Sound | null {
      if (seen < N) return null
      const re = new Float64Array(N), im = new Float64Array(N); let sum = 0
      for (let i = 0; i < N; i++) { const x = ring[(at + i) % N]; sum += x * x; re[i] = x * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))) }
      fft(re, im)
      const mag = Array.from({ length: N / 2 }, (_, i) => (Math.hypot(re[i], im[i]) * 4) / N)
      let peak = 2; for (let i = 3; i < N / 2; i++) if (mag[i] > mag[peak]) peak = i
      const edge = (b: number) => 80 * (7600 / 80) ** (b / BANDS)
      const bands = Array.from({ length: BANDS }, (_, b) => { const lo = Math.round((edge(b) * N) / RATE), hi = Math.max(lo, Math.round((edge(b + 1) * N) / RATE) - 1); let m = 0; for (let i = lo; i <= hi; i++) m = Math.max(m, mag[i] ?? 0); return Math.min(1, Math.max(0, (20 * Math.log10(m + 1e-7) + 80) / 70)) })
      // Waveform: start on a rising zero crossing so a steady tone stands still, then scale to its own swing.
      const x = (i: number) => ring[(at + i) % N]
      let from = 1; while (from < N - WAVE && !(x(from - 1) < 0 && x(from) >= 0)) from++
      let swing = 0; for (let i = 0; i < WAVE; i++) swing = Math.max(swing, Math.abs(x(from + i)))
      const wave = Array.from({ length: WAVE }, (_, i) => x(from + i) / Math.max(swing, 0.01))
      return { bands, db: 10 * Math.log10(sum / N + 1e-10), peakHz: (peak * RATE) / N, wave, swing }
    },
  }
}
export function fft(re: Float64Array, im: Float64Array) {
  const n = re.length
  for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]] } }
  for (let len = 2; len <= n; len <<= 1) for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
    const a = (-2 * Math.PI * k) / len, c = Math.cos(a), s = Math.sin(a), p = i + k, q = p + len / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c
    re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y
  }
}
