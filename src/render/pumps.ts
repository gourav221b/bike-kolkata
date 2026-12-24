import * as THREE from 'three'
import type { City } from '../core/city'
import { PUMPS, RING } from '../sim/errands'
import { Mesher } from './mesher'
import { solidMaterial, U } from './materials'

/** The canopy lettering, painted once: petrol in Bengali and English, and the day's price board. */
function lettering(price: number) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1024, 512)
  g.fillStyle = '#b3241a'; g.fillRect(8, 8, 1008, 176); g.fillStyle = '#fff6dc'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = "400 122px Galada"; g.fillText('হুগলি পেট্রোল', 330, 100, 600); g.font = "700 74px 'Anek Bangla Variable'"; g.fillText('Hooghly Petrol', 815, 102, 380)
  g.fillStyle = '#15375f'; g.fillRect(8, 200, 300, 304); g.fillStyle = '#fff6dc'; g.font = "700 60px 'Anek Bangla Variable'"; g.fillText('পেট্রোল', 158, 250); g.fillText('Petrol', 158, 318); g.fillStyle = '#ffd23f'; g.font = "700 116px 'Anek Bangla Variable'"; g.fillText(`₹${price}`, 158, 424, 270)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t
}
const cell = (x: number, y: number, w: number, h: number) => [x / 1024, 1 - (y + h) / 512, (x + w) / 1024, 1 - y / 512]

/** Petrol pumps. Local +z faces the road and x runs along the kerb. */
export function stations(city: City, price: number) {
  const g = new THREE.Group(), mat = solidMaterial(lettering(price)), FASCIA = cell(14, 14, 996, 164), BOARD = cell(12, 204, 292, 296)
  const plain = [0.62, 0.3, 0.62, 0.3] // white paper, so plain colours stay true
  for (const p of PUMPS) {
    const m = new Mesher(), s = Math.sin(p.ry), c = Math.cos(p.ry), solid = (x: number, z: number, w: number, d: number) => { const q = [[-w, -d], [w, -d], [w, d], [-w, d]].flatMap(([a, b]) => { const X = x + a / 2, Z = z + b / 2; return [p.x + X * c + Z * s, p.z - X * s + Z * c] }); city.addSolid(Float32Array.from(q)) }
    m.push(p.x, 0, p.z, p.ry); m.color('#a9a69c').box(22, 0.13, 12.4, 0, 0, 0.2); m.color('#7d7a72'); for (let x = -8; x <= 8; x += 4) m.box(0.05, 0.006, 12.2, x, 0.13, 0.2)
    m.color('#e9e6da').box(13, 0.55, 7.4, 0, 5.1, 0.4); m.color('#cfccc0').box(12.6, 0.04, 7, 0, 5.07, 0.4); m.color('#fff4d6'); m.glow = 4; for (const x of [-4, 0, 4]) for (const z of [-1, 1.9]) m.box(1.3, 0.03, 0.5, x, 5.05, z); m.glow = 0
    for (const [x, z, a, w] of [[0, 4.12, 0, 13], [0, -3.32, Math.PI, 13], [6.52, 0.4, Math.PI / 2, 7.4], [-6.52, 0.4, -Math.PI / 2, 7.4]]) { m.push(x, 5, z, a); m.color('#b3241a').box(w + 0.05, 0.95, 0.08, 0, 0, 0); m.color('#ffffff'); m.glow = 0.9; const l = Math.min(w, 5.9); for (const o of w > 9 ? [-3.1, 3.1] : [0]) m.quad([o - l / 2, 0.02, 0.06], [o + l / 2, 0.02, 0.06], [o + l / 2, 0.93, 0.06], [o - l / 2, 0.93, 0.06], FASCIA); m.glow = 0; m.pop() }
    for (const x of [-3.4, 3.4]) {
      m.color('#d8d5c8').box(3.4, 0.18, 1.1, x, 0.13, 0); m.color('#e9e6da').box(0.42, 5, 0.42, x - 1.2, 0.13, 0).box(0.42, 5, 0.42, x + 1.2, 0.13, 0); solid(x, 0, 3.2, 0.9)
      m.color('#f3f1e8').box(1, 1.75, 0.62, x, 0.31, 0); m.color('#b3241a').box(1.02, 0.4, 0.64, x, 2.06, 0).box(1.02, 0.5, 0.64, x, 0.31, 0)
      for (const f of [1, -1]) { m.color('#101512').box(0.7, 0.42, 0.02, x, 1.45, f * 0.32); m.color('#9dff8a'); m.glow = 2; for (let k = 0; k < 4; k++) m.box(0.1, 0.16, 0.01, x - 0.22 + k * 0.15, 1.62, f * 0.335); m.glow = 0; m.color('#1b1b1b').box(0.09, 0.34, 0.12, x + 0.38, 1, f * 0.36).tube([[x + 0.38, 1.02, f * 0.4], [x + 0.62, 0.55, f * 0.5], [x + 0.66, 0.9, f * 0.42], [x + 0.52, 1.8, f * 0.3]], 0.025, 5, false) }
    }
    m.color('#efe7d2').box(5.4, 3.1, 2.6, 6.6, 0.13, -4.5); m.color('#b3241a').box(5.7, 0.28, 2.9, 6.6, 3.23, -4.5); m.color('#2a3f4c').box(2.6, 1.25, 0.04, 5.7, 1.1, -3.19); m.color('#5b3c26').box(0.95, 2.1, 0.05, 8.2, 0.13, -3.19); solid(6.6, -4.5, 5.4, 2.6)
    m.color('#8d9194').box(0.22, 4.4, 0.22, -9.6, 0.13, 5).box(0.22, 4.4, 0.22, -7.9, 0.13, 5); m.color('#15375f').box(2.2, 2.2, 0.16, -8.75, 2.5, 5); solid(-8.75, 5, 2, 0.3); m.color('#ffffff'); m.glow = 0.8; for (const f of [1, -1]) { m.push(-8.75, 2.5, 5, f > 0 ? 0 : Math.PI); m.quad([-1.06, 0.04, 0.09], [1.06, 0.04, 0.09], [1.06, 2.16, 0.09], [-1.06, 2.16, 0.09], BOARD); m.pop() } m.glow = 0
    // The charging post, for the electric scooter
    m.color('#f3f1e8').box(0.62, 1.5, 0.36, 9.7, 0.13, -0.6); m.color('#17803f').box(0.64, 0.34, 0.38, 9.7, 1.63, -0.6).box(0.64, 0.1, 0.38, 9.7, 0.13, -0.6); m.color('#101512').box(0.36, 0.26, 0.01, 9.7, 1.2, -0.415); m.color('#5dffa0'); m.glow = 2.4; for (let k = 0; k < 4; k++) m.box(0.05, 0.05 + k * 0.035, 0.01, 9.59 + k * 0.075, 1.24, -0.408); m.box(0.4, 0.05, 0.01, 9.7, 1.78, -0.405); m.glow = 0; m.color('#1b1b1b').tube([[9.98, 1.1, -0.5], [10.2, 0.45, -0.3], [10.12, 0.3, -0.1], [10.02, 0.75, -0.36]], 0.022, 5, false); solid(9.7, -0.6, 0.6, 0.4)
    m.color('#c0392b'); for (let k = 0; k < 4; k++) m.lathe([[0.15, 0], [0.12, 0.28], [0.12, 0.3]], 8, 2.6 + k * 0.42, 0.13, -4.3) // sand buckets
    m.pop(); const uv = m.uv; for (let i = 0; i < uv.length; i += 2) if (!uv[i] && !uv[i + 1]) { uv[i] = plain[0]; uv[i + 1] = plain[1] }
    const o = new THREE.Mesh(m.build(), mat); o.castShadow = o.receiveShadow = true; g.add(o)
  }
  return g
}

/** Painted rings on the road, with a column of light you can see from down the street. */
export class Rings {
  group = new THREE.Group(); private set: { ring: THREE.Mesh; beam: THREE.Mesh; mat: THREE.MeshBasicMaterial[] }[] = []; private n = 0
  constructor(max = 10) {
    const ring = new THREE.RingGeometry(RING - 0.42, RING, 48).rotateX(-Math.PI / 2), beam = new THREE.CylinderGeometry(RING - 0.2, RING - 0.2, 1, 40, 1, true).translate(0, 0.5, 0), uv = beam.attributes.uv, col = new Float32Array(uv.count * 4); for (let i = 0; i < uv.count; i++) col.set([1, 1, 1, 1 - uv.getY(i)], i * 4); beam.setAttribute('color', new THREE.BufferAttribute(col, 4))
    for (let i = 0; i < max; i++) { const a = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), b = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, vertexColors: true, fog: false, opacity: 0.17 }), q = { ring: new THREE.Mesh(ring, a), beam: new THREE.Mesh(beam, b), mat: [a, b] }; q.beam.renderOrder = 4; this.set.push(q); this.group.add(q.ring, q.beam) }
  }
  begin() { this.n = 0 }
  add(x: number, z: number, color: string, tall: number, wide = 1) { const q = this.set[this.n++]; if (!q) return; const t = U.time.value; for (const m of q.mat) m.color.set(color); q.ring.position.set(x, 0.05, z); q.ring.scale.setScalar(wide * (1 + Math.sin(t * 3) * 0.03)); q.beam.position.set(x, 0.05, z); q.beam.scale.set(wide, tall, wide) }
  end() { this.set.forEach((q, i) => { q.ring.visible = q.beam.visible = i < this.n }) }
}

/** A blue ribbon laid on the road ahead, with arrows that run the way you should go. */
export class Trail {
  mesh: THREE.Mesh; private pos: Float32Array; private uv: Float32Array; private tex: THREE.CanvasTexture; private readonly n = 46
  constructor() {
    const k = document.createElement('canvas'); k.width = 32; k.height = 64; const c = k.getContext('2d')!; c.fillStyle = '#2f7be8'; c.fillRect(0, 0, 32, 64); c.fillStyle = '#dcebff'; c.beginPath(); c.moveTo(4, 40); c.lineTo(16, 22); c.lineTo(28, 40); c.lineTo(28, 50); c.lineTo(16, 32); c.lineTo(4, 50); c.fill(); this.tex = new THREE.CanvasTexture(k); this.tex.wrapT = THREE.RepeatWrapping; this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8
    const g = new THREE.BufferGeometry(), idx: number[] = [], col = new Float32Array(this.n * 8); this.pos = new Float32Array(this.n * 6); this.uv = new Float32Array(this.n * 4); for (let i = 0; i < this.n; i++) { const a = Math.min(1, i / 4) * Math.min(1, (this.n - 1 - i) / 12) * 0.72; col.set([1, 1, 1, a, 1, 1, 1, a], i * 8); if (i) { const b = i * 2; idx.push(b - 2, b - 1, b, b - 1, b + 1, b) } }
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(idx)
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, vertexColors: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 2; this.mesh.visible = false
  }
  /** Lays the ribbon along the first hundred metres or so of a route. */
  lay(pts: number[] | null, height: (x: number, z: number) => number) {
    this.mesh.visible = !!pts && pts.length > 5; if (!pts || !this.mesh.visible) return; this.tex.offset.y = -((U.time.value * 0.9) % 1)
    let i = 2, x = pts[0], z = pts[1], far = 0, dx = 0, dz = -1; const step = 2.4
    for (let k = 0; k < this.n; k++) { let go = k ? step : 0; while (go > 0 && i < pts.length) { const l = Math.hypot(pts[i] - x, pts[i + 1] - z); if (l > 0.05) { const a = (pts[i] - x) / l, b = (pts[i + 1] - z) / l; dx += (a - dx) * 0.6; dz += (b - dz) * 0.6 } if (l <= go) { x = pts[i]; z = pts[i + 1]; go -= l; far += l; i += 2 } else { x += ((pts[i] - x) / l) * go; z += ((pts[i + 1] - z) / l) * go; far += go; go = 0 } }
      const q = Math.hypot(dx, dz) || 1, y = height(x, z) + 0.06, w = 0.55; this.pos.set([x + (dz / q) * w, y, z - (dx / q) * w, x - (dz / q) * w, y, z + (dx / q) * w], k * 6); this.uv.set([0, far / 2.2, 1, far / 2.2], k * 4) }
    const g = this.mesh.geometry; g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = true
  }
}
/** Loose banknotes on the road. */
export class Notes {
  mesh: THREE.InstancedMesh; private o = new THREE.Object3D()
  constructor() { const m = new Mesher(); m.glow = 0.8; m.color('#e9cf74').box(0.42, 0.015, 0.2, 0, 0, 0); m.color('#8f5f1c').box(0.12, 0.018, 0.12, 0.08, 0.001, 0); m.glow = 0; this.mesh = new THREE.InstancedMesh(m.build(), solidMaterial(null), 40); this.mesh.frustumCulled = false }
  draw(at: { x: number; z: number; age: number }[], t: number) { let n = 0; for (const p of at) { if (n >= 40) break; const up = Math.min(1, p.age * 1.6), fade = p.age > 40 ? Math.max(0.01, (45 - p.age) / 5) : 1; this.o.position.set(p.x, 0.16 + 0.12 * Math.sin(t * 2 + p.x) + Math.sin(up * Math.PI) * 1.1, p.z); this.o.rotation.set(0.35, t * 1.6 + p.z, 0); this.o.scale.setScalar(2.1 * fade); this.o.updateMatrix(); this.mesh.setMatrixAt(n++, this.o.matrix) } this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true }
}
