import type { Bike } from '../core/bike'
import type { Dressing } from '../render/tiles'
import type { Tree } from '../render/trees'
import { VLEN } from '../render/vehicles'
import { PANDALS } from './days'

export type Stuff = 'metal' | 'wood' | 'car' | 'stall' | 'bin'
interface Thing { x: number; z: number; r: number; m: number; s: Stuff; at: number; puja?: boolean }
const CELL = 8, TRUNK = { rain: 0.6, banyan: 0.6, neem: 0.3, casuarina: 0.34, palm: 0.3 }

/** Everything on the pavement that you can ride into: posts, bins, stalls, benches, tree trunks and parked vehicles. */
export class Things {
  private grid = new Map<string, Thing[]>()
  /** The pandals only stand during Durga Puja. */
  puja = false
  private along(x: number, z: number, ry: number, half: number, r: number, m: number, s: Stuff) { const n = Math.max(0, Math.ceil((half - r) / r)); for (let k = -n; k <= n; k++) { const d = n ? (k / n) * (half - r) : 0; this.add({ x: x + Math.sin(ry) * d, z: z + Math.cos(ry) * d, r, m, s, at: -9 }) } }
  /** Adds what stands in one block. */
  fill(d: Dressing, trees: Tree[]) {
    const along: Things['along'] = (...a) => this.along(...a)
    for (const p of d.fixed) {
      const wide = p.ry + Math.PI / 2
      if (p.t === 'lamp' || p.t === 'pole' || p.t === 'signal') this.add({ x: p.x, z: p.z, r: 0.12, m: Infinity, s: 'metal', at: -9 })
      else if (p.t === 'tube') this.add({ x: p.x, z: p.z, r: 0.3, m: Infinity, s: 'metal', at: -9 })
      else if (p.t === 'plate') along(p.x, p.z, wide, 0.6, 0.08, Infinity, 'metal')
      else if (p.t === 'bin') along(p.x + Math.cos(p.ry) * 0.31, p.z - Math.sin(p.ry) * 0.31, wide, 0.6, 0.28, 14, 'bin')
      else if (p.t === 'bench') along(p.x, p.z, wide, 0.85, 0.25, 120, 'wood')
      else if (p.t === 'tea') along(p.x, p.z, wide, 0.9, 0.45, 130, 'stall')
      else if (p.t === 'hawker') along(p.x, p.z, wide, 1.4, 0.5, 170, 'stall')
      else if (p.t === 'stop') along(p.x + Math.sin(p.ry) * 0.6, p.z + Math.cos(p.ry) * 0.6, wide, 2.1, 0.22, Infinity, 'metal')
      else if (p.t === 'rail') { const l = Math.hypot(p.a!, p.b!); along(p.x + p.a! / 2, p.z + p.b! / 2, Math.atan2(p.a!, p.b!), l / 2, 0.12, Infinity, 'metal') }
    }
    for (const t of trees) this.add({ x: t.x, z: t.z, r: TRUNK[t.k] * t.s, m: Infinity, s: 'wood', at: -9 })
    for (const p of d.parked) { if (p.t === 'cart') { along(p.x, p.z, p.ry + Math.PI / 2, 1.05, 0.72, 160, 'stall'); continue } const big = p.t === 'taxi' || p.t === 'car' || p.t === 'nano', w = big ? 0.8 : p.t === 'auto' ? 0.62 : p.t === 'rickshaw' ? 0.55 : 0.3; along(p.x, p.z, p.ry, VLEN[p.t] / 2, w, big ? 1100 : p.t === 'auto' ? 340 : p.t === 'rickshaw' ? 95 : 125, 'car') }
  }
  constructor() {
    for (const p of PANDALS) { const s = Math.sin(p.ry), c = Math.cos(p.ry); for (const [x0, z0, x1, z1] of [[-7.5, -4.6, 7.5, -4.6], [-7.5, -4.6, -7.5, 3], [7.5, -4.6, 7.5, 3], [-7.6, 3, -3.2, 3], [3.2, 3, 7.6, 3], [-3, -2.6, 3, -2.6]]) { const n = Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 0.4); for (let k = 0; k <= n; k++) { const x = x0 + ((x1 - x0) * k) / n, z = z0 + ((z1 - z0) * k) / n; this.add({ x: p.x + x * c + z * s, z: p.z - x * s + z * c, r: 0.3, m: Infinity, s: 'wood', at: -9, puja: true }) } } }
  }
  private add(t: Thing) { const k = `${Math.floor(t.x / CELL)},${Math.floor(t.z / CELL)}`; const l = this.grid.get(k); if (l) l.push(t); else this.grid.set(k, [t]) }
  /** Is anything standing within r metres of here? */
  clear(x: number, z: number, r: number) { for (const t of this.near(x, z)) if (Math.hypot(t.x - x, t.z - z) < t.r + r) return false; return true }
  private *near(x: number, z: number) { const i = Math.floor(x / CELL), j = Math.floor(z / CELL); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const t of this.grid.get(`${i + a},${j + b}`) ?? []) if (!t.puja || this.puja) yield t }
  /** Bounces the bike off whatever it touches. Returns the hardest knock, as a change of speed. */
  hit(b: Bike): { dv: number; s: Stuff; x: number; z: number } | null {
    let out: { dv: number; s: Stuff; x: number; z: number } | null = null
    if (b.y > 1.2) return null // up on a flyover
    for (const t of this.near(b.x, b.z)) for (const p of b.body()) {
      const dx = p.x - t.x, dz = p.z - t.z, d = Math.hypot(dx, dz), over = p.r + t.r - d; if (over <= 0) continue
      const nx = d > 1e-4 ? dx / d : -Math.sin(b.heading), nz = d > 1e-4 ? dz / d : Math.cos(b.heading); b.x += nx * over; b.z += nz * over
      const dv = b.knock(p.a, nx, nz, t.m === Infinity ? t.m : t.m * 2.2, 0, 0, t.s === 'wood' ? 0.1 : 0.2) / b.kind.mass // parked things also grip the ground
      if (!out || dv > out.dv) out = { dv, s: t.s, x: t.x, z: t.z }; break
    }
    return out
  }
}
