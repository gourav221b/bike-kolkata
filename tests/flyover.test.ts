// Up on the flyovers: riding them, staying on them, and passing beneath them.
import { expect, test } from 'vitest'
import { city } from './city'
import { Bike, KINDS } from '../src/core/bike'
import { Router } from '../src/core/router'
import { starts } from '../src/starts'

/** Follows a route like a sat nav would, and says where it ended and how high it went. */
function follow(b: Bike, x: number, z: number, most: number) {
  const r = new Router(city); r.aim(x, z); let top = 0, t = 0, low = 1e9
  while (Math.hypot(b.x - x, b.z - z) > 14 && t < most) {
    const w = r.route(b.x, b.z, b.y).pts; let i = 2, far = 0; while (i + 3 < w.length && far < 7 + b.speed * 0.6) { far += Math.hypot(w[i] - w[i - 2], w[i + 1] - w[i - 1]); i += 2 }
    for (let k = 0; k < 12; k++) { let a = Math.atan2(w[i] - b.x, -(w[i + 1] - b.z)) - b.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); const was = b.y; b.step(1 / 60, { pedal: 1, brake: Math.abs(a) > 0.6 && b.speed > 4 ? 1 : 0, steer: Math.max(-1, Math.min(1, a * 2)), sprint: false }); t += 1 / 60; low = Math.min(low, b.y); expect(Math.abs(b.y - was)).toBeLessThan(0.3); top = Math.max(top, b.y) }
  }
  return { top, t, left: Math.hypot(b.x - x, b.z - z) }
}
test('you can ride from Park Street over the Maa flyover to Sector V and New Town', () => {
  const b = new Bike(city); b.kind = KINDS.jupiter; const place = (id: string) => { const p = city.places.find((q) => q.id === id)!; return city.closest(p.x, p.z)! }, s = place('parkstreet'); b.place(s.x, s.z, 0)
  const legs = [['collegemore', 1500], ['gate', 900], ['ecopark', 700]] as const; let top = 0
  for (const [id, t] of legs) { const p = place(id), r = follow(b, p.x, p.z, t); top = Math.max(top, r.top); console.log(id, Math.round(r.t), 's, up to', r.top.toFixed(1), 'm'); expect(r.left, id).toBeLessThan(15) }
  expect(top).toBeGreaterThan(8)
}, 60_000)
test('the parapets hold at full tilt', () => {
  let tried = 0; for (const e of city.edges) { if (!e.y || Math.min(...e.y) < 4 || e.len < 60) continue
    for (const kind of ['cycle', 'jupiter'] as const) for (const turn of [0.5, -0.9]) { const p = city.at(e, e.len / 2), b = new Bike(city); b.kind = KINDS[kind]; b.place(p.x, p.z, Math.atan2(p.dx, -p.dz) + turn, p.y); expect(b.y).toBeCloseTo(p.y, 0); b.speed = b.kind.fast; tried++; for (let i = 0; i < 200; i++) { b.step(1 / 60, { pedal: 1, brake: 0, steer: 0, sprint: true }); expect(b.y, `${e.name} ${p.x.toFixed()},${p.z.toFixed()}`).toBeGreaterThan(3) } } }
  expect(tried).toBeGreaterThan(40)
})
test('every start point is on a street, clear of walls', () => {
  for (const s of starts(city)) { const h = city.nearest(s.x, s.z, s.y)!; expect(h, s.id).toBeTruthy(); expect(city.blocked(h.x, h.z, s.y), s.id).toBe(false); expect(!!h.edge.y, s.id).toBe(s.y > 1); expect(h.edge.w, s.id).toBeGreaterThan(5)
    if (h.edge.oneway) expect(h.dx * (s.to.x - h.x) + h.dz * (s.to.z - h.z), `${s.id} faces the wrong way`).toBeGreaterThan(0) }
})
