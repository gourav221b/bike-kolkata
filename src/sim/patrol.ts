// Traffic constables. They watch for red lights and wrong-way riding, give chase, and can be talked down.
import { type City, hash } from '../core/city'
import type { Bike } from '../core/bike'
import { signal } from './traffic'

export type Offence = 'red' | 'wrong' | 'hit'
export type Word = { k: 'whistle' | 'halt' | 'caught' | 'lost' | 'mercy' | 'nomercy'; x: number; z: number }
const SEES = 75
export class Patrol {
  posts: { x: number; z: number; ry: number }[] = []; state: 'watch' | 'chase' | 'caught' = 'watch'; words: Word[] = []
  chaser = { x: 0, y: 0, z: 0, h: 0, v: 0 }; offence: Offence = 'red'; fine = 0; pleas = 0; gap = 0
  private trail: number[] = []; private at = 0; private t = 0; private calm = 4; private wrong = 0; private last: { e: number; n: number; d: number } | null = null; private shout = 0; private q: number
  constructor(private c: City, signals: { x: number; z: number; ry: number; n: number }[], seed = Math.floor(Math.random() * 9999)) { this.q = seed + 1; this.station(signals) }
  /** Puts a constable at some of these junctions, always the same ones. */
  station(signals: { x: number; z: number; ry: number; n: number }[]) {
    const c = this.c, seen = new Set<number>(); this.posts = []
    for (const s of signals) { const id = c.signalOf[s.n]; if (id < 0 || seen.has(id)) continue; seen.add(id); if (hash(id * 3.3 + 1) < 0.55) this.posts.push({ x: s.x + Math.sin(s.ry + 1.57) * 1.1, z: s.z + Math.cos(s.ry + 1.57) * 1.1, ry: s.ry }) }
  }
  /** Seconds left before they are back on duty. */
  off = 0
  private R() { return hash(this.q++ * 1.91) }
  private seen(x: number, z: number) { return this.posts.some((p) => Math.hypot(p.x - x, p.z - z) < SEES) }
  /** Has the rider just done something wrong? */
  private wrongdoing(b: Bike, time: number, dt: number): Offence | null {
    const h = this.c.nearest(b.x, b.z, b.y), v = b.speed; if (!h || h.d > h.edge.w / 2 + 0.5 || v < 1.5) { this.last = null; this.wrong = Math.max(0, this.wrong - dt); return null }
    const e = h.edge, on = Math.sin(b.heading) * h.dx - Math.cos(b.heading) * h.dz, n = on > 0 ? e.b : e.a, d = on > 0 ? e.len - h.s : h.s, line = this.c.nodeR[n] + 3, was = this.last; this.last = { e: e.id, n, d }
    this.wrong = e.oneway && on < -0.7 && v > 2 ? this.wrong + dt : Math.max(0, this.wrong - dt * 2)
    if (this.wrong > 3) { this.wrong = 0; return 'wrong' }
    return was && was.e === e.id && was.n === n && was.d > line && d <= line && Math.abs(on) > 0.6 && signal(this.c, n, e, time) === 'stop' ? 'red' : null
  }
  step(dt: number, time: number, b: Bike) {
    this.words.length = 0; this.off = Math.max(0, this.off - dt); const T = this.trail; this.calm = Math.max(0, this.calm - dt); if (this.state === 'caught') return
    const did = this.wrongdoing(b, time, dt)
    if (this.state === 'watch') {
      if (T.length < 2 || Math.hypot(T[T.length - 2] - b.x, T[T.length - 1] - b.z) > 1) { T.push(b.x, b.z); if (T.length > 60) T.splice(0, T.length - 60) }
      const why = did ?? this.told; this.told = null
      if (why && T.length > 1 && !this.calm && !this.off && this.seen(b.x, b.z)) { this.offence = why; this.fine = why === 'hit' ? 300 : why === 'red' ? 200 : 150; this.pleas = 0; this.state = 'chase'; this.t = 0; this.at = 0; this.shout = 2.5; Object.assign(this.chaser, { x: T[0], y: b.y, z: T[1], h: Math.PI - b.heading, v: 3 }); this.words.push({ k: 'whistle', x: b.x, z: b.z }) }
      return
    }
    // The chaser follows exactly where the rider went, so it never cuts through a building.
    this.t += dt; if (Math.hypot(T[T.length - 2] - b.x, T[T.length - 1] - b.z) > 1) T.push(b.x, b.z)
    const o = this.chaser, left = T.length / 2 - 1 - this.at, top = b.kind.fast * (this.t < 18 ? 0.95 : 0.8); this.gap = left; o.v += (Math.min(top, 1 + left * 0.9) - o.v) * Math.min(1, dt * 1.3)
    let go = o.v * dt; while (go > 0 && this.at < T.length / 2 - 1) { const x = T[this.at * 2 + 2], z = T[this.at * 2 + 3], l = Math.hypot(x - o.x, z - o.z); if (l > 0.02) { const h = Math.atan2(x - o.x, z - o.z); o.h += Math.atan2(Math.sin(h - o.h), Math.cos(h - o.h)) * Math.min(1, dt * 7) } if (l <= go) { o.x = x; o.z = z; go -= l; this.at++ } else { o.x += ((x - o.x) / l) * go; o.z += ((z - o.z) / l) * go; go = 0 } if (this.gap < 3 && Math.abs(b.speed) > 1) break }
    o.y += (this.c.height(o.x, o.z, o.y) - o.y) * Math.min(1, dt * 14)
    if ((this.shout -= dt) < 0 && left < 30) { this.shout = 5 + this.R() * 4; this.words.push({ k: 'halt', x: o.x, z: o.z }) }
    if (left < 6 && (Math.abs(b.speed) < 2.5 || b.down)) { if (this.t > 12) this.fine += 100; this.state = 'caught'; this.words.push({ k: 'caught', x: o.x, z: o.z }) }
    else if (left > 70 || this.t > 45) { this.words.push({ k: 'lost', x: o.x, z: o.z }); this.clear() }
  }
  private told: Offence | null = null
  /** Someone was knocked down. If a constable saw it, he comes after you. */
  report() { this.told = 'hit' }
  /** Say sorry. It may help, once or twice. */
  plead(): 'mercy' | 'nomercy' | 'free' { this.pleas++; const r = this.R(); if (r < 0.12) { this.fine = 0; return 'free' } if (r < 0.62 / this.pleas ** 0.6) { this.fine = Math.max(50, Math.round((this.fine * 0.6) / 10) * 10); return 'mercy' } this.fine += 50; return 'nomercy' }
  clear() { this.state = 'watch'; this.trail = []; this.at = 0; this.calm = 12; this.wrong = 0; this.last = null }
}
