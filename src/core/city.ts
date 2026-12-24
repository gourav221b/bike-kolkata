// The city as plain data, with the lookups that riding and traffic need.
// Nothing here touches the screen, so the tests can use it too.

export interface Edge {
  id: number; a: number; b: number; pts: Float32Array; cum: Float32Array; len: number
  w: number; walk: number; cls: string; name: string; bn: string; oneway: boolean
  /** Height at each point, for flyovers and bridges. */
  y?: Float32Array
  /** On a divided road: how far to the right the middle of the other carriageway is at each point, or 0 where it goes its own way. */
  gap?: Float32Array
}
export interface Building { pts: Float32Array; h: number; x: number; z: number; r: number; seed: number; style?: string }
interface Solid { p: Float32Array; top: number }
interface Poly { p: Float32Array; x0: number; z0: number; x1: number; z1: number }
export interface Place { id: string; name: string; bn: string; line: string; find: number; x: number; z: number }
export interface TileData { r: number[][][]; w: number[][][]; g: number[][][]; p: number[][][] }
export interface Hit { edge: Edge; d: number; s: number; x: number; z: number; dx: number; dz: number; side: number }
interface Raw {
  source: 'osm' | 'hand'; tile: number; block: number; blocks: string[]; bounds: [number, number, number, number]; nodes: [number, number][]
  edges: { a: number; b: number; p: number[]; w: number; k: number; c: string; n?: string; nb?: string; o?: number; y?: number[]; m?: number[] }[]
  /** Real bus stops, and trees that mappers counted one by one. */
  stops?: [number, number][]; trees?: [number, number][]
  green: number[][]; river: number[][]; ponds: number[][]; tram: number[][]; metro: number[][]; places: Place[]
}
/** Ground and buildings for one square of the city. n is a building's number, the same however the city is loaded. */
export interface Block { tiles: Record<string, TileData>; buildings: { n: number; p: number[]; h: number; s?: string }[] }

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

const boxed = (p: Float32Array): Poly => { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]) } return { p, x0, z0, x1, z1 } }
const within = (l: Poly[], x: number, z: number) => l.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && insidePoly(b.p, x, z))
const METRO = 9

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
  readonly edges: Edge[]; readonly nodes: [number, number][]; readonly buildings: Building[] = []; readonly places: Place[]
  readonly tiles: Record<string, TileData> = {}; readonly tile: number; readonly block: number; readonly blocks: string[]; readonly bounds: [number, number, number, number]
  readonly green: Float32Array[]; readonly river: Float32Array[]; readonly ponds: Float32Array[]; readonly tram: Float32Array[]; readonly metro: Float32Array[]
  readonly links: number[][]; readonly source: string; readonly stops: [number, number][]; readonly planted: [number, number][]
  readonly nodeR: number[]
  /** Which signalled junction a node belongs to, or -1. Divided roads meet at several nodes that share one signal. */
  readonly signalOf: Int32Array; readonly signals: { x: number; z: number; ref: number }[] = []
  private edgeGrid = new Grid<{ e: Edge; i: number }>(50)
  private wide = new Grid<Edge>(200); private decks = new Grid<{ id: number; tip: number; a: number[]; b: number[]; ya: number; yb: number; w: number }>(50)
  private solidGrid = new Grid<Solid>(30); private greens: Poly[]; private rivers: Poly[]; private pools: Poly[]

  constructor(raw: Raw) {
    this.source = raw.source; this.stops = raw.stops ?? []; this.planted = raw.trees ?? []; this.nodes = raw.nodes; this.places = raw.places
    this.tile = raw.tile; this.block = raw.block; this.blocks = raw.blocks; this.bounds = raw.bounds
    this.green = raw.green.map(metres); this.river = raw.river.map(metres); this.ponds = raw.ponds.map(metres); this.tram = raw.tram.map(metres); this.metro = raw.metro.map(metres)
    this.greens = this.green.map(boxed); this.rivers = this.river.map(boxed); this.pools = this.ponds.map(boxed)
    this.links = raw.nodes.map(() => [])
    this.edges = raw.edges.map((r, id) => {
      const pts = metres(r.p), cum = new Float32Array(pts.length / 2)
      for (let i = 1; i < cum.length; i++) cum[i] = cum[i - 1] + Math.hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1])
      const e: Edge = { id, a: r.a, b: r.b, pts, cum, len: cum[cum.length - 1], w: r.w, walk: r.k, cls: r.c, name: r.n ?? '', bn: r.nb ?? '', oneway: !!r.o, y: r.y && metres(r.y), gap: r.m && metres(r.m) }
      this.links[r.a].push(id); this.links[r.b].push(id)
      const m = 24
      for (let i = 0; i + 1 < cum.length; i++) {
        const ax = pts[i * 2], az = pts[i * 2 + 1], bx = pts[i * 2 + 2], bz = pts[i * 2 + 3]
        this.edgeGrid.add({ e, i }, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m)
        if (e.y && Math.max(e.y[i], e.y[i + 1]) > 0.02) { this.decks.add({ id, tip: (i ? 0 : 1) + (i + 2 < cum.length ? 0 : 2), a: [ax, az], b: [bx, bz], ya: e.y[i], yb: e.y[i + 1], w: e.w }, Math.min(ax, bx) - m, Math.min(az, bz) - m, Math.max(ax, bx) + m, Math.max(az, bz) + m); this.bank(e, i) }
      }
      const b = boxed(pts); this.wide.add(e, b.x0, b.z0, b.x1, b.z1)
      return e
    })
    this.nodeR = this.links.map((l) => Math.max(0, ...l.map((i) => this.edges[i].w / 2)))
    for (const p of this.metro) for (let i = 0; i + 3 < p.length; i += 2) this.decks.add({ id: -1, tip: 0, a: [p[i], p[i + 1]], b: [p[i + 2], p[i + 3]], ya: 11, yb: 11, w: METRO }, Math.min(p[i], p[i + 2]) - 24, Math.min(p[i + 1], p[i + 3]) - 24, Math.max(p[i], p[i + 2]) + 24, Math.max(p[i + 1], p[i + 3]) + 24)
    this.signalOf = this.findSignals()
  }

  /** Adds one block of ground and buildings, and returns the new buildings. */
  load(b: Block) { return whole(this.loading(b)) }
  /** The same, a few buildings at a time. */
  *loading(block: Block): Generator<void, Building[]> {
    Object.assign(this.tiles, block.tiles); const fresh: Building[] = []
    for (const b of block.buildings) {
      if (fresh.length % 12 === 11) yield
      const pts = metres(b.p); this.addSolid(pts, b.h)
      let x = 0, z = 0; const n = pts.length / 2
      for (let k = 0; k < n; k++) { x += pts[k * 2] / n; z += pts[k * 2 + 1] / n }
      let r = 0; for (let k = 0; k < n; k++) r = Math.max(r, Math.hypot(pts[k * 2] - x, pts[k * 2 + 1] - z))
      fresh.push({ pts, h: b.h, x, z, r, seed: hash(b.n + 1), style: b.s })
    }
    this.buildings.push(...fresh); return fresh
  }
  /** The solid flank of a ramp, up to where there is room to ride beneath it. */
  private bank(e: Edge, i: number) {
    const y = e.y!, top = Math.min(y[i], y[i + 1]); if (top < 0.4 || top > 3.2) return
    const p = e.pts, k = i * 2, dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l = Math.hypot(dx, dz) || 1, ox = (-dz / l) * (e.w / 2), oz = (dx / l) * (e.w / 2)
    this.addSolid(Float32Array.of(p[k] - ox, p[k + 1] - oz, p[k + 2] - ox, p[k + 3] - oz, p[k + 2] + ox, p[k + 3] + oz, p[k] + ox, p[k + 1] + oz), top)
  }

  /** Direction a street leaves a node, in radians. */
  bearing(e: Edge, node: number) { const p = this.at(e, e.a === node ? Math.min(12, e.len / 2) : Math.max(e.len - 12, e.len / 2)); return Math.atan2(p.dz, p.dx) }
  private findSignals() {
    const id = new Int32Array(this.nodes.length).fill(-1), big = (e: Edge) => /trunk|primary|secondary/.test(e.cls), group = this.nodes.map((_, i) => i), root = (i: number): number => (group[i] === i ? i : (group[i] = root(group[i])))
    for (const e of this.edges) if (big(e) && e.len < 34) group[root(e.a)] = root(e.b)
    const sets = new Map<number, number[]>(); this.nodes.forEach((_, i) => { const r = root(i); if (!sets.has(r)) sets.set(r, []); sets.get(r)!.push(i) })
    for (const set of sets.values()) {
      const arms = set.flatMap((n) => this.links[n].map((i) => this.edges[i]).filter((e) => big(e) && e.len >= 34 && !(e.y && Math.max(...e.y) > 0.5)).map((e) => ({ e, a: this.bearing(e, n) })))
      if (arms.length < 3) continue; const ref = arms.reduce((p, q) => (q.e.w > p.e.w ? q : p)).a
      if (!arms.some((q) => Math.abs(Math.sin(q.a - ref)) > 0.6)) continue
      let x = 0, z = 0; for (const n of set) { x += this.nodes[n][0] / set.length; z += this.nodes[n][1] / set.length; id[n] = this.signals.length } this.signals.push({ x, z, ref })
    }
    return id
  }

  /** Something you cannot ride through, up to `top` metres high. */
  addSolid(p: Float32Array, top = 1e9) {
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9
    for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]) }
    this.solidGrid.add({ p, top }, x0 - 1.5, z0 - 1.5, x1 + 1.5, z1 + 1.5)
  }

  /** Closest street at about height y. `d` is metres from its centre line. */
  nearest(x: number, z: number, y = 0): Hit | null {
    let best: Hit | null = null, bd = 1e9
    for (const { e, i } of this.edgeGrid.at(x, z)) {
      const ax = e.pts[i * 2], az = e.pts[i * 2 + 1], dx = e.pts[i * 2 + 2] - ax, dz = e.pts[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1
      const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), px = ax + dx * t, pz = az + dz * t
      if (Math.abs((e.y ? e.y[i] + (e.y[i + 1] - e.y[i]) * t : 0) - y) > 1.3) continue
      const d = Math.hypot(px - x, pz - z), score = d - e.w * 0.5
      if (score < bd) { bd = score; const l = Math.sqrt(l2); best = { edge: e, d, s: e.cum[i] + l * t, x: px, z: pz, dx: dx / l, dz: dz / l, side: Math.sign(dx * (z - az) - dz * (x - ax)) } }
    }
    return best
  }

  /** Raised aprons, such as petrol pump forecourts, that sit on the plots beside a street. */
  apron: (x: number, z: number) => number = () => 0
  /** The height of the flyover deck here that someone at height y is on, or could step up to, or -1. */
  deck(x: number, z: number, y: number) {
    // Each flyover counts once, at its closest point. Rounded ends only count where no other deck carries on.
    const near = new Map<number, { d: number; h: number; end: boolean }>()
    for (const { id, tip, a, b, ya, yb, w } of this.decks.at(x, z)) { if (id < 0) continue; const dx = b[0] - a[0], dz = b[1] - a[1], u = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), t = Math.max(0, Math.min(1, u)), d = Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z), was = near.get(id); if (d < w / 2 && (!was || d < was.d)) near.set(id, { d, h: ya + (yb - ya) * t, end: (u < 0 && (tip & 1) > 0) || (u > 1 && (tip & 2) > 0) }) }
    let deck = -1, best = 1e9
    for (const { h, end } of near.values()) { const off = (y > 0.5 ? Math.abs(h - y) : 1 - h) + (end ? 10 : 0); if (h <= y + 0.75 && off < best) { deck = h; best = off } }
    return deck
  }
  /** How high the ground is for someone already at about height y: the top of any deck they are on, or the street. */
  height(x: number, z: number, y = 0) {
    const deck = this.deck(x, z, y)
    if (deck > 0 && deck > y - 0.9) return deck
    if (y > 1.5) return y
    const h = this.nearest(x, z)
    if (h && h.d < h.edge.w / 2) return 0
    return h && h.d < h.edge.w / 2 + h.edge.walk ? 0.14 : this.apron(x, z) || 0.08
  }

  /** Keeps a rider behind the parapets of a flyover. Returns true if they touched one. */
  keep(p: { x: number; z: number }, r: number, y: number) {
    if (y < 0.55) return false; let best = 1e9, bx = 0, bz = 0
    for (const { a, b, ya, yb, w } of this.decks.at(p.x, p.z)) {
      const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.z - a[1]) * dz) / (dx * dx + dz * dz || 1))); const off = Math.abs(ya + (yb - ya) * t - y); if (off > 1.1) continue
      const qx = a[0] + dx * t, qz = a[1] + dz * t, d = Math.hypot(qx - p.x, qz - p.z), out = d - (w / 2 - r); if (out <= 0) { if (off < 0.6) return false; continue }
      if (out < best) { best = out; bx = p.x + ((qx - p.x) / d) * out; bz = p.z + ((qz - p.z) / d) * out }
    }
    if (best > 1e8) return false; p.x = bx; p.z = bz; return true
  }

  at(e: Edge, s: number, out = { x: 0, z: 0, dx: 0, dz: 0, y: 0 }) {
    const c = e.cum; let i = 1
    while (i < c.length - 1 && c[i] < s) i++
    const l = c[i] - c[i - 1] || 1, t = (s - c[i - 1]) / l, k = i * 2, p = e.pts
    out.dx = (p[k] - p[k - 2]) / l; out.dz = (p[k + 1] - p[k - 1]) / l
    out.x = p[k - 2] + (p[k] - p[k - 2]) * t; out.z = p[k - 1] + (p[k + 1] - p[k - 1]) * t
    out.y = e.y ? e.y[i - 1] + (e.y[i] - e.y[i - 1]) * t : 0; return out
  }

  /** How far off the other carriageway is, s metres along. */
  gapAt(e: Edge, s: number) { if (!e.gap) return 0; const c = e.cum; let i = 1; while (i < c.length - 1 && c[i] < s) i++; const a = e.gap[i - 1], b = e.gap[i]; return a && b ? a + (b - a) * Math.max(0, Math.min(1, (s - c[i - 1]) / (c[i] - c[i - 1] || 1))) : 0 }

  /** The nearest street, however far off it is. */
  closest(x: number, z: number): Hit | null {
    const h = this.nearest(x, z); if (h) return h
    for (const r of [80, 160, 320, 640, 1500, 4000]) { let best: { x: number; z: number } | null = null, bd = 1e9; for (const e of this.around(x, z, r)) for (let s = 0; s <= e.len; s += 4) { const p = this.at(e, s), d = Math.hypot(p.x - x, p.z - z); if (d < bd) { bd = d; best = p } } if (best) return this.nearest(best.x, best.z) }
    return null
  }
  /** Streets with any part within r metres. */
  around(x: number, z: number, r: number) {
    return this.edgesIn(x - r, z - r, x + r, z + r).filter((e) => { for (let s = 0; s < e.len; s += 25) { const p = this.at(e, s); if (Math.hypot(p.x - x, p.z - z) < r) return true } return false })
  }
  /** Streets that may pass through a rectangle, in a fixed order. */
  edgesIn(x0: number, z0: number, x1: number, z1: number) {
    const out = new Set<Edge>(); for (let i = Math.floor(x0 / 200); i <= Math.floor(x1 / 200); i++) for (let j = Math.floor(z0 / 200); j <= Math.floor(z1 / 200); j++) for (const e of this.wide.at(i * 200 + 1, j * 200 + 1)) out.add(e)
    return [...out].sort((a, b) => a.id - b.id)
  }

  /** Pushes a circle out of walls. Returns true if it touched one. */
  push(p: { x: number; z: number }, r: number, y = 0) {
    let touched = false
    for (let pass = 0; pass < 3; pass++) {
      let moved = false
      for (const { p: b, top } of this.solidGrid.at(p.x, p.z)) {
        if (y > top - 0.45) continue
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
    return this.decks.at(x, z).some(({ a, b, w }) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - x, a[1] + dz * t - z) < w / 2 + gap })
  }
  blocked(x: number, z: number, y = 0) { return this.solidGrid.at(x, z).some((b) => y <= b.top - 0.45 && insidePoly(b.p, x, z)) }
  isGreen(x: number, z: number) { return within(this.greens, x, z) }
  /** The river, or a pond or canal that no street crosses here. */
  isWater(x: number, z: number) { if (within(this.rivers, x, z)) return true; if (!within(this.pools, x, z)) return false; const h = this.nearest(x, z); return !h || h.d > h.edge.w / 2 + h.edge.walk + 0.2 }
}
/** Runs something that is meant to be done in slices from start to finish. */
export function whole<T>(g: Generator<void, T>): T { for (;;) { const r = g.next(); if (r.done) return r.value } }
