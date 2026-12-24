import * as THREE from 'three'
import { type Building, type City, type Edge, hash } from '../core/city'
import { Mesher } from './mesher'
import { KIND } from './materials'
import { FAR_SHADOW, type Lamp } from './light'
import { LAYER, boardUV, guideUV, signUV } from './paint'
import { type Side, choose, leads, sideOf, zoneAt } from '../core/survey'
import { onForecourt } from '../sim/errands'
import { atPandal } from '../sim/days'

export type PropType = 'lamp' | 'pole' | 'tea' | 'hawker' | 'bin' | 'tube' | 'bench' | 'stop' | 'signal' | 'plate' | 'metro' | 'festoon' | 'rail' | 'krail' | 'wall' | 'gate' | 'shack' | 'hoard' | 'gantry' | 'shrub' | 'lamp2' | 'roadsign'
export interface Prop { t: PropType; x: number; z: number; ry: number; s: number; a?: number; b?: number; y?: number; two?: boolean }
export interface Parked { t: 'taxi' | 'car' | 'nano' | 'cart' | 'rickshaw' | 'auto' | 'scooter' | 'motorbike'; x: number; z: number; ry: number; s: number }
export interface Lights { pools: number[]; bulbs: number[]; tint: number[]; size: number[] }
interface Signal { x: number; z: number; ry: number; n: number; e: number }
/** Everything standing about in one block. */
export interface Dressing { x: number; z: number; fixed: Prop[]; parked: Parked[]; lamps: { x: number; y: number; z: number }[]; signals: Signal[] }
interface Tile { block: string; done?: boolean; x: number; z: number; ground?: THREE.Mesh; walls?: THREE.Mesh; blds: Building[]; props: Prop[]; near?: THREE.Group; fine?: THREE.Object3D[]; /** Street lamps and lit shops, for lighting what stands by them. */ lamps?: Lamp[]; nearGeo: THREE.BufferGeometry[] }

/** Plaster colours: old and faded, cream and stately, or freshly painted. */
const PLASTER = {
  faded: ['#ffffff', '#fff1d8', '#ffdccb', '#dff0dc', '#d6e8f4', '#ffffff', '#f7cdb4', '#eef0f2', '#c4e0dc', '#ffe0a8', '#e8d6ee'], cream: ['#ffffff', '#fff6e4', '#f7ecd2', '#fffaf0', '#f2e6cf', '#ffe9c4', '#ffffff', '#f4e0c4'],
  new: ['#ffffff', '#fff3d2', '#ffdfc8', '#e0f0da', '#d9eaf7', '#ffffff', '#f8e2a0', '#ffd3b4', '#e6e0f4', '#f6f2ea', '#f9c9b6'],
}
const GLASS = ['#ffffff', '#d8ead9', '#f3dcbc', '#c8d4ea', '#ffffff', '#e6e6e6'], PANEL = ['#ffffff', '#f6ead6', '#dfe8ee', '#f1d9c6', '#ffffff', '#d9ded8']
/** Things that hang over the road, or whose a and b are not an offset along it. */
const SPANS = new Set<PropType>(['festoon', 'gantry', 'hoard', 'pole', 'plate', 'signal'])
/** Sheets with tall colonial storeys, and sheets that carry on down to the ground when there is no shop. */
const OLD = new Set<number>([0, 1, 2, 3]), PLAIN = new Set<number>([4, 5, 26, 27])

interface Own { layer: keyof typeof LAYER; upper?: keyof typeof LAYER; base: 'shops' | 'arcade' | 'gates' | 'museum'; tint: string; trim: string; rail?: boolean; balcony?: boolean; ends?: boolean; ground?: number; storey?: number; canopy?: boolean }
const OWN: Record<string, Own> = {
  park: { layer: 'park', base: 'shops', tint: '#ffffff', trim: '#efe6d0', rail: true }, metropolitan: { layer: 'metropolitan', base: 'shops', tint: '#ffffff', trim: '#f4eedd', rail: true },
  queens: { layer: 'queens', base: 'shops', tint: '#ffffff', trim: '#cbc6b7', rail: true, balcony: true }, stephen: { layer: 'stephen', upper: 'stephenTop', base: 'shops', tint: '#ffffff', trim: '#a99f88', balcony: true },
  asiatic: { layer: 'asiatic', base: 'gates', tint: '#fff4dc', trim: '#a5503a', rail: true }, society: { layer: 'society', base: 'gates', tint: '#f2efe6', trim: '#7c4632' }, tata: { layer: 'tata', base: 'arcade', tint: '#e6e1d4', trim: '#c9c3b3', ends: true },
  museum: { layer: 'museum', base: 'museum', tint: '#ffffff', trim: '#efece4', rail: true, ground: 7, storey: 3.9 }, market: { layer: 'market', base: 'shops', tint: '#ffffff', trim: '#8f2f20', storey: 4, canopy: true },
}

export class Tiles {
  group = new THREE.Group(); private map = new Map<string, Tile>(); private frame = 0
  plates: [string, string][] = []
  /** What stands within half a kilometre or so of the rider. */
  parked: Parked[] = []; lampPosts: Dressing['lamps'] = []; fixed: Prop[] = []; signals: Signal[] = []; version = 0
  private blocks = new Map<string, Dressing>(); private at = { x: 1e9, z: 1e9 }; private size: number
  /** Spots to keep clear of parked cars. */
  avoid: (x: number, z: number) => boolean = () => false
  /** Is the ground here being drawn at the moment? */
  shown = (x: number, z: number) => !!this.map.get(`${Math.floor(x / this.city.tile)},${Math.floor(z / this.city.tile)}`)?.done
  constructor(private city: City, private ground: THREE.Material, private wall: THREE.Material, private solid: THREE.Material, private bulb: THREE.Material) {
    this.size = city.tile * city.block
    // Street signs: the longest streets in the old centre, and the longest of the new roads out east.
    const count = new Map<string, number>(); for (const e of city.edges) if (e.name && e.bn) count.set(e.name, (count.get(e.name) ?? 0) + e.len)
    const far = (n: string) => city.edges.filter((e) => e.name === n).every((e) => e.pts[0] > 3000), top = [...count].sort((a, b) => b[1] - a[1]), east = top.filter(([n]) => far(n)).slice(0, 4), old = top.filter(([n]) => !far(n)).slice(0, 8)
    this.plates = [...old, ...east].map(([n]) => [n, city.edges.find((e) => e.name === n)!.bn])
  }

  /** Lays out one block once its neighbours are known: posts, stalls and parked cars, and which tile each building is in. */
  *dress(block: string, buildings: Building[]): Generator<void, Dressing> {
    const T = this.city.tile, n = this.city.block, [bi, bj] = block.split('_').map(Number), c = this.city, fresh = new Map<string, Tile>() // shown to the rest only when complete
    for (let i = bi * n; i < (bi + 1) * n; i++) for (let j = bj * n; j < (bj + 1) * n; j++) if (c.tiles[`${i},${j}`] && !this.map.has(`${i},${j}`)) fresh.set(`${i},${j}`, { block, x: (i + 0.5) * T, z: (j + 0.5) * T, blds: [], props: [], nearGeo: [] })
    const tile = (x: number, z: number) => fresh.get(`${Math.floor(x / T)},${Math.floor(z / T)}`)
    for (const b of buildings) tile(b.x, b.z)?.blds.push(b)
    const d: Dressing = { x: (bi + 0.5) * this.size, z: (bj + 0.5) * this.size, fixed: [], parked: [], lamps: [], signals: [] }
    // A street that crosses into the next block is worked out for both, and each keeps what stands inside it.
    const S = this.size, x0 = bi * S, z0 = bj * S, mine = (x: number, z: number) => x >= x0 && x < x0 + S && z >= z0 && z < z0 + S
    const nodes: number[] = []; c.nodes.forEach(([x, z], k) => { if (x > x0 - 40 && x < x0 + S + 40 && z > z0 - 40 && z < z0 + S + 40) nodes.push(k) })
    yield* this.furnish(c.edgesIn(x0 - 15, z0 - 15, x0 + S + 15, z0 + S + 15), nodes, mine, d, (p) => {
      if (!mine(p.x, p.z)) return
      if (!p.y && p.t !== 'wall' && p.t !== 'krail' && (c.blocked(p.x, p.z) || onForecourt(p.x, p.z, 4) || atPandal(p.x, p.z, 1))) return
      if (p.t === 'hawker' && hash(p.s * 31) < 0.5) { d.parked.push({ t: 'cart', x: p.x, z: p.z, ry: p.ry + Math.PI, s: p.s }); return }
      if (!p.y && (p.t === 'lamp' || p.t === 'lamp2' || p.t === 'pole' || p.t === 'festoon' || p.t === 'stop' || p.t === 'signal') && c.underDeck(p.x, p.z, p.t === 'signal' ? -0.5 : 1)) return
      // Where another street comes in alongside, its tar is no place for a post or a railing.
      if (!p.y && !SPANS.has(p.t)) for (const k of p.a !== undefined ? [0, 0.5, 1] : [0]) { const h = c.nearest(p.x + (p.a ?? 0) * k, p.z + (p.b ?? 0) * k); if (h && !h.edge.y && h.d < h.edge.w / 2 - 0.05) return }
      const t = tile(p.x, p.z); if (!t) return; t.props.push(p); if (!p.y) d.fixed.push(p); if (p.t === 'lamp') d.lamps.push({ x: p.x - Math.sin(p.ry) * 2, y: p.y ?? 0, z: p.z - Math.cos(p.ry) * 2 }); if (p.t === 'lamp2') for (const k of [-2, 2]) d.lamps.push({ x: p.x + Math.sin(p.ry) * k, y: p.y ?? 0, z: p.z + Math.cos(p.ry) * k })
    })
    d.signals = d.signals.filter((p) => mine(p.x, p.z)); d.parked = d.parked.filter((p) => mine(p.x, p.z) && !onForecourt(p.x, p.z, 9) && !this.avoid(p.x, p.z)) // keep the way in clear
    for (const [k, t] of fresh) this.map.set(k, t); this.blocks.set(block, d); this.at = { x: 1e9, z: 1e9 }; return d
  }
  private gather(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 60) return; this.at = { x, z }; this.version++
    const near = [...this.blocks.values()].filter((b) => Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < this.size / 2 + 420)
    this.parked = near.flatMap((b) => b.parked); this.fixed = near.flatMap((b) => b.fixed); this.lampPosts = near.flatMap((b) => b.lamps); this.signals = near.flatMap((b) => b.signals)
  }

  private *wanted(x: number, z: number, r: number) { for (const [k, t] of this.map) if (!t.done && Math.hypot(t.x - x, t.z - z) < r) yield [k, t] as const }
  private *raise(k: string, t: Tile): Generator<void> { yield* this.makeGround(t, k); if (t.blds.length) yield* this.makeWalls(t); t.done = true; this.news = true }
  /** Builds all the ground and walls within r metres, a tile at a time. */
  *build(x: number, z: number, r: number) { const all = [...this.wanted(x, z, r)]; let n = 0; for (const [k, t] of all) { if (!t.done && t !== this.busy) { let q = 0; for (const _ of this.raise(k, t)) q++; void q } yield ++n / all.length } }

  /** What is being built at the moment, a slice every frame so that the ride never stops for it. */
  private job: Generator<void> | null = null; private busy: Tile | null = null
  /** Set when something new stands in the distance. */
  news = false
  update(x: number, z: number, seen: number, ms = Infinity) {
    this.gather(x, z); const until = performance.now() + ms; if (this.job && this.slice(until)) return; if (this.frame++ % 3) return
    let best: Tile | null = null, bd = 290, soon: string | null = null, sd = seen
    for (const [k, t] of this.map) {
      const d = Math.hypot(t.x - x, t.z - z)
      if (t.near && d > 360) { this.group.remove(t.near); t.nearGeo.forEach((g) => g.dispose()); t.near = undefined; t.fine = t.lamps = undefined; t.nearGeo = []; this.lampVersion++ } if (t.fine) for (const o of t.fine) o.visible = d < 175
      if (t.done && d > seen + 330) { for (const m of [t.ground, t.walls]) if (m) { this.group.remove(m); m.geometry.dispose() } t.ground = t.walls = undefined; t.done = false; continue }
      if (!t.near && d < bd) { bd = d; best = t } if (!t.done && d < sd) { sd = d; soon = k }
    }
    if (best && (sd > 320 || this.frame % 2)) { this.busy = best; this.job = this.makeNear(best) } else if (soon) { this.busy = this.map.get(soon)!; this.job = this.raise(soon, this.busy) } else return
    this.slice(until); return best ?? soon
  }
  private slice(until: number) { while (this.job) { if (this.job.next().done) { this.job = this.busy = null; return false } if (performance.now() > until) return true } return false }
  /** Lamps and lit shops nearby, for lighting whatever stands by them. */
  lampVersion = 0
  lit(x: number, z: number) { const out: Lamp[] = []; for (const t of this.map.values()) if (t.lamps && Math.abs(t.x - x) < 215 && Math.abs(t.z - z) < 215) out.push(...t.lamps); return out }

  private *makeGround(t: Tile, key: string): Generator<void> {
    const data = this.city.tiles[key]; if (!data) return
    const pos: number[] = [], nor: number[] = [], kind: number[] = [], idx: number[] = [], T = this.city.tile, x0 = t.x - T / 2, z0 = t.z - T / 2
    const onEdge = (a: number, lo: number) => Math.abs(a - lo) < 0.06 || Math.abs(a - lo - T) < 0.06
    const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number, s = 0) => { pos.push(x, y, z); nor.push(nx, ny, nz); kind.push(k, s); return pos.length / 3 - 1 }
    const flat = (polys: number[][][], y: number, k: number, s = 0) => {
      for (const rings of polys) {
        const loops = rings.map((r) => { const o: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 10, r[i + 1] / 10)); return o })
        const base = pos.length / 3; loops.flat().forEach((p) => v(p.x, y, p.y, 0, 1, 0, k, s))
        const all = loops.flat()
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(loops[0], loops.slice(1))) { const A = all[a], B = all[b], D = all[c]; ((B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) > 0) ? idx.push(base + a, base + c, base + b) : idx.push(base + a, base + b, base + c) }
      }
    }
    flat(data.r, 0, KIND.road); yield; flat(data.w, 0.14, KIND.walk); yield; flat(data.g, 0.08, KIND.grass); flat(data.p, 0.1, KIND.plot, zoneAt(t.x, t.z).garden); yield
    // Kerbs: every road outline that is not a tile seam.
    for (const rings of data.r) rings.forEach((r, ri) => {
      let A = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) A += r[j] * r[i + 1] - r[i] * r[j + 1]
      const flip = (A > 0) === (ri === 0) ? 1 : -1; let run = 0
      for (let i = 0; i < r.length; i += 2) {
        const j = (i + 2) % r.length, ax = r[i] / 10, az = r[i + 1] / 10, bx = r[j] / 10, bz = r[j + 1] / 10, l = Math.hypot(bx - ax, bz - az)
        if (!l) continue
        if ((onEdge(ax, x0) && Math.abs(ax - bx) < 0.06) || (onEdge(az, z0) && Math.abs(az - bz) < 0.06)) { run = 0; continue }
        const nx = (-(bz - az) / l) * flip, nz = ((bx - ax) / l) * flip, w = 0.16
        const p = [v(ax, 0, az, nx, 0, nz, 4, run), v(bx, 0, bz, nx, 0, nz, 4, run + l), v(bx, 0.17, bz, nx, 0, nz, 4, run + l), v(ax, 0.17, az, nx, 0, nz, 4, run)]
        const q = [v(ax, 0.17, az, 0, 1, 0, 4, run), v(bx, 0.17, bz, 0, 1, 0, 4, run + l), v(bx - nx * w, 0.17, bz - nz * w, 0, 1, 0, 4, run + l), v(ax - nx * w, 0.17, az - nz * w, 0, 1, 0, 4, run)]
        for (const o of [p, q]) flip < 0 ? idx.push(o[0], o[2], o[1], o[0], o[3], o[2]) : idx.push(o[0], o[1], o[2], o[0], o[2], o[3])
        run += l
      }
    })
    // Painted lines, assigned to the tile that holds them.
    const c = this.city, stripe = (x: number, z: number, dx: number, dz: number, l: number, w: number, yellow = 0) => {
      if (Math.floor(x / T) * T !== x0 || Math.floor(z / T) * T !== z0) return
      const ax = dx * l / 2, az = dz * l / 2, bx = -dz * w / 2, bz = dx * w / 2, o = [v(x - ax - bx, 0.012, z - az - bz, 0, 1, 0, 5, yellow), v(x + ax - bx, 0.012, z + az - bz, 0, 1, 0, 5, yellow), v(x + ax + bx, 0.012, z + az + bz, 0, 1, 0, 5, yellow), v(x - ax + bx, 0.012, z - az + bz, 0, 1, 0, 5, yellow)]
      idx.push(o[0], o[2], o[1], o[0], o[3], o[2])
    }
    for (const e of c.edgesIn(x0, z0, x0 + T, z0 + T)) {
      if (e.y || e.w < 7) continue; yield
      const s0 = c.nodeR[e.a] + 5, s1 = e.len - c.nodeR[e.b] - 5, S = sideOf(e), n = S.lanes, half = n >> 1, edge = S.mix === 'express' && S.main
      for (let s = s0 + 5; s < s1 - 5; s += 6) { const p = c.at(e, s); if (Math.hypot(p.x - t.x, p.z - t.z) > T) continue; const put = (o: number, l: number, y = 0) => stripe(p.x - p.dz * o, p.z + p.dx * o, p.dx, p.dz, l, 0.13, y)
        if (e.oneway) for (let k = 1; k < Math.max(2, n); k++) put(-e.w / 2 + (k * e.w) / Math.max(2, n), 2.6)
        else { if (e.w > 12.5) { put(-0.16, 6.05, 1); put(0.16, 6.05, 1) } else put(0, 2.6); for (let k = 1; k < half; k++) for (const q of [-1, 1]) put((q * k * e.w) / 2 / half, 2.6) }
        if (edge) for (const q of [-1, 1]) put(q * (e.w / 2 - 0.35), 6.05) }
      if (e.len > 34) for (const [n, s] of [[e.a, s0 - 1.5], [e.b, s1 + 1.5]] as const) if (c.signalOf[n] >= 0) { const p = c.at(e, s); for (let o = -e.w / 2 + 0.8; o < e.w / 2 - 0.4; o += 1.05) stripe(p.x - p.dz * o, p.z + p.dx * o, p.dx, p.dz, 3.2, 0.5) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 2)); g.setIndex(idx); g.computeBoundingSphere()
    t.ground = new THREE.Mesh(g, this.ground); t.ground.receiveShadow = true; t.ground.matrixAutoUpdate = false; this.group.add(t.ground)
  }

  /** The few buildings drawn after photographs. */
  private own(b: Building) { return b.style ? OWN[b.style] : undefined }
  /** What a building looks like, the same every time it is asked. */
  private look(b: Building) {
    const s = b.seed, own = this.own(b)
    if (own) { const floors = Math.max(1, Math.round((b.h - 0.7) / 3.5)), g = own.ground ?? 4.2, storey = own.storey ?? 3.5; return { floors, g, storey, top: g + (floors - 1) * storey, sheer: false, old: true, layer: LAYER[own.layer], tint: own.tint, base: own.base === 'shops' ? LAYER.shops + Math.floor(hash(s * 57) * 4) : LAYER[own.base] } }
    const z = zoneAt(b.x, b.z), kind = choose(b.h > 27 ? z.high : b.h > 14.8 ? z.mid : z.low, s * 13.7 + 1), layer = LAYER[(b.style ?? (b.h < 4.4 && kind !== 'raw' ? (s < 0.5 ? 'blank' : kind) : kind)) as 'white'], old = OLD.has(layer)
    // The height is the real one, so the storeys share it out between them: tall ones in old houses, low ones in new.
    const g = b.h < 5.4 ? Math.max(2.6, b.h) : old ? 4.4 : 3.9, floors = b.h < g + 2 ? 1 : 1 + Math.max(1, Math.round((b.h - g) / (old ? 4 : 3.2))), top = floors > 1 ? b.h : g, storey = floors > 1 ? (top - g) / (floors - 1) : 3.4
    const shop = hash(s * 57 + 3) < z.shops && b.h < 34, sheer = layer === LAYER.glass || layer === LAYER.itpark || layer === LAYER.tower || (PLAIN.has(layer) && !shop)
    const tint = layer === LAYER.glass ? choose(GLASS, s * 91) : layer === LAYER.itpark ? choose(PANEL, s * 91) : layer === LAYER.raw || layer === LAYER.brick ? '#ffffff' : choose(PLASTER[z.tint], s * 91)
    return { floors, g, storey, top, layer, old, sheer, tint, base: shop ? LAYER.shops + Math.floor(hash(s * 57) * 4) : b.style === 'white' || (old && b.r > 11 && s > 0.6) || !old ? LAYER.arcade : LAYER.gates }
  }
  private walls(b: Building, f: (x: number, z: number, nx: number, nz: number, len: number, face: 0 | 1 | 2, i: number) => void) {
    const p = b.pts, own = this.own(b)
    for (let i = 0; i < p.length; i += 2) {
      const j = (i + 2) % p.length, dx = p[j] - p[i], dz = p[j + 1] - p[i + 1], len = Math.hypot(dx, dz); if (len < 0.3) continue
      const nx = dz / len, nz = -dx / len, x = (p[i] + p[j]) / 2, z = (p[i + 1] + p[j + 1]) / 2, h = this.city.nearest(x + nx * 2, z + nz * 2)
      // 2: on the pavement, so a shopfront. 1: open air, so windows. 0: hard against a neighbour.
      const shut = [1.2, 3.2].some((d) => this.city.blocked(x + nx * d, z + nz * d)), street = !!h && h.d < h.edge.w / 2 + h.edge.walk + 7 && (h.x - x) * nx + (h.z - z) * nz > 0
      f(x, z, nx, nz, len, shut || (len < 3 && !own) ? 0 : street && len > 4 ? 2 : 1, i)
    }
  }
  private *makeWalls(t: Tile): Generator<void> {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], face: number[] = [], idx: number[] = [], c = new THREE.Color()
    const quad = (x: number, z: number, nx: number, nz: number, w: number, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, layer: number) => {
      const rx = nz * w / 2, rz = -nx * w / 2, i = pos.length / 3
      pos.push(x - rx, y0, z - rz, x + rx, y0, z + rz, x + rx, y1, z + rz, x - rx, y1, z - rz)
      for (let k = 0; k < 4; k++) { nor.push(nx, 0, nz); col.push(c.r, c.g, c.b) }
      face.push(u0, v0, layer, u1, v0, layer, u1, v1, layer, u0, v1, layer); idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    for (const b of t.blds) {
      yield; const L = this.look(b), top = L.top, par = top + (L.floors > 1 ? 0.85 : 0.3), big = L.floors > 6, g = L.g, own = this.own(b); let run = 0
      this.walls(b, (x, z, nx, nz, len, open, i) => {
        const front = open > 0; c.set(L.tint)
        if (own && front) { // windows carry on round a curved corner
          const curve = len < 5, u = curve ? run : 0, w = curve ? len / 12.8 : Math.max(1, Math.round(len / 3.2)) / 4, low = own.upper ? Math.min(L.floors - 1, 3) : L.floors - 1, end = own.ends && len < 24; run = curve ? run + w : 0
          quad(x, z, nx, nz, len, 0, L.g, u, u + w, own.base === 'museum' ? 1 / 3 : 1, 0, L.base); quad(x, z, nx, nz, len, L.g, L.g + low * L.storey, u, u + w, 0, -low / 3, end ? LAYER.roof : L.layer)
          if (own.upper && L.floors - 1 > low) quad(x, z, nx, nz, len, L.g + low * L.storey, top, u, u + w, 0, -(L.floors - 1 - low) / 3, LAYER[own.upper])
          quad(x, z, nx, nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof); quad(x - nx * 0.22, z - nz * 0.22, -nx, -nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof); return
        }
        const bays = Math.max(1, Math.round(len / 3.2)), off = Math.floor(hash(b.seed * 77 + i) * 4) / 4, lay = front || big ? L.layer : LAYER.blank
        if (front && L.sheer) quad(x, z, nx, nz, len, 0, g, off, off + bays / 4, 1 / 3, 0, L.layer)
        else if (front) { const o = Math.floor(hash(b.seed * 31 + i) * 4) / 4; quad(x, z, nx, nz, len, 0, g, o, o + bays / 4, 1, 0, open === 1 ? (L.base === LAYER.arcade ? LAYER.arcade : LAYER.gates) : L.base) } else quad(x, z, nx, nz, len, 0, g, off, off + bays / 4, 0, -0.4, LAYER.blank)
        if (L.floors > 1) quad(x, z, nx, nz, len, g, top, off, off + bays / 4, 0, -(L.floors - 1) / 3, lay)
        quad(x, z, nx, nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof); quad(x - nx * 0.22, z - nz * 0.22, -nx, -nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof)
        const i0 = pos.length / 3, rx = nz * len / 2, rz = -nx * len / 2; pos.push(x - rx, par, z - rz, x + rx, par, z + rz, x + rx - nx * 0.22, par, z + rz - nz * 0.22, x - rx - nx * 0.22, par, z - rz - nz * 0.22)
        for (let k = 0; k < 4; k++) { nor.push(0, 1, 0); col.push(c.r, c.g, c.b); face.push(k * 0.1, 0.5, LAYER.roof) } idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
      })
      const loop: THREE.Vector2[] = []; for (let k = 0; k < b.pts.length; k += 2) loop.push(new THREE.Vector2(b.pts[k], b.pts[k + 1]))
      const base = pos.length / 3; c.set('#ffffff').multiplyScalar(0.8 + b.seed * 0.35)
      loop.forEach((p) => { pos.push(p.x, top, p.y); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); face.push(p.x / 9, p.y / 9, LAYER.roof) })
      for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(loop, [])) { const A = loop[p], B = loop[q], D = loop[r]; (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) > 0 ? idx.push(base + p, base + r, base + q) : idx.push(base + p, base + q, base + r) }
    }
    yield; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 3)); g.setIndex(idx); g.computeBoundingSphere()
    t.walls = new THREE.Mesh(g, this.wall); t.walls.castShadow = t.walls.receiveShadow = true; t.walls.layers.enable(FAR_SHADOW); t.walls.matrixAutoUpdate = false; this.group.add(t.walls)
  }

  // ---------- close-up detail ----------
  private *makeNear(t: Tile): Generator<void> {
    // f holds the smallest things, railing bars and window clutter, which are only drawn from close by.
    let m = new Mesher(), f = new Mesher(); const L: Lights = { pools: [], bulbs: [], tint: [], size: [] }, g = new THREE.Group(), fine: THREE.Object3D[] = [], geos: THREE.BufferGeometry[] = []
    const flush = function* (this: Tiles, n: number): Generator<void> {
      if (m.count > n) { const geo = m.build(), o = new THREE.Mesh(geo, this.solid); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; g.add(o); geos.push(geo); m = new Mesher(); yield }
      if (f.count > n) { const geo = f.build(), o = new THREE.Mesh(geo, this.solid); o.receiveShadow = true; o.matrixAutoUpdate = false; g.add(o); geos.push(geo); fine.push(o); f = new Mesher(); yield }
    }.bind(this)
    // Neighbours go into the same piece, so that a piece out of sight can be left out.
    const where = (x: number, z: number) => (x < t.x ? 0 : 1) + (z < t.z ? 0 : 2), all: [number, () => void][] = [...t.blds.map((b): [number, () => void] => [where(b.x, b.z), () => this.trim(m, f, b, L)]), ...t.props.map((p): [number, () => void] => [where(p.x, p.z), () => furniture(m, f, p, L, this.plates)])]
    all.sort((a, b) => a[0] - b[0]); let at = 0; for (const [q, put] of all) { if (q !== at) { at = q; yield* flush(6000) } put(); if (m.count > 14000 || f.count > 14000) yield* flush(6000); yield } yield* flush(0)
    t.lamps = []; for (let i = 0; i < L.pools.length; i += 4) { const [x, z, r, hi] = L.pools.slice(i, i + 4), k = hi % 2; t.lamps.push([x, z, r, k > 0.5 ? 1 : 0, (hi - k) / 2]) } this.lampVersion++
    if (L.bulbs.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(L.bulbs, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(L.tint, 3)); geo.setAttribute('aSize', new THREE.Float32BufferAttribute(L.size, 1)); const o = new THREE.Points(geo, this.bulb); o.renderOrder = 3; g.add(o); geos.push(geo) }
    t.near = g; t.fine = fine; t.nearGeo = geos; this.group.add(g)
  }
  private trim(m: Mesher, f: Mesher, b: Building, L: Lights) {
    const K = this.look(b), top = K.top, old = K.old, own = this.own(b), trim = own ? own.trim : K.layer === LAYER.brick ? '#e6dcc4' : old ? '#ece3cd' : '#c5bba8'
    this.walls(b, (x, z, nx, nz, len, face, i) => {
      if (!face) return
      const s = hash(b.seed * 113 + i), n = Math.max(1, Math.round(len / 3.2)), bay = len / n
      for (const o of [m, f]) { o.push(x, 0, z, Math.atan2(nx, nz)); o.glow = 0 }
      m.color(trim); if (K.layer === LAYER.raw || K.floors < 2) { m.box(len + 0.1, 0.14, 0.24, 0, top - 0.08, 0.1); if (K.floors < 2) { m.pop(); f.pop(); return } } else { m.box(len + 0.3, 0.22, 0.5, 0, top - 0.1, 0.2).box(len + 0.2, 0.16, 0.34, 0, top - 0.32, 0.13); if (!K.sheer) m.box(len, 0.2, 0.36, 0, K.g - 0.12, 0.14) }
      if (old && K.floors > 1) { f.color(trim); for (let k = 0; k <= n * 2; k++) f.box(0.16, 0.26, 0.3, -len / 2 + (k * len) / (n * 2), top - 0.58, 0.12) }
      if (own) {
        m.box(len + 0.5, 0.18, 0.75, 0, top + 0.02, 0.3); if (own.rail) { m.box(len + 0.1, 0.12, 0.3, 0, top + 0.95, 0.12); for (let k = 0; k <= len / 0.34; k++) m.box(0.13, 0.75, 0.13, -len / 2 + k * 0.34, top + 0.2, 0.12); for (let k = 0; k <= n; k++) m.box(0.42, 1.0, 0.4, -len / 2 + k * bay, top + 0.2, 0.12).ball(0.17, 0.2, 0.17, -len / 2 + k * bay, top + 1.36, 0.12, 8, 5) }
        if (own.balcony && len > 5) { m.box(len, 0.16, 1.0, 0, 4.12, 0.5); m.color('#39423f').box(len, 0.05, 0.05, 0, 5.1, 0.95); f.color('#39423f'); for (let k = 0; k <= len / 0.24; k++) f.box(0.025, 0.9, 0.025, -len / 2 + k * 0.24, 4.2, 0.95) }
        if (own.canopy && len > 3) {
          m.color('#9a3323'); for (let k = 0; k <= len / 0.9; k++) m.box(0.5, 0.55, 0.35, -len / 2 + k * 0.9, top + 0.85, 0.1) // battlements
          m.color('#e9e3d3').box(len, 0.14, 2.3, 0, 3.75, 1.15); m.color('#8d8674').box(len, 0.3, 0.08, 0, 3.62, 2.28); m.color('#e9e3d3'); for (let k = 0; k <= len / 3.6; k++) m.cyl(0.09, 3.7, -len / 2 + k * 3.6, 0, 2.15, 8)
        }
        m.pop(); f.pop(); return
      }
      if (K.layer === LAYER.glass || K.layer === LAYER.itpark || K.layer === LAYER.blank) { m.pop(); f.pop(); return }
      // Long iron balcony over the pavement, the way old Kolkata does it.
      if (old && face === 2 && K.floors > 2 && s > 0.45) {
        const w = Math.max(bay, Math.floor(n * (s > 0.7 ? 1 : 0.5)) * bay), y = K.g + 0.1
        m.color(trim).box(w, 0.14, 1.15, 0, y, 0.6); m.color('#23493c'); m.box(w, 0.05, 0.05, 0, y + 1.0, 1.12).box(w, 0.04, 0.04, 0, y + 0.28, 1.12)
        f.color('#23493c'); for (let k = 0; k <= w / 0.2; k++) f.box(0.025, 0.95, 0.025, -w / 2 + k * 0.2, y + 0.1, 1.12)
        for (let k = 0; k <= w / bay; k++) { const px = -w / 2 + k * bay; m.color(trim); m.quad([px - 0.05, y, 0.02], [px - 0.05, y - 0.8, 0.02], [px + 0.05, y - 0.8, 0.02], [px + 0.05, y, 0.02]); m.box(0.09, 0.09, 1.0, px, y - 0.12, 0.5) }
        if (s > 0.8) { m.color('#7c8a86'); m.quad([-w / 2, y + 2.75, 1.35], [w / 2, y + 2.75, 1.35], [w / 2, y + 3.1, 0], [-w / 2, y + 3.1, 0]); m.color('#23493c'); for (let k = 0; k <= w / bay; k++) m.box(0.06, 2.75, 0.06, -w / 2 + k * bay, y, 1.12) }
      }
      for (let q = 1; q < Math.min(K.floors, 9); q++) for (let k = 0; k < n; k++) {
        const r = hash(b.seed * 7 + q * 13 + k * 29 + i), px = -len / 2 + (k + 0.5) * bay, y = K.g + (q - 1) * K.storey
        if (r > 0.9) { f.color('#d6d5cd').box(0.8, 0.55, 0.4, px + 0.5, y + 0.35, 0.22); f.color('#5d6060').cyl(0.2, 0.02, 0, 0, 0, 10) } else if (r < 0.05) { f.color(['#c3462f', '#2f66a5', '#e8e2d2', '#dba531'][Math.floor(r * 80)]).box(0.7, 1.0, 0.03, px, y + 0.3, 0.12) }
        if (old) { f.color(trim).box(1.5, 0.1, 0.28, px, y + 0.42, 0.12) } else if (K.layer !== LAYER.office && K.layer !== LAYER.raw) f.color(trim).box(bay * 0.8, 0.07, 0.5, px, y + 2.65, 0.25)
      }
      // Shopfront tarpaulins and hanging boards.
      if (face === 2 && K.base >= LAYER.shops && K.base < LAYER.gates && !K.sheer) for (let k = 0; k < n; k++) {
        const r = hash(b.seed * 17 + k * 41 + i * 3), px = -len / 2 + (k + 0.5) * bay
        if (r < 0.5) { const w = bay * 0.94, d = 1.1 + r; m.color(['#1f5fa8', '#d8d3c2', '#c23b2b', '#2f7d55', '#e0a92e', '#1f5fa8'][Math.floor(r * 12)]); const st = 6; for (let q = 0; q < st; q++) { const a = -w / 2 + (q * w) / st, e = a + w / st, sag = (v: number) => -0.1 * Math.sin((v / w + 0.5) * Math.PI); m.quad([px + a, 2.5 + sag(a), d], [px + e, 2.5 + sag(e), d], [px + e, 3.02, 0.05], [px + a, 3.02, 0.05]); m.quad([px + e, 2.49 + sag(e), d], [px + a, 2.49 + sag(a), d], [px + a, 3.01, 0.05], [px + e, 3.01, 0.05]); m.quad([px + a, 2.3 + sag(a), d], [px + e, 2.3 + sag(e), d], [px + e, 2.5 + sag(e), d], [px + a, 2.5 + sag(a), d]) } m.color('#6b5a44'); for (const q of [-1, 1]) m.box(0.05, 2.5, 0.05, px + q * w * 0.47, 0, d) }
        if (r > 0.62) { const y = 3.5 + r * 1.2, id = 1 + Math.floor(hash(r * 99) * 16), uv = signUV(id); m.color('#ffffff'); m.glow = 1.1; m.quad([px + 0.05, y, 1.75], [px + 0.05, y, 0.25], [px + 0.05, y + 0.75, 0.25], [px + 0.05, y + 0.75, 1.75], uv); m.quad([px - 0.05, y, 0.25], [px - 0.05, y, 1.75], [px - 0.05, y + 0.75, 1.75], [px - 0.05, y + 0.75, 0.25], uv); m.glow = 0; m.color('#3a3d3f').box(0.08, 0.05, 1.8, px, y + 0.76, 0.9).box(0.08, 0.05, 1.8, px, y - 0.05, 0.9) }
        if (r > 0.3 && r < 0.75) { L.pools.push(x + nz * px + nx * 2, z - nx * px + nz * 2, 3.4, 1) }
      }
      m.pop(); f.pop()
    })
    // Rooftop life.
    const s = b.seed; if (b.r > 5 && K.floors > 1) { m.push(b.x, top, b.z, s * 6); m.color('#b8ab95').box(2.8, 2.5, 3, 1.2, 0, 0); m.color('#17191b').lathe([[0.62, 0], [0.66, 0.2], [0.6, 0.45], [0.66, 0.7], [0.6, 0.95], [0.62, 1.15], [0.25, 1.4], [0.25, 1.5], [0, 1.5]], 12, 1.2, 2.5, 0); if (s > 0.5) m.lathe([[0.62, 0], [0.66, 0.5], [0.62, 1.15], [0.25, 1.4], [0, 1.45]], 12, -1.8, 0.4, 1); if (s > 0.35) { m.color('#777').box(0.04, 3, 0.04, -1, 0, -1.5).box(0.9, 0.03, 0.03, -1, 2.8, -1.5).box(0.6, 0.03, 0.03, -1, 2.5, -1.5) } m.pop() }
  }

  /** What stands between the pavement and the buildings: compound walls with a gate, a row of small shops, or nothing. */
  private frontage(e: Edge, S: Side, sd: number, from: number, to: number, back: number, side: (e: Edge, s: number, sd: number, off: number) => { x: number; z: number; ry: number; dx: number; dz: number }, line: (t: PropType, a: { x: number; z: number }, b: { x: number; z: number }, s: number, top: number, w?: number) => void, free: (x: number, z: number) => boolean, R: () => number, add: (p: Prop) => void) {
    const c = this.city, open = (s: number) => { for (const o of [0.5, 2.6]) { const p = side(e, s, sd, back + o); if (c.blocked(p.x, p.z) || c.isGreen(p.x, p.z) || !free(p.x, p.z) || c.underDeck(p.x, p.z, 0.6)) return false; const h = c.nearest(p.x, p.z); if (h && h.edge !== e && h.d < h.edge.w / 2 + h.edge.walk + 0.6) return false } return true }
    let start = -1; const Z = S.zone, done = (s0: number, s1: number) => {
      const l = s1 - s0, r = R(); if (l < 5) return
      if (r < Z.shacks && l < 110) { for (let s = s0 + 1.6; s < s1 - 1.4; s += 3) if (R() < 0.82) { const p = side(e, s, sd, back + 1.25); add({ t: 'shack', ...p, s: R() }); const x = Math.cos(p.ry) * 1.35, z = -Math.sin(p.ry) * 1.35, u = Math.sin(p.ry) * 0.95, v = Math.cos(p.ry) * 0.95; c.addSolid(Float32Array.of(p.x - x - u, p.z - z - v, p.x + x - u, p.z + z - v, p.x + x + u, p.z + z + v, p.x - x + u, p.z - z + v), 2.5) } return }
      if (R() > Z.wall) return; const look = R(), gate = l > 13 ? s0 + l * (0.25 + R() * 0.5) : -1
      for (let s = s0; s < s1 - 0.5;) { if (gate > 0 && Math.abs(s - gate) < 2.1) { const p = side(e, gate, sd, back + 0.45); add({ t: 'gate', ...p, s: look }); s = gate + 2.15; continue } let n = Math.min(s1, s + 9); if (gate > 0 && s < gate) n = Math.min(n, gate - 2); line('wall', side(e, s, sd, back + 0.45), side(e, n, sd, back + 0.45), look, 1.9, 0.12); s = gate > 0 && n === gate - 2 ? gate - 0.01 : n }
    }
    for (let s = from; s <= to; s += 3) { if (open(s)) { if (start < 0) start = s } else if (start >= 0) { done(start, s - 3); start = -1 } } if (start >= 0) done(start, to)
  }

  /** The strip down the middle of a divided road. */
  private median(e: Edge, S: Side, a: number, b: number, line: (t: PropType, a: { x: number; z: number }, b: { x: number; z: number }, s: number, top: number, w?: number) => void, R: () => number, add: (p: Prop) => void) {
    const c = this.city, at = (s: number, off: number) => { const p = c.at(e, s); return { x: p.x - p.dz * off, z: p.z + p.dx * off, dx: p.dx, dz: p.dz } }
    for (let s = a - 2; s < b + 2; s += 9) {
      const g0 = c.gapAt(e, s), g1 = c.gapAt(e, Math.min(b + 2, s + 9)); if (!g0 || !g1) continue; const t = Math.min(b + 2, s + 9), p = at(s, g0 / 2), room = Math.min(g0, g1) - e.w, lead = leads(p.dx, p.dz); if (c.underDeck(p.x, p.z, 0.5) || c.nearest(p.x, p.z)?.d! < 0.4) continue
      if (room < 2.2) { if (lead) line('krail', p, at(t, g1 / 2), 1, 1) } else if (S.main) { line('krail', at(s, e.w / 2 + 0.4), at(t, e.w / 2 + 0.4), 1, 1); if (room > 3) add({ t: 'shrub', ...at(s, e.w / 2 + 1.25), ry: 0, s: R(), a: at(t, e.w / 2 + 1.25).x - at(s, e.w / 2 + 1.25).x, b: at(t, e.w / 2 + 1.25).z - at(s, e.w / 2 + 1.25).z }) }
      if (lead && S.main && Math.round((s - a) / 9) % 4 === 1 && room < 16) add({ t: 'lamp2', x: p.x, z: p.z, ry: Math.atan2(-p.dz, p.dx), s: S.zone.id === 'newtown' ? 2 : 0 })
    }
  }

  /** Up on a flyover: lamps down the middle or along the edge, boards on the posts, and hoardings that stand beside the deck. */
  private above(e: Edge, S: Side, side: (e: Edge, s: number, sd: number, off: number) => { x: number; z: number; ry: number; dx: number; dz: number }, R: () => number, add: (p: Prop) => void) {
    const c = this.city, high = (h: number) => Math.round(h * 50) / 50
    for (let s = 8, k = 0; s < e.len - 3; s += 30, k++) {
      const p = c.at(e, s), g = c.gapAt(e, s); if (p.y < 1.2) continue
      if (g) { if (leads(p.dx, p.dz)) add({ t: 'lamp2', x: p.x - (p.dz * g) / 2, z: p.z + (p.dx * g) / 2, y: high(p.y + (S.median === 'slab' ? 0.26 : 0)), ry: Math.atan2(-p.dz, p.dx), s: S.board && k % 2 === 0 ? 1 : S.median === 'slab' ? 0.5 : 0 }); continue }
      for (const sd of k % 2 && e.w > 9 ? [1, -1] : [-1, 1]) { const o = side(e, s, sd, e.w / 2 + 0.02); if (c.deck(o.x + Math.sin(o.ry) * 0.8, o.z + Math.cos(o.ry) * 0.8, p.y) > p.y - 1) continue; add({ t: 'lamp', ...o, y: high(p.y), s: 0.2 }); break }
    }
    for (let s = 20 + R() * 60; s < e.len - 12; s += 70) if (R() < S.hoard * 0.6) {
      const p = c.at(e, s); if (p.y < 3) continue; const o = side(e, s, -1, e.w / 2 + 6.5), h = c.nearest(o.x, o.z); if (c.blocked(o.x, o.z) || c.underDeck(o.x, o.z, 4.5) || c.isWater(o.x, o.z) || (h && !h.edge.y && h.d < h.edge.w / 2 + 1.2)) continue
      add({ t: 'hoard', x: o.x, z: o.z, ry: Math.atan2(-p.dx, -p.dz) - 0.35, s: R(), a: 9 + R() * 3, b: p.y + 1.6 + R() * 2 })
    }
    if (S.gantry) for (let s = 60 + R() * 200; s < e.len - 30; s += S.gantry) { const p = c.at(e, s); if (p.y < 4) continue; const l = side(e, s, -1, e.w / 2 + 0.1), r = side(e, s, 1, e.w / 2 + 0.3); add({ t: 'gantry', x: l.x, z: l.z, y: high(p.y), ry: Math.atan2(-l.dx, -l.dz), s: R(), a: r.x - l.x, b: r.z - l.z }) }
  }

  private *furnish(edges: Edge[], nodes: number[], mine: (x: number, z: number) => boolean, d: Dressing, add: (p: Prop) => void): Generator<void> {
    const c = this.city; let q = 1; const R = () => hash(q++ * 1.37)
    const side = (e: Edge, s: number, sd: number, off: number) => { const p = c.at(e, s); return { x: p.x - p.dz * off * sd, z: p.z + p.dx * off * sd, ry: Math.atan2(-p.dz * sd, p.dx * sd), dx: p.dx, dz: p.dz } } // +z points away from the road
    /** A thin barrier between two points, and what it is made of. */
    const line = (t: PropType, a: { x: number; z: number }, b: { x: number; z: number }, s: number, top: number, w = 0.1) => {
      const l = Math.hypot(b.x - a.x, b.z - a.z); if (l < 0.6) return; add({ t, x: a.x, z: a.z, ry: 0, s, a: b.x - a.x, b: b.z - a.z })
      const ux = (-(b.z - a.z) / l) * w, uz = ((b.x - a.x) / l) * w; if (mine(a.x, a.z)) c.addSolid(Float32Array.of(a.x - ux, a.z - uz, b.x - ux, b.z - uz, b.x + ux, b.z + uz, a.x + ux, a.z + uz), top)
    }
    for (const e of edges) {
      yield; q = e.id * 211 + 1; const S = sideOf(e)
      if (e.y) { this.above(e, S, side, R, add); continue }
      const a = c.nodeR[e.a] + 7, b = e.len - c.nodeR[e.b] - 7, main = S.main, kerb = e.w / 2 + 0.45, back = e.w / 2 + e.walk, twin = !!e.gap, park = e.name === 'Park Street'
      for (const sd of twin ? [-1] : [-1, 1]) {
        const green = (() => { const p = side(e, e.len / 2, sd, back + 8); return c.isGreen(p.x, p.z) })()
        for (let s = a + (sd > 0 ? 14 : 0), k = 0; s < b; s += main ? 28 : 24, k++) { const p = side(e, s, sd, kerb); if (main) { if (!twin || k % 2) add({ t: 'lamp', ...p, s: S.mix === 'express' ? 0.2 : R() }) } else if (sd > 0 || twin) { const n = side(e, Math.min(b, s + 24), sd, kerb); add({ t: 'pole', ...p, s: R(), a: n.x - p.x, b: n.z - p.z }) } }
        // Stalls, bins and parked vehicles, as thick on the ground as this street has them.
        const stall = 0.42 * S.stalls, still = 0.55 * S.parked
        for (let s = a + 4 + R() * 9; s < b; s += 6 + R() * 11) {
          const r = R(), kind = R(), p = side(e, s, sd, kerb + 0.5)
          if (green) { if (r < 0.05 + 0.08 * S.stalls) add({ t: 'tea', ...side(e, s, sd, back + 1), s: kind }); else if (r < 0.2) add({ t: 'bench', ...side(e, s, sd, back - 0.6), s: r }); continue }
          if (r < stall) { if (kind < 0.3 && e.walk > 1.4) add({ t: 'tea', ...p, s: kind }); else if (e.walk > 1.5) add({ t: 'hawker', ...p, s: kind }); continue }
          if (r < stall + 0.05) { add({ t: 'bin', ...p, s: r }); continue } if (r < stall + 0.05 + 0.04 * S.zone.shops) { add({ t: 'tube', ...p, s: r }); continue }
          if (r < stall + 0.1 + still && e.w > 6) {
            const old = S.mix === 'town', t = kind < (old ? 0.3 : 0.1) ? 'taxi' : kind < (old ? 0.55 : 0.6) ? 'car' : kind < (old ? 0.62 : 0.6) ? 'rickshaw' : kind < 0.7 ? 'auto' : kind < 0.8 ? 'scooter' : 'motorbike', two = t === 'scooter' || t === 'motorbike', o = side(e, s, sd, e.w / 2 - (two ? 0.8 : 1.05)), way = e.oneway ? 1 : -sd
            if (e.w > 7.5 || two || t === 'rickshaw') d.parked.push({ t: t === 'car' && R() > 0.65 ? 'nano' : t, x: o.x, z: o.z, ry: Math.atan2(p.dx * -way, p.dz * -way), s: R() })
          }
        }
        const free = (x: number, z: number) => !onForecourt(x, z, 5) && !this.avoid(x, z) && !atPandal(x, z, 2) && !c.isWater(x, z)
        if (green && main) for (let s = a + 10; s < b - 34; s += 46) line('rail', side(e, s, sd, back + 0.3), side(e, s + 36, sd, back + 0.3), 0, 1.05, 0.12)
        // Blue and white railings along the kerb, with gaps to step through.
        else if (S.rail && e.walk > 1.2) for (let s = a + 2; s < b - 10; s += 33) { if (R() > S.rail) continue; const t = Math.min(b - 2, s + 27); if ([0, 0.33, 0.67, 1].every((k) => { const p = side(e, s + (t - s) * k, sd, kerb - 0.15); return free(p.x, p.z) })) for (let u = s; u < t - 1; u += 9) line('krail', side(e, u, sd, kerb - 0.15), side(e, Math.min(t, u + 9), sd, kerb - 0.15), 0, 1) }
        if (!green) this.frontage(e, S, sd, a - 4, b + 4, back, side, line, free, R, add)
        // Hoardings stand on legs behind the pavement, turned towards whoever is coming.
        for (let s = a + 12 + R() * 50; s < b - 8; s += 62) if (R() < S.hoard * 0.62) {
          const o = side(e, s, sd, back + 4.2), w = 7 + R() * 3; if (c.blocked(o.x, o.z) || c.underDeck(o.x, o.z, 6) || !free(o.x, o.z)) continue; const h = c.nearest(o.x, o.z); if (h && h.d < h.edge.w / 2 + 2.5) continue
          const way = e.oneway ? 1 : -sd; add({ t: 'hoard', x: o.x, z: o.z, ry: Math.atan2(-o.dx * way, -o.dz * way) + (-sd * way) * 0.3, s: R(), a: w, b: 5 + R() * 3 })
        }
      }
      if (twin) this.median(e, S, a, b, line, R, add)
      if (S.gantry && b - a > 60) for (let s = a + 25 + R() * 40; s < b - 20; s += S.gantry) { const l = side(e, s, -1, e.w / 2 + 0.7), r = side(e, s, 1, e.w / 2 + 0.7); if (c.underDeck(l.x, l.z, 2) || c.underDeck(r.x, r.z, 2)) continue; add({ t: 'gantry', x: l.x, z: l.z, ry: Math.atan2(-l.dx, -l.dz), s: R(), a: r.x - l.x, b: r.z - l.z, two: !e.oneway }) }
      if (park) for (let s = a - 4; s < b + 4; s += 26) { const l = side(e, s, -1, back - 0.2), r = side(e, s, 1, back - 0.2); add({ t: 'festoon', x: l.x, z: l.z, ry: 0, s: R(), a: r.x - l.x, b: r.z - l.z }) }
    }
    for (const [x, z] of c.stops) { if (!mine(x, z)) continue; const h = c.nearest(x, z); if (h && !h.edge.y && h.d < h.edge.w / 2 + 14 && h.s > 8 && h.s < h.edge.len - 8) add({ t: 'stop', ...side(h.edge, h.s, h.edge.gap ? -1 : h.side || 1, h.edge.w / 2 + 1.35), s: hash(x) }) }
    nodes.forEach((n) => {
      const ls = c.links[n].filter((i) => !c.edges[i].y); q = n * 97 + 5
      if (ls.length < 3) return; const main = c.signalOf[n] >= 0
      ls.forEach((i, k) => {
        const e = c.edges[i], at = e.a === n ? c.nodeR[n] + 2.5 : e.len - c.nodeR[n] - 2.5, sd = e.a === n ? 1 : -1; if (e.len < 30) return
        const p = side(e, at, sd, e.w / 2 + 0.5); if (main && e.len >= 34 && !(e.oneway && e.a === n)) { const ry = Math.atan2(p.dx * sd, p.dz * sd); add({ t: 'signal', ...p, ry, s: e.w }); d.signals.push({ x: p.x, z: p.z, ry, n, e: i }) }
        const id = this.plates.findIndex(([x]) => x === e.name); if (id >= 0 && k % 2 === 0) { const o = side(e, at + sd * 5, -sd, e.w / 2 + e.walk - 0.5); add({ t: 'plate', ...o, s: id }) }
      })
    })
    for (const id of ['parkstreet', 'esplanade']) { const p = c.places.find((o) => o.id === id)!, h = Math.abs(p.x - d.x) < this.size / 2 + 60 && Math.abs(p.z - d.z) < this.size / 2 + 60 ? c.nearest(p.x - 25, p.z + 20) : null; if (h) { const s = side(h.edge, Math.min(h.edge.len - 20, Math.max(20, h.s)), 1, h.edge.w / 2 + h.edge.walk + 4), s2 = side(h.edge, Math.min(h.edge.len - 20, Math.max(20, h.s)), -1, h.edge.w / 2 + h.edge.walk + 4); add({ t: 'metro', ...(c.isGreen(s.x, s.z) ? s : s2), s: 0 }) } }
  }
}

/** Which direction board to hang: the place most nearly straight on from here. Places are in metres, east and south. */
const WAYS = [[1800, 1450], [120, -1130], [4750, 1340], [9300, -8000], [7300, -2600], [12000, -2900]]
function ahead(p: Prop, dx: number, dz: number) { let best = 0, most = -9; WAYS.forEach(([x, z], i) => { const u = x - p.x, v = z - p.z, l = Math.hypot(u, v), k = (u * dx + v * dz) / (l || 1) - (l < 500 ? 2 : l / 30000); if (k > most) { most = k; best = i } }); return best }

// Local axes for street furniture: +z faces the footpath side away from the road, x runs along the kerb.
function furniture(m: Mesher, f: Mesher, p: Prop, L: Lights, _plates: [string, string][]) {
  const y = p.y ?? 0.14, up = p.y ?? 0, bulb = (x: number, h: number, z: number, c: string, size: number) => { const k = new THREE.Color(c); L.bulbs.push(x, h + up, z); L.tint.push(k.r, k.g, k.b); L.size.push(size) }
  const out = (d: number) => [p.x - Math.sin(p.ry) * d, p.z - Math.cos(p.ry) * d] // toward the road
  m.glow = 0; m.push(p.x, y, p.z, p.ry)
  const post = (h: number, r = 0.075) => { for (let k = 0; k < h; k += 0.6) m.color(Math.round(k / 0.6) % 2 ? '#1d4fa3' : '#e9ecea').cyl(r, Math.min(0.6, h - k), 0, k, 0, 8) }
  switch (p.t) {
    case 'lamp': {
      m.color('#3b4650').lathe([[0.2, 0], [0.2, 0.3], [0.13, 0.5], [0.1, 0.9]], 10); post(2.4, 0.1); m.color('#dfe4e4').cyl(0.085, 5.2, 0, 2.4, 0, 8, 0.055)
      m.tube([[0, 7.4, 0], [0, 7.9, -0.3], [0, 8.05, -1.1], [0, 8.0, -1.9]], 0.045, 6); m.color('#cfd4d6').box(0.34, 0.12, 0.8, 0, 7.92, -2.1); m.color('#ffd9a0'); m.glow = 5; m.box(0.26, 0.04, 0.66, 0, 7.89, -2.1); m.glow = 0
      // Trident lamps, a Kolkata fixture since 2011.
      if (p.s > 0.3) for (const k of [-1, 0, 1]) { m.color('#1d4fa3').tube([[0, 3.9, 0], [k * 0.3, 4.1, 0], [k * 0.42, 4.5, 0]], 0.025, 5); m.color('#fff0d0'); m.glow = 1.3; m.ball(0.12, 0.2, 0.12, k * 0.42, 4.68, 0, 8, 6); m.glow = 0 }
      const [x, z] = out(2.1); L.pools.push(x, z, p.y ? 4 : 9.5, up * 2 - ((up * 2) % 2)); bulb(x, 7.95, z, '#ffb765', 2.6); break
    }
    case 'lamp2': { // two arms over the two carriageways
      const crown = p.s === 2; m.color(crown ? '#2d3a44' : '#8d979c').cyl(0.16, 0.5, 0, 0, 0, 10).cyl(0.1, 8.6, 0, 0.4, 0, 8, 0.07); for (const k of crown ? [-1, 1, -0.6, 0.6] : [-1, 1]) m.tube([[0, crown ? 8.2 : 8.7, 0], [crown && Math.abs(k) < 1 ? 0.5 : 0, 9.05, k * 0.7], [crown && Math.abs(k) < 1 ? 0.9 : 0, 9.1, k * 1.8]], 0.045, 5)
      for (const k of [-1, 1]) { m.color('#cfd4d6').box(0.3, 0.12, 0.8, 0, 9.02, k * 2.1); m.color('#ffd9a0'); m.glow = 5; m.box(0.22, 0.04, 0.66, 0, 8.99, k * 2.1); m.glow = 0; const x = p.x + Math.sin(p.ry) * k * 2.4, z = p.z + Math.cos(p.ry) * k * 2.4; L.pools.push(x, z, p.y ? 5 : 9.5, up * 2 - ((up * 2) % 2)); bulb(x, 9, z, '#ffb765', 2.6) }
      if (p.s > 0.3 && !crown) { for (const k of [-1, 1]) { m.color('#6d5138').lathe([[0.06, 0], [0.26, 0.2], [0.28, 0.32]], 8, 0, 3.0, k * 0.34); m.color('#3f7a3a').ball(0.36, 0.26, 0.36, 0, 3.42, k * 0.34, 7, 4) } m.color('#1f62ad').box(0.34, 0.6, 0.3, 0, 0.9, 0) }
      if (p.s === 1) { m.color('#fff'); m.glow = 0.8; for (const f of [1, -1]) { m.push(0, 0, 0, f > 0 ? Math.PI / 2 : -Math.PI / 2); m.quad([-0.62, 4.5, 0.12], [0.62, 4.5, 0.12], [0.62, 5.5, 0.12], [-0.62, 5.5, 0.12], guideUV(6)); m.pop() } m.glow = 0 } break
    }
    case 'hoard': { // a = width, b = height of the legs
      const w = p.a!, h = p.b!, t = w * 0.5, uv = boardUV(Math.floor(p.s * 6)); m.color('#5a6166'); for (const x of [-w * 0.32, w * 0.32]) m.cyl(0.17, h + t, x, 0, -0.16, 7); for (let k = 0; k < 5; k++) m.box(w, 0.09, 0.09, 0, h + (k * t) / 4, -0.12); for (let k = 0; k < 6; k++) m.box(0.08, t, 0.08, -w / 2 + ((k + 0.5) * w) / 6, h, -0.16)
      m.color('#3b4145').box(w + 0.24, 0.12, 0.5, 0, h - 0.1, -0.12).box(w + 0.24, 0.12, 0.5, 0, h + t, -0.12); m.color('#fff'); m.glow = 0.9; m.quad([-w / 2, h, 0.05], [w / 2, h, 0.05], [w / 2, h + t, 0.05], [-w / 2, h + t, 0.05], uv); m.glow = 0; m.color('#fff'); m.glow = 0.9; m.quad([w / 2, h, -0.3], [-w / 2, h, -0.3], [-w / 2, h + t, -0.3], [w / 2, h + t, -0.3], boardUV(Math.floor(p.s * 6 + 1 + ((p.s * 97) % 1) * 4) % 6)); m.glow = 0
      m.color('#8b9296'); for (let k = 0; k < 4; k++) { const x = -w / 2 + ((k + 0.5) * w) / 4; m.box(0.05, 0.05, 1, x, h + t + 0.1, 0.5).box(0.26, 0.14, 0.2, x, h + t + 0.02, 1) } break
    }
    case 'gantry': { // a lattice beam over the road, with boards hung on it
      m.pop(); const l = Math.hypot(p.a!, p.b!), ry = Math.atan2(-p.b!, p.a!), H = 5.9; m.push(p.x, y - (p.y ? 0 : 0.14), p.z, ry); m.color('#6f8794'); for (const x of [0, l]) { for (const z of [-0.3, 0.3]) m.box(0.12, H + 1.1, 0.12, x, 0, z); for (let k = 0.5; k < H; k += 0.9) m.box(0.06, 0.06, 0.6, x, k, 0) }
      for (const z of [-0.3, 0.3]) for (const h of [H, H + 1]) m.box(l, 0.1, 0.1, l / 2, h, z); const n = Math.round(l / 1.1); for (let k = 0; k < n; k++) for (const z of [-0.3, 0.3]) m.tube([[(k * l) / n, H + (k % 2), z], [((k + 1) * l) / n, H + ((k + 1) % 2), z]], 0.035, 4, false)
      // Boards face whoever is driving towards them.
      const lead = Math.cos(ry - p.ry) > 0 ? 1 : -1, face = (x: number, w: number, h: number, uv: number[], flip = lead) => { const z = 0.42 * flip, a = flip > 0 ? x - w / 2 : x + w / 2, b = flip > 0 ? x + w / 2 : x - w / 2; m.color('#fff'); m.glow = 0.9; m.quad([a, H - 0.5, z], [b, H - 0.5, z], [b, H - 0.5 + h, z], [a, H - 0.5 + h, z], uv); m.glow = 0; m.color('#7c868c'); m.quad([b, H - 0.5, z - 0.03 * flip], [a, H - 0.5, z - 0.03 * flip], [a, H - 0.5 + h, z - 0.03 * flip], [b, H - 0.5 + h, z - 0.03 * flip]) }
      face(l * 0.3, 3.4, 1.7, guideUV(ahead(p, -Math.sin(p.ry), -Math.cos(p.ry)))); face(l * 0.72, 3.4, 1.7, p.s < 0.5 ? boardUV(4) : boardUV(Math.floor(p.s * 6))); if (p.two) { face(l * 0.72, 3.4, 1.7, guideUV(ahead(p, Math.sin(p.ry), Math.cos(p.ry))), -lead); face(l * 0.3, 3.4, 1.7, boardUV(Math.floor(p.s * 12) % 6), -lead) } break
    }
    case 'krail': { m.pop(); m.push(p.x, y - 0.02, p.z, Math.atan2(-p.b!, p.a!)); const l = Math.hypot(p.a!, p.b!), n = Math.max(1, Math.round(l / 1.8)), w = l / n; for (let k = 0; k <= n; k++) m.color('#1f5fae').box(0.09, 1.02, 0.09, k * w, 0, 0); m.color('#c9d8e4').box(l, 0.05, 0.05, l / 2, 0.88, 0).box(l, 0.05, 0.05, l / 2, 0.16, 0); f.push(p.x, y - 0.02, p.z, Math.atan2(-p.b!, p.a!)).color('#c9d8e4'); for (let k = 0.5; k < l / 0.17; k++) { const x = k * 0.17; f.quad([x - 0.02, 0.18, 0.012], [x + 0.02, 0.18, 0.012], [x + 0.02, 0.9, 0.012], [x - 0.02, 0.9, 0.012]); f.quad([x + 0.02, 0.18, -0.012], [x - 0.02, 0.18, -0.012], [x - 0.02, 0.9, -0.012], [x + 0.02, 0.9, -0.012]) } f.pop(); if (p.s) m.color('#b9b5aa').box(l, 0.24, 0.3, l / 2, -0.06, 0); break }
    case 'wall': {
      m.pop(); m.push(p.x, 0.06, p.z, Math.atan2(-p.b!, p.a!)); const l = Math.hypot(p.a!, p.b!), k = Math.floor(p.s * 7), [body, band] = [['#d9c9a4', '#8a4a3a'], ['#e9e6dc', '#1f5fae'], ['#c98d6a', '#a4644a'], ['#e6dfcd', '#7d8a5c'], ['#a9654c', '#a9654c'], ['#ddd5c2', '#b9a98c'], ['#dfe6ea', '#2a5cab']][k], h = 1.75 + (p.s * 7 - k) * 0.35
      m.color(body).box(l, h, 0.18, l / 2); m.color(band).box(l + 0.01, 0.5, 0.2, l / 2); m.color('#cfc6b2').box(l + 0.02, 0.09, 0.32, l / 2, h, 0); m.color(body, 0.95); for (let q = 0; q <= Math.round(l / 3); q++) m.box(0.3, h + 0.16, 0.3, (q * l) / Math.max(1, Math.round(l / 3)), 0, 0)
      // Stains run down from the coping, and somebody has painted a shop's name along one panel in four.
      const panels = Math.max(1, Math.round(l / 3)), pw = l / panels; for (let q = 0; q < panels; q++) { const r = hash(p.s * 53 + q * 7.1 + p.x), x = (q + 0.5) * pw; for (const f of [1, -1]) { const z = f * 0.105, a = x - f * (pw / 2 - 0.2), b = x + f * (pw / 2 - 0.2); if (r < 0.24 && pw > 2) { m.color('#fff', 0.92); m.quad([x - f * 1.15, 0.6, z], [x + f * 1.15, 0.6, z], [x + f * 1.15, Math.min(h - 0.1, 1.72), z], [x - f * 1.15, Math.min(h - 0.1, 1.72), z], signUV(1 + Math.floor(r * 66))) } else if (r > 0.45) { m.color(body, 0.72 + r * 0.16); m.quad([a, h - 0.2 - r * 0.5, z], [b, h - 0.15 - (1 - r) * 0.9, z], [b, h, z], [a, h, z]) } } }
      if (k % 3 === 0) { m.color('#3f4a4c'); m.box(l, 0.04, 0.04, l / 2, h + 0.55, 0); f.push(p.x, 0.06, p.z, Math.atan2(-p.b!, p.a!)).color('#3f4a4c'); for (let q = 0.5; q < l / 0.3; q++) f.box(0.025, 0.5, 0.025, q * 0.3, h + 0.08, 0); f.pop() }
      break
    }
    case 'gate': { const c = ['#2f5b45', '#3a4650', '#6b2f24', '#1f5fae'][Math.floor(p.s * 4)]; m.color('#ddd5c2'); for (const x of [-2.05, 2.05]) m.box(0.5, 2.3, 0.5, x).box(0.62, 0.14, 0.62, x, 2.3); m.color(c); for (const x of [-0.92, 0.92]) { m.box(1.78, 0.07, 0.06, x, 0.12).box(1.78, 0.07, 0.06, x, 1.0).box(1.78, 0.07, 0.06, x, 1.85); for (let k = 0; k < 10; k++) m.box(0.035, 1.95, 0.035, x - 0.86 + k * 0.19, 0.06) ; m.box(1.7, 0.7, 0.03, x, 0.18) } break }
    case 'shack': {
      const k = Math.floor(p.s * 16), tin = ['#7f8a8c', '#8a6a52', '#2a66ad', '#6d7a72'][k % 4], body = ['#3f7fae', '#5f8a6a', '#b9a98c', '#8f5a3c', '#7f8f99'][k % 5], shut = p.s * 16 - k < 0.22
      m.color(body).box(2.7, 2.3, 0.08, 0, 0, 0.9).box(0.08, 2.3, 1.8, -1.32).box(0.08, 2.3, 1.8, 1.32); m.color(tin); m.quad([-1.5, 2.25, -1.55], [1.5, 2.25, -1.55], [1.5, 2.62, 1], [-1.5, 2.62, 1]); m.color(tin, 0.6); m.quad([-1.5, 2.6, 1], [1.5, 2.6, 1], [1.5, 2.23, -1.55], [-1.5, 2.23, -1.55])
      if (shut) { m.color('#6f7f8a').box(2.6, 2.1, 0.06, 0, 0, -0.86); m.color('#4b5963'); for (let q = 0; q < 9; q++) m.box(2.6, 0.03, 0.08, 0, 0.2 + q * 0.22, -0.87) } else {
        m.color('#7a5c3a').box(2.6, 0.85, 0.5, 0, 0, -0.6); f.push(p.x, y, p.z, p.ry); for (let q = 0; q < 16; q++) { const h = hash(p.s * 71 + q); f.color(new THREE.Color().setHSL((h * 5.3) % 1, 0.55, 0.32 + h * 0.25).getHex()).box(0.26, 0.12 + h * 0.2, 0.3, -1.12 + (q % 8) * 0.32, q < 8 ? 0.85 : 1.5, q < 8 ? -0.6 : 0.6) } f.pop(); m.color('#5a4632').box(2.5, 0.05, 0.4, 0, 1.45, 0.6); m.color('#eef6ff'); m.glow = 5; m.ball(0.06, 0.1, 0.06, 0, 2.1, -0.2, 6, 4); m.glow = 0; L.pools.push(...(out(1.2) as [number, number]), 3.2, 1)
      }
      m.color('#fff'); m.glow = 1; m.quad([1.3, 1.95, -1.5], [-1.3, 1.95, -1.5], [-1.3, 2.42, -1.42], [1.3, 2.42, -1.42], signUV(1 + k)); m.glow = 0; break
    }
    case 'shrub': { m.pop(); m.push(p.x, 0.06, p.z, Math.atan2(-p.b!, p.a!)); const l = Math.hypot(p.a!, p.b!); for (let x = 0.6; x < l; x += 1.5) { const h = hash(p.s * 31 + x); m.color(['#4f7a3c', '#5f8a45', '#3f6b38', '#7a9048'][Math.floor(h * 4)]).ball(0.75 + h * 0.3, 0.42 + h * 0.3, 0.6, x, 0.36, h * 0.3, 7, 4); if (h > 0.72) m.color(['#d8437a', '#e9a13a', '#f2efe6'][Math.floor(h * 30) % 3]).ball(0.3, 0.2, 0.3, x + 0.2, 0.86, 0.1, 5, 3) } break }
    case 'roadsign': m.color('#8d979c').cyl(0.04, 2.6, 0, 0, 0, 6); m.color('#fff'); m.glow = 0.4; m.quad([0.6, 1.9, -0.05], [-0.6, 1.9, -0.05], [-0.6, 2.5, -0.05], [0.6, 2.5, -0.05], guideUV(7)); m.glow = 0; break
    case 'pole': {
      m.color('#8b8d88').cyl(0.1, 7.6, 0, 0, 0, 7, 0.07); m.color('#5b5e5c').box(1.2, 0.08, 0.08, 0, 7, 0).box(0.42, 0.6, 0.26, 0, 2.6, 0.16); m.color('#4c4f4e').box(0.05, 0.05, 1.1, 0, 5.8, -0.5); m.color('#fff0cc'); m.glow = 4; m.ball(0.13, 0.13, 0.13, 0, 5.7, -1.05, 8, 5); m.glow = 0
      m.color('#26282a'); for (let k = 0; k < 4; k++) m.tube(Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * 6.28; return [0.05 + Math.cos(a) * (0.2 + k * 0.05), 4.6 + k * 0.3 + Math.sin(a) * (0.24 + k * 0.04), 0.12] }), 0.012, 4, false)
      m.pop(); m.push(p.x, y, p.z); if (Math.hypot(p.a!, p.b!) > 5) for (let k = 0; k < 7; k++) { const h = 7.05 - Math.floor(k / 2) * 0.42, o = (k % 2 ? 0.4 : -0.4) * (k < 3 ? 1 : 0.15), sag = 0.35 + hash(p.s * 90 + k) * 0.8; m.tube(Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [p.a! * t + o, h - Math.sin(t * Math.PI) * sag, p.b! * t] }), 0.014, 3, false) }
      const [x, z] = out(1.05); L.pools.push(x, z, 6.5, 0); bulb(x, 5.85, z, '#ffc98a', 1.8); break
    }
    case 'tea': {
      m.color('#1f5fa8'); m.quad([-1.3, 2.15, 1.1], [1.3, 2.15, 1.1], [1.3, 2.5, -0.9], [-1.3, 2.5, -0.9]); m.color('#174a85'); m.quad([-1.3, 2.49, -0.9], [1.3, 2.49, -0.9], [1.3, 2.14, 1.1], [-1.3, 2.14, 1.1])
      m.color('#7a5c3a'); for (const [a, b] of [[-1.2, 1], [1.2, 1], [-1.2, -0.8], [1.2, -0.8]]) m.cyl(0.035, 2.4, a, 0, b, 6)
      m.color('#8a5a34').box(1.9, 0.8, 0.7, 0, 0, -0.3); m.color('#a8794d').box(2, 0.05, 0.8, 0, 0.8, -0.3); m.color('#8f9698').lathe([[0.22, 0], [0.24, 0.14], [0.17, 0.26], [0.05, 0.3], [0, 0.34]], 12, -0.5, 0.98, -0.3); m.color('#c2502c').cyl(0.2, 0.14, -0.5, 0.85, -0.3, 10); m.color('#b9683d'); for (let i = 0; i < 12; i++) m.lathe([[0.03, 0], [0.045, 0.09]], 7, 0.1 + (i % 4) * 0.12, 0.85 + Math.floor(i / 8) * 0.09, -0.5 + (Math.floor(i / 4) % 2) * 0.13); m.color('#d8ccb0'); for (let i = 0; i < 3; i++) m.cyl(0.09, 0.26, 0.55 + i * 0.2, 0.85, -0.1, 9)
      m.color('#6f4b2d').box(1.7, 0.07, 0.32, 0, 0.42, 1.0); for (const a of [-0.7, 0.7]) m.box(0.07, 0.42, 0.28, a, 0, 1.0); m.color('#fff'); m.glow = 1; m.quad([0.7, 1.9, -0.93], [-0.7, 1.9, -0.93], [-0.7, 2.4, -0.93], [0.7, 2.4, -0.93], signUV(31)); m.glow = 5; m.color('#fff1c8').ball(0.07, 0.09, 0.07, 0, 1.95, 0, 7, 5); m.glow = 0; L.pools.push(p.x, p.z, 4, 1); bulb(p.x, 2.1, p.z, '#ffd9a0', 1.3); break
    }
    case 'hawker': {
      const c = ['#c23b2b', '#1f5fa8', '#e0a92e', '#2f7d55'][Math.floor(p.s * 37) % 4]; m.color(c); m.quad([-1.5, 2.2, 1.1], [1.5, 2.2, 1.1], [1.5, 2.45, -0.8], [-1.5, 2.45, -0.8]); m.color(c, 0.6); m.quad([-1.5, 2.44, -0.8], [1.5, 2.44, -0.8], [1.5, 2.19, 1.1], [-1.5, 2.19, 1.1]); m.color('#7a5c3a'); for (const a of [-1.4, 1.4]) for (const b of [-0.7, 1]) m.box(0.05, 2.4, 0.05, a, 0, b); m.color('#8a6b48').box(2.8, 0.75, 1, 0, 0, 0)
      f.push(p.x, y, p.z, p.ry); for (let i = 0; i < 22; i++) { const h = hash(p.s * 100 + i); f.color(new THREE.Color().setHSL(h * 7.7 % 1, 0.6, 0.3 + hash(i) * 0.3).getHex()).box(0.22, 0.1 + h * 0.18, 0.28, -1.25 + (i % 11) * 0.25, 0.75, -0.25 + Math.floor(i / 11) * 0.42) } f.pop(); for (let i = 0; i < 8; i++) { m.color(new THREE.Color().setHSL(hash(p.s * 50 + i), 0.55, 0.4).getHex()).box(0.28, 0.7, 0.04, -1.2 + i * 0.34, 1.6, -0.6) } m.glow = 5; m.color('#eef6ff').ball(0.06, 0.1, 0.06, 0.4, 2.1, 0.2, 6, 5); m.glow = 0; L.pools.push(p.x, p.z, 3.6, 1); break
    }
    case 'bin': m.color('#2f7d55').lathe([[0.2, 0], [0.26, 0.75], [0.28, 0.76], [0.28, 0.8]], 10); m.color('#1f5fa8').lathe([[0.2, 0], [0.26, 0.75], [0.28, 0.8]], 10, 0.62); break
    case 'tube': m.color('#d9a514').cyl(0.08, 0.9, 0, 0, 0, 8).cyl(0.11, 0.3, 0, 0.9, 0, 8); m.tube([[0, 0.8, 0], [0, 0.8, 0.25], [0, 0.65, 0.32]], 0.04, 6); m.tube([[0, 1.2, 0], [0, 1.25, -0.3], [0, 0.75, -0.6]], 0.03, 5); m.color('#97917f').box(1, 0.1, 1, 0, 0, 0.2); break
    case 'bench': m.color('#d7d3c6').box(1.7, 0.09, 0.45, 0, 0.42, 0).box(1.7, 0.45, 0.07, 0, 0.55, 0.22).box(0.12, 0.42, 0.4, -0.65).box(0.12, 0.42, 0.4, 0.65); break
    case 'stop': m.color('#dfe4e6'); for (const a of [-2, 2]) m.cyl(0.05, 2.7, a, 0, 0.6, 8); m.color('#1b4f9c').box(4.6, 0.12, 1.7, 0, 2.7, 0.1); m.color('#cdd6d8').box(4.2, 1.6, 0.05, 0, 0.7, 0.75); m.color('#8d9a9f').box(3.4, 0.06, 0.4, 0, 0.5, 0.4); m.color('#fff'); m.glow = 1.2; m.quad([1.9, 0.9, 0.7], [-0.2, 0.9, 0.7], [-0.2, 2.0, 0.7], [1.9, 2.0, 0.7], signUV(1 + Math.floor(p.s * 16))); m.glow = 0; L.pools.push(p.x, p.z, 4, 1); break
    case 'signal': post(3.4, 0.07); m.color('#22272a').box(0.3, 0.95, 0.22, 0, 3.4, 0); break
    case 'plate': { const uv = signUV(17 + p.s); m.color('#30363a').cyl(0.035, 2.3, -0.55, 0, 0, 6).cyl(0.035, 2.3, 0.55, 0, 0, 6); m.color('#fff'); m.glow = 0.35; for (const f of [1, -1]) { m.push(0, 0, 0, f > 0 ? 0 : Math.PI); m.quad([-0.75, 1.65, 0.05], [0.75, 1.65, 0.05], [0.75, 2.4, 0.05], [-0.75, 2.4, 0.05], uv); m.pop() } m.glow = 0; break }
    case 'metro': m.color('#d9d4c6').box(0.3, 1.1, 5, -1.9).box(0.3, 1.1, 5, 1.9).box(4.1, 1.1, 0.3, 0, 0, 2.5); m.color('#2b2f33').box(3.5, 0.02, 4.6, 0, 0.01, 0); m.color('#8fa3ad').box(4.4, 0.15, 5.6, 0, 2.9, 0); m.color('#5d6b73'); for (const a of [-1.9, 1.9]) for (const b of [-2.4, 2.4]) m.box(0.12, 2.9, 0.12, a, 0, b); m.color('#fff'); m.glow = 1.6; m.quad([1.5, 3.05, -2.85], [-1.5, 3.05, -2.85], [-1.5, 4.0, -2.85], [1.5, 4.0, -2.85], signUV(30)); m.quad([-1.5, 3.05, -2.8], [1.5, 3.05, -2.8], [1.5, 4, -2.8], [-1.5, 4, -2.8], signUV(30)); m.glow = 0; break
    case 'rail': { m.pop(); m.push(p.x, 0.08, p.z, Math.atan2(-p.b!, p.a!)); const l = Math.hypot(p.a!, p.b!); for (let k = 0; k <= l + 0.01; k += 1.8) { m.color(Math.round(k / 1.8) % 2 ? '#1d4fa3' : '#edf0ee').box(0.12, 1.05, 0.12, k, 0, 0) } for (let k = 0; k < l - 0.1; k += 1.8) { m.color(Math.round(k / 1.8) % 2 ? '#edf0ee' : '#1d4fa3').box(1.7, 0.06, 0.05, k + 0.9, 0.86, 0).box(1.7, 0.06, 0.05, k + 0.9, 0.28, 0) } break }
    case 'festoon': {
      m.pop(); m.push(p.x, 0, p.z); const l = Math.hypot(p.a!, p.b!), pal = ['#ffcf6b', '#ff5a4d', '#7be08a', '#6fb4ff', '#ffffff']; m.color('#2a2c2e').cyl(0.06, 7.4, 0, 0, 0, 6).cyl(0.06, 7.4, p.a!, 0, p.b!, 6); m.tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [p.a! * t, 7.2 - Math.sin(t * Math.PI) * 0.9, p.b! * t] }), 0.012, 3, false)
      const n = Math.round(l / 0.42); for (let i = 1; i < n; i++) { const t = i / n; for (let d = 0; d < 1 + ((i * 7) % 4); d++) bulb(p.x + p.a! * t, 7.15 - Math.sin(t * Math.PI) * 0.9 - d * 0.34, p.z + p.b! * t, p.s < 0.55 ? '#ffd58a' : pal[(i + d) % 5], 0.42) }
      if (p.s > 0.66) { const r = Math.atan2(-p.b!, p.a!); m.pop(); m.push(p.x + p.a! / 2, 5.15, p.z + p.b! / 2, r); m.color('#fff'); m.glow = 1.5; m.quad([-1.7, 0, 0.03], [1.7, 0, 0.03], [1.7, 1.2, 0.03], [-1.7, 1.2, 0.03], signUV(29)); m.quad([1.7, 0, -0.03], [-1.7, 0, -0.03], [-1.7, 1.2, -0.03], [1.7, 1.2, -0.03], signUV(29)); m.glow = 0 } break
    }
  }
  m.pop()
}
