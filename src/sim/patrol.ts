// Traffic constables. They watch for red lights and wrong-way riding, give chase, and can be talked down.
import { type City, hash } from '../core/city'
import type { Bike } from '../core/bike'
import { Router } from '../core/router'
import { signal } from './traffic'

export type Offence = 'red' | 'wrong' | 'hit'
export type Word = { k: 'whistle' | 'start' | 'halt' | 'caught' | 'lost' | 'mercy' | 'nomercy'; x: number; z: number }
/** A constable at a junction, with his motorbike standing beside him. */
export interface Post { x: number; z: number; ry: number; bx: number; bz: number; bh: number; bike: boolean }
/** He sees this far, whistles for this long before he is on his motorbike, and grabs you from this close. */
const SEES = 75, WHISTLES = 1.5, REACH = 7
/** He gives up once you are this far ahead, or after this many seconds. */
export const AWAY = 80, TIRES = 50
export class Patrol {
  posts: Post[] = []; state: 'watch' | 'chase' | 'caught' = 'watch'; words: Word[] = []
  chaser = { x: 0, y: 0, z: 0, h: 0, v: 0, lean: 0 }; offence: Offence = 'red'; fine = 0; pleas = 0
  /** Metres of road between you, how fast that is changing (m/s, negative when he gains), and how nearly he has you, 0 to 1. */
  gap = 0; rate = 0; grab = 0
  /** Whose post he came from, whether he is riding yet, and seconds he stays in sight after it is over. */
  from: Post | null = null; riding = false; stays = 0
  private trail: number[] = []; private at = 0; private t = 0; private calm = 4; private wrong = 0; private last: { e: number; n: number; d: number } | null = null; private shout = 0; private q: number; private said = false; private way: Router
  constructor(private c: City, signals: { x: number; z: number; ry: number; n: number }[], seed = Math.floor(Math.random() * 9999)) { this.q = seed + 1; this.way = new Router(c); this.station(signals) }
  /** Puts a constable at some of these junctions, always the same ones. */
  station(signals: { x: number; z: number; ry: number; n: number }[]) {
    const c = this.c, seen = new Set<number>(); this.posts = []
    for (const s of signals) { const id = c.signalOf[s.n]; if (id < 0 || seen.has(id)) continue; seen.add(id); if (hash(id * 3.3 + 1) >= 0.55) continue; const r = Math.sin(s.ry), f = Math.cos(s.ry), x = s.x + f * 1.1, z = s.z - r * 1.1, clear = (X: number, Z: number) => { const h = c.nearest(X, Z); return !c.blocked(X, Z) && (!h || h.d > h.edge.w / 2 + 0.5) }
      const spot = [[1.2, -2.4], [1.2, 2.4], [2.9, 0], [2.6, -2], [2.6, 2], [-2.6, 0]].map(([a, b]) => [s.x + f * a + r * b, s.z - r * a + f * b]).find(([X, Z]) => clear(X, Z) && clear(X + r * 0.8, Z + f * 0.8) && clear(X - r * 0.8, Z - f * 0.8)); this.posts.push({ x, z, ry: s.ry, bx: spot?.[0] ?? x, bz: spot?.[1] ?? z, bh: s.ry, bike: !!spot }) }
    if (this.from) this.from = this.posts.find((p) => Math.hypot(p.x - this.from!.x, p.z - this.from!.z) < 1) ?? this.from
  }
  /** Seconds left before they are back on duty. */
  off = 0
  /** He has got down and is talking to you. */
  get talking() { return this.state === 'caught' && this.said }
  /** Seconds before he tires of the chase. */
  get left() { return Math.max(0, TIRES - this.t) }
  private R() { return hash(this.q++ * 1.91) }
  private seen(x: number, z: number) { return this.posts.reduce<Post | null>((a, p) => { const d = Math.hypot(p.x - x, p.z - z); return d < SEES && (!a || d < Math.hypot(a.x - x, a.z - z)) ? p : a }, null) }
  /** Has the rider just done something wrong? */
  private wrongdoing(b: Bike, time: number, dt: number): Offence | null {
    const h = this.c.nearest(b.x, b.z, b.y), v = b.speed; if (!h || h.d > h.edge.w / 2 + 0.5 || v < 1.5) { this.last = null; this.wrong = Math.max(0, this.wrong - dt); return null }
    const e = h.edge, on = Math.sin(b.heading) * h.dx - Math.cos(b.heading) * h.dz, n = on > 0 ? e.b : e.a, d = on > 0 ? e.len - h.s : h.s, line = this.c.nodeR[n] + 3, was = this.last; this.last = { e: e.id, n, d }
    this.wrong = e.oneway && on < -0.7 && v > 2 ? this.wrong + dt : Math.max(0, this.wrong - dt * 2)
    if (this.wrong > 3) { this.wrong = 0; return 'wrong' }
    return was && was.e === e.id && was.n === n && was.d > line && d <= line && Math.abs(on) > 0.6 && signal(this.c, n, e, time) === 'stop' ? 'red' : null
  }
  /** The road from his post to the rider, as points a metre apart. Where the streets wind too much, he picks up the rider's own track. */
  private start(p: Post, b: Bike) {
    this.way.aim(b.x, b.z, 500); const r = this.way.route(p.x, p.z), straight = Math.hypot(p.x - b.x, p.z - b.z), T: number[] = [p.bx, p.bz]
    if (b.y > 1 || !(r.len < straight * 1.7 + 25) || r.pts.length < 4) return void (this.trail = this.trail.slice(-60))
    for (let i = 2; i < r.pts.length; i += 2) { const n = T.length, x = T[n - 2], z = T[n - 1], l = Math.hypot(r.pts[i] - x, r.pts[i + 1] - z), k = Math.ceil(l); for (let j = 1; j <= k; j++) T.push(x + ((r.pts[i] - x) * j) / k, z + ((r.pts[i + 1] - z) * j) / k) }
    T.push(b.x, b.z); this.trail = T
  }
  step(dt: number, time: number, b: Bike) {
    this.words.length = 0; this.off = Math.max(0, this.off - dt); const T = this.trail, o = this.chaser; this.calm = Math.max(0, this.calm - dt)
    if (this.state === 'watch') {
      const did = this.wrongdoing(b, time, dt); if (this.stays) this.stays = Math.hypot(o.x - b.x, o.z - b.z) > 45 ? 0 : Math.max(0, this.stays - dt)
      if (T.length < 2 || Math.hypot(T[T.length - 2] - b.x, T[T.length - 1] - b.z) > 1) { T.push(b.x, b.z); if (T.length > 60) T.splice(0, T.length - 60) }
      const why = did ?? this.told; this.told = null; const p = why && T.length > 1 && !this.calm && !this.off ? this.seen(b.x, b.z) : null
      if (why && p) { this.offence = why; this.fine = why === 'hit' ? 300 : why === 'red' ? 200 : 150; this.pleas = this.t = this.at = this.grab = this.rate = this.stays = 0; this.state = 'chase'; this.shout = 3; this.riding = this.said = false; this.from = p; this.start(p, b); this.gap = this.trail.length / 2 - 1; Object.assign(o, { x: this.trail[0], y: this.c.height(this.trail[0], this.trail[1], b.y), z: this.trail[1], h: p.bike ? p.bh : Math.PI - b.heading, v: 0, lean: 0 }); this.words.push({ k: 'whistle', x: p.x, z: p.z }) }
      return
    }
    // The chaser keeps to the road, and then to the rider's own track, so he never cuts through a building.
    this.t += dt; if (Math.hypot(T[T.length - 2] - b.x, T[T.length - 1] - b.z) > 1) T.push(b.x, b.z)
    const v = Math.abs(b.speed), was = this.gap, K = b.kind, left = T.length / 2 - 1 - this.at; this.gap = left; this.rate += ((left - was) / dt - this.rate) * Math.min(1, dt * 1.6)
    if (this.t < WHISTLES && this.state === 'chase') return
    if (!this.riding) { this.riding = true; this.words.push({ k: 'start', x: o.x, z: o.z }) }
    // Quicker than you while he is keen, slower once he tires. Nothing the police own keeps up with the electric one.
    const top = Math.min(20.5, K.fast * (this.t < 24 ? 1.07 : this.t < 38 ? 0.95 : 0.82)), want = Math.max(0, Math.min(top, v + (left - 3) * 0.7)); o.v += Math.max(-9 * dt, Math.min(5.5 * dt, want - o.v))
    const face = o.h; let go = o.v * dt; while (go > 0 && this.at < T.length / 2 - 3) { const x = T[this.at * 2 + 2], z = T[this.at * 2 + 3], l = Math.hypot(x - o.x, z - o.z); if (l > 0.02) { const h = Math.atan2(x - o.x, z - o.z); o.h += Math.atan2(Math.sin(h - o.h), Math.cos(h - o.h)) * Math.min(1, dt * 7) } if (l <= go) { o.x = x; o.z = z; go -= l; this.at++ } else { o.x += ((x - o.x) / l) * go; o.z += ((z - o.z) / l) * go; go = 0 } }
    o.lean += (-Math.atan((o.v * Math.atan2(Math.sin(o.h - face), Math.cos(o.h - face))) / dt / 9.8) * 0.8 - o.lean) * Math.min(1, dt * 6); o.y += (this.c.height(o.x, o.z, o.y) - o.y) * Math.min(1, dt * 14)
    if (this.state === 'caught') { if (!this.said && v < 0.6 && (o.v < 0.6 || left < 5)) { this.said = true; o.v = 0; this.words.push({ k: 'caught', x: o.x, z: o.z }) } return }
    if ((this.shout -= dt) < 0 && left < 30) { this.shout = 5 + this.R() * 4; this.words.push({ k: 'halt', x: o.x, z: o.z }) }
    // Alongside for long enough, or stopped with him behind you, and that is that.
    this.grab = Math.max(0, Math.min(1, this.grab + (left < REACH ? dt / (v < 6 ? 1.4 : 3.2) : -dt / 2)))
    if (this.grab >= 1 || (left < REACH && (v < 2.5 || b.down))) { if (this.t > 14) this.fine += 100; this.state = 'caught'; this.grab = 1 }
    else if (left > AWAY * K.trail || this.t > TIRES) { this.words.push({ k: 'lost', x: o.x, z: o.z }); this.clear() }
  }
  private told: Offence | null = null
  /** Someone was knocked down. If a constable saw it, he comes after you. */
  report() { this.told = 'hit' }
  /** Say sorry. It may help, once or twice. */
  plead(): 'mercy' | 'nomercy' | 'free' { this.pleas++; const r = this.R(); if (r < 0.12) { this.fine = 0; return 'free' } if (r < 0.62 / this.pleas ** 0.6) { this.fine = Math.max(50, Math.round((this.fine * 0.6) / 10) * 10); return 'mercy' } this.fine += 50; return 'nomercy' }
  clear() { if (this.state !== 'watch' && this.riding) this.stays = 25; this.state = 'watch'; this.trail = []; this.at = this.grab = 0; this.calm = 12; this.wrong = 0; this.last = null; this.riding = false; this.chaser.v = this.chaser.lean = 0; this.from = null }
}
