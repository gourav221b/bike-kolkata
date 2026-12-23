// Plays the errands: parcels, petrol and money.
import { expect, test } from 'vitest'
import { city } from './city'
import { Bike, type KindId, KINDS } from '../src/core/bike'
import { CHARGE, Errands, onForecourt, PRICE, PUMPS, RANGE, TANK } from '../src/sim/errands'

const dt = 1 / 60
const rider = (kind: KindId) => { const b = new Bike(city); b.kind = KINDS[kind]; return b }

test('every parcel can be collected and delivered, wherever it is going', () => {
  for (let seed = 0; seed < 12; seed++) { const g = new Errands(city, seed * 50); expect(g.shops.length).toBe(11)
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

test('each scooter keeps its promises', () => {
  // The electric one charges at pumps and runs flat; the Vino uses half the petrol.
  const g = new Errands(city, 1), b = rider('ola'); b.place(PUMPS[0].x, PUMPS[0].z, 0); g.mount(b.kind); g.charge = 0; g.rupees = 1000; for (let i = 0; i < 60 * 15; i++) g.step(dt, b, 0, false); expect(g.charge).toBeGreaterThan(0.97); expect(g.rupees).toBeCloseTo(1000 - CHARGE, -1); expect(g.litres).toBe(2)
  const used = (k: KindId) => { const e = new Errands(city, 1), r = rider(k); r.place(0, 0, 0); r.speed = 10; e.charge = 1; e.litres = TANK; for (let i = 0; i < 60 * 100; i++) e.step(dt, r, 1, false); return k === 'ola' ? 1 - e.charge : TANK - e.litres }; expect(used('ola')).toBeCloseTo(1 / RANGE, 2); expect(used('vino') / used('jupiter')).toBeLessThan(0.6)
  // Parcels in the boot, and what people pay.
  const job = (k: KindId) => { const e = new Errands(city, 5), r = rider(k), s = e.shops[0]; r.place(s.x, s.z, 0); e.step(dt, r, 0, false); return { e, r } }; const a = job('vespa'), j = job('jupiter'); expect(j.e.job!.pay / a.e.job!.pay).toBeCloseTo(1.25, 1)
  j.r.fall(1); j.e.step(dt, j.r, 0, false); expect(j.e.job!.spills).toBe(0); j.r.down = 0; j.e.step(dt, j.r, 0, false); j.r.fall(1); j.e.step(dt, j.r, 0, false); expect(j.e.job!.spills).toBe(1)
})
