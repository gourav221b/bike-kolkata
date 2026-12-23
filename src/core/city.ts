// The city as plain data, with the lookups that riding and traffic need.
// Nothing here touches the screen, so the tests can use it too.

export interface Edge {
  id: number; a: number; b: number; pts: Float32Array; cum: Float32Array; len: number
  w: number; walk: number; cls: string; name: string; bn: string; oneway: boolean
}
export interface Building { pts: Float32Array; h: number; x: number; z: number; r: number; seed: number; style?: string }
export interface Deck { pts: Float32Array; w: number; name: string }
export interface Place { id: string; name: string; bn: string; line: string; find: number; x: number; z: number }
export interface TileData { r: number[][][]; w: number[][][]; g: number[][][]; p: number[][][] }
export interface Hit { edge: Edge; d: number; s: number; x: number; z: number; dx: number; dz: number; side: number }
interface Raw {
  source: 'osm' | 'hand'; tile: number; bounds: [number, number, number, number]; nodes: [number, number][]
  edges: { a: number; b: number; p: number[]; w: number; k: number; c: string; n: string; nb: string; o: number }[]
  tiles: Record<string, TileData>; buildings: { p: number[]; h: number; s?: string }[]
  green: number[][]; river: number[][]; tram: number[][]; over: { p: number[]; w: number; n: string }[]; places: Place[]
}

const metres = (p: number[]) => Float32Array.from(p, (v) => v / 10)
export const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

export function insidePoly(p: ArrayLike<number>, x: number, z: number) {
  let c = false
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    const ax = p[i], az = p[i + 1], bx = p[j], bz = p[j + 1]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c
  }
  return c
}

class Grid<T> {
  private cells = new Map<number, T[]>()
  constructor(private size: number) {}
  private key(i: number, j: number) { return (i + 4096) * 8192 + j + 4096 }
  add(v: T, x0: number, z0: number, x1: number, z1: number) {
    const s = this.size
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++) for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) {
      const k = this.key(i, j), c = this.cells.get(k)
      if (c) c.push(v); else this.cells.set(k, [v])
    }
  }
  at(x: number, z: number): readonly T[] { return this.cells.get(this.key(Math.floor(x / this.size), Math.floor(z / this.size))) ?? [] }
}

export class City {
  readonly edges: Edge[]; readonly nodes: [number, number][]; readonly buildings: Building[]; readonly places: Place[]
  readonly tiles: Record<string, TileData>; readonly tile: number; readonly bounds: [number, number, number, number]
  readonly green: Float32Array[]; readonly river: Float32Array[]; readonly tram: Float32Array[]
  readonly links: number[][]; readonly source: string
  readonly nodeR: number[]; readonly over: Deck[]
  /** Which signalled junction a node belongs to, or -1. Divided roads meet at several nodes that share one signal. */
  readonly signalOf: Int32Array; readonly signals: { x: number; z: number; ref: number }[] = []
  private edgeGrid = new Grid<{ e: Edge; i: number }>(50)
  private solidGrid = new Grid<Float32Array>(30)

  constructor(raw: Raw) {
    this.source = raw.source; this.nodes = raw.nodes; this.places = raw.places; this.tiles = raw.tiles
    this.tile = raw.tile; this.bounds = raw.bounds
    this.green = raw.green.map(metres); this.river = raw.river.map(metres); this.tram = raw.tram.map(metres)
    this.links = raw.nodes.map(() => [])
    this.edges = raw.edges.map((r, id) => {
      const pts = metres(r.p), cum = new Float32Array(pts.length / 2)
      for (let i = 1; i < cum.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1])
      const e: Edge = { id, a: r.a, b: r.b, pts, cum, len: cum[cum.length - 1], w: r.w, walk: r.k, cls: r.c, name: r.n, bn: r.nb, oneway: !!r.o }
      this.links[r.a].push(id); this.links[r.b].push(id)
      const m = 24
      for (let i = 0; i + 1 < cum.length; i++) {
        const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3]
        this.edgeGrid.add({ e, i }, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m)
      }
      return e
    })
    this.nodeR = this.links.map((l) => Math.max(0, ...l.map((i) => this.edges[i].w / 2)))
    this.over = raw.over.map((o) => ({ pts: metres(o.p), w: o.w, name: o.n })); this.signalOf = this.findSignals()
    this.buildings = raw.buildings.map((b, i) => {
      const pts = metres(b.p); this.addSolid(pts)
      let x = 0, z = 0; const n = pts.length / 2
      for (let k = 0; k < n; k++) { x += pts[k * 2] / n; z += pts[k * 2 + 1] / n }
      let r = 0; for (let k = 0; k < n; k++) r = Math.max(r, Math.hypot(pts[k * 2] - x, pts[k * 2 + 1] - z))
      return { pts, h: b.h, x, z, r, seed: hash(i + 1), style: b.s }
    })
  }

  /** Direction a street leaves a node, in radians. */
  bearing(e: Edge, node: number) { const p = this.at(e, e.a === node ? Math.min(12, e.len / 2) : Math.max(e.len - 12, e.len / 2)); return Math.atan2(p.dz, p.dx) }
  private findSignals() {
    const id = new Int32Array(this.nodes.length).fill(-1), big = (e: Edge) => /trunk|primary|secondary/.test(e.cls), group = this.nodes.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
    for (const e of this.edges) if (big(e) && e.len < 34) group[root(e.a)] = root(e.b)
    const sets = new Map<number, number[]>(); this.nodes.forEach((_, i) => { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r)!.push(i) })
    for (const set of sets.values()) {
      const arms = set.flatMap((n) => this.links[n].map((i) => this.edges[i]).filter((e) => big(e) && e.len >= 34).map((e) => ({ e, a: this.bearing(e, n) })))
      if (arms.length < 3) continue; const ref = arms.reduce((p, q) => (q.e.w > p.e.w ? q : p)).a
      if (!arms.some((q) => Math.abs(Math.sin(q.a - ref)) > 0.6)) continue
      let x = 0, z = 0; for (const n of set) { x += this.nodes[n][0] / set.length; z += this.nodes[n][1] / set.length; id[n] = this.signals.length } this.signals.push({ x, z, ref })
    }
    return id
  }

  addSolid(p: Float32Array) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]) }
    this.solidGrid.add(p, x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 1.5)
  }

  /** Closest street. `d` is metres from its centre line. */
  nearest(x: number, z: number): Hit | null {
    let best: Hit | null = null, bd = 1e9
    for (const { e, i } of this.edgeGrid.at(x, z)) {
      const ax = e.pts[i * 2], az = e.pts[i * 2 + 1], dx = e.pts[i * 2 + 2] - ax, dz = e.pts[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t
      const d = Math.hypot(px - x, pz - z), score = d - e.w * 0.5
      if (score < bd) { bd = score; const l = Math.sqrt(l2); best = { edge: e, d, s: e.cum[i] + l * t, x: px, z: pz, dx: dx / l, dz: dz / l, side: Math.sign(dx * (z - az) - dz * (x - ax)) } }
    }
    return best
  }

  /** Raised aprons, such as petrol pump forecourts, that sit on the plots beside a street. */
  apron: (x: number, z: number) => number = () => 0
  height(x: number, z: number) {
    const h = this.nearest(x, z)
    if (h && h.d < h.edge.w / 2) return 0
    return h && h.d < h.edge.w / 2 + h.edge.walk ? 0.14 : this.apron(x, z) || 0.08
  }

  at(e: Edge, s: number, out = { x: 0, z: 0, dx: 0, dz: 0 }) {
    const c = e.cum; let i = 1
    while (i < c.length - 1 && c[i] < s) i++
    const l = c[i] - c[i - 1] || 1, t = (s - c[i - 1]) / l, k = i * 2, p = e.pts
    out.dx = (p[k] - p[k - 2]) / l; out.dz = (p[k + 1] - p[k - 1]) / l
    out.x = p[k - 2] + (p[k] - p[k - 2]) * t; out.z = p[k - 1] + (p[k + 1] - p[k - 1]) * t
    return out
  }

  /** The nearest street, however far off it is. */
  closest(x: number, z: number): Hit | null {
    const h = this.nearest(x, z); if (h) return h
    for (const r of [80, 160, 320, 640, 1500, 4000]) { let best: { x: number; z: number } | null = null, bd = 1e9; for (const e of this.around(x, z, r)) for (let s = 0; s <= e.len; s += 4) { const p = this.at(e, s), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p } } if (best) return this.nearest(best.x, best.z) }
    return null
  }
  /** Streets with any part within r metres. */
  around(x: number, z: number, r: number) {
    return this.edges.filter((e) => { for (let s = 0; s < e.len; s += 25) { const p = this.at(e, s); if (Math.hypot(p.x - x, p.z - z) < r) return true } return false })
  }

  /** Pushes a circle out of walls. Returns true if it touched one. */
  push(p: { x: number; z: number }, r: number) {
    let touched = false
    for (let pass = 0; pass < 3; pass++) {
      let moved = false
      for (const b of this.solidGrid.at(p.x, p.z)) {
        let bd = 1e9, bx = 0, bz = 0
        for (let i = 0, j = b.length - 2; i < b.length; j = i, i += 2) {
          const ax = b[j], az = b[j + 1], dx = b[i] - ax, dz = b[i + 1] - az
          const t = Math.max(0, Math.min(1, ((p.x - ax) * dx + (p.z - az) * dz) / (dx * dx + dz * dz || 1)))
          const qx = ax + dx * t, qz = az + dz * t, d = Math.hypot(p.x - qx, p.z - qz)
          if (d < bd) { bd = d; bx = qx; bz = qz }
        }
        const inn = insidePoly(b, p.x, p.z)
        if (!inn && bd >= r) continue
        const k = (inn ? -(bd + r) : r - bd) / (bd || 1e-6) * 1.001
        p.x += (p.x - bx) * k; p.z += (p.z - bz) * k; moved = touched = true
      }
      if (!moved) break
    }
    return touched
  }
  /** Is this spot beneath, or within `gap` metres of, a flyover? */
  underDeck(x: number, z: number, gap = 0) {
    return this.over.some(({ pts: p, w }) => { for (let i = 0; i + 3 < p.length; i += 2) { const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(p[i] + dx * t - x, p[i + 1] + dz * t - z) < w / 2 + gap) return true } return false })
  }
  blocked(x: number, z: number) { return this.solidGrid.at(x, z).some((b) => insidePoly(b, x, z)) }
  isGreen(x: number, z: number) { return this.green.some((g) => insidePoly(g, x, z)) }
  isWater(x: number, z: number) { return this.river.some((g) => insidePoly(g, x, z)) }
}
