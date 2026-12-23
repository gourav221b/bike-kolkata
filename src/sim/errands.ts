// Money, petrol and parcels. Plain rules, with nothing drawn here, so the tests can play it too.
import { type City, type Edge, hash } from '../core/city'
import type { Bike } from '../core/bike'

export interface Pump { x: number; z: number; ry: number; street: string }
/** Invented petrol pumps on open roadside plots. ry faces the road. */
export const PUMPS: Pump[] = [
  { x: 720.9, z: 360.8, ry: -0.559, street: 'Park Street' }, { x: 802.7, z: -1187.3, ry: -0.317, street: 'Lenin Sarani' }, { x: -174.3, z: 1072.6, ry: 1.418, street: 'Jawaharlal Nehru Road' },
  { x: 1641.5, z: -263.4, ry: -1.903, street: 'AJC Bose Road' }, { x: -1028.4, z: 1420, ry: -2.891, street: 'AJC Bose Road' }, { x: -851.9, z: -1485, ry: -2.025, street: 'Strand Road' }, { x: -2024, z: 687.5, ry: 1.637, street: 'Strand Road' },
]
/** Is this spot on a forecourt, or within `gap` metres of one? */
export function onForecourt(x: number, z: number, gap = 0) { for (const p of PUMPS) { const dx = x - p.x, dz = z - p.z; if (Math.abs(dx) + Math.abs(dz) > 60) continue; const s = Math.sin(p.ry), c = Math.cos(p.ry); if (Math.abs(dx * c - dz * s) < 11 + gap && Math.abs(dx * s + dz * c) < 6.4 + gap) return p } return null }

export const TANK = 5.1, PRICE = 105, THIRST = 0.55 // litres, rupees a litre, litres a kilometre
export interface Shop { id: string; item: string; bn: string; x: number; z: number; at: string; face: number }
export interface Job { shop: Shop; to: { x: number; z: number; name: string; bn: string; face: number }; pay: number; left: number; allowed: number; spills: number; far: number; seed: number }
export type News = { k: 'took' | 'happy' | 'late' | 'spilt'; pay: number; tip: number; x: number; z: number; seed: number } | { k: 'fill' | 'filled' | 'credit'; x: number; z: number } | { k: 'empty' | 'low' | 'spill' } | { k: 'fine'; pay: number }
const GOODS: [string, string, string][] = [['parkstreet', 'Mutton biryani', 'মাটন বিরিয়ানি'], ['newmarket', 'Plum cake', 'প্লাম কেক'], ['esplanade', 'Box of sandesh', 'সন্দেশের বাক্স'], ['museum', 'Second-hand books', 'পুরনো বই'], ['cathedral', 'Marigold garlands', 'গাঁদার মালা'], ['cemetery', 'Kathi rolls', 'কাঠি রোল'], ['rajbhavan', 'Urgent government file', 'জরুরি সরকারি ফাইল']]
export const RING = 3.4

export class Errands {
  rupees = 200; litres = 2; streak = 0; done = 0
  shops: Shop[] = []; job: Job | null = null; news: News[] = []; filling = false
  /** Metres to the target from each junction, and the junction to head for next. */
  private far = new Float64Array(0); private next = new Int32Array(0); private target = { x: 0, z: 0 }; private low = false; private stalled = false; private q: number; private rest = 0; private free = 0; private wasDown = false
  constructor(private c: City, seed = Math.floor(Math.random() * 9999)) {
    this.q = seed + 1
    for (const [id, item, bn] of GOODS) { const p = c.places.find((o) => o.id === id), k = p && this.kerb(p.x, p.z); if (p && k) this.shops.push({ id, item, bn, at: p.name, ...k }) }
  }
  /** Is there room to stop here? The game swaps in a check for parked cars and stalls. */
  room: (x: number, z: number) => boolean = () => true
  private R() { return hash(this.q++ * 2.71) }
  load(s: string | null) { try { const o = JSON.parse(s ?? '{}'); for (const k of ['rupees', 'litres', 'streak', 'done'] as const) if (Number.isFinite(o[k]) && o[k] >= 0) this[k] = o[k]; this.litres = Math.min(TANK, this.litres) } catch { /* start afresh */ } }
  save() { return JSON.stringify({ rupees: Math.round(this.rupees), litres: +this.litres.toFixed(3), streak: this.streak, done: this.done }) }

  /** The nearest bit of kerb to a place, on a street wide enough to stop in. */
  private kerb(x: number, z: number) {
    let best: { x: number; z: number; face: number } | null = null, bd = 1e9
    for (const e of this.c.edges) { if (e.w < 6 || e.len < 40) continue; for (let s = 15; s < e.len - 15; s += 5) { const p = this.c.at(e, s), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = this.side(e, s, Math.sign(p.dx * (z - p.z) - p.dz * (x - p.x)) || 1) } } }
    return best
  }
  private side(e: Edge, s: number, sd: number) { const p = this.c.at(e, s), o = e.w / 2 - 1.2; return { x: p.x - p.dz * o * sd, z: p.z + p.dx * o * sd, face: Math.atan2(p.dz * sd, -p.dx * sd) } }

  /** Works out the way to one spot from everywhere at once. */
  private aim(x: number, z: number) {
    const c = this.c, n = c.nodes.length, far = (this.far = new Float64Array(n).fill(Infinity)), next = (this.next = new Int32Array(n).fill(-1)), h = c.nearest(x, z)!; this.target = { x, z }
    const open = new Set<number>(); far[h.edge.a] = h.s; far[h.edge.b] = h.edge.len - h.s; open.add(h.edge.a).add(h.edge.b)
    while (open.size) { let u = -1; for (const i of open) if (u < 0 || far[i] < far[u]) u = i; open.delete(u); for (const i of c.links[u]) { const e = c.edges[i], v = e.a === u ? e.b : e.a, d = far[u] + e.len; if (d < far[v]) { far[v] = d; next[v] = i; open.add(v) } } }
  }
  /** The way from here: points to follow, and its length in metres. */
  route(x: number, z: number): { pts: number[]; len: number } {
    const c = this.c, t = this.target, h = c.nearest(x, z); if (!this.job || !h) return { pts: [x, z, t.x, t.z], len: Math.hypot(t.x - x, t.z - z) }
    const g = c.nearest(t.x, t.z)!, pts = [x, z], line = (e: Edge, from: number, to: number) => { const n = Math.max(1, Math.ceil(Math.abs(to - from) / 12)); for (let i = 0; i <= n; i++) { const p = c.at(e, from + ((to - from) * i) / n); pts.push(p.x, p.z) } }
    if (g.edge === h.edge) { line(h.edge, h.s, g.s); return { pts, len: Math.abs(g.s - h.s) } }
    const da = h.s + this.far[h.edge.a], db = h.edge.len - h.s + this.far[h.edge.b]; let u = da < db ? h.edge.a : h.edge.b; line(h.edge, h.s, da < db ? 0 : h.edge.len)
    for (let k = 0; this.next[u] >= 0 && k < 900; k++) { const e = c.edges[this.next[u]]; line(e, e.a === u ? 0 : e.len, e.a === u ? e.len : 0); u = e.a === u ? e.b : e.a }
    line(g.edge, u === g.edge.a ? 0 : g.edge.len, g.s); return { pts, len: Math.min(da, db) }
  }
  nearShop(x: number, z: number) { return this.shops.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)) }
  nearPump(x: number, z: number) { return PUMPS.reduce((a, b) => (Math.hypot(a.x - x, a.z - z) < Math.hypot(b.x - x, b.z - z) ? a : b)) }

  private take(shop: Shop, scooter: boolean) {
    this.aim(shop.x, shop.z); let pick: Edge | null = null, len = 0
    for (let k = 0; k < 400; k++) { const e = this.c.edges[Math.floor(this.R() * this.c.edges.length)], d = Math.min(this.far[e.a], this.far[e.b]) + e.len / 2; if (!e.name || e.len < 50 || e.w < 6 || d < 500 || d > 1900) continue; if (!pick || (e.bn && !pick.bn)) { pick = e; len = d } if (pick.bn && k > 40) break }
    if (!pick) return
    let end = this.side(pick, pick.len / 2, 1); for (let k = 0; k < 40; k++) { const t = this.side(pick, pick.len * (0.3 + this.R() * 0.4), this.R() < 0.5 ? 1 : -1); if (this.room(t.x, t.z)) { end = t; break } }
    const to = { ...end, name: pick.name, bn: pick.bn }, allowed = 25 + len / (scooter ? 7 : 4.2)
    this.job = { shop, to, pay: Math.round((40 + len * 0.09) / 5) * 5, left: allowed, allowed, spills: 0, far: len, seed: this.R() }; this.aim(to.x, to.z)
    this.news.push({ k: 'took', pay: 0, tip: 0, x: shop.x, z: shop.z, seed: this.job.seed })
  }
  private give() {
    const j = this.job!, late = j.left < 0, worth = Math.max(0.4, 1 - j.spills * 0.25) * (late ? 0.6 : 1), good = !late && !j.spills; this.streak = good ? this.streak + 1 : 0
    const pay = Math.round(j.pay * worth), tip = good ? Math.round(j.pay * Math.min(0.5, 0.1 * this.streak) + (j.left / j.allowed) * 30) : 0; this.rupees += pay + tip; this.done++; this.job = null; this.rest = 3
    this.news.push({ k: j.spills ? 'spilt' : late ? 'late' : 'happy', pay, tip, x: j.to.x, z: j.to.z, seed: j.seed })
  }
  giveUp() { this.job = null; this.streak = 0; this.rest = 4 }
  fine() { const pay = Math.min(50, Math.floor(this.rupees)); this.rupees -= pay; return pay }
  get dry() { return this.litres <= 0 }

  step(dt: number, b: Bike, throttle: number, sprint: boolean) {
    this.news.length = 0; const v = Math.abs(b.speed), scooter = b.kind.id === 'jupiter', still = v < 0.6 && !b.down; this.rest = Math.max(0, this.rest - dt)
    if (b.down && !this.wasDown && this.job) { this.job.spills++; this.news.push({ k: 'spill' }) } this.wasDown = b.down > 0
    if (this.job) { this.job.left -= dt; if (still && Math.hypot(b.x - this.job.to.x, b.z - this.job.to.z) < RING) this.give() }
    else if (still && !this.rest) { const s = this.nearShop(b.x, b.z); if (Math.hypot(b.x - s.x, b.z - s.z) < RING) this.take(s, scooter) }
    if (!scooter) { this.filling = false; return }
    if (this.litres > 0) this.litres = Math.max(0, this.litres - (v / 1000) * THIRST * (sprint ? 1.5 : 1) * dt - (throttle ? 0.0004 : 0.0001) * dt)
    const pump = onForecourt(b.x, b.z), was = this.filling
    if (pump && still && this.litres < (was ? TANK : TANK - 0.15) && (this.rupees >= 1 || this.free > 0 || this.litres < 0.6)) {
      if (!was) this.news.push({ k: 'fill', x: pump.x, z: pump.z }); this.filling = true; let add = Math.min(0.55 * dt, TANK - this.litres)
      if (this.free > 0) { add = Math.min(add, this.free); this.free -= add } else if (this.rupees < 1) { this.free = 1; this.news.push({ k: 'credit', x: pump.x, z: pump.z }) } // broke: the first litre is on him
      else { add = Math.min(add, this.rupees / PRICE); this.rupees = Math.max(0, this.rupees - add * PRICE) }
      this.litres = Math.min(TANK, this.litres + add); this.low = this.stalled = false
    } else { this.filling = false; this.free = 0; if (was && pump) this.news.push({ k: 'filled', x: pump.x, z: pump.z }) }
    if (!this.low && !this.filling && this.litres < 0.6) { this.low = true; this.news.push({ k: 'low' }) } if (!this.stalled && this.dry) { this.stalled = true; this.news.push({ k: 'empty' }) }
  }
}
