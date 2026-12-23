// The daily race: one course a day, the same for everybody.
import { type City, hash } from '../core/city'
import { Router } from '../core/router'
import type { Bike, KindId } from '../core/bike'

export interface Course { day: string; points: { x: number; z: number; name: string }[]; len: number; heading: number }
/** Today in Kolkata, as 2026-12-31. */
export const today = (now = Date.now()) => new Date(now + 5.5 * 3600e3).toISOString().slice(0, 10)
export const LEGS = 5, SHORTEST = 1900, LONGEST = 3300, GATE = 6.5

export function course(c: City, day: string): Course {
  let q = Math.floor(hash([...day].reduce((s, k) => (s * 31 + k.charCodeAt(0)) % 99991, 7)) * 1e6); const R = () => hash(q++ * 2.37), r = new Router(c)
  const good = c.edges.filter((e) => !e.y && Math.abs(e.pts[0]) < 2050 && e.w >= 7.5 && e.len > 60 && e.name && !c.underDeck(...(Object.values(c.at(e, e.len / 2)).slice(0, 2) as [number, number]), 4))
  for (let tries = 0; ; tries++) {
    const first = good[Math.floor(R() * good.length)], points: Course['points'] = [], used = new Set([first.id]); let e = first, len = 0
    const add = () => { const p = c.at(e, e.len / 2); points.push({ x: p.x, z: p.z, name: e.name }); r.aim(p.x, p.z, 1200) }; add()
    for (let leg = 0; leg < LEGS; leg++) { const near = good.filter((o) => !used.has(o.id) && r.to(o) > 380 && r.to(o) < 640 && points.every((p) => { const m = c.at(o, o.len / 2); return Math.hypot(m.x - p.x, m.z - p.z) > 230 })); if (!near.length) break; e = near[Math.floor(R() * near.length)]; used.add(e.id); const m = c.at(e, e.len / 2); len += r.route(m.x, m.z).len; add() }
    if (points.length !== LEGS + 1 || len < SHORTEST || len > LONGEST) { if (tries > 200) throw new Error('no course'); continue }
    r.aim(points[1].x, points[1].z); const way = r.route(points[0].x, points[0].z).pts; let i = 2; while (i + 3 < way.length && Math.hypot(way[i] - way[0], way[i + 1] - way[1]) < 9) i += 2
    return { day, points, len, heading: Math.atan2(way[i] - way[0], -(way[i + 1] - way[1])) }
  }
}
export class Race {
  state: 'off' | 'ready' | 'go' = 'off'; course: Course | null = null; next = 1; time = 0; wait = 0; kind: KindId = 'cycle'
  begin(c: Course, b: Bike) { this.course = c; this.state = 'ready'; this.next = 1; this.time = 0; this.wait = 3.99; this.kind = b.kind.id; b.place(c.points[0].x, c.points[0].z, c.heading) }
  /** What just happened, if anything. */
  step(dt: number, b: Bike): 'tick' | 'go' | 'gate' | 'done' | null {
    if (this.state === 'off') return null
    if (this.state === 'ready') { const was = Math.floor(this.wait); this.wait -= dt; if (this.wait < 1) { this.state = 'go'; return 'go' } return Math.floor(this.wait) < was ? 'tick' : null }
    this.time += dt; const p = this.course!.points[this.next]; if (Math.hypot(b.x - p.x, b.z - p.z) > GATE) return null
    if (++this.next < this.course!.points.length) return 'gate'; this.state = 'off'; return 'done'
  }
  stop() { this.state = 'off' }
}
export const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}.${Math.floor((ms % 1000) / 100)}`
