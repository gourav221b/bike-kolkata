// Police, passengers, snacks and the daily race.
import { expect, test } from 'vitest'
import { city } from './city'
import { Bike, type KindId, KINDS } from '../src/core/bike'
import { nextStep, Router, turnAhead } from '../src/core/router'
import { Errands } from '../src/sim/errands'
import { Loot } from '../src/sim/loot'
import { Sound } from '../src/audio'
import { QUICKEST } from '../worker/limits'
import VOICES from '../src/voices.json'
import { Patrol } from '../src/sim/patrol'
import { signal } from '../src/sim/traffic'
import { course, GATE, Race, SHORTEST } from '../src/sim/race'

const dt = 1 / 60
const rider = (kind: KindId) => { const b = new Bike(city); b.kind = KINDS[kind]; return b }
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
test('the police catch you if you dawdle, tire if you do not, and never keep up with the electric one', () => {
  const chase = (kind: KindId, ride: number) => { // round and round a big empty square, so nothing but speed decides it
    const p = new Patrol(city, posts, 3), b = rider(kind), at = p.posts[0]; let a = 0; b.place(at.x, at.z, 0); for (let i = 0; i < 400; i++) p.step(dt, 0, b); p.report(); p.step(dt, 0, b); expect(p.state).toBe('chase')
    let near = 1e9, t = 0; for (; t < 60 && p.state === 'chase'; t += dt) { a += (ride * KINDS[kind].fast * dt) / 160; b.x = at.x + 160 * Math.sin(a); b.z = at.z + 160 - 160 * Math.cos(a); b.speed = ride * KINDS[kind].fast; p.step(dt, 0, b); if (t > 4) near = Math.min(near, p.gap) } return { state: p.state, near, t }
  }
  const slow = chase('jupiter', 0.6), quick = chase('jupiter', 1), ola = chase('ola', 1), vino = chase('vino', 1); console.log({ slow, quick, ola, vino })
  expect(slow.state).toBe('caught'); expect(quick.state).toBe('watch'); expect(quick.near).toBeLessThan(60); expect(ola.state).toBe('watch'); expect(ola.t).toBeLessThan(quick.t); expect(vino.state).toBe('watch')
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
    for (const [k, least] of Object.entries(QUICKEST)) if (straight / KINDS[k as KindId].fast < least / 1000) throw new Error(`${day}: ${straight.toFixed()} m in a straight line`)
  }
  expect(seen.size).toBeGreaterThan(115)
  const r = new Race(), b = rider('cycle'), c = course(city, '2026-12-23'); r.begin(c, b); const got: string[] = []; for (let i = 0; i < 200; i++) { const e = r.step(dt, b); if (e) got.push(e) } expect(got).toEqual(['tick', 'tick', 'go'])
  for (let i = 1; i < 6; i++) { b.place(c.points[i].x, c.points[i].z, 0); const e = r.step(dt, b); expect(e).toBe(i === 5 ? 'done' : 'gate') } expect(r.state).toBe('off')
})

test('directions name the next bend and how far it is', () => {
  const L = [0, 0, 0, -60, 0, -120, -80, -120], a = nextStep(L, 0)!; expect(a.turn).toBe('left'); expect(a.far).toBeGreaterThan(108); expect(a.far).toBeLessThan(132); expect(nextStep(L, Math.PI)!.turn).toBe('back'); expect(nextStep([0, 0, 0, -200], 0)).toBeNull()
  // Following the directions to every landmark must lead there.
  const r = new Router(city); for (const p of city.places) { const h = city.closest(p.x, p.z)!; r.aim(h.x, h.z); const w = r.route(0, 0), n = w.pts.length; expect(Math.hypot(w.pts[n - 2] - h.x, w.pts[n - 1] - h.z), p.id).toBeLessThan(15) }
})
test('dropped money adds up and is picked up once', () => {
  const l = new Loot(), b = rider('cycle'); b.place(0, 0, 0); l.spill(0, 0, 130); expect(l.drops.reduce((s, d) => s + d.rupees, 0)).toBe(130); let got = 0
  for (const d of [...l.drops]) { b.place(d.x, d.z, 0); for (let i = 0; i < 60; i++) got += l.step(dt, b) } expect(got).toBe(130); expect(l.drops.length).toBe(0)
})
test('a hit is only punished when a constable sees it and is on duty', () => {
  const p = new Patrol(city, posts, 3), b = rider('jupiter'), at = p.posts[0]; b.place(at.x, at.z, 0); for (let i = 0; i < 400; i++) { b.x = at.x + Math.sin(i / 20) * 4; p.step(dt, 0, b) } p.off = 5; p.report(); p.step(dt, 0, b); expect(p.state).toBe('watch'); p.off = 0; p.step(dt, 0, b); expect(p.state).toBe('watch'); p.report(); p.step(dt, 0, b); expect(p.state).toBe('chase'); expect(p.offence).toBe('hit')
})
test('safe mode never says anything rude', () => {
  const s = new Sound(); s.safe = true; const rude = new Set((VOICES as unknown as string[][]).filter((v) => v[0] === 'curse' || v[0] === 'angry').map((v) => v[2]))
  for (const k of ['curse', 'angry', 'hurt', 'warn', 'scream'] as const) for (const g of ['m', 'f'] as const) for (let i = 0; i < 20; i++) { const w = s.say(k, g, 1, 0, i / 20, i * 100); if (w) expect(rude.has(w), w).toBe(false) }
})
