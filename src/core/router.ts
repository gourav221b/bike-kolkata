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
export interface Step { turn: Exclude<Turn, null>; far: number; x: number; z: number }
/** The next real bend on a route, however far off: how far it is, which way, and a point just past it. */
export function nextStep(pts: number[], heading: number): Step | null {
  const P: number[] = [pts[0], pts[1]], swing = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a)); let left = 4
  for (let i = 2; i + 1 < pts.length; i += 2) { let x = pts[i - 2], z = pts[i - 1], l = Math.hypot(pts[i] - x, pts[i + 1] - z); while (l >= left) { x += ((pts[i] - x) / l) * left; z += ((pts[i + 1] - z) / l) * left; P.push(x, z); l -= left; left = 4 } left -= l }
  const n = P.length / 2, dir = (i: number, j: number) => Math.atan2(P[j * 2] - P[i * 2], -(P[j * 2 + 1] - P[i * 2 + 1])); if (n < 6) return null
  if (Math.abs(swing(heading, dir(1, 4))) > 2.2) return { turn: 'back', far: 0, x: P[8], z: P[9] }
  for (let i = 3; i + 4 < n; i++) { const a = swing(dir(i - 3, i), dir(i, i + 4)); if (Math.abs(a) < 0.62) continue; let k = i, best = Math.abs(a); for (let j = i + 1; j < i + 4 && j + 4 < n; j++) { const b = Math.abs(swing(dir(j - 3, j), dir(j, j + 4))); if (b > best) { best = b; k = j } } return { turn: a < 0 ? 'left' : 'right', far: k * 4, x: P[(k + 4) * 2], z: P[(k + 4) * 2 + 1] } }
  return null
}
