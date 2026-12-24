// Drawing between the fixed steps of the ride, and deciding how finely to draw.
import { expect, test } from 'vitest'
import { Between, ease, Governor } from '../src/core/smooth'

test('at any refresh rate the picture moves by an even amount each frame', () => {
  for (const hz of [50, 75, 90, 120, 144]) {
    const o = { x: 0, z: 0, h: 0 }, b = new Between<typeof o>(['x', 'z'], ['h']), seen: number[] = []; let acc = 0
    for (let f = 0; f < 300; f++) { acc += 1 / hz; while (acc >= 1 / 60) { b.mark([o]); o.x += 0.2; acc -= 1 / 60 } b.blend([o], acc * 60); seen.push(o.x); b.restore() }
    const steps = seen.slice(60).map((x, i, a) => (i ? x - a[i - 1] : 0.2 * (60 / hz))); for (const s of steps) expect(s).toBeCloseTo(0.2 * (60 / hz), 6)
  }
})
test('angles take the short way round, and jumps are not smeared', () => {
  const o = { x: 0, z: 0, h: 3.1 }, b = new Between<typeof o>(['x', 'z'], ['h']); b.mark([o]); o.h = -3.1; b.blend([o], 0.5); expect(Math.abs(Math.sin(o.h))).toBeLessThan(0.01); expect(Math.cos(o.h)).toBeLessThan(-0.99); b.restore(); expect(o.h).toBe(-3.1)
  b.mark([o]); o.x = 500; b.blend([o], 0.1); expect(o.x).toBe(500); b.restore(); expect(o.x).toBe(500)
})
test('easing covers the same ground at any frame rate', () => { const go = (hz: number) => { let v = 0; for (let i = 0; i < hz; i++) v += (1 - v) * ease(3, 1 / hz); return v }; expect(go(30)).toBeCloseTo(go(144), 6) })
test('detail drops when the machine is slow, comes back when it is not, and is not given up for nothing', () => {
  // This machine needs 24 ms at full size, less when drawing less.
  const g = new Governor(0.6); const run = (s: number, cost: (k: number) => number) => { for (let t = 0; t < s;) { const dt = Math.max(1 / 60, cost(g.scale)); g.frame(dt); t += dt } }
  run(20, (k) => 0.024 * k * k); expect(g.scale).toBeLessThan(0.95); expect(0.024 * g.scale * g.scale).toBeLessThan(1 / 60 * 1.36); const low = g.scale; run(200, () => 0.008); expect(g.scale).toBeGreaterThan(low); expect(g.scale).toBe(1)
  // A screen held at 30 frames a second is not helped by drawing less.
  const h = new Governor(0.6); for (let i = 0; i < 900; i++) h.frame(1 / 30); expect(h.scale).toBe(1); expect(h.thrift).toBe(0)
  // One long frame is not a slow machine.
  const k = new Governor(0.6); for (let i = 0; i < 600; i++) k.frame(i % 100 ? 1 / 60 : 0.08); expect(k.scale).toBe(1)
})
