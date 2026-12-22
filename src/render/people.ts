import * as THREE from 'three'
import { hash } from '../core/city'
import { Mesher } from './mesher'
import { U } from './materials'

// Limbs are tagged in the mesh and swung by the shader, so a crowd costs almost nothing.
const enum L { body, legL, legR, armL, armR }
export type Dress = 'shirt' | 'lungi' | 'saree' | 'kurti' | 'kid'

function person(d: Dress, detail: number) {
  const m = new Mesher(); m.detail = detail
  const skin = d === 'saree' ? '#8d5b3c' : '#7d4e33', hair = '#17120f', woman = d === 'saree' || d === 'kurti'
  const cloth = (c = '#ffffff') => { m.color(c); tint = 1 }, plain = (c: string) => { m.color(c); tint = 0 }; let tint = 0; const tints: number[] = []
  const mark = () => { while (tints.length < m.count) tints.push(tint) }
  const limb = (l: L) => { mark(); m.glow = l }
  // Head
  plain(skin); m.ball(0.078, 0.105, 0.092, 0, 1.6, 0.012, 14, 10); m.ball(0.014, 0.02, 0.02, 0, 1.59, 0.108, 6, 4); m.ball(0.012, 0.026, 0.018, 0.08, 1.6, 0, 6, 4).ball(0.012, 0.026, 0.018, -0.08, 1.6, 0, 6, 4); m.lathe([[0.048, 1.4], [0.046, 1.52]], 10); mark()
  plain(hair); m.ball(0.087, 0.085, 0.098, 0, 1.642, -0.014, 14, 8); if (woman) m.ball(0.05, 0.055, 0.045, 0, 1.6, -0.115, 10, 6); for (const s of [-1, 1]) m.ball(0.011, 0.008, 0.006, s * 0.03, 1.613, 0.1, 6, 4).box(0.032, 0.007, 0.01, s * 0.03, 1.634, 0.098); if (!woman && d !== 'kid') m.box(0.05, 0.012, 0.014, 0, 1.558, 0.1); mark()
  // Torso, flattened front to back
  const torso = (prof: number[][], flat: number) => { const at = m.count; m.lathe(prof, 18); for (let i = at; i < m.count; i++) { m.pos[i * 3 + 2] *= flat; m.nor[i * 3 + 2] /= flat } mark() }
  cloth(); torso(woman ? [[0.15, 0.86], [0.165, 0.95], [0.125, 1.1], [0.15, 1.26], [0.165, 1.36], [0.1, 1.44], [0.05, 1.47]] : [[0.165, 0.84], [0.17, 0.95], [0.165, 1.1], [0.185, 1.28], [0.19, 1.37], [0.11, 1.445], [0.052, 1.48]], 0.64)
  // Arms
  for (const s of [-1, 1]) { limb(s < 0 ? L.armL : L.armR); const x = woman ? 0.17 : 0.2; cloth(); m.tube([[s * (x - 0.04), 1.385, 0], [s * (x + 0.012), 1.34, 0], [s * (x + 0.03), 1.18, -0.01]], [0.054, 0.052, 0.05], 9); mark(); plain(skin); m.tube([[s * (x + 0.03), 1.2, -0.01], [s * (x + 0.04), 1.08, 0], [s * (x + 0.04), 0.87, 0.06]], [0.04, 0.037, 0.028], 8); m.ball(0.032, 0.055, 0.022, s * (x + 0.04), 0.82, 0.075, 8, 6); mark() }
  if (d === 'saree' || d === 'kurti') { limb(L.body); cloth(d === 'saree' ? '#ffffff' : '#ffffff'); torso(d === 'saree' ? [[0.23, 0.06], [0.21, 0.3], [0.19, 0.65], [0.175, 0.9]] : [[0.215, 0.52], [0.19, 0.72], [0.17, 0.92]], 0.78); if (d === 'saree') { plain('#e4b73f'); torso([[0.234, 0.05], [0.232, 0.09]], 0.78); cloth(); m.tube([[0.12, 0.98, 0.1], [0.02, 1.2, 0.125], [-0.1, 1.38, 0.09], [-0.14, 1.42, -0.02], [-0.13, 1.2, -0.13], [-0.12, 0.8, -0.16]], [0.05, 0.065, 0.06, 0.055, 0.06, 0.05], 7); mark() } }
  for (const s of [-1, 1]) { limb(s < 0 ? L.legL : L.legR); if (d === 'saree') { plain(skin); m.box(0.075, 0.05, 0.19, s * 0.075, 0, 0.03); mark(); continue }
    if (d === 'shirt') plain('#33383f'); else if (d === 'kurti') plain('#efe8d6'); else if (d === 'kid') plain('#2a3f6b'); else plain(skin)
    m.tube([[s * 0.085, 0.92, 0], [s * 0.09, 0.5, 0.012], [s * 0.09, 0.09, -0.01]], d === 'lungi' ? [0.07, 0.052, 0.036] : [0.088, 0.068, 0.056], 10); mark(); plain(d === 'shirt' ? '#1f1a17' : '#5b3a26'); m.ball(0.045, 0.04, 0.12, s * 0.09, 0.035, 0.045, 8, 5); mark() }
  if (d === 'lungi') { limb(L.body); cloth('#ffffff'); torso([[0.21, 0.36], [0.2, 0.55], [0.18, 0.92]], 0.76); plain('#efeade'); m.tube([[0.15, 1.3, 0.1], [0.1, 1.45, -0.02], [-0.1, 1.45, -0.02], [-0.15, 1.3, 0.1]], 0.03, 6); mark() }
  if (d === 'shirt') { limb(L.body); plain('#6a4a30'); m.box(0.08, 0.3, 0.24, 0.24, 0.86, -0.02); mark() }
  mark(); const g = m.build(); g.setAttribute('aTint', new THREE.Float32BufferAttribute(tints, 1)); return g
}
function personMaterial() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, envMapIntensity: 0.7 })
  const pose = `
    int lb=int(aGlow+.5); float ph=aWalk.x, amp=aWalk.y, sw=sin(ph)*amp; vec3 P=position;
    float ang=0.,py=0.; if(lb==1){ang=sw*.62;py=.92;} if(lb==2){ang=-sw*.62;py=.92;} if(lb==3){ang=-sw*.5;py=1.36;} if(lb==4){ang=sw*.5;py=1.36;}
    if(lb>0){ float bend=0.; if(lb<3&&P.y<.5){ bend=max(0.,(lb==1?-1.:1.)*cos(ph))*amp*.7; float yy=P.y-.5,zz=P.z; P.y=.5+yy*cos(bend)+zz*sin(bend)*0.; P.z=zz*cos(bend)+yy*sin(bend); } if(lb>2&&P.y<1.1) P.z+=(1.1-P.y)*.22*amp; float yy=P.y-py,zz=P.z; P.y=py+yy*cos(ang)-zz*sin(ang)*0.; P.z=zz*cos(ang)-yy*sin(ang); }
    P.y+=abs(sin(ph))*amp*.025; P.x+=(1.-amp)*sin(uTime*.8+ph)*.012*P.y;`
  const patch = (s: THREE.WebGLProgramParametersWithUniforms) => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow,aTint; attribute vec2 aWalk; uniform float uTime;').replace('#include <begin_vertex>', `${pose} vec3 transformed=P;`) }
  m.onBeforeCompile = (s) => { patch(s); s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb=color.rgb*mix(vec3(1.),instanceColor.rgb,aTint);') }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = patch
  return { m, depth }
}
const CLOTH = ['#d8d4c8', '#9fb7cc', '#b8463a', '#3d6b9e', '#e2b655', '#6f8f63', '#8f4a7a', '#f0ece0', '#46505c', '#d98a3d', '#5fa39a', '#c7647a']
const SAREE = ['#b8232f', '#e9e2cf', '#d98b1f', '#1f6e5a', '#8a1e5c', '#2a4d9b', '#e3c23c', '#c9502b']

export class Crowd {
  group = new THREE.Group(); private kinds: Dress[] = ['shirt', 'lungi', 'saree', 'kurti', 'kid']; private sets: Record<string, { mesh: THREE.InstancedMesh; walk: THREE.InstancedBufferAttribute; n: number }> = {}
  private o = new THREE.Object3D(); private c = new THREE.Color()
  constructor(max: number) {
    const { m, depth } = personMaterial()
    for (const far of [false, true]) for (const k of this.kinds) { const g = person(k, far ? 0.42 : 0.9), mesh = new THREE.InstancedMesh(g, m, max), walk = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); walk.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aWalk', walk); mesh.customDepthMaterial = depth; mesh.castShadow = !far; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, this.c.set('#fff')); mesh.count = 0; this.sets[k + (far ? '-far' : '')] = { mesh, walk, n: 0 }; this.group.add(mesh) }
  }
  static dress(seed: number): Dress { return seed < 0.44 ? 'shirt' : seed < 0.56 ? 'lungi' : seed < 0.77 ? 'saree' : seed < 0.95 ? 'kurti' : 'kid' }
  begin() { for (const k in this.sets) this.sets[k].n = 0 }
  add(seed: number, x: number, y: number, z: number, ry: number, phase: number, amp: number, far = false) {
    const k = Crowd.dress(seed), s = this.sets[far ? k + '-far' : k]; if (s.n >= s.mesh.instanceMatrix.count) return
    const h = (k === 'kid' ? 0.68 : k === 'saree' || k === 'kurti' ? 0.94 : 1) * (0.95 + hash(seed * 33) * 0.1); this.o.position.set(x, y, z); this.o.rotation.y = ry; this.o.scale.set(h, h, h); this.o.updateMatrix()
    s.mesh.setMatrixAt(s.n, this.o.matrix); s.mesh.setColorAt(s.n, this.c.set((k === 'saree' ? SAREE : CLOTH)[Math.floor(hash(seed * 71) * (k === 'saree' ? 8 : 12))])); s.walk.setXY(s.n, phase, amp); s.n++
  }
  end() { for (const k in this.sets) { const s = this.sets[k]; s.mesh.count = s.n; s.mesh.visible = s.n > 0; s.mesh.instanceMatrix.needsUpdate = true; s.mesh.instanceColor!.needsUpdate = true; s.walk.needsUpdate = true } }
}
