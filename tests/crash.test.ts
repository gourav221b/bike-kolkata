// Rides into things on purpose and checks that both sides react sensibly.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { City } from '../src/core/city'
import { Bike, KINDS } from '../src/core/bike'
import { Traffic, Walkers } from '../src/sim/traffic'

const city = new City(JSON.parse(readFileSync('public/data/city.json', 'utf8')))
const idle = { pedal: 0, brake: 0, steer: 0, sprint: false }, dt = 1 / 60
const dir = (b: Bike) => [Math.sin(b.heading), -Math.cos(b.heading)]

test('a gentle bump stops you, a hard one throws you off, and you always get up', () => {
  const p = city.at(city.edges[0], 5)
  for (const [kind, v, falls] of [['cycle', 2.5, false], ['cycle', 9, true], ['jupiter', 3, false], ['jupiter', 14, true]] as const) {
    const b = new Bike(city); b.kind = KINDS[kind]; b.place(p.x, p.z, 0); b.speed = v
    const [x, z] = dir(b); b.knock(0.7, -x, -z, Infinity)
    expect(b.down > 0, `${kind} at ${v} m/s`).toBe(falls); expect(b.speed * 1).toBeLessThanOrEqual(0.01)
    for (let i = 0; i < 60 * 6; i++) b.step(dt, idle)
    expect(b.down).toBe(0); expect(b.tumble).toBe(0)
  }
})

test('no building can be ridden into, from any side, at full tilt', () => {
  let tried = 0, falls = 0
  for (let i = 0; i < city.buildings.length; i += 97) for (const kind of ['cycle', 'jupiter'] as const) {
    const t = city.buildings[i], a = i * 0.7, b = new Bike(city), r = t.r + 9, x = t.x + Math.sin(a) * r, z = t.z + Math.cos(a) * r
    if (city.blocked(x, z) || city.isWater(x, z)) continue
    b.kind = KINDS[kind]; b.place(x, z, Math.atan2(t.x - x, -(t.z - z))); b.speed = b.kind.fast; tried++
    for (let k = 0; k < 240; k++) { b.step(dt, { pedal: 1, brake: 0, steer: Math.sin(k / 30 + i), sprint: true }); if (b.down) falls++; expect(city.blocked(b.x, b.z), `building ${i}`).toBe(false); expect(Number.isFinite(b.x + b.z + b.heading + b.speed)).toBe(true) }
  }
  expect(tried).toBeGreaterThan(100); expect(falls).toBeGreaterThan(0)
})

test('heavy vehicles hardly notice, light ones go flying', () => {
  const pushed: Record<string, number> = {}
  for (const t of ['bus', 'taxi', 'scooter'] as const) {
    const tr = new Traffic(city, 0), b = new Bike(city), p = city.at(city.edges[0], 5); b.kind = KINDS.jupiter; b.place(p.x, p.z, 0); b.speed = 12
    const o = { t, x: p.x, z: p.z - (t === 'bus' ? 2 : 1.35), h: Math.PI / 2, v: 0, ox: 0, oz: 0, oh: 0, wx: 0, wz: 0, spun: 0, hold: 0, fall: 0, over: 1, tilt: 0, seed: 0.4, horn: 0 }
    tr.cars.push(o as never); const before = b.kind.mass * b.vz, hit = tr.hit(b); expect(hit, t).not.toBeNull(); pushed[t] = Math.hypot(o.wx, o.wz)
    const M = { bus: 11000, taxi: 1350, scooter: 180 }[t]; expect(b.kind.mass * b.vz + M * o.wz).toBeCloseTo(before, -1) // momentum is kept
    expect(o.hold).toBeGreaterThan(1); expect(o.fall > 0).toBe(t === 'scooter')
  }
  expect(pushed.bus).toBeLessThan(0.4); expect(pushed.taxi).toBeLessThan(3); expect(pushed.scooter).toBeGreaterThan(4)
})

test('people are knocked down, shout, and get up again; children are never hit', () => {
  const w = new Walkers(city, 190), b = new Bike(city), at = city.places.find((q) => q.id === 'parkstreet')!; for (let i = 0; i < 40; i++) w.step(dt, i * dt, at, false)
  let hits = 0, kids = 0, curses = 0, passes = 0
  for (const p of [...w.list]) {
    for (const speed of [9, 18]) {
      if (p.fell || p.cross) continue; const a = p.seed * 6; if (city.blocked(p.x - Math.sin(a) * 9, p.z + Math.cos(a) * 9)) continue
      b.kind = KINDS.jupiter; b.place(p.x - Math.sin(a) * 9, p.z + Math.cos(a) * 9, a); b.speed = speed; passes++
      for (let k = 0; k < 90; k++) { b.step(dt, { ...idle, pedal: 1 }); w.step(dt, 9, b, false, b); for (const c of w.cries) { if (c.kind === 'hit') { hits++; if (w.list.find((q) => q.seed === c.seed)!.kid) kids++ } if (c.kind === 'curse') curses++ } }
    }
  }
  for (let k = 0; k < 60 * 8; k++) { w.step(dt, 9, { x: at.x, z: at.z }, false, undefined); for (const c of w.cries) if (c.kind === 'curse') curses++ }
  console.log(`${passes} passes, ${hits} people hit, ${curses} curses`)
  expect(hits).toBeGreaterThan(20); expect(kids).toBe(0); expect(curses).toBeGreaterThanOrEqual(hits * 0.8); expect(w.list.filter((p) => p.fell).length).toBe(0)
}, 60_000)
