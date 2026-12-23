import { type City, type Edge, hash } from '../core/city'
import { VLEN, type VType } from '../render/vehicles'
import type { Bike } from '../core/bike'
import { isKid } from '../render/people'
import { type Mix, sideOf } from '../core/survey'

interface Car { t: VType; e: Edge; dir: number; s: number; off: number; lane: number; v: number; top: number; x: number; y: number; z: number; rise: number; h: number; seed: number; turn: null | { y0: number; y1: number; p: number[]; u: number; len: number; next: Edge; dir: number; lane: number }; wait: number; horn: number
  /** After a knock: how far it was shoved off its line, how fast it is still sliding, and how long it stays put. */
  ox: number; oz: number; oh: number; wx: number; wz: number; spun: number; hold: number; fall: number; over: number; tilt: number
  /** Seconds left of pulling over for a horn, and how far over it is. */
  give: number; aside: number }
export interface Honk { x: number; z: number; big: boolean }

/** Which way a signal lets through: two groups of approaches take turns. */
export function signal(c: City, node: number, edge: Edge, time: number): 'go' | 'slow' | 'stop' | 'none' {
  const id = c.signalOf[node]; if (id < 0 || edge.len < 34) return 'none'
  const g = Math.abs(Math.sin(c.bearing(edge, node) - c.signals[id].ref)) > 0.7 ? 1 : 0, t = (time + id * 7.3) % 30, on = g ? t >= 15 : t < 15, left = g ? 30 - t : 15 - t
  return on ? (left < 2.5 ? 'slow' : 'go') : 'stop'
}

/** What is on the road, out of a hundred, in each sort of place. */
const MIX: Record<Mix, [VType, number][]> = {
  town: [['taxi', 25], ['car', 17], ['nano', 6], ['auto', 12], ['bluebus', 7], ['bus', 3], ['rickshaw', 4], ['cyclerick', 4], ['scooter', 9], ['motorbike', 11], ['lorry', 2]],
  work: [['taxi', 14], ['car', 26], ['nano', 8], ['auto', 16], ['bluebus', 5], ['bus', 3], ['cyclerick', 6], ['scooter', 9], ['motorbike', 11], ['lorry', 2]],
  calm: [['taxi', 7], ['car', 34], ['nano', 10], ['auto', 14], ['bluebus', 1], ['cyclerick', 13], ['scooter', 11], ['motorbike', 10]],
  express: [['taxi', 18], ['car', 37], ['nano', 8], ['auto', 3], ['bluebus', 6], ['bus', 4], ['scooter', 7], ['motorbike', 13], ['lorry', 4]],
}
/** Traffic is kept within this many metres of the rider, so that it is as thick as it should be where it can be seen. */
const AFAR = 245
const BIG = new Set<VType>(['bus', 'bluebus', 'lorry']), SLOW = new Set<VType>(['rickshaw', 'cyclerick', 'auto', 'lorry'])
/** Draws a vehicle that belongs on this street: no buses down lanes, nothing slow up on a flyover. */
function drawn(e: Edge, r: number): VType { const l = MIX[sideOf(e).mix].filter(([t]) => !(BIG.has(t) && (e.w < 7 || !/trunk|primary|secondary|tertiary/.test(e.cls))) && !(e.y && SLOW.has(t))); let k = r * l.reduce((s, [, n]) => s + n, 0); for (const [t, n] of l) if ((k -= n) < 0) return t; return 'car' }

/** Picks from a list in proportion to a weight worked out once for each entry. */
class Draw<T> {
  private sum: number[] = []; private list: T[] = []
  fill(l: T[], weigh: (v: T) => number) { this.list = []; this.sum = []; let s = 0; for (const v of l) { const w = weigh(v); if (w <= 0) continue; this.list.push(v); this.sum.push((s += w)) } }
  pick(r: number): T | undefined { const s = this.sum, x = r * (s[s.length - 1] ?? 0); let a = 0, b = s.length - 1; while (a < b) { const m = (a + b) >> 1; if (s[m] > x) b = m; else a = m + 1 } return this.list[a] }
}

export class Traffic {
  cars: Car[] = []; trams: { line: Float32Array; cum: number[]; s: number; dir: number; v: number; hold: number; x: number; z: number; h: number }[] = []; honks: Honk[] = []
  private q = 1; private R = () => hash(this.q++ * 5.13)
  constructor(private c: City, public max: number) {
    for (const line of c.tram) { const cum = [0]; for (let i = 2; i < line.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1])); if (cum[cum.length - 1] > 500 && this.trams.length < 6) this.trams.push({ line, cum, s: cum[cum.length - 1] * 0.35, dir: 1, v: 0, hold: 0, x: 0, z: 0, h: 0 }) }
  }
  private lanes(e: Edge) { if (e.oneway) { const U = Math.max(2.4, e.w - (e.w > 8 ? 2.4 : 0.4)); return { U, n: Math.max(1, Math.floor(U / 2.9)) } } const U = e.w > 8 ? e.w / 2 - 2.1 : e.w / 2 - 0.3, n = Math.max(1, Math.floor(U / 3)); return { U, n } }
  private offset(e: Edge, lane: number) { const { U, n } = this.lanes(e); return e.oneway ? U / 2 - ((n - 1 - Math.min(lane, n - 1)) + 0.5) * U / n - (e.w > 8 ? 1 : 0) : ((Math.min(lane, n - 1) + 0.5) * U) / n }
  /** Point on an edge, driving on the left. */
  private spot(e: Edge, dir: number, s: number, off: number) { const p = this.c.at(e, dir > 0 ? s : e.len - s), dx = p.dx * dir, dz = p.dz * dir; return { x: p.x + dz * off, z: p.z - dx * off, dx, dz, y: p.y } }
  /** How full the roads are here, 0 to 1. */
  busy = 1; private near: Edge[] = []; private scan = 0; private draw = new Draw<Edge>()
  private spawn(px: number, pz: number, near: number) {
    for (let k = 0; k < 14; k++) {
      const e = this.draw.pick(this.R()); if (!e) return; const s = 8 + this.R() * (e.len - 16), dir = e.oneway ? 1 : this.R() < 0.5 ? 1 : -1, lane = Math.floor(this.R() * this.lanes(e).n), p = this.spot(e, dir, s, this.offset(e, lane)), d = Math.hypot(p.x - px, p.z - pz)
      if (d < near || d > AFAR || this.R() < (d - 60) / (AFAR * 1.3) || this.cars.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 12)) continue
      const t = drawn(e, this.R())
      this.cars.push({ t, e, dir, s, lane, off: this.offset(e, lane), v: 4, top: (t === 'rickshaw' ? 1.9 : t === 'cyclerick' ? 3.4 : t === 'lorry' ? 6.8 : t === 'bus' || t === 'bluebus' ? 7.5 : t === 'auto' ? 7 : t === 'motorbike' ? 9.5 : 8.5) * (0.85 + this.R() * 0.35) * (e.w < 9 ? 0.75 : 1), x: p.x, y: p.y, z: p.z, rise: 0, h: Math.atan2(p.dx, p.dz), seed: this.R(), turn: null, wait: 0, horn: 0, ox: 0, oz: 0, oh: 0, wx: 0, wz: 0, spun: 0, hold: 0, fall: 0, over: 1, tilt: 0, give: 0, aside: 0 }); return
    }
  }
  step(dt: number, time: number, me: { x: number; y: number; z: number; vx: number; vz: number }, horn = 0, heading = 0) {
    const c = this.c, hs = Math.sin(heading), hc = -Math.cos(heading); this.honks.length = 0; if ((this.scan -= dt) < 0) { this.scan = 2; this.near = c.around(me.x, me.z, AFAR); let l = 0, k = 0; for (const e of this.near) if (e.w > 6) { l += e.len * e.w; k += e.len * e.w * sideOf(e).cars } this.busy = Math.min(1, 0.22 + (l ? k / l : 1) * 0.8); this.draw.fill(this.near, (e) => (e.len < 30 ? 0 : e.len * Math.max(0.6, e.w - 4.5) * sideOf(e).cars)) } this.cars = this.cars.filter((o) => Math.hypot(o.x - me.x, o.z - me.z) < AFAR + 35); for (let k = 0; k < 4 && this.cars.length < this.max * this.busy; k++) this.spawn(me.x, me.z, time < 2 || this.cars.length < this.max * this.busy * 0.4 ? 25 : 120)
    for (const o of this.cars) {
      const L = VLEN[o.t] / 2, fx = Math.sin(o.h), fz = Math.cos(o.h)
      // Anything in front of a horn, going the same way, keeps left and lets you by.
      if (horn > 14 && fx * hs + fz * hc > 0.5 && Math.abs(o.y - me.y) < 2.5) { const rx = o.x - me.x, rz = o.z - me.z, f = rx * hs + rz * hc; if (f > 1 && f < horn + 4 && Math.abs(rx * hc - rz * hs) < 2) o.give = 2.8 }
      o.give = Math.max(0, o.give - dt); o.aside += ((o.give && !o.turn ? Math.max(0, Math.min(1.1, o.e.w / 2 - Math.abs(o.off) - 1)) : 0) - o.aside) * Math.min(1, dt * 1.8)
      let want = o.top * (o.give ? 1.25 : 1), node = o.dir > 0 ? o.e.b : o.e.a; const stopAt = Math.max(o.e.len * 0.5, o.e.len - Math.max(c.nodeR[node] + 3, 4))
      if (!o.turn) { const sg = signal(c, node, o.e, time), gap = stopAt - o.s - L; if (sg === 'stop' || (sg === 'slow' && gap > 7)) { if (gap > -1.5 && gap < 26) want = Math.min(want, Math.max(0, gap - 0.4) * 0.65) } else if (gap < 12 && c.links[node].length > 2 && o.e.w < 9) want = Math.min(want, 5.2) } else want = Math.min(want, 4.8)
      let blockedByMe = false; this.shoved(o, dt); if (o.hold) want = 0
      const look = (x: number, z: number, half: number, vx: number, vz: number, mine: boolean) => { const rx = x - o.x, rz = z - o.z, f = rx * fx + rz * fz, l = Math.abs(rx * fz - rz * fx); if (f < 0 || f > 22) return; if (l > (mine ? 1.45 : 1.65)) return; const along = vx * fx + vz * fz; if (!mine && along < -0.5) return; const gap = f - L - half - 1.3; if (gap < 14) { const w = Math.max(0, along + gap * 0.75); if (w < want) { want = w; blockedByMe = mine } } }
      for (const p of this.cars) if (p !== o && Math.abs(p.y - o.y) < 2.5) look(p.x, p.z, VLEN[p.t] / 2, Math.sin(p.h) * p.v, Math.cos(p.h) * p.v, false); if (Math.abs(me.y - o.y) < 2.5) look(me.x, me.z, 0.9, me.vx, me.vz, true)
      if (o.v < 0.3 && want < 0.3) o.wait += dt; else o.wait = Math.max(0, o.wait - dt * 2); if (o.wait > 15 && !blockedByMe && o.turn) want = 2.5
      o.horn -= dt; if (o.horn < 0 && o.t !== 'rickshaw' && o.t !== 'cyclerick' && ((blockedByMe && want < o.top * 0.5) || o.wait > 4 || o.hold > 0.8) && this.R() < dt * (o.hold ? 3 : 0.9)) { this.honks.push({ x: o.x, z: o.z, big: o.t === 'bus' || o.t === 'bluebus' || o.t === 'lorry' }); o.horn = 2.5 }
      o.v += Math.max(-7 * dt, Math.min(2.2 * dt, want - o.v)); o.v = Math.max(0, o.v)
      if (o.turn) {
        const T = o.turn; T.u += (o.v * dt) / T.len; const u = Math.min(1, T.u), a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, d = 3 * u * u * (1 - u), g = u ** 3, q = T.p; const nx = q[0] * a + q[2] * b + q[4] * d + q[6] * g, nz = q[1] * a + q[3] * b + q[5] * d + q[7] * g; if (Math.hypot(nx - o.x, nz - o.z) > 0.005) o.h = Math.atan2(nx - o.x, nz - o.z); o.x = nx; o.z = nz; o.y = T.y0 + (T.y1 - T.y0) * u
        if (T.u >= 1) { o.e = T.next; o.dir = T.dir; o.lane = T.lane; o.off = this.offset(o.e, o.lane); const n2 = o.dir > 0 ? o.e.a : o.e.b; o.s = Math.min(o.e.len * 0.5, c.nodeR[n2] + 4); o.turn = null }
      } else {
        o.s += o.v * dt; if (o.s >= stopAt) {
          const opts = c.links[node].map((i) => c.edges[i]).filter((e) => e !== o.e && !(e.oneway && e.a !== node) && e.len > 2 && ((o.t !== 'bus' && o.t !== 'bluebus' && o.t !== 'lorry') || e.w >= 6.8) && !(e.y && SLOW.has(o.t) && o.t !== 'lorry')); if (!opts.length) { o.x = 1e6; continue }
          const like = (e: Edge) => { const q = c.at(e, e.a === node ? Math.min(6, e.len / 2) : Math.max(e.len - 6, e.len / 2)), k = e.a === node ? 1 : -1, dot = (q.dx * fx + q.dz * fz) * k; return e.w * e.w * Math.max(0.01, 1.05 + dot) ** 2 }; let r = this.R() * opts.reduce((s, e) => s + like(e), 0), next = opts[0]; for (const e of opts) { r -= like(e); if (r <= 0) { next = e; break } } const dir = next.a === node ? 1 : -1, lane = Math.min(o.lane, this.lanes(next).n - 1), s0 = Math.min(next.len * 0.5, c.nodeR[node] + 4), q = this.spot(next, dir, s0, this.offset(next, lane)), l = Math.hypot(q.x - o.x, q.z - o.z), k = l * 0.4
          o.turn = { y0: o.y, y1: q.y, p: [o.x, o.z, o.x + fx * k, o.z + fz * k, q.x - q.dx * k, q.z - q.dz * k, q.x, q.z], u: 0, len: Math.max(2, l * 1.08), next, dir, lane }
        } else { const p = this.spot(o.e, o.dir, o.s, o.off + o.aside); o.x = p.x; o.z = p.z; if (o.e.y) { const a = c.at(o.e, Math.min(o.e.len, (o.dir > 0 ? o.s : o.e.len - o.s) + 2)).y; o.rise = ((a - p.y) / 2) * o.dir } else o.rise = 0; o.y = p.y; const h = Math.atan2(p.dx, p.dz), d = Math.atan2(Math.sin(h - o.h), Math.cos(h - o.h)); o.h += d * Math.min(1, dt * 6) }
      }
    }
    for (const t of this.trams) { const end = t.cum[t.cum.length - 1]; let want = 4.6; if ((t.dir > 0 ? end - t.s : t.s) < 16) want = 0; const dx = me.x - t.x, dz = me.z - t.z, f = (dx * Math.sin(t.h) + dz * Math.cos(t.h)), l = Math.abs(dx * Math.cos(t.h) - dz * Math.sin(t.h)); if (f > 0 && f < 19 && l < 2.2) want = 0; t.v += Math.max(-2.4 * dt, Math.min(0.7 * dt, want - t.v)); t.s += t.v * t.dir * dt; if (t.v < 0.05 && (t.dir > 0 ? end - t.s : t.s) < 18) { t.hold += dt; if (t.hold > 7) { t.dir *= -1; t.hold = 0; t.s += t.dir * 6 } }
      let i = 1; while (i < t.cum.length - 1 && t.cum[i] < t.s) i++; const a = i * 2, u = (t.s - t.cum[i - 1]) / (t.cum[i] - t.cum[i - 1] || 1), L = t.line; t.x = L[a - 2] + (L[a] - L[a - 2]) * u; t.z = L[a - 1] + (L[a + 1] - L[a - 1]) * u; const h = Math.atan2((L[a] - L[a - 2]) * t.dir, (L[a + 1] - L[a - 1]) * t.dir), d = Math.atan2(Math.sin(h - t.h), Math.cos(h - t.h)); t.h += d * Math.min(1, dt * (Math.abs(d) > 2 ? 99 : 1.4)) }
  }
  /** Collides the rider with every vehicle in reach. Both sides feel it. */
  hit(b: Bike): Smash | null {
    let out: Smash | null = null
    const test = (x: number, z: number, h: number, L: number, W: number, m: number, vx: number, vz: number, o: Car | null) => {
      const s = Math.sin(h), k = Math.cos(h)
      for (const p of b.body()) {
        const rx = p.x - x, rz = p.z - z, f = rx * s + rz * k, l = rx * k - rz * s, of = L + p.r - Math.abs(f), ol = W + p.r - Math.abs(l); if (of <= 0 || ol <= 0) continue
        const end = of < ol, g = Math.sign(end ? f : l) || 1, nx = end ? s * g : k * g, nz = end ? k * g : -s * g, over = Math.min(of, ol); b.x += nx * over; b.z += nz * over
        const j = b.knock(p.a, nx, nz, m, vx, vz), dv = j / b.kind.mass; if (!out || dv > out.dv) out = { dv, t: o?.t ?? 'tram', x, z, seed: o?.seed ?? 0 }
        if (o && j > 0) { // shove it back: along its length it loses speed, across it the tyres scrub
          const d = j / m; o.v = Math.max(0, o.v - (nx * s + nz * k) * d); const side = -(nx * k - nz * s) * d; o.wx += k * side; o.wz -= s * side; o.spun += Math.max(-1.6, Math.min(1.6, (side * f) / (L * L) * 1.6))
          if (dv > 0.7 || d > 0.7) { o.hold = Math.max(o.hold, 1.6 + Math.min(2.5, dv)); o.horn = Math.min(o.horn, 0.4) }
          if ((o.t === 'scooter' || o.t === 'motorbike') && d > 1.6 && !o.fall) { o.fall = 4.2; o.over = Math.sign(side) || 1; o.hold = 4.6 }
        } return
      }
    }
    for (const o of this.cars) if (Math.abs(o.y - b.y) < 2 && Math.abs(o.x + o.ox - b.x) < 8.5 && Math.abs(o.z + o.oz - b.z) < 8.5) test(o.x + o.ox, o.z + o.oz, o.h + o.oh, VLEN[o.t] / 2, o.t === 'bus' || o.t === 'bluebus' || o.t === 'lorry' ? 1.25 : o.t === 'cyclerick' ? 0.5 : o.t === 'scooter' || o.t === 'motorbike' ? 0.34 : o.t === 'rickshaw' ? 0.6 : 0.78, MASS[o.t], Math.sin(o.h) * o.v + o.wx, Math.cos(o.h) * o.v + o.wz, o)
    for (const t of this.trams) if (b.y < 2 && Math.abs(t.x - b.x) < 12 && Math.abs(t.z - b.z) < 12) test(t.x, t.z, t.h, 8.9, 1.2, MASS.tram, Math.sin(t.h) * t.v, Math.cos(t.h) * t.v, null)
    return out
  }
  /** Knocked vehicles slide, settle, and then ease back into their lane. */
  private shoved(o: Car, dt: number) {
    o.hold = Math.max(0, o.hold - dt); o.ox += o.wx * dt; o.oz += o.wz * dt; o.oh += o.spun * dt; const k = Math.exp(-dt * 4.5); o.wx *= k; o.wz *= k; o.spun *= Math.exp(-dt * 6)
    if (o.fall) { o.fall = Math.max(0, o.fall - dt); const t = 4.2 - o.fall; o.tilt = o.over * 1.32 * Math.min(1, (t / 0.4) ** 2) * Math.min(1, o.fall / 0.8) } else o.tilt = 0
    if (!o.hold) { const e = Math.exp(-dt * 0.9); o.ox *= e; o.oz *= e; o.oh *= Math.exp(-dt * 1.5) }
  }
}
export interface Smash { dv: number; t: VType; x: number; z: number; seed: number }
/** Kilograms, with whoever is aboard. */
const MASS: Record<VType, number> = { taxi: 1350, car: 1080, nano: 800, lorry: 14000, cyclerick: 260, cart: 160, bus: 11000, bluebus: 10500, auto: 460, tram: 18000, rickshaw: 210, scooter: 180, motorbike: 215 }

interface Ped { e: Edge; side: number; s: number; dir: number; o: number; v: number; ph: number; x: number; z: number; h: number; seed: number; idle: boolean; amp: number; to: null | [number, number]; kid: boolean
  /** Knocked over: seconds since, height, velocity, which way they fell and how far over they are. */
  fell: number; y: number; vx: number; vy: number; vz: number; tx: number; tz: number; tilt: number; cross: number; sore: number
  /** Startled: seconds of running left and where to, seconds spent staring, and seconds before a horn works on them again. */
  flee: number; tx2: number; tz2: number; stare: number; deaf: number; hop: number }
/** Someone reacting out loud. */
export interface Cry { kind: 'hit' | 'curse' | 'hurt' | 'warn'; x: number; z: number; seed: number; dv: number }
const PERSON = 62, GETUP = 3.4
export class Walkers {
  list: Ped[] = []; cries: Cry[] = []; /** How crowded it is here, 0 to 1. */ busy = 1; private near: Edge[] = []; private draw = new Draw<Edge>(); private scan = 0; private q = 9; private R = () => hash(this.q++ * 3.77)
  constructor(private c: City, public max: number) {}
  /** How far out from the edge of the tar someone walks. Where there is no pavement worth the name, they share the road. */
  private berth(e: Edge) { return e.walk > 1 ? 0.4 + this.R() * (e.walk - 0.7) : -0.45 + this.R() * 0.65 }
  private place(p: Ped) { const a = this.c.at(p.e, p.s), off = p.e.w / 2 + p.o; return [a.x - a.dz * off * p.side, a.z + a.dx * off * p.side, Math.atan2(a.dx * p.dir, a.dz * p.dir)] as const }
  /** horn is how far ahead the bell or horn carries, in metres, or 0 when it is quiet. */
  step(dt: number, time: number, me: { x: number; z: number }, horn: number, bike?: Bike) {
    const c = this.c; this.cries.length = 0; this.list = this.list.filter((p) => Math.hypot(p.x - me.x, p.z - me.z) < 125); if ((this.scan -= dt) < 0) { this.scan = 2; this.near = c.around(me.x, me.z, 105).filter((e) => !e.y); let l = 0, f = 0; for (const e of this.near) { l += e.len; f += e.len * sideOf(e).folk } this.busy = Math.min(1, 0.05 + (l ? f / l : 0) * 0.85); this.draw.fill(this.near, (e) => (e.len < 9 ? 0 : e.len * (0.6 + Math.min(3, e.walk)) * sideOf(e).folk)) }
    const fresh = this.list.length < this.max * this.busy * 0.4 // just arrived: people are already about
    for (let k = 0; k < 14 && this.list.length < this.max * this.busy; k++) { const e = this.draw.pick(this.R()); if (!e) break; const s = 4 + this.R() * (e.len - 8), at = c.at(e, s), d = Math.hypot(at.x - me.x, at.z - me.z); if (d > 118 || (time > 2 && d < (fresh ? 7 : 55)) || this.R() < d / 175) continue; const p: Ped = { e, s, side: e.gap || this.R() < 0.5 ? -1 : 1, dir: this.R() < 0.5 ? 1 : -1, o: this.berth(e), v: 0.9 + this.R() * 0.6, ph: this.R() * 6, x: 0, z: 0, h: 0, seed: this.R(), idle: this.R() < 0.24, amp: 1, to: null, kid: false, fell: 0, y: 0, vx: 0, vy: 0, vz: 0, tx: 1, tz: 0, tilt: 0, cross: 0, sore: 0, flee: 0, tx2: 0, tz2: 0, stare: 0, deaf: 0, hop: 0 }; p.kid = isKid(p.seed);[p.x, p.z, p.h] = this.place(p); if (p.idle) p.h += this.R() * 5; this.list.push(p) }
    const fast = bike && !bike.down ? Math.abs(bike.speed) : 0
    for (const p of this.list) {
      if (p.fell) { this.sprawl(p, dt); continue } p.sore = Math.max(0, p.sore - dt)
      if (p.cross) { p.cross = Math.max(0, p.cross - dt); p.amp *= 0.8; const h = Math.atan2(me.x - p.x, me.z - p.z); p.h += Math.atan2(Math.sin(h - p.h), Math.cos(h - p.h)) * Math.min(1, dt * 7); if (!p.cross && !p.idle) p.to = [this.place(p)[0], this.place(p)[1]]; continue }
      if (bike && this.meet(p, bike, fast)) continue
      p.deaf = Math.max(0, p.deaf - dt); p.hop = Math.max(0, p.hop - dt); if (horn && bike) this.hear(p, bike, horn, fast)
      if (p.flee) { this.scatter(p, dt); continue }
      const d = Math.hypot(p.x - me.x, p.z - me.z), face = () => { const h = Math.atan2(me.x - p.x, me.z - p.z); p.h += Math.atan2(Math.sin(h - p.h), Math.cos(h - p.h)) * Math.min(1, dt * 9) }
      if (p.stare) { p.stare = Math.max(0, p.stare - dt); p.amp *= 0.85; face(); continue }
      p.amp += ((p.idle && !p.to ? 0 : 1) - p.amp) * Math.min(1, dt * 6)
      if (!p.idle || p.to) { p.ph += dt * p.v * 4.7; if (p.to) { const dx = p.to[0] - p.x, dz = p.to[1] - p.z, l = Math.hypot(dx, dz); if (l < 0.3) p.to = null; else { p.x += (dx / l) * Math.min(l, p.v * 1.15 * dt); p.z += (dz / l) * Math.min(l, p.v * 1.15 * dt); p.h = Math.atan2(dx, dz) } } else {
        p.s += p.v * p.dir * dt; if (p.s < 2 || p.s > p.e.len - 2) { const n = p.dir > 0 ? p.e.b : p.e.a, ls = c.links[n].filter((i) => c.edges[i].len > 12 && !c.edges[i].y), ne = c.edges[ls[Math.floor(this.R() * ls.length)] ?? p.e.id]; p.e = ne; p.dir = ne.a === n ? 1 : -1; p.s = p.dir > 0 ? Math.min(ne.len / 2, c.nodeR[n] + 3) : Math.max(ne.len / 2, ne.len - c.nodeR[n] - 3); p.o = this.berth(ne); const best = (ne.gap ? [-1] : [1, -1]).map((side) => ({ side, q: this.place({ ...p, side }) })).sort((a, b) => Math.hypot(a.q[0] - p.x, a.q[1] - p.z) - Math.hypot(b.q[0] - p.x, b.q[1] - p.z))[ne.gap || this.R() < 0.75 ? 0 : 1]; p.side = best.side; p.to = [best.q[0], best.q[1]] } else [p.x, p.z, p.h] = this.place(p) } }
      if (d < 1.0 && (fast < HURTS || p.kid)) { const k = (1.0 - d) / (d || 1); p.x += (p.x - me.x) * k; p.z += (p.z - me.z) * k; if (!p.to && !p.idle) p.to = [p.x, p.z] }
    }
  }
  /** What a bell or a horn does to someone: those in the way run, those close by step back, and the rest turn round to look. */
  private hear(p: Ped, b: Bike, horn: number, fast: number) {
    if (p.flee || p.deaf) return; const rx = p.x - b.x, rz = p.z - b.z, d = Math.hypot(rx, rz); if (d > horn + 14) return
    const s = Math.sin(b.heading), c = Math.cos(b.heading), ahead = rx * s - rz * c, across = rx * c + rz * s
    if (ahead > -0.6 && ahead < horn + fast * 0.7 && Math.abs(across) < 2.3) return this.bolt(p, b, 3 - Math.abs(across) * 0.6, ahead < 6 ? 0.5 : 0.2)
    if (d < Math.min(8, horn * 0.5)) { const l = d || 1; this.away(p, p.x + (rx / l) * 1.3, p.z + (rz / l) * 1.3, 1.1); p.deaf = 2.2 } else if (d < horn) { p.stare = 0.7 + hash(p.seed * 41) * 0.7; p.deaf = 2.5 }
  }
  /** Runs clear of the bike's path, `far` metres to the side. */
  private bolt(p: Ped, b: Bike, far: number, shout: number) {
    const s = Math.sin(b.heading), c = Math.cos(b.heading), across = (p.x - b.x) * c + (p.z - b.z) * s, k = Math.sign(across) || (p.seed < 0.5 ? 1 : -1); let best: [number, number] | null = null
    for (const [side, on] of [[k, 0.5], [k, 1.6], [-k, 0.5], [-k, 1.6]]) { const go = side === k ? far : far + Math.abs(across) * 1.6, x = p.x + c * side * go + s * on, z = p.z + s * side * go - c * on; if (!this.c.blocked(x, z) && !this.c.blocked((x + p.x) / 2, (z + p.z) / 2)) { best = [x, z]; break } }
    if (!best) best = [p.x + s * 3, p.z - c * 3]; this.away(p, best[0], best[1], 2.4); p.hop = 0.26; p.deaf = 1.6; if (!p.sore && this.R() < shout) { p.sore = 7; this.cries.push({ kind: 'warn', x: p.x, z: p.z, seed: p.seed, dv: 0 }) }
  }
  private away(p: Ped, x: number, z: number, t: number) { p.tx2 = x; p.tz2 = z; p.flee = t; p.stare = 0 }
  private scatter(p: Ped, dt: number) {
    const dx = p.tx2 - p.x, dz = p.tz2 - p.z, l = Math.hypot(dx, dz), far = l > 0.12; p.flee = Math.max(0, p.flee - dt); p.amp = 1
    if (far) { const v = Math.min(l, (p.kid ? 3.8 : 3.4) * dt), h = Math.atan2(dx, dz); p.x += (dx / l) * v; p.z += (dz / l) * v; p.h += Math.atan2(Math.sin(h - p.h), Math.cos(h - p.h)) * Math.min(1, dt * 14); p.ph += dt * 8.2 } else p.flee = 0
    this.c.push(p, 0.3); if (!p.flee) { p.stare = 0.9; p.to = this.back(p) }
  }
  /** Someone in the way of a bike. Returns true if they were hit. */
  private meet(p: Ped, b: Bike, fast: number) {
    const rx = p.x - b.x, rz = p.z - b.z; if (Math.abs(rx) > 14 || Math.abs(rz) > 14) return false
    const s = Math.sin(b.heading), c = Math.cos(b.heading), ahead = rx * s - rz * c, across = rx * c + rz * s
    // Children always get out of the way in time. Others only if they hear an engine, and not everybody listens.
    if (p.kid && fast > 1.5 && ahead > -0.5 && ahead < 3 + fast * 0.75 && Math.abs(across) < 1.7) { const k = (Math.sign(across) || 1) * 5.5 / 60; p.x += c * k; p.z += s * k; if (!p.idle) p.to = this.back(p) }
    else if (!b.kind.quiet && fast > 2 && !p.flee && !p.deaf && ahead > 1 && ahead < 1.5 + fast * 0.8 && Math.abs(across) < 1 && hash(p.seed * 7.3) < 0.45) this.bolt(p, b, 2.2, 0.25)
    if (fast < HURTS || p.kid) return false
    for (const q of b.body()) {
      const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz); if (d > q.r + 0.26) continue
      const nx = dx / (d || 1), nz = dz / (d || 1), bx = b.vx, bz = b.vz, j = b.knock(q.a, nx, nz, PERSON, 0, 0, 0.1); if (j < 40) return false
      const v = j / PERSON; p.vx = -nx * v * 0.8 + bx * 0.25; p.vz = -nz * v * 0.8 + bz * 0.25; p.vy = 0.8 + v * 0.32; p.y = 0.01; p.fell = 1e-3; p.tilt = 0
      const l = Math.hypot(p.vx, p.vz) || 1; p.tx = p.vz / l; p.tz = -p.vx / l; this.cries.push({ kind: 'hit', x: p.x, z: p.z, seed: p.seed, dv: j / b.kind.mass }); return true
    }
    if (fast > 5 && !p.sore && ahead < 0.3 && ahead > -0.6 && Math.abs(across) < 1.25) { p.sore = 9; if (this.R() < 0.4) this.cries.push({ kind: 'warn', x: p.x, z: p.z, seed: p.seed, dv: 0 }) }
    return false
  }
  private back(p: Ped): [number, number] { const q = this.place(p); return [q[0], q[1]] }
  /** Thrown, sprawling, then back on their feet and furious. */
  private sprawl(p: Ped, dt: number) {
    const was = p.fell; p.fell += dt; p.vy -= 9.8 * dt; p.y += p.vy * dt; if (p.y <= 0) { p.y = 0; if (p.vy < -1.2) p.vy *= -0.22; else p.vy = 0; const l = Math.hypot(p.vx, p.vz), k = l ? Math.max(0, l - 6.5 * dt) / l : 0; p.vx *= k; p.vz *= k }
    p.x += p.vx * dt; p.z += p.vz * dt; this.c.push(p, 0.3)
    if (was < 1.05 && p.fell >= 1.05) this.cries.push({ kind: 'curse', x: p.x, z: p.z, seed: p.seed, dv: 0 })
    const up = (p.fell - GETUP + 0.9) / 0.9; p.tilt = up > 0 ? 1.5 * (1 - up * up * (3 - 2 * up)) : Math.min(1.5, p.tilt + dt * (2 + p.tilt * 7))
    if (p.fell > GETUP) { p.fell = 0; p.tilt = 0; p.cross = 2.6; p.sore = 5; this.cries.push({ kind: this.R() < 0.6 ? 'curse' : 'hurt', x: p.x, z: p.z, seed: p.seed, dv: 0 }) }
  }
}
/** Below this speed, in m/s, people just step round you. */
const HURTS = 2.6
