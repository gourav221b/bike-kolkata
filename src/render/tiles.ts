import * as THREE from 'three'
import { type Building, type City, type Edge, hash } from '../core/city'
import { Mesher } from './mesher'
import { KIND } from './materials'
import { LAYER, signUV } from './paint'
import { onForecourt } from '../sim/errands'
import { atPandal } from '../sim/days'

export type PropType = 'lamp' | 'pole' | 'tea' | 'hawker' | 'bin' | 'tube' | 'bench' | 'stop' | 'signal' | 'plate' | 'metro' | 'festoon' | 'rail'
export interface Prop { t: PropType; x: number; z: number; ry: number; s: number; a?: number; b?: number; y?: number }
export interface Parked { t: 'taxi' | 'car' | 'nano' | 'cart' | 'rickshaw' | 'auto' | 'scooter' | 'motorbike'; x: number; z: number; ry: number; s: number }
export interface Lights { pools: number[]; bulbs: number[]; tint: number[]; size: number[] }
interface Signal { x: number; z: number; ry: number; n: number; e: number }
/** Everything standing about in one block. */
export interface Dressing { x: number; z: number; fixed: Prop[]; parked: Parked[]; lamps: { x: number; y: number; z: number }[]; signals: Signal[] }
interface Tile { block: string; done?: boolean; x: number; z: number; ground?: THREE.Mesh; walls?: THREE.Mesh; blds: Building[]; props: Prop[]; near?: THREE.Group; nearGeo: THREE.BufferGeometry[] }

const PLASTER = ['#ffffff', '#fff1d8', '#ffdccb', '#dff0dc', '#d6e8f4', '#ffffff', '#f7cdb4', '#eef0f2', '#c4e0dc', '#ffe0a8', '#e8d6ee']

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
  constructor(private city: City, private ground: THREE.Material, private wall: THREE.Material, private solid: THREE.Material, private pool: THREE.Material, private bulb: THREE.Material) {
    this.size = city.tile * city.block
    // Street signs: the longest streets in the old centre, and the longest of the new roads out east.
    const count = new Map<string, number>(); for (const e of city.edges) if (e.name && e.bn) count.set(e.name, (count.get(e.name) ?? 0) + e.len)
    const far = (n: string) => city.edges.filter((e) => e.name === n).every((e) => e.pts[0] > 3000), top = [...count].sort((a, b) => b[1] - a[1]), east = top.filter(([n]) => far(n)).slice(0, 4), old = top.filter(([n]) => !far(n)).slice(0, 8)
    this.plates = [...old, ...east].map(([n]) => [n, city.edges.find((e) => e.name === n)!.bn])
  }

  /** Lays out one block once its neighbours are known: posts, stalls and parked cars, and which tile each building is in. */
  dress(block: string, buildings: Building[]): Dressing {
    const T = this.city.tile, n = this.city.block, [bi, bj] = block.split('_').map(Number), c = this.city
    for (let i = bi * n; i < (bi + 1) * n; i++) for (let j = bj * n; j < (bj + 1) * n; j++) if (c.tiles[`${i},${j}`] && !this.map.has(`${i},${j}`)) this.map.set(`${i},${j}`, { block, x: (i + 0.5) * T, z: (j + 0.5) * T, blds: [], props: [], nearGeo: [] })
    const tile = (x: number, z: number) => this.map.get(`${Math.floor(x / T)},${Math.floor(z / T)}`)
    for (const b of buildings) tile(b.x, b.z)?.blds.push(b)
    const d: Dressing = { x: (bi + 0.5) * this.size, z: (bj + 0.5) * this.size, fixed: [], parked: [], lamps: [], signals: [] }
    // A street that crosses into the next block is worked out for both, and each keeps what stands inside it.
    const S = this.size, x0 = bi * S, z0 = bj * S, mine = (x: number, z: number) => x >= x0 && x < x0 + S && z >= z0 && z < z0 + S
    const nodes: number[] = []; c.nodes.forEach(([x, z], k) => { if (x > x0 - 40 && x < x0 + S + 40 && z > z0 - 40 && z < z0 + S + 40) nodes.push(k) })
    this.furnish(c.edgesIn(x0 - 15, z0 - 15, x0 + S + 15, z0 + S + 15), nodes, mine, d, (p) => {
      if (!mine(p.x, p.z)) return
      if (!p.y && (c.blocked(p.x, p.z) || onForecourt(p.x, p.z, 4) || atPandal(p.x, p.z, 1))) return
      if (p.t === 'hawker' && hash(p.s * 31) < 0.5) { d.parked.push({ t: 'cart', x: p.x, z: p.z, ry: p.ry + Math.PI, s: p.s }); return }
      if (!p.y && (p.t === 'lamp' || p.t === 'pole' || p.t === 'festoon' || p.t === 'stop' || p.t === 'signal') && c.underDeck(p.x, p.z, p.t === 'signal' ? -0.5 : 1)) return
      const t = tile(p.x, p.z); if (!t) return; t.props.push(p); if (!p.y) d.fixed.push(p); if (p.t === 'lamp') d.lamps.push({ x: p.x - Math.sin(p.ry) * 2, y: p.y ?? 0, z: p.z - Math.cos(p.ry) * 2 })
    })
    d.signals = d.signals.filter((p) => mine(p.x, p.z)); d.parked = d.parked.filter((p) => mine(p.x, p.z) && !onForecourt(p.x, p.z, 9) && !this.avoid(p.x, p.z)) // keep the way in clear
    this.blocks.set(block, d); this.at = { x: 1e9, z: 1e9 }; return d
  }
  private gather(x: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 60) return; this.at = { x, z }; this.version++
    const near = [...this.blocks.values()].filter((b) => Math.max(Math.abs(b.x - x), Math.abs(b.z - z)) < this.size / 2 + 420)
    this.parked = near.flatMap((b) => b.parked); this.fixed = near.flatMap((b) => b.fixed); this.lampPosts = near.flatMap((b) => b.lamps); this.signals = near.flatMap((b) => b.signals)
  }

  private *wanted(x: number, z: number, r: number) { for (const [k, t] of this.map) if (!t.done && Math.hypot(t.x - x, t.z - z) < r) yield [k, t] as const }
  private raise(k: string, t: Tile) { this.makeGround(t, k); if (t.blds.length) this.makeWalls(t); t.done = true }
  /** Builds all the ground and walls within r metres, a tile at a time. */
  *build(x: number, z: number, r: number) { const all = [...this.wanted(x, z, r)]; let n = 0; for (const [k, t] of all) { this.raise(k, t); yield ++n / all.length } }

  update(x: number, z: number, seen: number) {
    this.gather(x, z); if (this.frame++ % 3) return
    let best: Tile | null = null, bd = 290, soon: string | null = null, sd = seen
    for (const [k, t] of this.map) {
      const d = Math.hypot(t.x - x, t.z - z)
      if (t.near && d > 360) { this.group.remove(t.near); t.nearGeo.forEach((g) => g.dispose()); t.near = undefined; t.nearGeo = [] }
      if (t.done && d > seen + 330) { for (const m of [t.ground, t.walls]) if (m) { this.group.remove(m); m.geometry.dispose() } t.ground = t.walls = undefined; t.done = false; continue }
      if (!t.near && d < bd) { bd = d; best = t } if (!t.done && d < sd) { sd = d; soon = k }
    }
    if (best && (sd > 320 || this.frame % 2)) this.makeNear(best); else if (soon) this.raise(soon, this.map.get(soon)!)
    return best ?? soon
  }

  private makeGround(t: Tile, key: string) {
    const data = this.city.tiles[key]; if (!data) return
    const pos: number[] = [], nor: number[] = [], kind: number[] = [], idx: number[] = [], T = this.city.tile, x0 = t.x - T / 2, z0 = t.z - T / 2
    const onEdge = (a: number, lo: number) => Math.abs(a - lo) < 0.06 || Math.abs(a - lo - T) < 0.06
    const v = (x: number, y: number, z: number, nx: number, ny: number, nz: number, k: number, s = 0) => { pos.push(x, y, z); nor.push(nx, ny, nz); kind.push(k, s); return pos.length / 3 - 1 }
    const flat = (polys: number[][][], y: number, k: number) => {
      for (const rings of polys) {
        const loops = rings.map((r) => { const o: THREE.Vector2[] = []; for (let i = 0; i < r.length; i += 2) o.push(new THREE.Vector2(r[i] / 10, r[i + 1] / 10)); return o })
        const base = pos.length / 3; loops.flat().forEach((p) => v(p.x, y, p.y, 0, 1, 0, k))
        const all = loops.flat()
        for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(loops[0], loops.slice(1))) { const A = all[a], B = all[b], D = all[c]; ((B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) > 0) ? idx.push(base + a, base + c, base + b) : idx.push(base + a, base + b, base + c) }
      }
    }
    flat(data.r, 0, KIND.road); flat(data.w, 0.14, KIND.walk); flat(data.g, 0.08, KIND.grass); flat(data.p, 0.1, KIND.plot)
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
      if (e.y || e.w < 8) continue
      const s0 = c.nodeR[e.a] + 5, s1 = e.len - c.nodeR[e.b] - 5
      for (let s = s0 + 5; s < s1 - 5; s += 6) { const p = c.at(e, s); if (Math.hypot(p.x - t.x, p.z - t.z) > T) continue
        if (e.w > 20 && !e.oneway) { for (const o of [-0.18, 0.18]) stripe(p.x - p.dz * o, p.z + p.dx * o, p.dx, p.dz, 6.05, 0.12, 1); for (const o of [-e.w / 4, e.w / 4]) stripe(p.x - p.dz * o, p.z + p.dx * o, p.dx, p.dz, 2.6, 0.13) } else stripe(p.x, p.z, p.dx, p.dz, 2.6, 0.13) }
      if (e.len > 34) for (const [n, s] of [[e.a, s0 - 1.5], [e.b, s1 + 1.5]] as const) if (c.signalOf[n] >= 0) { const p = c.at(e, s); for (let o = -e.w / 2 + 0.8; o < e.w / 2 - 0.4; o += 1.05) stripe(p.x - p.dz * o, p.z + p.dx * o, p.dx, p.dz, 3.2, 0.5) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 2)); g.setIndex(idx); g.computeBoundingSphere()
    t.ground = new THREE.Mesh(g, this.ground); t.ground.receiveShadow = true; t.ground.matrixAutoUpdate = false; this.group.add(t.ground)
  }

  /** The few buildings drawn after photographs. */
  private own(b: Building) { return b.style ? OWN[b.style] : undefined }
  /** What a building looks like, the same every time it is asked. */
  private look(b: Building) {
    const s = b.seed, floors = Math.max(1, Math.round((b.h - 0.7) / 3.5)), park = Math.abs(b.x - 150) < 160 && b.z > -1400
    const own = this.own(b); const g = own?.ground ?? 4.2, storey = own?.storey ?? 3.5, top = g + (floors - 1) * storey; if (own) return { floors, g, storey, top, sheer: false, layer: LAYER[own.layer], tint: own.tint, base: own.base === 'shops' ? LAYER.shops + Math.floor(hash(s * 57) * 4) : LAYER[own.base] }
    let layer = floors > 7 ? (s < 0.42 ? LAYER.glass : LAYER.office) : floors > 4 ? [LAYER.office, LAYER.deco, LAYER.flats, LAYER.white][Math.floor(s * 4)] : [LAYER.ochre, LAYER.white, LAYER.brick, LAYER.deco, LAYER.flats, LAYER.ochre, LAYER.white][Math.floor(s * 7)]
    if (park && floors < 5 && s > 0.5) layer = LAYER.white
    const neu = b.x > 7600; if (neu && !b.style) layer = floors > 9 ? (s < 0.72 ? LAYER.flats : LAYER.office) : [LAYER.flats, LAYER.white, LAYER.office, LAYER.flats][Math.floor(s * 4)] // nothing colonial out here
    if (b.style) layer = LAYER[b.style as 'white']
    return { floors, g, storey, top, layer, sheer: neu && layer !== LAYER.white && floors > 3, tint: PLASTER[Math.floor(hash(s * 91) * PLASTER.length)], base: b.style === 'white' || b.style === 'glass' || (neu && floors > 9) ? LAYER.arcade : s < 0.78 ? LAYER.shops + Math.floor(hash(s * 57) * 4) : s < 0.87 && b.r > 11 ? LAYER.arcade : LAYER.gates }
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
  private makeWalls(t: Tile) {
    const pos: number[] = [], nor: number[] = [], col: number[] = [], face: number[] = [], idx: number[] = [], c = new THREE.Color()
    const quad = (x: number, z: number, nx: number, nz: number, w: number, y0: number, y1: number, u0: number, u1: number, v0: number, v1: number, layer: number) => {
      const rx = nz * w / 2, rz = -nx * w / 2, i = pos.length / 3
      pos.push(x - rx, y0, z - rz, x + rx, y0, z + rz, x + rx, y1, z + rz, x - rx, y1, z - rz)
      for (let k = 0; k < 4; k++) { nor.push(nx, 0, nz); col.push(c.r, c.g, c.b) }
      face.push(u0, v0, layer, u1, v0, layer, u1, v1, layer, u0, v1, layer); idx.push(i, i + 1, i + 2, i, i + 2, i + 3)
    }
    for (const b of t.blds) {
      const L = this.look(b), top = L.top, par = top + 0.85, big = L.floors > 7, own = this.own(b); let run = 0
      this.walls(b, (x, z, nx, nz, len, open, i) => {
        const front = open > 0; c.set(L.layer === LAYER.glass ? '#ffffff' : L.tint)
        if (own && front) { // windows carry on round a curved corner
          const curve = len < 5, u = curve ? run : 0, w = curve ? len / 12.8 : Math.max(1, Math.round(len / 3.2)) / 4, low = own.upper ? Math.min(L.floors - 1, 3) : L.floors - 1, end = own.ends && len < 24; run = curve ? run + w : 0
          quad(x, z, nx, nz, len, 0, L.g, u, u + w, own.base === 'museum' ? 1 / 3 : 1, 0, L.base); quad(x, z, nx, nz, len, L.g, L.g + low * L.storey, u, u + w, 0, -low / 3, end ? LAYER.roof : L.layer)
          if (own.upper && L.floors - 1 > low) quad(x, z, nx, nz, len, L.g + low * L.storey, top, u, u + w, 0, -(L.floors - 1 - low) / 3, LAYER[own.upper])
          quad(x, z, nx, nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof); quad(x - nx * 0.22, z - nz * 0.22, -nx, -nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof); return
        }
        const bays = Math.max(1, Math.round(len / 3.2)), off = Math.floor(hash(b.seed * 77 + i) * 4) / 4, lay = front || big ? L.layer : LAYER.blank
        if (front && L.sheer) quad(x, z, nx, nz, len, 0, 4.2, off, off + bays / 4, 0.36, 0, L.layer)
        else if (front) { const o = Math.floor(hash(b.seed * 31 + i) * 4) / 4; quad(x, z, nx, nz, len, 0, 4.2, o, o + bays / 4, 1, 0, open === 1 ? (L.base === LAYER.arcade ? LAYER.arcade : LAYER.gates) : big ? LAYER.arcade : L.base) } else quad(x, z, nx, nz, len, 0, 4.2, off, off + bays / 4, 0, -0.4, LAYER.blank)
        if (L.floors > 1) quad(x, z, nx, nz, len, 4.2, top, off, off + bays / 4, 0, -(L.floors - 1) / 3, lay)
        quad(x, z, nx, nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof); quad(x - nx * 0.22, z - nz * 0.22, -nx, -nz, len, top, par, 0, len / 9, 0.1, 0, LAYER.roof)
        const i0 = pos.length / 3, rx = nz * len / 2, rz = -nx * len / 2; pos.push(x - rx, par, z - rz, x + rx, par, z + rz, x + rx - nx * 0.22, par, z + rz - nz * 0.22, x - rx - nx * 0.22, par, z - rz - nz * 0.22)
        for (let k = 0; k < 4; k++) { nor.push(0, 1, 0); col.push(c.r, c.g, c.b); face.push(k * 0.1, 0.5, LAYER.roof) } idx.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3)
      })
      const loop: THREE.Vector2[] = []; for (let k = 0; k < b.pts.length; k += 2) loop.push(new THREE.Vector2(b.pts[k], b.pts[k + 1]))
      const base = pos.length / 3; c.set('#ffffff').multiplyScalar(0.8 + b.seed * 0.35)
      loop.forEach((p) => { pos.push(p.x, top, p.y); nor.push(0, 1, 0); col.push(c.r, c.g, c.b); face.push(p.x / 9, p.y / 9, LAYER.roof) })
      for (const [p, q, r] of THREE.ShapeUtils.triangulateShape(loop, [])) { const A = loop[p], B = loop[q], D = loop[r]; (B.x - A.x) * (D.y - A.y) - (B.y - A.y) * (D.x - A.x) > 0 ? idx.push(base + p, base + r, base + q) : idx.push(base + p, base + q, base + r) }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aFace', new THREE.Float32BufferAttribute(face, 3)); g.setIndex(idx); g.computeBoundingSphere()
    t.walls = new THREE.Mesh(g, this.wall); t.walls.castShadow = t.walls.receiveShadow = true; t.walls.matrixAutoUpdate = false; this.group.add(t.walls)
  }

  // ---------- close-up detail ----------
  private makeNear(t: Tile) {
    const m = new Mesher(), L: Lights = { pools: [], bulbs: [], tint: [], size: [] }
    for (const b of t.blds) this.trim(m, b, L)
    for (const p of t.props) furniture(m, p, L, this.plates)
    const g = new THREE.Group()
    if (m.count) { const geo = m.build(), o = new THREE.Mesh(geo, this.solid); o.castShadow = o.receiveShadow = true; g.add(o); t.nearGeo.push(geo) }
    if (L.pools.length) { const q = new Mesher(); for (let i = 0; i < L.pools.length; i += 4) { const [x, z, r, hi] = L.pools.slice(i, i + 4), k = hi % 2, y = 0.2 + (hi - k) / 2; q.color(k > 0.5 ? '#ffc37a' : '#ffa04a', 0.55); q.quad([x - r, y, z + r], [x + r, y, z + r], [x + r, y, z - r], [x - r, y, z - r], [0, 0, 1, 1]) } const geo = q.build(), o = new THREE.Mesh(geo, this.pool); o.renderOrder = 2; g.add(o); t.nearGeo.push(geo) }
    if (L.bulbs.length) { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(L.bulbs, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(L.tint, 3)); geo.setAttribute('aSize', new THREE.Float32BufferAttribute(L.size, 1)); const o = new THREE.Points(geo, this.bulb); o.renderOrder = 3; g.add(o); t.nearGeo.push(geo) }
    t.near = g; this.group.add(g)
  }
  private trim(m: Mesher, b: Building, L: Lights) {
    const K = this.look(b), top = K.top, old = K.layer <= LAYER.brick && b.x < 7600, own = this.own(b), trim = own ? own.trim : K.layer === LAYER.brick ? '#e6dcc4' : old ? '#ece3cd' : '#c5bba8'
    this.walls(b, (x, z, nx, nz, len, face, i) => {
      if (!face) return
      const s = hash(b.seed * 113 + i), n = Math.max(1, Math.round(len / 3.2)), bay = len / n
      m.push(x, 0, z, Math.atan2(nx, nz)); m.glow = 0
      m.color(trim); m.box(len + 0.3, 0.22, 0.5, 0, top - 0.1, 0.2).box(len + 0.2, 0.16, 0.34, 0, top - 0.32, 0.13); m.box(len, 0.2, 0.36, 0, K.g - 0.12, 0.14)
      if (old && K.floors > 1) { for (let k = 0; k <= n * 2; k++) m.box(0.16, 0.26, 0.3, -len / 2 + (k * len) / (n * 2), top - 0.58, 0.12) }
      if (own) {
        m.box(len + 0.5, 0.18, 0.75, 0, top + 0.02, 0.3); if (own.rail) { m.box(len + 0.1, 0.12, 0.3, 0, top + 0.95, 0.12); for (let k = 0; k <= len / 0.34; k++) m.box(0.13, 0.75, 0.13, -len / 2 + k * 0.34, top + 0.2, 0.12); for (let k = 0; k <= n; k++) m.box(0.42, 1.0, 0.4, -len / 2 + k * bay, top + 0.2, 0.12).ball(0.17, 0.2, 0.17, -len / 2 + k * bay, top + 1.36, 0.12, 8, 5) }
        if (own.balcony && len > 5) { m.box(len, 0.16, 1.0, 0, 4.12, 0.5); m.color('#39423f').box(len, 0.05, 0.05, 0, 5.1, 0.95); for (let k = 0; k <= len / 0.24; k++) m.box(0.025, 0.9, 0.025, -len / 2 + k * 0.24, 4.2, 0.95) }
        if (own.canopy && len > 3) {
          m.color('#9a3323'); for (let k = 0; k <= len / 0.9; k++) m.box(0.5, 0.55, 0.35, -len / 2 + k * 0.9, top + 0.85, 0.1) // battlements
          m.color('#e9e3d3').box(len, 0.14, 2.3, 0, 3.75, 1.15); m.color('#8d8674').box(len, 0.3, 0.08, 0, 3.62, 2.28); m.color('#e9e3d3'); for (let k = 0; k <= len / 3.6; k++) m.cyl(0.09, 3.7, -len / 2 + k * 3.6, 0, 2.15, 8)
        }
        m.pop(); return
      }
      if (K.layer === LAYER.glass) { m.pop(); return }
      // Long iron balcony over the pavement, the way old Kolkata does it.
      if (old && face === 2 && K.floors > 2 && s > 0.45) {
        const w = Math.max(bay, Math.floor(n * (s > 0.7 ? 1 : 0.5)) * bay), y = 4.3
        m.color(trim).box(w, 0.14, 1.15, 0, y, 0.6); m.color('#23493c'); m.box(w, 0.05, 0.05, 0, y + 1.0, 1.12).box(w, 0.04, 0.04, 0, y + 0.28, 1.12)
        for (let k = 0; k <= w / 0.2; k++) m.box(0.025, 0.95, 0.025, -w / 2 + k * 0.2, y + 0.1, 1.12)
        for (let k = 0; k <= w / bay; k++) { const px = -w / 2 + k * bay; m.color(trim); m.quad([px - 0.05, y, 0.02], [px - 0.05, y - 0.8, 0.02], [px + 0.05, y - 0.8, 0.02], [px + 0.05, y, 0.02]); m.box(0.09, 0.09, 1.0, px, y - 0.12, 0.5) }
        if (s > 0.8) { m.color('#7c8a86'); m.quad([-w / 2, y + 2.75, 1.35], [w / 2, y + 2.75, 1.35], [w / 2, y + 3.1, 0], [-w / 2, y + 3.1, 0]); m.color('#23493c'); for (let k = 0; k <= w / bay; k++) m.box(0.06, 2.75, 0.06, -w / 2 + k * bay, y, 1.12) }
      }
      for (let f = 1; f < K.floors; f++) for (let k = 0; k < n; k++) {
        const r = hash(b.seed * 7 + f * 13 + k * 29 + i), px = -len / 2 + (k + 0.5) * bay, y = 4.2 + (f - 1) * 3.5
        if (r > 0.9) { m.color('#d6d5cd').box(0.8, 0.55, 0.4, px + 0.5, y + 0.35, 0.22); m.color('#5d6060').cyl(0.2, 0.02, 0, 0, 0, 10) } else if (r < 0.05) { m.color(['#c3462f', '#2f66a5', '#e8e2d2', '#dba531'][Math.floor(r * 80)]).box(0.7, 1.0, 0.03, px, y + 0.3, 0.12) }
        if (old) { m.color(trim).box(1.5, 0.1, 0.28, px, y + 0.42, 0.12) } else if (K.layer !== LAYER.office) m.color(trim).box(bay * 0.8, 0.07, 0.5, px, y + 2.65, 0.25)
      }
      // Shopfront tarpaulins and hanging boards.
      if (face === 2 && K.base >= LAYER.shops && K.base < LAYER.gates && K.floors < 8) for (let k = 0; k < n; k++) {
        const r = hash(b.seed * 17 + k * 41 + i * 3), px = -len / 2 + (k + 0.5) * bay
        if (r < 0.5) { const w = bay * 0.94, d = 1.1 + r; m.color(['#1f5fa8', '#d8d3c2', '#c23b2b', '#2f7d55', '#e0a92e', '#1f5fa8'][Math.floor(r * 12)]); const st = 6; for (let q = 0; q < st; q++) { const a = -w / 2 + (q * w) / st, e = a + w / st, sag = (v: number) => -0.1 * Math.sin((v / w + 0.5) * Math.PI); m.quad([px + a, 2.5 + sag(a), d], [px + e, 2.5 + sag(e), d], [px + e, 3.02, 0.05], [px + a, 3.02, 0.05]); m.quad([px + e, 2.49 + sag(e), d], [px + a, 2.49 + sag(a), d], [px + a, 3.01, 0.05], [px + e, 3.01, 0.05]); m.quad([px + a, 2.3 + sag(a), d], [px + e, 2.3 + sag(e), d], [px + e, 2.5 + sag(e), d], [px + a, 2.5 + sag(a), d]) } m.color('#6b5a44'); for (const q of [-1, 1]) m.box(0.05, 2.5, 0.05, px + q * w * 0.47, 0, d) }
        if (r > 0.62) { const y = 3.5 + r * 1.2, id = 1 + Math.floor(hash(r * 99) * 16), uv = signUV(id); m.color('#ffffff'); m.glow = 1.1; m.quad([px + 0.05, y, 1.75], [px + 0.05, y, 0.25], [px + 0.05, y + 0.75, 0.25], [px + 0.05, y + 0.75, 1.75], uv); m.quad([px - 0.05, y, 0.25], [px - 0.05, y, 1.75], [px - 0.05, y + 0.75, 1.75], [px - 0.05, y + 0.75, 0.25], uv); m.glow = 0; m.color('#3a3d3f').box(0.08, 0.05, 1.8, px, y + 0.76, 0.9).box(0.08, 0.05, 1.8, px, y - 0.05, 0.9) }
        if (r > 0.3 && r < 0.75) { L.pools.push(x + nz * px + nx * 2, z - nx * px + nz * 2, 3.4, 1) }
      }
      m.pop()
    })
    // Rooftop life.
    const s = b.seed; if (b.r > 5) { m.push(b.x, top, b.z, s * 6); m.color('#b8ab95').box(2.8, 2.5, 3, 1.2, 0, 0); m.color('#17191b').lathe([[0.62, 0], [0.66, 0.2], [0.6, 0.45], [0.66, 0.7], [0.6, 0.95], [0.62, 1.15], [0.25, 1.4], [0.25, 1.5], [0, 1.5]], 12, 1.2, 2.5, 0); if (s > 0.5) m.lathe([[0.62, 0], [0.66, 0.5], [0.62, 1.15], [0.25, 1.4], [0, 1.45]], 12, -1.8, 0.4, 1); if (s > 0.35) { m.color('#777').box(0.04, 3, 0.04, -1, 0, -1.5).box(0.9, 0.03, 0.03, -1, 2.8, -1.5).box(0.6, 0.03, 0.03, -1, 2.5, -1.5) } m.pop() }
  }

  private furnish(edges: Edge[], nodes: number[], mine: (x: number, z: number) => boolean, d: Dressing, add: (p: Prop) => void) {
    const c = this.city; let q = 1; const R = () => hash(q++ * 1.37)
    const side = (e: Edge, s: number, sd: number, off: number) => { const p = c.at(e, s); return { x: p.x - p.dz * off * sd, z: p.z + p.dx * off * sd, ry: Math.atan2(-p.dz * sd, p.dx * sd), dx: p.dx, dz: p.dz } } // +z points away from the road
    for (const e of edges) {
      q = e.id * 211 + 1
      if (e.y) { // lamps along the parapet of a flyover
        for (let s = 9, k = 0; s < e.len - 4; s += 27, k++) { const h = c.at(e, s).y; if (h > 1.2) for (const sd of k % 2 && e.w > 9 ? [1, -1] : [-1, 1]) { const p = side(e, s, sd, e.w / 2 + 0.02); if (c.deck(p.x + Math.sin(p.ry) * 0.8, p.z + Math.cos(p.ry) * 0.8, h) > h - 1) continue; add({ t: 'lamp', ...p, y: Math.round(h * 50) / 50, s: 0.2 }); break } }
        continue
      }
      const a = c.nodeR[e.a] + 7, b = e.len - c.nodeR[e.b] - 7, main = /trunk|primary|secondary/.test(e.cls), kerb = e.w / 2 + 0.45, back = e.w / 2 + e.walk
      const park = e.name === 'Park Street'
      for (const sd of [-1, 1]) {
        const green = (() => { const p = side(e, e.len / 2, sd, back + 8); return c.isGreen(p.x, p.z) })()
        for (let s = a + (sd > 0 ? 14 : 0), k = 0; s < b; s += main ? 28 : 24, k++) { const p = side(e, s, sd, kerb); if (main) add({ t: 'lamp', ...p, s: R() }); else if (sd > 0) { const n = side(e, Math.min(b, s + 24), sd, kerb); add({ t: 'pole', ...p, s: R(), a: n.x - p.x, b: n.z - p.z }) } }
        for (let s = a + 4 + R() * 9; s < b; s += 7 + R() * 13) {
          const r = R(), p = side(e, s, sd, kerb + 0.5)
          if (green) { if (r < 0.07) add({ t: 'tea', ...side(e, s, sd, back + 1), s: r * 14 }); else if (r < 0.15) add({ t: 'bench', ...side(e, s, sd, back - 0.6), s: r }); continue }
          if (r < 0.1 && e.walk > 1.6) add({ t: 'tea', ...p, s: r * 10 }); else if (r < 0.3 && e.walk > 2.5 && !park) add({ t: 'hawker', ...p, s: r }); else if (r < 0.36) add({ t: 'bin', ...p, s: r }); else if (r < 0.4) add({ t: 'tube', ...p, s: r })
          else if (r < 0.82 && e.w > 6) {
            const t = r < 0.52 ? 'taxi' : r < 0.62 ? 'car' : r < 0.7 ? 'rickshaw' : r < 0.76 ? 'auto' : r < 0.79 ? 'scooter' : 'motorbike', o = side(e, s, sd, e.w / 2 - (t === 'scooter' || t === 'motorbike' ? 0.8 : 1.05)), way = e.oneway ? 1 : -sd
            if (e.w > 8 || t === 'scooter' || t === 'motorbike' || t === 'rickshaw') d.parked.push({ t: t === 'car' && r > 0.57 ? 'nano' : t, x: o.x, z: o.z, ry: Math.atan2(p.dx * -way, p.dz * -way), s: R() })
          }
        }
        if (green && main) for (let s = a + 10; s < b - 34; s += 46) { const p = side(e, s, sd, back + 0.3), n = side(e, s + 36, sd, back + 0.3); add({ t: 'rail', ...p, s: 0, a: n.x - p.x, b: n.z - p.z }); const w = 0.12, l = Math.hypot(n.x - p.x, n.z - p.z), ux = -(n.z - p.z) / l * w, uz = (n.x - p.x) / l * w; if (mine(p.x, p.z)) c.addSolid(Float32Array.of(p.x - ux, p.z - uz, n.x - ux, n.z - uz, n.x + ux, n.z + uz, p.x + ux, p.z + uz)) }
        if (main && b - a > 90) add({ t: 'stop', ...side(e, (a + b) / 2 + sd * 20, sd, kerb + 0.9), s: R() })
      }
      if (park) for (let s = a - 4; s < b + 4; s += 13) { const l = side(e, s, -1, back - 0.2), r = side(e, s, 1, back - 0.2); add({ t: 'festoon', x: l.x, z: l.z, ry: 0, s: R(), a: r.x - l.x, b: r.z - l.z }) }
    }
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

// Local axes for street furniture: +z faces the footpath side away from the road, x runs along the kerb.
function furniture(m: Mesher, p: Prop, L: Lights, _plates: [string, string][]) {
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
      for (let i = 0; i < 22; i++) { const h = hash(p.s * 100 + i); m.color(new THREE.Color().setHSL(h * 7.7 % 1, 0.6, 0.3 + hash(i) * 0.3).getHex()).box(0.22, 0.1 + h * 0.18, 0.28, -1.25 + (i % 11) * 0.25, 0.75, -0.25 + Math.floor(i / 11) * 0.42) } for (let i = 0; i < 8; i++) { m.color(new THREE.Color().setHSL(hash(p.s * 50 + i), 0.55, 0.4).getHex()).box(0.28, 0.7, 0.04, -1.2 + i * 0.34, 1.6, -0.6) } m.glow = 5; m.color('#eef6ff').ball(0.06, 0.1, 0.06, 0.4, 2.1, 0.2, 6, 5); m.glow = 0; L.pools.push(p.x, p.z, 3.6, 1); break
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
