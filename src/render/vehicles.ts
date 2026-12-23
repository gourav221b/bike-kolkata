// Vehicles are lofted shells, with doors, windows and lettering painted on by
// projection from each side. Every model faces +z.
import * as THREE from 'three'
import { Mesher } from './mesher'
import { BN, HAND } from './paint'
import { solidMaterial, U } from './materials'
import { type Models, packedMaterial } from './models'

interface St { z: number; hw: number; y0: number; y1: number; n?: number; top?: number }
interface Dim { len: number; w: number; h: number }
const PX = 2048
const R = { L: [0, 16, 2048, 620], Rr: [0, 640, 2048, 620], T: [0, 1264, 1200, 780], F: [1204, 1264, 420, 420], B: [1626, 1264, 420, 420] } as const

class Skin {
  c: CanvasRenderingContext2D
  constructor(public d: Dim, base: string) {
    const k = document.createElement('canvas'); k.width = k.height = PX; this.c = k.getContext('2d')!; this.c.fillStyle = base; this.c.fillRect(0, 0, PX, PX); this.c.fillStyle = '#fff'; this.c.fillRect(0, 0, PX, 14)
  }
  /** Paint both sides at once. x is metres back from the nose, y metres up. */
  side(f: (c: CanvasRenderingContext2D, text: (s: string, x: number, y: number, size: number, col: string, font?: string, max?: number) => void) => void) {
    for (const [r, flip] of [[R.L, false], [R.Rr, true]] as const) {
      const c = this.c, sx = r[2] / this.d.len, sy = r[3] / this.d.h; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip()
      if (flip) c.setTransform(-sx, 0, 0, -sy, r[0] + r[2], r[1] + r[3]); else c.setTransform(sx, 0, 0, -sy, r[0], r[1] + r[3])
      f(c, (s, x, y, size, col, font = BN, max) => { c.save(); c.transform(flip ? -0.01 * (sy / sx) : 0.01 * (sy / sx), 0, 0, -0.01, x, y); c.font = `700 ${size * 100}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0, max && (max * 100 * sx) / sy); c.restore() }); c.restore()
    }
  }
  /** Front (or back) view. x is metres from the centre line. */
  end(which: 'F' | 'B', f: (c: CanvasRenderingContext2D, text: (s: string, x: number, y: number, size: number, col: string, font?: string) => void) => void) {
    const r = R[which], c = this.c, sx = r[2] / this.d.w, sy = r[3] / this.d.h; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.setTransform(sx, 0, 0, -sy, r[0] + r[2] / 2, r[1] + r[3])
    f(c, (s, x, y, size, col, font = BN) => { c.save(); c.transform(0.01 * (sy / sx), 0, 0, -0.01, x, y); c.font = `700 ${size * 100}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); c.restore() }); c.restore()
  }
  top(f: (c: CanvasRenderingContext2D) => void) { const r = R.T, c = this.c; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.setTransform(r[2] / this.d.len, 0, 0, r[3] / this.d.w, r[0], r[1] + r[3] / 2); f(c); c.restore() }
  tex() { const t = new THREE.CanvasTexture(this.c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t }
}
const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

function loft(m: Mesher, d: Dim, st: St[], seg = 28) {
  const ring = (s: St) => Array.from({ length: seg }, (_, i) => {
    const a = ((i + 0.5) / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), n = 2 / (s.n ?? 4), py = Math.sign(q) * Math.abs(q) ** n, hh = (s.y1 - s.y0) / 2
    return [Math.sign(c) * Math.abs(c) ** n * s.hw * (1 + ((s.top ?? 1) - 1) * (py + 1) / 2), (s.y0 + s.y1) / 2 + py * hh, s.z]
  })
  const g = st.map(ring), nrm = g.map((r, k) => r.map((_, i) => {
    const a = r[(i + 1) % seg], b = r[(i + seg - 1) % seg], c = (g[k + 1] ?? r)[i], e = (g[k - 1] ?? r)[i]
    return new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - e[0], c[1] - e[1], c[2] - e[2])).normalize()
  }))
  const uv = (p: number[], f: 'L' | 'Rr' | 'T' | 'F' | 'B') => {
    const r = R[f], fromNose = (d.len / 2 - p[2]) / d.len, up = 1 - p[1] / d.h, e = (v: number) => Math.max(0.004, Math.min(0.996, v))
    const [a, b] = f === 'L' ? [fromNose, up] : f === 'Rr' ? [1 - fromNose, up] : f === 'T' ? [fromNose, 0.5 + p[0] / d.w] : [f === 'F' ? 0.5 + p[0] / d.w : 0.5 - p[0] / d.w, up]
    return [(r[0] + e(a) * r[2]) / PX, (r[1] + e(b) * r[3]) / PX]
  }
  const face = (x: number, y: number, z: number) => Math.abs(z) > 0.5 && Math.abs(z) > Math.abs(x) ? (z > 0 ? 'F' : 'B') : y > 0.72 ? 'T' : x > 0 ? 'L' : 'Rr'
  m.color('#ffffff')
  for (let k = 0; k + 1 < g.length; k++) for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg, ps = [g[k][i], g[k][j], g[k + 1][j], g[k + 1][i]], ns = [nrm[k][i], nrm[k][j], nrm[k + 1][j], nrm[k + 1][i]]
    const s = ns.reduce((o, v) => o.add(v), new THREE.Vector3()), f = face(s.x / 4, s.y / 4, s.z / 4), o = m.count
    ps.forEach((p, q) => m.v(p[0], p[1], p[2], ns[q].x, ns[q].y, ns[q].z, ...(uv(p, f) as [number, number]))); m.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  for (const [k, z, f] of [[0, -1, 'B'], [g.length - 1, 1, 'F']] as const) {
    const s = st[k], c = m.v(0, (s.y0 + s.y1) / 2, s.z, 0, 0, z, ...(uv([0, (s.y0 + s.y1) / 2, s.z], f) as [number, number])), o = m.count
    g[k].forEach((p) => m.v(p[0], p[1], p[2], 0, 0, z, ...(uv(p, f) as [number, number]))); for (let i = 0; i < seg; i++) z > 0 ? m.idx.push(c, o + i, o + (i + 1) % seg) : m.idx.push(c, o + (i + 1) % seg, o + i)
  }
}
function wheels(m: Mesher, r: number, x: number, zs: number[], hub = '#c9cdce', w = 0.17) {
  for (const z of zs) for (const s of [-1, 1]) { m.push(x * s, r, z); m.rot('z', -Math.PI / 2 * s); m.color('#17181a').lathe([[r * 0.6, w / 2], [r * 0.93, w / 2], [r, w * 0.3], [r, -w * 0.3], [r * 0.9, -w / 2]].reverse(), 18); m.color(hub).lathe([[r * 0.6, w * 0.3], [r * 0.52, w * 0.24], [r * 0.34, w * 0.3], [r * 0.3, w * 0.5], [0, w * 0.56]], 14); m.pop() }
}
const lampPair = (m: Mesher, x: number, y: number, z: number, r: number) => { for (const s of [-1, 1]) { m.push(x * s, y, z); m.rot('x', Math.PI / 2); m.color('#d5d8d8').lathe([[r * 1.25, -0.08], [r * 1.25, 0], [r, 0.03]], 14); m.color('#fff6dc'); m.glow = 6; m.lathe([[r, 0.02], [r * 0.6, 0.05], [0, 0.06]], 14); m.glow = 0; m.pop() } }
const tails = (m: Mesher, x: number, y: number, z: number, w = 0.12, h = 0.16) => { m.color('#b3140f'); m.glow = 3; for (const s of [-1, 1]) m.box(w, h, 0.05, x * s, y, z); m.glow = 0 }

function tram() {
  const d = { len: 8.6, w: 2.1, h: 3.1 }, s = new Skin(d, '#f1efe4'), m = new Mesher()
  s.side((c, text) => { c.fillStyle = '#23559f'; c.fillRect(0, 0, 9, 1.42); c.fillStyle = '#e9b51e'; c.fillRect(0, 1.4, 9, 0.06); c.fillRect(0, 0.62, 9, 0.04); for (let i = 0; i < 8; i++) { rr(c, 0.92 + i * 0.87, 1.56, 0.74, 0.8, 0.05, '#1a262c'); c.fillStyle = '#d8d3c1'; c.fillRect(0.92 + i * 0.87, 1.98, 0.74, 0.035) } for (const x of [0.12, 7.66]) rr(c, x, 0.4, 0.72, 2.0, 0.03, '#12181b'); text('কলিকাতা ট্রামওয়েজ', 4.3, 1.06, 0.34, '#f6e7b0', HAND, 5); text('ধর্মতলা – ময়দান', 4.3, 2.58, 0.2, '#23559f', BN, 4) })
  for (const e of ['F', 'B'] as const) s.end(e, (c, text) => { c.fillStyle = '#23559f'; c.fillRect(-2, 0, 4, 1.42); c.fillStyle = '#e9b51e'; c.fillRect(-2, 1.4, 4, 0.06); for (const x of [-0.9, -0.28, 0.34]) rr(c, x, 1.58, 0.56, 0.78, 0.05, '#1a262c'); rr(c, -0.55, 2.46, 1.1, 0.32, 0.03, '#111'); text('ধর্মতলা', 0, 2.61, 0.26, '#ffd96b'); text('৩৬', 0, 1.1, 0.34, '#f6e7b0', HAND) })
  for (const car of [4.5, -4.5]) { m.push(0, 0, car); loft(m, d, [{ z: -4.28, hw: 0.72, y0: 0.45, y1: 2.72, n: 6 }, { z: -3.9, hw: 1.0, y0: 0.38, y1: 2.9, n: 7 }, { z: 3.9, hw: 1.0, y0: 0.38, y1: 2.9, n: 7 }, { z: 4.28, hw: 0.72, y0: 0.45, y1: 2.72, n: 6 }], 32); m.color('#d8d3c1').box(1.1, 0.24, 7, 0, 2.88, 0); wheels(m, 0.32, 0.72, [2.4, 1.3, -1.3, -2.4], '#5a4a3a', 0.12); m.color('#3a3029').box(1.5, 0.2, 5.4, 0, 0.22, 0); m.pop() }
  m.push(0, 0, 8.79); lampPair(m, 0, 1.24, 0, 0.13); m.pop(); m.color('#2b2f31').tube([[0, 3.1, 4.4], [0, 4.2, 3.2], [0, 5.35, 2.4]], 0.035, 6).box(1.2, 0.05, 0.08, 0, 5.35, 2.4).box(0.12, 0.12, 0.8, 0, 0.5, 0)
  return { geo: m.build(), tex: s.tex(), len: 17.6 }
}
function rickshaw() {
  const m = new Mesher(); for (const s of [-1, 1]) { m.push(0.52 * s, 0.5, 0); m.rot('z', Math.PI / 2); const ring = Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * 6.2832) * 0.48, 0, Math.sin((i / 24) * 6.2832) * 0.48]); m.color('#2a211a').tube(ring, 0.028, 6, false); m.color('#a5341f'); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; m.tube([[0, 0, 0], [Math.cos(a) * 0.47, 0, Math.sin(a) * 0.47]], 0.012, 4, false) } m.cyl(0.07, 0.14, 0, -0.07, 0, 8); m.pop() }
  m.color('#7a4a24').box(0.92, 0.07, 0.8, 0, 0.62, -0.02).box(0.92, 0.3, 0.06, 0, 0.62, 0.36); m.color('#a01f22').box(0.86, 0.13, 0.48, 0, 0.78, -0.12); m.push(0, 0.85, -0.36); m.rot('x', -0.16); m.box(0.86, 0.5, 0.09); m.pop(); m.color('#7a4a24'); for (const s of [-1, 1]) { m.tube([[0.4 * s, 0.62, -0.4], [0.4 * s, 0.6, 0.5], [0.33 * s, 0.3, 1.5], [0.3 * s, 0.1, 2.0]], 0.026, 6); m.tube([[0.44 * s, 0.7, 0.2], [0.46 * s, 1.02, 0.12], [0.45 * s, 1.0, -0.38]], 0.02, 5) } m.tube([[-0.3, 0.13, 1.94], [0.3, 0.13, 1.94]], 0.022, 6)
  m.color('#1c1d20'); const hood = [[-0.42, 1.05], [-0.52, 1.35], [-0.42, 1.66], [-0.12, 1.84], [0.2, 1.8]]; for (let i = 0; i + 1 < hood.length; i++) { const [z0, y0] = hood[i], [z1, y1] = hood[i + 1]; m.quad([-0.46, y0, z0], [-0.46, y1, z1], [0.46, y1, z1], [0.46, y0, z0]); m.quad([0.46, y0, z0], [0.46, y1, z1], [-0.46, y1, z1], [-0.46, y0, z0]) } m.color('#c9a13a').tube(hood.map(([z, y]) => [0.46, y, z]), 0.012, 4).tube(hood.map(([z, y]) => [-0.46, y, z]), 0.012, 4)
  return { geo: m.build(), tex: null, len: 2.6 }
}
function scooter() {
  const m = new Mesher(); for (const z of [-0.62, 0.62]) { m.push(0, 0.27, z); m.rot('z', Math.PI / 2); m.color('#17181a').lathe([[0.16, -0.05], [0.26, -0.045], [0.27, 0], [0.26, 0.045], [0.16, 0.05]], 16); m.color('#9a9fa1').lathe([[0.16, -0.03], [0, -0.05]], 12).lathe([[0.16, 0.03], [0, 0.05]], 12); m.pop() }
  m.color('#ffffff').ball(0.17, 0.22, 0.5, 0, 0.56, -0.42, 12, 8).box(0.3, 0.05, 0.5, 0, 0.3, 0.12); m.push(0, 0.3, 0.42); m.rot('x', -0.3); m.box(0.36, 0.62, 0.07); m.pop(); m.ball(0.11, 0.1, 0.24, 0, 0.5, 0.62, 10, 6); m.color('#1b1c1e').ball(0.15, 0.08, 0.42, 0, 0.78, -0.38, 12, 6); m.color('#c4c8c8').tube([[-0.34, 1.0, 0.14], [-0.1, 0.98, 0.28], [0.1, 0.98, 0.28], [0.34, 1.0, 0.14]], 0.018, 6); m.color('#ffffff').ball(0.12, 0.11, 0.1, 0, 0.96, 0.32, 10, 6); m.color('#fff6dc'); m.glow = 4; m.ball(0.06, 0.06, 0.03, 0, 0.96, 0.42, 8, 5); m.glow = 0; tails(m, 0.05, 0.6, -0.92, 0.07, 0.06)
  return { geo: m.build(), tex: null, len: 1.8 }
}

export type VType = 'taxi' | 'car' | 'nano' | 'lorry' | 'bus' | 'auto' | 'tram' | 'rickshaw' | 'cyclerick' | 'scooter' | 'motorbike' | 'cart'
export const VLEN: Record<VType, number> = { taxi: 4.3, car: 3.9, nano: 3.1, lorry: 8.4, cyclerick: 2.65, cart: 1.55, bus: 11.2, auto: 2.8, tram: 17.6, rickshaw: 2.6, scooter: 1.8, motorbike: 2.1 }
export interface Look { lods: THREE.BufferGeometry[]; mat: THREE.Material; depth?: THREE.Material; lamps?: THREE.BufferGeometry }
/** The bicycle you ride, seen from outside. */
export function roadster(models: Models): Look { const { m, depth } = packedMaterial(models.tex.bicycle, { roughness: 0.4, metalness: 0.2, vertexColors: true, envMapIntensity: 1.2, side: THREE.DoubleSide }); return { lods: models.m.bicycle.lods, mat: m, depth } }
/** The scooter you ride. */
export function jupiter(models: Models): Look { const { m, depth } = packedMaterial(models.tex.jupiter, { roughness: 0.55, metalness: 0.08, envMapIntensity: 1, side: THREE.DoubleSide }), q = new Mesher(); q.glow = 6; q.color('#fff2cf').ball(0.07, 0.05, 0.03, 0, 0.98, 0.62, 8, 5); q.color('#c01a10').ball(0.09, 0.04, 0.03, 0, 0.62, -0.9, 8, 5); return { lods: models.m.jupiter.lods, mat: m, depth, lamps: q.build() } }
export function vehicleModels(models: Models) {
  const make = { tram, rickshaw, scooter }
  const out = Object.fromEntries(Object.entries(make).map(([k, f]) => { const o = f(); return [k, { lods: [o.geo], mat: solidMaterial(o.tex, { roughness: 0.34, metalness: 0.08, envMapIntensity: 1.1, side: k === 'rickshaw' ? THREE.DoubleSide : THREE.FrontSide }) }] })) as unknown as Record<VType, Look>
  // Head and tail lamps for the downloaded models: [x, y, z front, z back, size].
  for (const [k, file, l, two] of [
    ['auto', 'auto', [[0.3, 0.72, 1.3, -1.32, 0.07], [-0.3, 0.72, 1.3, -1.32, 0.07]]], ['bus', 'bus', [[0.9, 0.75, 5.5, -5.56, 0.12], [-0.9, 0.75, 5.5, -5.56, 0.12]], true], ['motorbike', 'motorbike', [[0, 0.82, 0.78, -0.95, 0.07]]],
    ['taxi', 'ambassador', [[0.62, 0.72, 2.02, -2.1, 0.08], [-0.62, 0.72, 2.02, -2.1, 0.08]]], ['car', 'swift', [[0.62, 0.72, 1.78, -1.86, 0.08], [-0.62, 0.72, 1.78, -1.86, 0.08]]], ['nano', 'nano', [[0.55, 0.72, 1.36, -1.5, 0.08], [-0.55, 0.72, 1.36, -1.5, 0.08]]],
    ['lorry', 'lorry', [[0.95, 0.95, 4.16, -3.9, 0.11], [-0.95, 0.95, 4.16, -3.9, 0.11]], true], ['cyclerick', 'cyclerick', [], true], ['cart', 'cart', [], true],
  ] as [VType, string, number[][], boolean?][]) {
    const m = models.m[file], painted = !['auto', 'bus'].includes(k), { m: mat, depth } = packedMaterial(m.map ?? null, { roughness: k === 'taxi' || k === 'car' || k === 'nano' ? 0.3 : 0.5, metalness: k === 'motorbike' ? 0.35 : 0.05, vertexColors: painted, envMapIntensity: 1.1, side: two ? THREE.DoubleSide : THREE.FrontSide }), q = new Mesher(); q.glow = 6
    for (const [x, y, f, b, r] of l) { q.color('#fff2cf').ball(r, r, 0.03, x, y, f, 8, 5); q.color('#c01a10').ball(r, r * 0.8, 0.03, x, y, b, 8, 5) } out[k] = { lods: m.lods, mat, depth, lamps: l.length ? q.build() : undefined }
  }
  return out
}
/** A pool of one vehicle that can be refilled every frame, with a lighter copy for distance. */
export class Fleet {
  group = new THREE.Group(); private sets: { mesh: THREE.InstancedMesh; n: number }[]; private lamps?: THREE.InstancedMesh; private k = 0; private o = new THREE.Object3D(); private c = new THREE.Color(); private eye = { x: 0, z: 0 }
  constructor(look: Look, max: number, lampMat: THREE.Material) {
    this.sets = look.lods.map((g, l) => { const mesh = new THREE.InstancedMesh(g, look.mat, max); if (look.depth) mesh.customDepthMaterial = look.depth; mesh.castShadow = l === 0; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, this.c.set('#fff')); mesh.count = 0; this.group.add(mesh); return { mesh, n: 0 } })
    if (look.lamps) { this.lamps = new THREE.InstancedMesh(look.lamps, lampMat, max); this.lamps.frustumCulled = false; this.lamps.count = 0; this.group.add(this.lamps) }
  }
  begin(x: number, z: number) { this.eye = { x, z }; this.k = 0; for (const s of this.sets) s.n = 0 }
  add(x: number, y: number, z: number, ry: number, tint = '#ffffff', roll = 0, pitch = 0) { const s = this.sets[Math.min(this.sets.length - 1, Math.hypot(x - this.eye.x, z - this.eye.z) > 34 ? 1 : 0)]; if (s.n >= s.mesh.instanceMatrix.count) return; this.o.position.set(x, y, z); this.o.rotation.set(pitch, ry, roll, 'YXZ'); this.o.updateMatrix(); s.mesh.setMatrixAt(s.n, this.o.matrix); s.mesh.setColorAt(s.n++, this.c.set(tint)); if (this.lamps && this.k < this.lamps.instanceMatrix.count) this.lamps.setMatrixAt(this.k++, this.o.matrix) }
  end() { for (const s of this.sets) { s.mesh.count = s.n; s.mesh.visible = s.n > 0; s.mesh.instanceMatrix.needsUpdate = true; s.mesh.instanceColor!.needsUpdate = true } if (this.lamps) { this.lamps.count = this.k; this.lamps.visible = this.k > 0 && U.night.value > 0.05; this.lamps.instanceMatrix.needsUpdate = true } }
}
export const PAINTS = ['#ffffff', '#c9ccce', '#8b1a1a', '#26364f', '#d9d2c0', '#3c4042', '#6d7f8c', '#f4f4f0']
/** A vehicle's colour, picked by its number. */
export const paintOf = (t: VType, s: number) => t === 'motorbike' ? BIKES[Math.floor(s * 5)] : t === 'car' || t === 'nano' || t === 'scooter' ? PAINTS[Math.floor(s * PAINTS.length)] : '#ffffff'
export const BIKES = ['#ffffff', '#ff8a7a', '#9fc0ff', '#ffffff', '#c9c9c9']
