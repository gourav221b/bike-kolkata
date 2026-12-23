// Money, petrol and parcels. Plain rules, with nothing drawn here, so the tests can play it too.
import { type City, type Edge, hash } from '../core/city'
import type { Bike, Kind } from '../core/bike'
import { Router } from '../core/router'

export interface Pump { x: number; z: number; ry: number; street: string }
/** Invented petrol pumps on open roadside plots. ry faces the road. */
export const PUMPS: Pump[] = [
  { x: 720.9, z: 360.8, ry: -0.559, street: 'Park Street' }, { x: 802.7, z: -1187.3, ry: -0.317, street: 'Lenin Sarani' }, { x: -174.3, z: 1072.6, ry: 1.418, street: 'Jawaharlal Nehru Road' },
  { x: 1641.5, z: -263.4, ry: -1.903, street: 'AJC Bose Road' }, { x: -1028.4, z: 1420, ry: -2.891, street: 'AJC Bose Road' }, { x: -851.9, z: -1485, ry: -2.025, street: 'Strand Road' }, { x: -2024, z: 687.5, ry: 1.637, street: 'Strand Road' },
  { x: 2890.4, z: 1559.7, ry: 3.035, street: 'JBS Haldane Avenue' }, { x: 5310.2, z: 528.8, ry: -2.454, street: 'Eastern Metropolitan Bypass' }, { x: 6349, z: -171.4, ry: 0.752, street: 'Eastern Metropolitan Bypass' },
  { x: 8529.1, z: -2521.9, ry: -0.457, street: 'Street Number 13, Sector V' }, { x: 10698.8, z: -3016.1, ry: 1.493, street: 'NBCC crossing, New Town' }, { x: 12782.5, z: -4490.5, ry: -1.245, street: 'Biswa Bangla Sarani' }, { x: 13175.5, z: -2688.2, ry: 2.915, street: 'Street 247, New Town' },
]
/** Is this spot on a forecourt, or within `gap` metres of one? */
export function onForecourt(x: number, z: number, gap = 0) { for (const p of PUMPS) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) + Math.abs(dz) > 60) continue; const s = Math.sin(p.ry), c = Math.cos(p.ry); if (Math.abs(dx * c - dz * s) < 11 + gap && Math.abs(dx * s + dz * c) < 6.4 + gap) return p } return null }

export const TANK = 5.1, PRICE = 105, THIRST = 0.55 // litres, rupees a litre, litres a kilometre
export const RANGE = 9, CHARGE = 90 // kilometres on a full battery, rupees to charge it from empty
export interface Shop { id: string; item: string; bn: string; x: number; z: number; at: string; face: number }
export interface Fare { x: number; z: number; face: number; seed: number; street: string }
export interface Snack { what: string; cost: number; gain: number }
/** A parcel, or a passenger. calm runs from 1 down to 0 as they are frightened. */
export interface Job { kind: 'parcel' | 'ride'; calm: number; shop: Shop; to: { x: number; z: number; name: string; bn: string; face: number }; pay: number; left: number; allowed: number; spills: number; padded: boolean; far: number; seed: number }
export type News = { k: 'took' | 'happy' | 'late' | 'spilt'; ride: boolean; pay: number; tip: number; x: number; z: number; seed: number } | { k: 'fill' | 'filled' | 'credit'; x: number; z: number } | { k: 'empty' | 'low' | 'spill' | 'padded' | 'scared' | 'tired' } | { k: 'fine'; pay: number }
const GOODS: [string, string, string][] = [['parkstreet', 'Mutton biryani', 'মাটন বিরিয়ানি'], ['newmarket', 'Plum cake', 'প্লাম কেক'], ['esplanade', 'Box of sandesh', 'সন্দেশের বাক্স'], ['museum', 'Second-hand books', 'পুরনো বই'], ['cathedral', 'Marigold garlands', 'গাঁদার মালা'], ['cemetery', 'Kathi rolls', 'কাঠি রোল'], ['rajbhavan', 'Urgent government file', 'জরুরি সরকারি ফাইল'], ['sciencecity', 'Birthday balloons', 'জন্মদিনের বেলুন'], ['collegemore', 'Office lunches', 'অফিসের লাঞ্চ'], ['axismall', 'Wedding sarees', 'বিয়ের শাড়ি'], ['ecopark', 'Fish fry for a picnic', 'পিকনিকের ফিশ ফ্রাই']]
export const RING = 3.4

export class Errands {
  rupees = 200; litres = 2; charge = 0.5; streak = 0; done = 0; private power: Kind['power'] = 'petrol'
  /** Legs for sprinting on the cycle, 0 to 1. */
  energy = 1; tired = false
  /** Pay is multiplied by this on special days. */
  surge = 1; fares: Fare[] = []; private scared = 0; private was = 0; private jolt = 0
  shops: Shop[] = []; job: Job | null = null; news: News[] = []; filling = false
  private way: Router; private look = 0; private low = false; private stalled = false; private q: number; private rest = 0; private free = 0; private wasDown = false
  constructor(private c: City, seed = Math.floor(Math.random() * 9999)) {
    this.q = seed + 1; this.way = new Router(c)
    for (const [id, item, bn] of GOODS) { const p = c.places.find((o) => o.id === id), k = p && this.kerb(p.x, p.z); if (p && k) this.shops.push({ id, item, bn, at: p.name, ...k }) }
  }
  /** Is there room to stop here? The game swaps in a check for parked cars and stalls. */
  room: (x: number, z: number) => boolean = () => true
  private R() { return hash(this.q++ * 2.71) }
  load(s: string | null) { try { const o = JSON.parse(s ?? '{}'); for (const k of ['rupees', 'litres', 'streak', 'done'] as const) if (Number.isFinite(o[k]) && o[k] >= 0) this[k] = o[k]; if (Number.isFinite(o.charge)) this.charge = Math.max(0, Math.min(1, o.charge)); this.litres = Math.min(TANK, this.litres) } catch { /* start afresh */ } }
  save() { return JSON.stringify({ rupees: Math.round(this.rupees), litres: +this.litres.toFixed(3), charge: +this.charge.toFixed(3), streak: this.streak, done: this.done }) }

  /** The nearest bit of kerb to a place, on a street wide enough to stop in. */
  private kerb(x: number, z: number) {
    let best: { x: number; z: number; face: number } | null = null, bd = 1e9
    for (const e of this.c.around(x, z, 420)) { if (e.y || e.w < 6 || e.len < 40) continue; for (let s = 15; s < e.len - 15; s += 5) { const p = this.c.at(e, s), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = this.side(e, s, Math.sign(p.dx * (z - p.z) - p.dz * (x - p.x)) || 1) } } }
    return best
  }
  private side(e: Edge, s: number, sd: number) { const p = this.c.at(e, s), o = e.w / 2 - 1.2; return { x: p.x - p.dz * o * sd, z: p.z + p.dx * o * sd, face: Math.atan2(p.dz * sd, -p.dx * sd) } }

  route(x: number, z: number, y = 0) { return this.way.route(x, z, y) }
  nearShop(x: number, z: number) { return this.shops.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)) }
  nearPump(x: number, z: number) { return PUMPS.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)) }

  /** Keeps two people waiting for a lift somewhere near the rider. */
  private hail(b: Bike) {
    this.fares = this.fares.filter((f) => Math.hypot(f.x - b.x, f.z - b.z) < 800)
    if (this.fares.length > 1) return; const near = this.c.around(b.x, b.z, 640)
    for (let k = 0; k < 250 && near.length && this.fares.length < 2; k++) { const e = near[Math.floor(this.R() * near.length)]; if (e.y || e.w < 6 || e.len < 40 || !e.name) continue; const p = this.side(e, e.len * (0.3 + this.R() * 0.4), this.R() < 0.5 ? 1 : -1), d = Math.hypot(p.x - b.x, p.z - b.z); if (d > 130 && d < 650 && this.room(p.x, p.z) && this.shops.every((s) => Math.hypot(s.x - p.x, s.z - p.z) > 25)) this.fares.push({ ...p, seed: this.R(), street: e.name }) }
  }
  private take(shop: Shop, kind: Kind, fare?: Fare) {
    this.way.aim(shop.x, shop.z, 2500); let pick: Edge | null = null, len = 0; const near = this.c.around(shop.x, shop.z, 1900)
    for (let k = 0; k < 400; k++) { const e = near[Math.floor(this.R() * near.length)], d = this.way.to(e); if (e.y || !e.name || e.len < 50 || e.w < 6 || d < 500 || d > 1900) continue; if (!pick || (e.bn && !pick.bn)) { pick = e; len = d } if (pick.bn && k > 40) break }
    if (!pick) return
    let end = this.side(pick, pick.len / 2, 1); for (let k = 0; k < 40; k++) { const t = this.side(pick, pick.len * (0.3 + this.R() * 0.4), this.R() < 0.5 ? 1 : -1); if (this.room(t.x, t.z)) { end = t; break } }
    const to = { ...end, name: pick.name, bn: pick.bn }, allowed = 25 + len / (kind.power === 'legs' ? 4.2 : 7)
    this.job = { kind: fare ? 'ride' : 'parcel', calm: 1, shop, to, pay: Math.round(((fare ? 55 : 40) + len * (fare ? 0.12 : 0.09)) * this.surge * (fare ? kind.fares : kind.parcels) / 5) * 5, left: allowed, allowed, spills: 0, padded: kind.padded, far: len, seed: fare?.seed ?? this.R() }; this.scared = 6; this.way.aim(to.x, to.z)
    this.news.push({ k: 'took', ride: !!fare, pay: 0, tip: 0, x: shop.x, z: shop.z, seed: this.job.seed })
  }
  private give() {
    const j = this.job!, late = j.left < 0, ride = j.kind === 'ride', rough = ride ? j.calm < 0.6 : j.spills > 0, worth = (ride ? 0.4 + 0.6 * j.calm : Math.max(0.4, 1 - j.spills * 0.25)) * (late ? 0.6 : 1), good = !late && !rough; this.streak = good ? this.streak + 1 : 0
    const pay = Math.round(j.pay * worth), tip = good ? Math.round(j.pay * Math.min(0.5, 0.1 * this.streak) + (j.left / j.allowed) * 30) : 0; this.rupees += pay + tip; this.done++; this.job = null; this.rest = 3
    this.news.push({ k: rough ? 'spilt' : late ? 'late' : 'happy', ride, pay, tip, x: j.to.x, z: j.to.z, seed: j.seed })
  }
  private legs(dt: number, v: number, throttle: number, sprint: boolean) {
    if (sprint && throttle && v > 6.5) this.energy = Math.max(0, this.energy - dt * 0.034); else this.energy = Math.min(1, this.energy + dt * 0.006); if (!this.energy && !this.tired) { this.tired = true; this.news.push({ k: 'tired' }) } if (this.energy > 0.12) this.tired = false
  }
  /** Pays for something to eat. */
  eat(s: Snack) { if (this.rupees < s.cost) return false; this.rupees -= s.cost; this.energy = Math.min(1, this.energy + s.gain); this.tired = false; return true }
  giveUp() { this.job = null; this.streak = 0; this.rest = 4 }
  fill() { this.litres = TANK; this.charge = 1; this.low = this.stalled = false }
  /** Back to the first day, with empty hands. */
  reset() { this.rupees = 200; this.litres = 2; this.charge = 0.5; this.energy = 1; this.streak = this.done = 0; this.tired = this.low = this.stalled = false; this.job = null; this.fares = []; this.rest = 3 }
  fine() { const pay = Math.min(50, Math.floor(this.rupees)); this.rupees -= pay; return pay }
  /** Says what is being ridden, so that the right gauge counts. */
  mount(k: Kind) { this.power = k.power; this.low = this.level < 0.12; this.stalled = this.dry }
  /** How full it is, 0 to 1: petrol, or battery. */
  get level() { return this.power === 'battery' ? this.charge : this.litres / TANK }
  get dry() { return this.level <= 0 }

  step(dt: number, b: Bike, throttle: number, sprint: boolean, legsOnly = false) {
    this.news.length = 0; const v = Math.abs(b.speed), K = b.kind, scooter = K.power !== 'legs', still = v < 0.6 && !b.down; this.rest = Math.max(0, this.rest - dt)
    if (b.down && !this.wasDown && this.job) { const j = this.job; if (j.kind === 'parcel' && j.padded) { j.padded = false; this.news.push({ k: 'padded' }) } else { j.spills++; if (j.kind === 'parcel') this.news.push({ k: 'spill' }) } } this.wasDown = b.down > 0
    if (legsOnly) { this.legs(dt, v, throttle, sprint); return }
    const slow = Math.max(0, (this.was - v) / dt); this.was = v; this.scared = Math.max(0, this.scared - dt); this.jolt = Math.max(0, this.jolt - dt)
    if (this.job?.kind === 'ride') {
      const j = this.job, was = j.calm, dt0 = dt; dt *= K.jumpy; if (slow > 6 && slow < 60) j.calm -= dt * 0.35; if (Math.abs(b.lean) > 0.5) j.calm -= dt * 0.07; if (v > 16) j.calm -= dt * 0.03
      if (b.bump > 0.25 && !this.jolt) { j.calm -= b.bump * 0.3 * K.jumpy; this.jolt = 1 } j.calm = Math.max(0, j.calm); dt = dt0; if (was - j.calm > 0.0005 && !this.scared) { this.scared = 7; this.news.push({ k: 'scared' }) }
    }
    if (scooter && !this.job) { if ((this.look -= dt) < 0) { this.look = 2; this.hail(b) } const f = still && !this.rest && this.fares.find((o) => Math.hypot(o.x - b.x, o.z - b.z) < RING); if (f) { this.fares = []; this.take({ id: 'fare', item: 'Passenger', bn: '', at: f.street, x: f.x, z: f.z, face: f.face }, K, f) } }
    if (!scooter) this.legs(dt, v, throttle, sprint)
    if (this.job) { this.job.left -= dt; if (still && Math.hypot(b.x - this.job.to.x, b.z - this.job.to.z) < RING) this.give() }
    else if (still && !this.rest) { const s = this.nearShop(b.x, b.z); if (Math.hypot(b.x - s.x, b.z - s.z) < RING) this.take(s, K) }
    if (!scooter) { this.filling = false; return } if (this.power !== K.power) this.mount(K)
    const plug = K.power === 'battery', use = (v / 1000) * K.thirst * (sprint ? 1.5 : 1) * dt
    if (plug) this.charge = Math.max(0, this.charge - use / RANGE); else if (this.litres > 0) this.litres = Math.max(0, this.litres - use * THIRST - (throttle ? 0.0004 : 0.0001) * dt)
    const pump = onForecourt(b.x, b.z), was = this.filling, full = plug ? 1 : TANK, price = plug ? CHARGE : PRICE, have = plug ? this.charge : this.litres
    if (pump && still && have < (was ? full : full * 0.97) && (this.rupees >= 1 || this.free > 0 || this.level < 0.12)) {
      if (!was) this.news.push({ k: 'fill', x: pump.x, z: pump.z }); this.filling = true; let add = Math.min((plug ? 0.075 : 0.55) * dt, full - have)
      if (this.free > 0) { add = Math.min(add, this.free); this.free -= add } else if (this.rupees < 1) { this.free = full * 0.2; this.news.push({ k: 'credit', x: pump.x, z: pump.z }) } // broke: the first litre is on him
      else { add = Math.min(add, this.rupees / price); this.rupees = Math.max(0, this.rupees - add * price) }
      if (plug) this.charge = Math.min(1, this.charge + add); else this.litres = Math.min(TANK, this.litres + add); this.low = this.stalled = false
    } else { this.filling = false; this.free = 0; if (was && pump) this.news.push({ k: 'filled', x: pump.x, z: pump.z }) }
    if (!this.low && !this.filling && this.level < 0.12) { this.low = true; this.news.push({ k: 'low' }) } if (!this.stalled && this.dry) { this.stalled = true; this.news.push({ k: 'empty' }) }
  }
}
