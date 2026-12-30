// Runs the companion's server class on a desktop JVM and talks to it the way the glasses app does.
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const d = mkdtempSync(join(tmpdir(), 'local-'))
writeFileSync(join(d, 'Main.java'), `package com.kayani.signals;
public class Main { public static void main(String[] a) throws Exception { final String[] k = {""};
  Local l = new Local(new Local.Keys() { public String key() { return k[0]; } public void save(String x) { k[0] = x; } });
  l.start(18798); System.out.println(l.code()); System.out.flush(); System.in.read(); l.publish("{\\"steps\\":7}", 1013.2); Thread.sleep(3000); l.stop(); System.exit(0); } }`)
execFileSync('javac', ['-d', d, 'companion/java/com/kayani/signals/Local.java', join(d, 'Main.java')])
const p = spawn('java', ['-cp', d, 'com.kayani.signals.Main'])
const code = await new Promise((r) => p.stdout.once('data', (b) => r(String(b).trim())))
const post = (path, body, key) => fetch(`http://127.0.0.1:18798${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { 'x-signals-key': key } : {}) }, body: JSON.stringify(body) })
try {
  const o = await fetch('http://127.0.0.1:18798/v1/live', { method: 'OPTIONS' })
  assert.equal(o.status, 204); assert.equal(o.headers.get('access-control-allow-private-network'), 'true')
  assert.equal((await post('/v1/live', { since: 0 }, 'x')).status, 401)
  assert.equal((await post('/v1/pair', { code: '00000000' })).status, 401)
  const { key } = await (await post('/v1/pair', { code })).json(); assert.equal(key.length, 48)
  assert.equal((await post('/v1/pair', { code })).status, 401, 'a code works once')
  const first = await (await post('/v1/live', { since: 0, mode: 'motion' }, key)).json(); assert.equal(first.s, null)
  const held = post('/v1/live', { since: first.seq, mode: 'motion' }, key); setTimeout(() => p.stdin.write('x'), 200)
  const next = await (await held).json(); assert.equal(next.s.steps, 7); assert.equal(next.seq, first.seq + 1)
  console.log('PASS local server')
} finally { p.kill() }
