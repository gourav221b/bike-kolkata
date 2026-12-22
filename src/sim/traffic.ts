import { type City, type Edge, hash } from '../core/city'
import { VLEN, type VType } from '../render/vehicles'

interface Car { t: VType; e: Edge; dir: number; s: number; off: number; lane: number; v: number; top: number; x: number; z: number; h: number; seed: number; turn: null | { p: number[]; u: number; len: number; next: Edge; dir: number; lane: number }; wait: number; horn: number }
export interface Honk { x: number; z: number; big: boolean }

/** Which way a signal lets through: two groups of approaches take turns. */
export function signal(c: City, node: number, edge: Edge, time: number): 'go' | 'slow' | 'stop' | 'none' {
  const id = c.signalOf[node]; if (id < 0 || edge.len < 34) return 'none'
  const g = Math.abs(Math.sin(c.bearing(edge, node) - c.signals[id].ref)) > 0.7 ? 1 : 0, t = (time + id * 7.3) % 30, on = g ? t >= 15 : t < 15, left = g ? 30 - t : 15 - t
  return on ? (left < 2.5 ? 'slow' : 'go') : 'stop'
}

export class Traffic {
  cars: Car[] = []; trams: { line: Float32Array; cum: number[]; s: number; dir: number; v: number; hold: number; x: number; z: number; h: number }[] = []; honks: Honk[] = []
  private q = 1; private R = () => hash(this.q++ * 5.13)
  constructor(private c: City, private max: number) {
    for (const line of c.tram) { const cum = [0]; for (let i = 2; i < line.length; i += 2) cum.push(cum[cum.length - 1] + Math.hypot(line[i] - line[i - 2], line[i + 1] - line[i - 1])); if (cum[cum.length - 1] > 500 && this.trams.length < 6) this.trams.push({ line, cum, s: cum[cum.length - 1] * 0.35, dir: 1, v: 0, hold: 0, x: 0, z: 0, h: 0 }) }
  }
  private lanes(e: Edge) { if (e.oneway) { const U = Math.max(2.4, e.w - (e.w > 8 ? 2.4 : 0.4)); return { U, n: Math.max(1, Math.floor(U / 2.9)) } } const U = e.w > 8 ? e.w / 2 - 2.1 : e.w / 2 - 0.3, n = Math.max(1, Math.floor(U / 3)); return { U, n } }
  private offset(e: Edge, lane: number) { const { U, n } = this.lanes(e); return e.oneway ? U / 2 - ((n - 1 - Math.min(lane, n - 1)) + 0.5) * U / n - (e.w > 8 ? 1 : 0) : ((Math.min(lane, n - 1) + 0.5) * U) / n }
  /** Point on an edge, driving on the left. */
  private spot(e: Edge, dir: number, s: number, off: number) { const p = this.c.at(e, dir > 0 ? s : e.len - s), dx = p.dx * dir, dz = p.dz * dir; return { x: p.x + dz * off, z: p.z - dx * off, dx, dz } }
  private near: Edge[] = []; private scan = 0
  private spawn(px: number, pz: number, near: number) {
    for (let k = 0; k < 14; k++) {
      const e = this.near[Math.floor(this.R() * this.near.length)]; if (!e || e.len < 30 || this.R() > e.w / 18) continue; const s = 8 + this.R() * (e.len - 16), dir = e.oneway ? 1 : this.R() < 0.5 ? 1 : -1, lane = Math.floor(this.R() * this.lanes(e).n), p = this.spot(e, dir, s, this.offset(e, lane)), d = Math.hypot(p.x - px, p.z - pz)
      if (d < near || d > 330 || this.cars.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < 12)) continue
      const r = this.R(), t: VType = e.w > 10 && r < 0.13 ? 'bus' : r < 0.5 ? 'taxi' : r < 0.7 ? 'car' : r < 0.85 ? 'auto' : e.w < 12 && r < 0.88 ? 'rickshaw' : r < 0.92 ? 'scooter' : 'motorbike'
      this.cars.push({ t, e, dir, s, lane, off: this.offset(e, lane), v: 4, top: (t === 'rickshaw' ? 1.9 : t === 'bus' ? 7.5 : t === 'auto' ? 7 : t === 'motorbike' ? 9.5 : 8.5) * (0.85 + this.R() * 0.35) * (e.w < 9 ? 0.75 : 1), x: p.x, z: p.z, h: Math.atan2(p.dx, p.dz), seed: this.R(), turn: null, wait: 0, horn: 0 }); return
    }
  }
  step(dt: number, time: number, me: { x: number; z: number; vx: number; vz: number }) {
    const c = this.c; this.honks.length = 0; if ((this.scan -= dt) < 0) { this.scan = 2; this.near = c.around(me.x, me.z, 300) } this.cars = this.cars.filter((o) => Math.hypot(o.x - me.x, o.z - me.z) < 360); for (let k = 0; k < 4 && this.cars.length < this.max; k++) this.spawn(me.x, me.z, time < 2 ? 25 : 120)
    for (const o of this.cars) {
      const L = VLEN[o.t] / 2, fx = Math.sin(o.h), fz = Math.cos(o.h); let want = o.top, node = o.dir > 0 ? o.e.b : o.e.a; const stopAt = Math.max(o.e.len * 0.5, o.e.len - Math.max(c.nodeR[node] + 3, 4))
      if (!o.turn) { const sg = signal(c, node, o.e, time), gap = stopAt - o.s - L; if (sg === 'stop' || (sg === 'slow' && gap > 7)) { if (gap > -1.5 && gap < 26) want = Math.min(want, Math.max(0, gap - 0.4) * 0.65) } else if (gap < 12 && c.links[node].length > 2 && o.e.w < 9) want = Math.min(want, 5.2) } else want = Math.min(want, 4.8)
      let blockedByMe = false
      const look = (x: number, z: number, half: number, vx: number, vz: number, mine: boolean) => { const rx = x - o.x, rz = z - o.z, f = rx * fx + rz * fz, l = Math.abs(rx * fz - rz * fx); if (f < 0 || f > 22) return; if (l > (mine ? 1.45 : 1.65)) return; const along = vx * fx + vz * fz; if (!mine && along < -0.5) return; const gap = f - L - half - 1.3; if (gap < 14) { const w = Math.max(0, along + gap * 0.75); if (w < want) { want = w; blockedByMe = mine } } }
      for (const p of this.cars) if (p !== o) look(p.x, p.z, VLEN[p.t] / 2, Math.sin(p.h) * p.v, Math.cos(p.h) * p.v, false); look(me.x, me.z, 0.9, me.vx, me.vz, true)
      if (o.v < 0.3 && want < 0.3) o.wait += dt; else o.wait = Math.max(0, o.wait - dt * 2); if (o.wait > 15 && !blockedByMe && o.turn) want = 2.5
      o.horn -= dt; if (o.horn < 0 && o.t !== 'rickshaw' && ((blockedByMe && want < o.top * 0.5) || o.wait > 4) && this.R() < dt * 0.9) { this.honks.push({ x: o.x, z: o.z, big: o.t === 'bus' }); o.horn = 2.5 }
      o.v += Math.max(-7 * dt, Math.min(2.2 * dt, want - o.v)); o.v = Math.max(0, o.v)
      if (o.turn) {
        const T = o.turn; T.u += (o.v * dt) / T.len; const u = Math.min(1, T.u), a = (1 - u) ** 3, b = 3 * u * (1 - u) ** 2, d = 3 * u * u * (1 - u), g = u ** 3, q = T.p; const nx = q[0] * a + q[2] * b + q[4] * d + q[6] * g, nz = q[1] * a + q[3] * b + q[5] * d + q[7] * g; if (Math.hypot(nx - o.x, nz - o.z) > 0.005) o.h = Math.atan2(nx - o.x, nz - o.z); o.x = nx; o.z = nz
        if (T.u >= 1) { o.e = T.next; o.dir = T.dir; o.lane = T.lane; o.off = this.offset(o.e, o.lane); const n2 = o.dir > 0 ? o.e.a : o.e.b; o.s = Math.min(o.e.len * 0.5, c.nodeR[n2] + 4); o.turn = null }
      } else {
        o.s += o.v * dt; if (o.s >= stopAt) {
          const opts = c.links[node].map((i) => c.edges[i]).filter((e) => e !== o.e && !(e.oneway && e.a !== node) && e.len > 2 && (o.t !== 'bus' || e.w > 7.5)); if (!opts.length) { o.x = 1e6; continue }
          const like = (e: Edge) => { const q = c.at(e, e.a === node ? Math.min(6, e.len / 2) : Math.max(e.len - 6, e.len / 2)), k = e.a === node ? 1 : -1, dot = (q.dx * fx + q.dz * fz) * k; return e.w * e.w * Math.max(0.01, 1.05 + dot) ** 2 }; let r = this.R() * opts.reduce((s, e) => s + like(e), 0), next = opts[0]; for (const e of opts) { r -= like(e); if (r <= 0) { next = e; break } } const dir = next.a === node ? 1 : -1, lane = Math.min(o.lane, this.lanes(next).n - 1), s0 = Math.min(next.len * 0.5, c.nodeR[node] + 4), q = this.spot(next, dir, s0, this.offset(next, lane)), l = Math.hypot(q.x - o.x, q.z - o.z), k = l * 0.4
          o.turn = { p: [o.x, o.z, o.x + fx * k, o.z + fz * k, q.x - q.dx * k, q.z - q.dz * k, q.x, q.z], u: 0, len: Math.max(2, l * 1.08), next, dir, lane }
        } else { const p = this.spot(o.e, o.dir, o.s, o.off); o.x = p.x; o.z = p.z; const h = Math.atan2(p.dx, p.dz), d = Math.atan2(Math.sin(h - o.h), Math.cos(h - o.h)); o.h += d * Math.min(1, dt * 6) }
      }
    }
    for (const t of this.trams) { const end = t.cum[t.cum.length - 1]; let want = 4.6; if ((t.dir > 0 ? end - t.s : t.s) < 16) want = 0; const dx = me.x - t.x, dz = me.z - t.z, f = (dx * Math.sin(t.h) + dz * Math.cos(t.h)), l = Math.abs(dx * Math.cos(t.h) - dz * Math.sin(t.h)); if (f > 0 && f < 19 && l < 2.2) want = 0; t.v += Math.max(-2.4 * dt, Math.min(0.7 * dt, want - t.v)); t.s += t.v * t.dir * dt; if (t.v < 0.05 && (t.dir > 0 ? end - t.s : t.s) < 18) { t.hold += dt; if (t.hold > 7) { t.dir *= -1; t.hold = 0; t.s += t.dir * 6 } }
      let i = 1; while (i < t.cum.length - 1 && t.cum[i] < t.s) i++; const a = i * 2, u = (t.s - t.cum[i - 1]) / (t.cum[i] - t.cum[i - 1] || 1), L = t.line; t.x = L[a - 2] + (L[a] - L[a - 2]) * u; t.z = L[a - 1] + (L[a + 1] - L[a - 1]) * u; const h = Math.atan2((L[a] - L[a - 2]) * t.dir, (L[a + 1] - L[a - 1]) * t.dir), d = Math.atan2(Math.sin(h - t.h), Math.cos(h - t.h)); t.h += d * Math.min(1, dt * (Math.abs(d) > 2 ? 99 : 1.4)) }
  }
  /** Bumps the rider off any vehicle. Returns the closing speed. */
  hit(p: { x: number; z: number }) {
    let hard = 0; const test = (x: number, z: number, h: number, L: number, W: number, v: number) => { const rx = p.x - x, rz = p.z - z, s = Math.sin(h), k = Math.cos(h), f = rx * s + rz * k, l = rx * k - rz * s; if (Math.abs(f) > L || Math.abs(l) > W) return; if (L - Math.abs(f) < W - Math.abs(l)) { const m = Math.sign(f) * (L - Math.abs(f)); p.x += s * m; p.z += k * m } else { const m = Math.sign(l) * (W - Math.abs(l)); p.x += k * m; p.z -= s * m } hard = Math.max(hard, 1 + v) }
    for (const o of this.cars) if (Math.abs(o.x - p.x) < 8 && Math.abs(o.z - p.z) < 8) test(o.x, o.z, o.h, VLEN[o.t] / 2 + 0.45, (o.t === 'bus' ? 1.3 : o.t === 'scooter' || o.t === 'motorbike' ? 0.4 : 0.82) + 0.35, o.v); for (const t of this.trams) test(t.x, t.z, t.h, 9.3, 1.5, t.v); return hard
  }
}

interface Ped { e: Edge; side: number; s: number; dir: number; o: number; v: number; ph: number; x: number; z: number; h: number; seed: number; idle: boolean; amp: number; to: null | [number, number]; dodge: number }
export class Walkers {
  list: Ped[] = []; private near: Edge[] = []; private scan = 0; private q = 9; private R = () => hash(this.q++ * 3.77)
  constructor(private c: City, private max: number) {}
  private place(p: Ped) { const a = this.c.at(p.e, p.s), off = p.e.w / 2 + p.o; return [a.x - a.dz * off * p.side, a.z + a.dx * off * p.side, Math.atan2(a.dx * p.dir, a.dz * p.dir)] as const }
  step(dt: number, time: number, me: { x: number; z: number }, belled: boolean) {
    const c = this.c; this.list = this.list.filter((p) => Math.hypot(p.x - me.x, p.z - me.z) < 125); if ((this.scan -= dt) < 0) { this.scan = 2; this.near = c.around(me.x, me.z, 105) }
    for (let k = 0; k < 10 && this.list.length < this.max; k++) { const e = this.near[Math.floor(this.R() * this.near.length)]; if (!e) break; const s = 4 + this.R() * (e.len - 8), at = c.at(e, s), d = Math.hypot(at.x - me.x, at.z - me.z); if (d > 118 || (time > 2 && d < 55) || e.walk < 0.9 || (e.walk < 3 && this.R() < 0.35)) continue; const p: Ped = { e, s, side: this.R() < 0.5 ? 1 : -1, dir: this.R() < 0.5 ? 1 : -1, o: 0.4 + this.R() * (e.walk - 0.7), v: 0.9 + this.R() * 0.6, ph: this.R() * 6, x: 0, z: 0, h: 0, seed: this.R(), idle: this.R() < 0.24, amp: 1, to: null, dodge: 0 };[p.x, p.z, p.h] = this.place(p); if (p.idle) p.h += this.R() * 5; this.list.push(p) }
    for (const p of this.list) {
      p.amp += ((p.idle ? 0 : 1) - p.amp) * Math.min(1, dt * 6); const d = Math.hypot(p.x - me.x, p.z - me.z); if (d < (belled ? 9 : 2.6)) p.dodge = Math.min(1.1, p.dodge + dt * 2.6); else p.dodge = Math.max(0, p.dodge - dt * 0.8)
      if (!p.idle) { p.ph += dt * p.v * 4.7; if (p.to) { const dx = p.to[0] - p.x, dz = p.to[1] - p.z, l = Math.hypot(dx, dz); if (l < 0.3) p.to = null; else { p.x += (dx / l) * Math.min(l, p.v * 1.15 * dt); p.z += (dz / l) * Math.min(l, p.v * 1.15 * dt); p.h = Math.atan2(dx, dz) } } else {
        p.s += p.v * p.dir * dt; if (p.s < 2 || p.s > p.e.len - 2) { const n = p.dir > 0 ? p.e.b : p.e.a, ls = c.links[n].filter((i) => c.edges[i].len > 12 && c.edges[i].walk > 0.9), ne = c.edges[ls[Math.floor(this.R() * ls.length)] ?? p.e.id]; p.e = ne; p.dir = ne.a === n ? 1 : -1; p.s = p.dir > 0 ? Math.min(ne.len / 2, c.nodeR[n] + 3) : Math.max(ne.len / 2, ne.len - c.nodeR[n] - 3); p.o = 0.4 + this.R() * (ne.walk - 0.7); const best = [1, -1].map((side) => ({ side, q: this.place({ ...p, side }) })).sort((a, b) => Math.hypot(a.q[0] - p.x, a.q[1] - p.z) - Math.hypot(b.q[0] - p.x, b.q[1] - p.z))[this.R() < 0.75 ? 0 : 1]; p.side = best.side; p.to = [best.q[0], best.q[1]] } else [p.x, p.z, p.h] = this.place(p) } }
      if (d < 1.0) { const k = (1.0 - d) / (d || 1); p.x += (p.x - me.x) * k; p.z += (p.z - me.z) * k; if (!p.to && !p.idle) p.to = [p.x, p.z] }
    }
  }
}
