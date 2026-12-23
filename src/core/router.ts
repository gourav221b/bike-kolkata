import type { City, Edge } from './city'

/** Finds the way to one spot from anywhere on the streets. */
export class Router {
  /** Metres to the target from each junction, and the street to take next. */
  far = new Float64Array(0); private next = new Int32Array(0); target = { x: 0, z: 0 }
  constructor(private c: City) {}
  aim(x: number, z: number) {
    const c = this.c, n = c.nodes.length, far = (this.far = new Float64Array(n).fill(Infinity)), next = (this.next = new Int32Array(n).fill(-1)), h = c.nearest(x, z)!; this.target = { x, z }
    const open = new Set<number>(); far[h.edge.a] = h.s; far[h.edge.b] = h.edge.len - h.s; open.add(h.edge.a).add(h.edge.b)
    while (open.size) { let u = -1; for (const i of open) if (u < 0 || far[i] < far[u]) u = i; open.delete(u); for (const i of c.links[u]) { const e = c.edges[i], v = e.a === u ? e.b : e.a, d = far[u] + e.len; if (d < far[v]) { far[v] = d; next[v] = i; open.add(v) } } }
  }
  to(e: Edge) { return Math.min(this.far[e.a], this.far[e.b]) + e.len / 2 }
  /** The way from here: points to follow, and its length in metres. */
  route(x: number, z: number): { pts: number[]; len: number } {
    const c = this.c, t = this.target, h = c.nearest(x, z); if (!h || !this.far.length) return { pts: [x, z, t.x, t.z], len: Math.hypot(t.x - x, t.z - z) }
    const g = c.nearest(t.x, t.z)!, pts = [x, z], line = (e: Edge, from: number, to: number) => { const n = Math.max(1, Math.ceil(Math.abs(to - from) / 12)); for (let i = 0; i <= n; i++) { const p = c.at(e, from + ((to - from) * i) / n); pts.push(p.x, p.z) } }
    if (g.edge === h.edge) { line(h.edge, h.s, g.s); return { pts, len: Math.abs(g.s - h.s) } }
    const da = h.s + this.far[h.edge.a], db = h.edge.len - h.s + this.far[h.edge.b]; let u = da < db ? h.edge.a : h.edge.b; line(h.edge, h.s, da < db ? 0 : h.edge.len)
    for (let k = 0; this.next[u] >= 0 && k < 900; k++) { const e = c.edges[this.next[u]]; line(e, e.a === u ? 0 : e.len, e.a === u ? e.len : 0); u = e.a === u ? e.b : e.a }
    line(g.edge, u === g.edge.a ? 0 : g.edge.len, g.s); return { pts, len: Math.min(da, db) }
  }
}
export type Turn = 'left' | 'right' | 'back' | null
/** The next turn within reach along a route, for someone facing `heading`. */
export function turnAhead(pts: number[], heading: number, reach = 46): Turn {
  const swing = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); let last = heading, far = 0, sum = 0
  for (let i = 4; i + 1 < pts.length && far < reach; i += 2) {
    const dx = pts[i] - pts[i - 2], dz = pts[i + 1] - pts[i - 1], l = Math.hypot(dx, dz); if (l < 1.5) continue; const a = Math.atan2(dx, -dz), d = swing(last, a)
    if (far < 4 && Math.abs(d) > 2.3) return 'back'; sum += d; if (far > 3 && Math.abs(sum) > 0.8) return sum < 0 ? 'left' : 'right'; last = a; far += l
  }
  return null
}
