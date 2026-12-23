// Plays the errands: parcels, petrol and money.
import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { City } from '../src/core/city'
import { Bike, KINDS } from '../src/core/bike'
import { Errands, onForecourt, PRICE, PUMPS, TANK } from '../src/sim/errands'

const city = new City(JSON.parse(readFileSync('public/data/city.json', 'utf8'))), dt = 1 / 60
const rider = (kind: 'cycle' | 'jupiter') => { const b = new Bike(city); b.kind = KINDS[kind]; return b }

test('every parcel can be collected and delivered, wherever it is going', () => {
  for (let seed = 0; seed < 12; seed++) { const g = new Errands(city, seed * 50); expect(g.shops.length).toBe(7)
    for (const s of g.shops) {
      const b = rider('cycle'); expect(city.blocked(s.x, s.z)).toBe(false); b.place(s.x, s.z, 0); for (let i = 0; i < 400 && !g.job; i++) g.step(dt, b, 0, false)
      const j = g.job!; expect(j, s.id).toBeTruthy(); expect(city.blocked(j.to.x, j.to.z)).toBe(false); expect(j.pay).toBeGreaterThan(80)
      const r = g.route(b.x, b.z), n = r.pts.length; expect(Math.hypot(r.pts[n - 2] - j.to.x, r.pts[n - 1] - j.to.z)).toBeLessThan(15); expect(r.len).toBeGreaterThan(300)
      for (let i = 2; i < n; i += 2) expect(Math.hypot(r.pts[i] - r.pts[i - 2], r.pts[i + 1] - r.pts[i - 1])).toBeLessThan(40)
      const had = g.rupees; b.place(j.to.x, j.to.z, 0); g.step(dt, b, 0, false); expect(g.job).toBeNull(); expect(g.rupees).toBeGreaterThan(had + 80)
    } }
})
test('falls and lateness cost you', () => {
  const run = (spoil: (g: Errands, b: Bike) => void) => { const g = new Errands(city, 5), b = rider('cycle'), s = g.shops[0]; b.place(s.x, s.z, 0); g.step(dt, b, 0, false); const j = g.job!; spoil(g, b); b.place(j.to.x, j.to.z, 0); const had = g.rupees; g.step(dt, b, 0, false); return [g.rupees - had, j.pay, g.streak] }
  const [ok, pay, streak] = run(() => {}); expect(ok).toBeGreaterThan(pay); expect(streak).toBe(1)
  expect(run((g) => { g.job!.left = -1 })[0]).toBe(Math.round(pay * 0.6))
  expect(run((g, b) => { b.fall(1); g.step(dt, b, 0, false) })[0]).toBe(Math.round(pay * 0.75))
})
test('petrol runs out, costs money, and is never out of reach', () => {
  for (const p of PUMPS) {
    expect(city.blocked(p.x, p.z), p.street).toBe(false); expect(onForecourt(p.x, p.z)).toBe(p)
    const g = new Errands(city, 1), b = rider('jupiter'); b.place(p.x, p.z, 0); g.litres = 0; g.rupees = 1000; for (let i = 0; i < 60 * 14; i++) g.step(dt, b, 0, false)
    expect(g.litres).toBeGreaterThan(TANK - 0.2); expect(g.rupees).toBeCloseTo(1000 - TANK * PRICE, -1)
  }
  const g = new Errands(city, 1), b = rider('jupiter'); b.place(PUMPS[0].x, PUMPS[0].z, 0); g.litres = 0; g.rupees = 0
  for (let i = 0; i < 60 * 9; i++) g.step(dt, b, 0, false); expect(g.litres).toBeGreaterThan(0.55); expect(g.rupees).toBe(0)
  b.place(0, 0, 0); g.litres = 0.5; b.speed = 12; for (let i = 0; i < 60 * 200; i++) g.step(dt, b, 1, false); expect(g.dry).toBe(true)
})
