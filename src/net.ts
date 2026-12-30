// Talks to Signals Companion on this phone. The key goes in a header, never in the address.
import type { Live, Mode } from './types.ts'
export const RELAY = 'http://127.0.0.1:8798'
async function call(path: string, body: unknown, key = '', ms = 15_000) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), ms)
  try { return await fetch(`${RELAY}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { 'x-signals-key': key } : {}) }, body: JSON.stringify(body), signal: ac.signal }) } finally { clearTimeout(t) }
}
export async function pair(code: string): Promise<{ key: string }> {
  const r = await call('/v1/pair', { code }).catch(() => { throw new Error('Companion not reachable. Open it and press Start.') })
  if (!r.ok) throw new Error('That code was not accepted.')
  return r.json()
}
export async function live(key: string, since: number, mode: Mode): Promise<Live | 'badkey' | 'down'> {
  try { const r = await call('/v1/live', { since, mode }, key); return r.status === 401 || r.status === 403 ? 'badkey' : r.ok ? await r.json() : 'down' } catch { return 'down' }
}
