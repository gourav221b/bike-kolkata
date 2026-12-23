// A robot cyclist. It rides every street in both directions with the real
// bike physics and reports each place where it gets stuck.
import { expect, test } from 'vitest'
import { city } from './city'
import { Bike } from '../src/core/bike'


test('every street can be ridden end to end, both ways', () => {
  const stuck: string[] = []
  for (const e of city.edges) for (const dir of [1, -1]) {
    if (e.len < 12) continue
    const bike = new Bike(city), from = dir > 0 ? 3 : e.len - 3, p = city.at(e, from)
    bike.place(p.x, p.z, Math.atan2(p.dx * dir, -p.dz * dir), p.y)
    let s = from, t = 0
    const tight = e.w < 4.5, ahead = tight ? 2.6 : 6 // in a narrow lane, ride slowly and look just ahead
    const limit = e.len / (tight ? 1.2 : 2.5) + 15
    while (t < limit && (dir > 0 ? s < e.len - 4 : s > 4)) {
      const q = city.at(e, Math.max(0, Math.min(e.len, s + dir * ahead)))
      let turn = Math.atan2(q.x - bike.x, -(q.z - bike.z)) - bike.heading
      turn = Math.atan2(Math.sin(turn), Math.cos(turn))
      bike.step(1 / 30, { pedal: 1, brake: (Math.abs(turn) > 0.9 && bike.speed > 3) || (tight && bike.speed > 2.4) ? 1 : 0, steer: Math.max(-1, Math.min(1, turn * 2.2)), sprint: false })
      const along = city.at(e, s)
      s += Math.max(-0.5, Math.min(0.5, (bike.x - along.x) * along.dx + (bike.z - along.z) * along.dz)); t += 1 / 30
    }
    if (t >= limit) stuck.push(`${e.name || 'unnamed'}${e.y ? ' (raised)' : ''} at ${bike.x.toFixed(0)},${bike.z.toFixed(0)},${bike.y.toFixed(1)}`)
  }
  expect(stuck).toEqual([])
}, 120_000)

test('the streets form one connected network', () => {
  const seen = new Set([0]), q = [0]
  while (q.length) for (const i of city.links[q.pop()!]) for (const n of [city.edges[i].a, city.edges[i].b]) if (!seen.has(n)) { seen.add(n); q.push(n) }
  expect(seen.size).toBe(city.nodes.length)
})

test('no building stands on a street', () => {
  const bad = city.edges.filter((e) => { for (let s = 2; s < e.len; s += 4) { const p = city.at(e, s); if (city.blocked(p.x, p.z, p.y)) return true } return false })
  expect(bad.map((e) => `${e.name}${e.y ? ' (raised)' : ''} ${e.pts[0].toFixed()},${e.pts[1].toFixed()} ${e.cls} ${e.len.toFixed()}`)).toEqual([])
})
