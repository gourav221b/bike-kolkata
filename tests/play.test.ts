// Police, passengers, snacks and the daily race.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { City } from '../src/core/city'
import { Bike, KINDS } from '../src/core/bike'
import { turnAhead } from '../src/core/router'
import { Errands } from '../src/sim/errands'
import { Patrol } from '../src/sim/patrol'
import { signal } from '../src/sim/traffic'
import { course, GATE, Race, SHORTEST } from '../src/sim/race'

const city = new City(JSON.parse(readFileSync('public/data/city.json', 'utf8'))), dt = 1 / 60
const rider = (kind: 'cycle' | 'jupiter') => { const b = new Bike(city); b.kind = KINDS[kind]; return b }
// A constable at every signal, on the way in to it.
const posts = city.edges.flatMap((e) => [e.a, e.b].filter((n) => city.signalOf[n] >= 0).map((n) => ({ x: city.nodes[n][0], z: city.nodes[n][1], ry: 0, n })))

/** Rides over the stop line of one street, at a moment when the light is `want`. */
function cross(want: 'go' | 'stop') {
  const p = new Patrol(city, posts, 3); let time = 0
  const e = city.edges.find((q) => city.signalOf[q.b] >= 0 && q.len > 80 && p.posts.some((o) => Math.hypot(o.x - city.nodes[q.b][0], o.z - city.nodes[q.b][1]) < 40))!
  while (signal(city, e.b, e, time) !== want || signal(city, e.b, e, time + 4) !== want) time += 0.5
  const b = rider('jupiter'), at = city.at(e, e.len - city.nodeR[e.b] - 3 - 12); b.place(at.x, at.z, Math.atan2(at.dx, -at.dz)); for (let i = 0; i < 300; i++) p.step(dt, time, b); b.speed = 8
  for (let i = 0; i < 150; i++) { b.step(dt, { pedal: 1, brake: 0, steer: 0, sprint: false }); p.step(dt, time, b) } return { p, b, time }
}
test('a red light in front of a constable starts a chase, and a green one does not', () => {
  expect(cross('go').p.state).toBe('watch'); const { p, b, time } = cross('stop'); expect(p.state).toBe('chase')
  b.speed = 0; for (let i = 0; i < 60 * 12 && p.state === 'chase'; i++) p.step(dt, time, b); expect(p.state).toBe('caught'); expect(Math.hypot(p.chaser.x - b.x, p.chaser.z - b.z)).toBeLessThan(9); expect(p.fine).toBeGreaterThan(150)
})
test('pleading can only end somewhere sensible', () => {
  let free = 0; for (let s = 0; s < 300; s++) { const p = new Patrol(city, [], s); p.fine = 200; for (let k = 0; k < 3; k++) if (p.plead() === 'free') { free++; break } expect(p.fine).toBeGreaterThanOrEqual(0); expect(p.fine).toBeLessThanOrEqual(350) } expect(free).toBeGreaterThan(30); expect(free).toBeLessThan(180)
})
test('a passenger gets in, is frightened by hard riding, and pays for a smooth one', () => {
  const run = (rough: boolean) => {
    const g = new Errands(city, 8), b = rider('jupiter'); b.place(300, 300, 0); for (let i = 0; i < 200; i++) g.step(dt, b, 0, false); expect(g.fares.length).toBe(2)
    const f = g.fares[0]; b.place(f.x, f.z, 0); g.step(dt, b, 0, false); const j = g.job!; expect(j.kind).toBe('ride'); expect(g.fares.length).toBe(0)
    if (rough) for (let k = 0; k < 5; k++) { b.bump = 0.9; for (let i = 0; i < 70; i++) g.step(dt, b, 0, false) } b.bump = 0; b.place(j.to.x, j.to.z, 0); const had = g.rupees; g.step(dt, b, 0, false); return (g.rupees - had) / j.pay
  }
  expect(run(false)).toBeGreaterThanOrEqual(1); expect(run(true)).toBeLessThan(0.7)
})
test('directions match the turns on the road', () => {
  expect(turnAhead([0, 0, 0, -12, 0, -24, 12, -24, 24, -24], 0)).toBe('right'); expect(turnAhead([0, 0, 0, -12, 0, -24, -12, -24, -24, -24], 0)).toBe('left')
  expect(turnAhead([0, 0, 0, -12, 0, -24, 0, -36, 0, -48], 0)).toBeNull(); expect(turnAhead([0, 0, 0, 12, 0, 24], 0)).toBe('back')
})
test('sprinting tires you and food puts it right', () => {
  const g = new Errands(city, 1), b = rider('cycle'); b.place(0, 0, 0); b.speed = 9; for (let i = 0; i < 60 * 40; i++) g.step(dt, b, 1, true); expect(g.tired).toBe(true)
  expect(g.eat({ what: 'Tea', cost: 10, gain: 0.35 })).toBe(true); expect(g.energy).toBeCloseTo(0.35); expect(g.rupees).toBe(190); g.rupees = 5; expect(g.eat({ what: 'Tea', cost: 10, gain: 0.35 })).toBe(false)
})
test('every day has one fair race course', () => {
  const seen = new Set<string>()
  for (let d = 0; d < 120; d++) {
    const day = new Date(Date.UTC(2026, 11, 23 + d)).toISOString().slice(0, 10), c = course(city, day); expect(c.points.length).toBe(6); expect(c.len).toBeGreaterThan(SHORTEST); seen.add(JSON.stringify(c.points))
    if (d % 20 === 0) expect(course(city, day)).toEqual(c); for (const p of c.points) expect(city.blocked(p.x, p.z)).toBe(false)
    let straight = 0; for (let i = 1; i < 6; i++) straight += Math.hypot(c.points[i].x - c.points[i - 1].x, c.points[i].z - c.points[i - 1].z) - GATE * 2
    // The scoreboard refuses anything quicker than these, so nobody honest may ever reach them.
    if (straight / KINDS.cycle.fast < 105 || straight / KINDS.jupiter.fast < 60) throw new Error(`${day}: ${straight.toFixed()} m in a straight line`)
  }
  expect(seen.size).toBe(120)
  const r = new Race(), b = rider('cycle'), c = course(city, '2026-12-23'); r.begin(c, b); const got: string[] = []; for (let i = 0; i < 200; i++) { const e = r.step(dt, b); if (e) got.push(e) } expect(got).toEqual(['tick', 'tick', 'go'])
  for (let i = 1; i < 6; i++) { b.place(c.points[i].x, c.points[i].z, 0); const e = r.step(dt, b); expect(e).toBe(i === 5 ? 'done' : 'gate') } expect(r.state).toBe('off')
})
