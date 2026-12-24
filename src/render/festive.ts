import * as THREE from 'three'
import { type City, hash } from '../core/city'
import { type Floods, PANDALS } from '../sim/days'
import { Mesher } from './mesher'
import { U } from './materials'

const BULBS = ['#ffcf4a', '#ff5a3c', '#54d8ff', '#7dff7a', '#ff7ad9']
/** Pandals of cloth and bamboo, and arches of lights over the streets that lead to them. */
export function pandals(city: City, solid: THREE.Material) {
  const g = new THREE.Group()
  PANDALS.forEach((p, n) => {
    const m = new Mesher(), A = ['#b3202c', '#1f5a8c', '#c96a12', '#6d2a7d'][n], B = '#fbeecb', GOLD = '#e0a52e'; m.push(p.x, 0, p.z, p.ry)
    m.color('#8c2f2a').box(17, 0.16, 11.6, 0, 0, 0.1); m.color('#d9b27a').box(16, 0.02, 3, 0, 0.16, 4.2) // red carpet, coir matting
    // Pleated cloth walls
    const pleats = (w: number, h: number, x: number, z: number, a: number) => { m.push(x, 0.16, z, a); const k = Math.round(w / 0.5); for (let i = 0; i < k; i++) { m.color(i % 2 ? A : B).cyl(0.27, h, -w / 2 + (i + 0.5) * (w / k), 0, 0, 7) } m.color(GOLD).box(w, 0.3, 0.62, 0, h - 0.2, 0); m.pop() }
    pleats(15, 6, 0, -4.6, 0); pleats(7.6, 6, -7.5, -0.8, Math.PI / 2); pleats(7.6, 6, 7.5, -0.8, Math.PI / 2); pleats(4.4, 7, -5.4, 3, 0); pleats(4.4, 7, 5.4, 3, 0)
    m.color(B).box(15.4, 0.2, 8, 0, 6.1, -0.8); m.color(A).box(15.8, 1.7, 0.5, 0, 6.3, 3); m.color(GOLD).box(16.2, 0.25, 0.7, 0, 8, 3).box(16.2, 0.25, 0.7, 0, 6.2, 3)
    for (let k = -7; k <= 7; k++) { m.color(k % 2 ? GOLD : B).ball(0.32, 0.45, 0.08, k * 1.05, 7.15, 3.28, 10, 6) } // shola flowers
    // Three stepped towers
    for (const [x, h, w] of [[0, 6.6, 5.4], [-5.6, 4.2, 3.4], [5.6, 4.2, 3.4]]) { for (let k = 0; k < 5; k++) { const s = w * (1 - k * 0.17); m.color(k % 2 ? B : A).box(s, h / 5, s * 0.7, x, 8.2 + (k * h) / 5, 1.2, 0.9); m.color(GOLD).box(s + 0.25, 0.12, s * 0.7 + 0.25, x, 8.2 + ((k + 1) * h) / 5 - 0.1, 1.2) } m.color(GOLD).lathe([[0.5, 0], [0.62, 0.35], [0.2, 0.7], [0.3, 1], [0, 1.7]], 12, x, 8.2 + h, 1.2) }
    // Inside: a tall gold backdrop, marigolds and lamps
    m.glow = 1.6; m.color('#f6c04a'); const arc = 22; for (let k = 0; k < arc; k++) { const a = (k / arc) * Math.PI, b = ((k + 1) / arc) * Math.PI, r = 2.7; m.quad([Math.cos(b) * r, 2.1 + Math.sin(b) * r, -3.9], [Math.cos(b) * r * 0.8, 2.1 + Math.sin(b) * r * 0.8, -3.9], [Math.cos(a) * r * 0.8, 2.1 + Math.sin(a) * r * 0.8, -3.9], [Math.cos(a) * r, 2.1 + Math.sin(a) * r, -3.9]) }
    m.color('#ffe6a6').box(4.3, 3.9, 0.06, 0, 0.9, -4.05); m.glow = 0; m.color('#7d1f1f').box(6.4, 0.8, 2, 0, 0.16, -3.4); for (let k = 0; k < 60; k++) m.color(k % 3 ? '#f08a12' : '#ffd23c').ball(0.11, 0.1, 0.11, -3 + (k % 20) * 0.316, 1.02 + Math.floor(k / 20) * 0.13, -2.5 - (k % 2) * 0.12, 6, 4)
    for (const x of [-2.6, 2.6]) { m.color('#b9842c').lathe([[0.25, 0], [0.06, 0.15], [0.05, 1], [0.22, 1.1], [0.05, 1.16]], 10, x, 0.96, -2.7); m.glow = 5; m.color('#ffd27a').ball(0.05, 0.12, 0.05, x, 2.22, -2.7, 7, 5); m.glow = 0 }
    m.color('#fff0c8'); m.glow = 4; m.lathe([[0.1, 0], [0.9, 0.5], [1.05, 0.62], [0, 0.7]], 16, 0, 5.1, -0.6); for (let k = 0; k < 64; k++) { m.color(BULBS[k % 5]).ball(0.075, 0.075, 0.075, -7.9 + (k % 32) * 0.51, k < 32 ? 8.32 : 6.12, 3.42, 6, 4) } m.glow = 0; m.pop()
    // Arches of light along the road outside
    const h = city.nearest(p.x + Math.sin(p.ry) * 14, p.z + Math.cos(p.ry) * 14)
    if (h) for (let s = Math.max(12, h.s - 150); s < Math.min(h.edge.len - 8, h.s + 150); s += 21) {
      const e = h.edge, q = city.at(e, s), w = e.w / 2 + Math.min(1, e.walk * 0.5), k0 = Math.round(s / 21); if (city.underDeck(q.x, q.z, 4)) continue; m.push(q.x, 0, q.z, Math.atan2(q.dx, q.dz)); m.color('#c9a36a'); for (const sd of [-1, 1]) m.cyl(0.06, 5.2, sd * w, 0, 0, 6)
      const pt = (t: number, r = 0) => { const a = Math.PI * (1 - t); return [Math.cos(a) * (w + r), 5.1 + Math.sin(a) * (2.2 + r), 0] }; m.tube(Array.from({ length: 15 }, (_, i) => pt(i / 14)), 0.035, 4, false)
      m.glow = 3.4; const c = BULBS[k0 % 5], d = BULBS[(k0 + 2) % 5]; for (let i = 0; i <= 34; i++) { const [x, y] = pt(i / 34); m.color(i % 2 ? c : d).box(0.11, 0.11, 0.11, x, y, 0) } for (let i = 1; i < 12; i++) { const [x, y] = pt(i / 12, -0.62); m.color(d).box(0.3, 0.09, 0.05, x, y, 0).box(0.09, 0.3, 0.05, x, y - 0.1, 0) } m.glow = 0; m.pop()
    }
    const o = new THREE.Mesh(m.build(), solid); o.castShadow = o.receiveShadow = true; g.add(o)
  })
  g.visible = false; return g
}

/** Standing water, and rain that falls round the camera. */
export class Monsoon {
  group = new THREE.Group(); private u = { uTime: U.time, uEye: { value: new THREE.Vector3() } }
  constructor(floods: Floods, few: boolean) {
    const pos: number[] = [], idx: number[] = []; for (const p of floods.pools) { const b = pos.length / 3, n = 28; pos.push(p.x, 0.1, p.z); for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, r = p.r * (0.84 + 0.16 * hash(i * 3 + p.x)); pos.push(p.x + Math.cos(a) * r, 0.1, p.z + Math.sin(a) * r); idx.push(b, b + 1 + ((i + 1) % n), b + 1 + i) } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
    const m = new THREE.MeshStandardMaterial({ color: '#8a8168', roughness: 0.12, metalness: 0, envMapIntensity: 1.9, transparent: true, opacity: 0.8 })
    m.onBeforeCompile = (s) => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; uniform float uTime; float hh(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`).replace('#include <normal_fragment_maps>', `
      vec2 w=vec2(0.); for(int k=0;k<2;k++){ vec2 q=vWp.xz*(1.3+float(k)*.9)+float(k)*7.3, c=floor(q); float h=hh(c), t=fract(uTime*1.3+h*9.); vec2 d=fract(q)-.5-(vec2(hh(c+3.),hh(c+8.))-.5)*.4; float r=length(d); w+=normalize(d+1e-4)*sin((r-t*.5)*46.)*smoothstep(.09,0.,abs(r-t*.5))*(1.-t)*.3; }
      float fd=1./(1.+length(vViewPosition)*.05); normal=normalize(normal+(viewMatrix*vec4(w.x*fd,0.,w.y*fd,0.)).xyz);`) }
    const pools = new THREE.Mesh(g, m); pools.receiveShadow = true; pools.renderOrder = 1; pools.frustumCulled = false; this.group.add(pools)
    const N = few ? 1100 : 2600, a = new Float32Array(N * 6), e = new Float32Array(N * 2); for (let i = 0; i < N; i++) { const x = hash(i * 1.1) * 34, y = hash(i * 2.3) * 15, z = hash(i * 3.7) * 34; a.set([x, y, z, x, y, z], i * 6); e.set([0, 1], i * 2) }
    const r = new THREE.BufferGeometry(); r.setAttribute('position', new THREE.BufferAttribute(a, 3)); r.setAttribute('end', new THREE.BufferAttribute(e, 1))
    const rain = new THREE.LineSegments(r, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `attribute float end; uniform float uTime; uniform vec3 uEye; varying float vA;
      void main(){ vec3 p=position; p.y=mod(p.y-uTime*(15.+fract(p.x*7.)*4.),15.); p.xz=mod(p.xz-uEye.xz,34.)-17.; p.y+=uEye.y-6.; vec3 w=vec3(p.x+uEye.x,p.y,p.z+uEye.z)+end*vec3(.05,.55,.03); vA=(1.-smoothstep(9.,17.,length(p.xz)))*(end>.5?.05:.6)*step(0.,w.y); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: 'varying float vA; void main(){ gl_FragColor=vec4(.36,.385,.4,vA); }' })); rain.frustumCulled = false; rain.renderOrder = 5; this.group.add(rain); this.group.visible = false
  }
  follow(eye: THREE.Vector3) { this.u.uEye.value.copy(eye) }
}

/** White peaked caps for the constables. */
export class Caps {
  mesh: THREE.InstancedMesh; private o = new THREE.Object3D(); private n = 0
  constructor(solid: THREE.Material) { const m = new Mesher(); m.color('#f6f5ef').lathe([[0.1, 0], [0.108, 0.05], [0.15, 0.1], [0.145, 0.125], [0, 0.14]], 18); m.color('#b3202c').lathe([[0.111, 0.005], [0.114, 0.045]], 18); m.color('#17181a').box(0.17, 0.012, 0.1, 0, 0.004, 0.13); m.color('#e0b23c').ball(0.02, 0.024, 0.01, 0, 0.075, 0.13, 8, 5); this.mesh = new THREE.InstancedMesh(m.build(), solid, 24); this.mesh.frustumCulled = false; this.mesh.castShadow = true }
  begin() { this.n = 0 }
  /** Puts a cap on a head, given where the head has moved to from standing at rest. */
  add(head: THREE.Matrix4) { if (this.n >= 24) return; this.o.position.set(0, 1.72, 0.005); this.o.updateMatrix(); this.mesh.setMatrixAt(this.n++, this.o.matrix.premultiply(head)) }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true }
}
