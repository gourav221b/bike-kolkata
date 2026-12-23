import * as THREE from 'three'
import { type City, hash } from '../core/city'
import { Mesher } from './mesher'
import { U } from './materials'
import { leafCard } from './paint'
import type { Models } from './models'
import { onForecourt } from '../sim/errands'
import { atPandal } from '../sim/days'
import { choose, leads, sideOf, zoneAt } from '../core/survey'

type Kind = 'rain' | 'banyan' | 'neem' | 'casuarina' | 'palm'
/** close: a street or garden tree, hidden by houses from far off, so not drawn there. */
export interface Tree { x: number; z: number; k: Kind; s: number; r: number; close?: boolean }
const LEAF: Record<Kind, 'leaf-ash' | 'leaf-aspen' | 'leaf-pine' | 'palm'> = { rain: 'leaf-ash', banyan: 'leaf-aspen', neem: 'leaf-ash', casuarina: 'leaf-pine', palm: 'palm' }
const TINT: Record<Kind, string> = { rain: '#c8d2a0', banyan: '#b4c894', neem: '#dfe3a6', casuarina: '#b9c8a8', palm: '#a4b26a' }

function model(k: Kind, far: boolean) {
  let q = k.length * 13; const R = () => hash(q++ * 2.17), wood = Object.assign(new Mesher(), { wrap: true }), lp: number[] = [], ln: number[] = [], lu: number[] = [], lc: number[] = [], li: number[] = []
  const bark = k === 'palm' ? '#ffffff' : k === 'casuarina' ? '#c9b09a' : '#e0d4c6', V = THREE.Vector3
  const card = (c: THREE.Vector3, size: number, core: THREE.Vector3, shade: number) => {
    const e = new THREE.Euler(R() * 6, R() * 6, R() * 6), a = new V(size / 2, 0, 0).applyEuler(e), b = new V(0, size / 2, 0).applyEuler(e), n = c.clone().sub(core).normalize(), i = lp.length / 3; n.y += 0.35; n.normalize()
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { lp.push(c.x + a.x * s + b.x * t, c.y + a.y * s + b.y * t, c.z + a.z * s + b.z * t); ln.push(n.x, n.y, n.z); lu.push((s + 1) / 2, (t + 1) / 2); lc.push(shade, shade, shade) } li.push(i, i + 1, i + 2, i, i + 2, i + 3)
  }
  const clump = (c: THREE.Vector3, rx: number, ry: number, n: number, size: number, core: THREE.Vector3) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, u = R() * 2 - 1, r = 0.55 + 0.45 * R(), h = Math.sqrt(1 - u * u); const p = new V(c.x + Math.cos(a) * h * rx * r, c.y + u * ry * r, c.z + Math.sin(a) * h * rx * r); card(p, size * (0.7 + R() * 0.6), core, 0.55 + 0.45 * Math.max(0, Math.min(1, (p.y - c.y) / ry * 0.5 + 0.55)) * (0.85 + R() * 0.3)) } }
  wood.color(bark); const seg = far ? 5 : 9
  if (k === 'palm') {
    wood.tube([[0, 0, 0], [0.1, 3, 0], [0.18, 7, 0.1], [0.15, 10, 0.12]], [0.3, 0.22, 0.2, 0.15], seg); const top = new V(0.15, 10, 0.12)
    for (let f = 0; f < (far ? 9 : 17); f++) { const a = R() * 6.28, lift = R() * 1.3, dir = new V(Math.cos(a), 0, Math.sin(a)); let p = top.clone(); const sd = new V(-dir.z, 0, dir.x); for (let g = 0; g < 5; g++) { const t = g / 5, nx = top.clone().addScaledVector(dir, (t + 0.2) * 3.4).add(new V(0, lift * (t + 0.2) * 2 - (t + 0.2) ** 2 * 3.4, 0)), w = 0.62 * (1 - t * 0.6), i = lp.length / 3
      for (const [o, s, v] of [[p, -1, 0], [p, 1, 0], [nx, 1, 1], [nx, -1, 1]] as const) { lp.push(o.x + sd.x * w * s, o.y - 0.22 * Math.abs(s), o.z + sd.z * w * s); ln.push(dir.x * 0.3, 0.9, dir.z * 0.3); lu.push(s < 0 ? 0.2 : 0.8, 0.3 + v * 0.4); const h = 0.7 + lift * 0.25; lc.push(h, h, h) } li.push(i, i + 1, i + 2, i, i + 2, i + 3); p = nx } }
  } else if (k === 'casuarina') {
    wood.tube([[0, 0, 0], [0.05, 4, 0.05], [0, 14, 0]], [0.34, 0.24, 0.05], seg); for (let i = 0; i < (far ? 9 : 20); i++) { const y = 3.4 + (i / (far ? 9 : 20)) * 11, r = (1 - (y - 3) / 14) * 2.5 + 0.5, a = i * 2.4; clump(new V(Math.cos(a) * r * 0.5, y, Math.sin(a) * r * 0.5), r * 0.8, 1.1, far ? 4 : 14, far ? 2.9 : 1.9, new V(0, y - 0.6, 0)) }
  } else {
    const wide = k === 'rain' ? 7.6 : k === 'banyan' ? 6 : 3.9, high = k === 'rain' ? 9.8 : k === 'banyan' ? 8.4 : 7.6, fork = k === 'neem' ? 3 : 2.6, tr = k === 'neem' ? 0.24 : 0.5, n = k === 'neem' ? 6 : 9
    wood.tube([[0, -0.1, 0], [0.05, 0.5, 0], [0.1, fork, 0.05]], [tr * 1.7, tr * 1.1, tr], seg); const core = new V(0, high * 0.55, 0)
    if (k === 'banyan') for (let i = 0; i < 9; i++) { const a = R() * 6.28, r = 1 + R() * 2.4; wood.tube([[Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * r * 0.9, 4.6 + R(), Math.sin(a) * r * 0.9]], 0.05 + R() * 0.06, 5) }
    for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + R() * 0.5, r = wide * (i % 3 === 0 ? 0.35 : 0.68), y = high * (i % 3 === 0 ? 0.98 : 0.78 + R() * 0.14), p = new V(Math.cos(a) * r, y, Math.sin(a) * r); wood.tube([[0.1, fork - 0.2, 0.05], [p.x * 0.4, fork + (y - fork) * 0.55, p.z * 0.4], [p.x * 0.95, y, p.z * 0.95]], [tr * 0.62, tr * 0.36, tr * 0.1], far ? 4 : 6); clump(p, wide * 0.42, high * 0.17, far ? 13 : 46, far ? 3.3 : 2.15, core) }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lp, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(ln, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(lu, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(lc, 3)); g.setIndex(li)
  return { wood: wood.build(), leaf: g }
}

export class Trees {
  group = new THREE.Group(); private blocks: { x: number; z: number; list: Tree[] }[] = []; private sets: { k: Kind; far: boolean; wood: THREE.InstancedMesh; leaf: THREE.InstancedMesh }[] = []
  private at = new THREE.Vector2(1e9, 0); private o = new THREE.Object3D(); private c = new THREE.Color()
  constructor(private city: City, assets: Models, private reach: number) {
    const solid = new THREE.MeshStandardMaterial({ map: assets.tex.bark, vertexColors: true, roughness: 0.95 })
    const mats = Object.fromEntries((['leaf-ash', 'leaf-aspen', 'leaf-pine', 'palm'] as const).map((k) => [k, leafMaterial(k === 'palm' ? leafCard('palm') : assets.tex[k])]))
    for (const far of [false, true]) for (const k of ['rain', 'banyan', 'neem', 'casuarina', 'palm'] as Kind[]) {
      const g = model(k, far), n = far ? 1300 : k === 'neem' ? 150 : 110, wood = new THREE.InstancedMesh(g.wood, solid, n), leaf = new THREE.InstancedMesh(g.leaf, mats[LEAF[k]].m, n); leaf.customDepthMaterial = mats[LEAF[k]].d; leaf.setColorAt(0, this.c.set('#fff'))
      for (const o of [wood, leaf]) { o.frustumCulled = false; o.castShadow = !far; o.receiveShadow = !far; this.group.add(o) } this.sets.push({ k, far, wood, leaf })
    }
  }
  /** Plants one block, once the buildings around it are known. */
  grow(block: string) {
    const city = this.city, S = city.tile * city.block, [bi, bj] = block.split('_').map(Number), x0 = bi * S, z0 = bj * S, list: Tree[] = []; let q = Math.abs(bi * 7919 + bj * 104729) % 65521 + 1; const R = () => hash(q++ * 3.11), add = (x: number, z: number, k: Kind, s = 0.8 + R() * 0.45, close = false) => {
      const h = city.nearest(x, z); if (h && h.d < h.edge.w / 2 + 1) return; if (city.blocked(x, z) || city.isWater(x, z) || city.underDeck(x, z, 6) || onForecourt(x, z, 3) || atPandal(x, z, 2)) return
      if (city.places.some((p) => p.id !== 'casuarina' && p.id !== 'parkstreet' && p.id !== 'cemetery' && Math.hypot(p.x - x, p.z - z) < p.find * (p.id === 'fort' ? 0.72 : 0.92))) return
      if (x < 2500 && city.tram.some((t) => { for (let i = 0; i + 3 < t.length; i += 2) { const dx = t[i + 2] - t[i], dz = t[i + 3] - t[i + 1], u = Math.max(0, Math.min(1, ((x - t[i]) * dx + (z - t[i + 1]) * dz) / (dx * dx + dz * dz || 1))); if (Math.hypot(t[i] + dx * u - x, t[i + 1] + dz * u - z) < 5) return true } return false })) return
      list.push({ x, z, k, s, r: R() * 6.28, close })
    }
    const own = (x: number, z: number) => x >= x0 && x < x0 + S && z >= z0 && z < z0 + S
    for (const e of city.edgesIn(x0, z0, x0 + S, z0 + S)) if (!e.y) {
      const D = sideOf(e); for (const sd of e.gap ? [-1] : [-1, 1]) for (let s = 14; s < e.len - 12; s += (D.big ? 7.5 : 9) + R() * 4) {
        const p = city.at(e, s); if (!own(p.x, p.z)) continue; const off = e.w / 2 + e.walk + 2.2, x = p.x - p.dz * off * sd, z = p.z + p.dx * off * sd, near = e.w / 2 + 1.15
        if (city.isGreen(x, z)) { if (R() < 0.82) add(x, z, e.name === 'Casuarina Avenue' ? 'casuarina' : e.w > 20 ? (R() < 0.7 ? 'rain' : 'neem') : (['rain', 'banyan', 'neem', 'neem'] as const)[Math.floor(R() * 4)]) }
        // Real avenues are planted in the pavement, close to the kerb, and meet overhead.
        else if (R() < D.trees) { const k = choose(D.kinds, q++ * 1.9), o = e.walk > 1.3 ? near : e.w / 2 + e.walk + 1.4; add(p.x - p.dz * o * sd, p.z + p.dx * o * sd, k, k === 'palm' ? 0.75 + R() * 0.3 : D.big ? 0.95 + R() * 0.36 : k === 'neem' ? 0.62 + R() * 0.35 : 0.5 + R() * 0.22, true) }
      }
      // Down the middle of a wide divided road.
      if (e.gap && D.main) for (let s = 12; s < e.len - 10; s += 11 + R() * 5) { const p = city.at(e, s), g = city.gapAt(e, s); if (!own(p.x, p.z) || g - e.w < (D.median === 'garden' ? 3 : 4.5) || g > 24 || !leads(p.dx, p.dz) || R() > (D.median === 'garden' ? 0.85 : 0.45)) continue; add(p.x - (p.dz * g) / 2, p.z + (p.dx * g) / 2, D.median === 'garden' && R() < 0.5 ? 'palm' : 'neem', 0.5 + R() * 0.25, true) }
    }
    for (const [x, z] of city.planted) if (own(x, z)) add(x, z, R() < 0.5 ? 'rain' : 'neem', 0.7 + R() * 0.4, !city.isGreen(x, z))
    // Gardens and compounds: a mango or a neem looking over the wall, wherever there is open ground and the area is leafy.
    for (let i = 0; i < 1100; i++) {
      const x = x0 + R() * S, z = z0 + R() * S, g = zoneAt(x, z).garden, r = R(), v = R(), w = R(); if (r > g * 0.42 || city.isGreen(x, z)) continue; const h = city.nearest(x, z); if (h && h.d < h.edge.w / 2 + h.edge.walk + 2.4) continue
      if ([[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]].some(([a, b]) => city.blocked(x + a, z + b))) continue; add(x, z, v < 0.62 ? 'neem' : v < 0.8 ? 'palm' : v < 0.93 ? 'banyan' : 'rain', 0.5 + w * 0.42, true)
    }
    for (let i = 0; i < 280; i++) { const x = x0 + R() * S, z = z0 + R() * S; if (!city.isGreen(x, z)) continue; const grove = Math.sin(x * 0.011 + 1) * Math.cos(z * 0.013) + Math.sin(x * 0.004 - z * 0.006); if (grove > 0.72 || R() < 0.05) add(x, z, (['rain', 'neem', 'banyan', 'palm'] as const)[Math.floor(R() * 3.3)]) }
    this.blocks.push({ x: x0 + S / 2, z: z0 + S / 2, list }); this.at.set(1e9, 0); return list
  }
  update(x: number, z: number) {
    if (Math.hypot(this.at.x - x, this.at.y - z) < 14) return; this.at.set(x, z); const n = this.sets.map(() => 0)
    const half = (this.city.tile * this.city.block) / 2 + this.reach; for (const b of this.blocks) if (Math.abs(b.x - x) < half && Math.abs(b.z - z) < half) for (const t of b.list) {
      const d = Math.hypot(t.x - x, t.z - z); if (d > (t.close ? Math.min(this.reach, 430) : this.reach)) continue; const i = this.sets.findIndex((s) => s.k === t.k && s.far === d > (t.close ? 46 : 80)), s = this.sets[i]; if (n[i] >= s.leaf.instanceMatrix.count) continue
      this.o.position.set(t.x, 0.05, t.z); this.o.rotation.y = t.r; this.o.scale.setScalar(t.s); this.o.updateMatrix(); s.wood.setMatrixAt(n[i], this.o.matrix); s.leaf.setMatrixAt(n[i], this.o.matrix); s.leaf.setColorAt(n[i]++, this.c.set(TINT[t.k]).multiplyScalar(1.25 + hash(t.r) * 0.5))
    }
    this.sets.forEach((s, i) => { s.wood.count = s.leaf.count = n[i]; s.wood.visible = s.leaf.visible = n[i] > 0; s.wood.instanceMatrix.needsUpdate = s.leaf.instanceMatrix.needsUpdate = true; s.leaf.instanceColor!.needsUpdate = true })
  }
}
function leafMaterial(tex: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true, envMapIntensity: 0.6 }), sway = '#include <begin_vertex>\nvec4 wp0=modelMatrix*instanceMatrix*vec4(position,1.); transformed.xz+=vec2(sin(uTime*1.1+wp0.x*.35+wp0.y*.4),cos(uTime*.9+wp0.z*.4))*.012*position.y;'
  const patch = (s: THREE.WebGLProgramParametersWithUniforms) => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', sway) }
  // Keep the soft crown normals on both faces of a card, and let some sun through.
  m.onBeforeCompile = (s) => { patch(s); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;') }
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.42 }); d.onBeforeCompile = patch; return { m, d }
}
