// Runs the companion's vibration and label classes on a desktop JVM with made-up signals of known frequency.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const d = mkdtempSync(join(tmpdir(), 'vibe-'))
writeFileSync(join(d, 'Main.java'), `package com.kayani.signals;
public class Main { static String run(double fs, double hz, double mg, double noise, int n) { Vibe v = new Vibe(); java.util.Random r = new java.util.Random(4); double g = 9.80665;
    for (int i = 0; i < n; i++) { double t = i / fs, s = mg / 1000 * Math.sin(2 * Math.PI * hz * t); v.add((float) (g * (s + r.nextGaussian() * noise)), (float) (g * r.nextGaussian() * noise), (float) (g * (1 + r.nextGaussian() * noise)), (long) (t * 1e9)); } return v.json(); }
  public static void main(String[] a) {
    System.out.println("[" + run(400, 23.33, 30, 0.002, 3000) + "," + run(200, 6.7, 5, 0.002, 1024) + "," + run(400, 121.4, 10, 0.002, 1024) + "," + run(400, 20, 0, 0.002, 1024) + "," + run(400, 20, 5, 0.002, 100) + "]");
    System.out.println(Maker.label("Usman\\u2019s \\"Buds\\" \\ud83c\\udfa7", 76, 7, 0) + "|" + Maker.label(null, 76, 0x12, 0) + "|" + Maker.label("", -1, -1, 0xFD5A) + "|" + Maker.label(null, 999, 0, 0)); } }`)
const src = (f) => `companion/java/com/kayani/signals/${f}.java`
execFileSync('javac', ['-d', d, src('Vibe'), src('Maker'), join(d, 'Main.java')])
const [json, labels] = String(execFileSync('java', ['-cp', d, 'com.kayani.signals.Main'])).trim().split('\n'), r = JSON.parse(json), near = (a, b, e) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`)
near(r[0].hz, 23.33, 0.05); near(r[0].mg, 30, 1.5); assert.equal(r[0].fs, 400); assert.equal(r[0].top, 50); assert.equal(r[0].bands.length, 60); assert.equal(Math.max(...r[0].bands), 100)
near(r[1].hz, 6.7, 0.05); near(r[2].hz, 121.4, 0.05); assert.equal(r[2].top, 200)
assert.equal(r[3].hz, null, 'noise alone is not a vibration'); assert.ok(Math.max(...r[3].bands) < 60); assert.deepEqual(Object.keys(r[4]), ['fill'])
assert.equal(labels, "Usman's Buds|Apple Find My|Galaxy SmartTag|")
console.log('PASS vibration and labels')
