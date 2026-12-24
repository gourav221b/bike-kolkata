import * as THREE from 'three'
import { NEAR_SHADOW } from './light'
import { send, view } from './view'
import { hash } from '../core/city'
import { Mesher } from './mesher'
import { U } from './materials'
import { type Clip, DHOTI_MAN, FOLK, type Model, type Models, PEOPLE, SAREE_WOMAN, UNPACK } from './models'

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
const SAREE = ['#b8232f', '#e9e2cf', '#d98b1f', '#1f6e5a', '#8a1e5c', '#2a4d9b', '#e3c23c', '#c9502b'], WASH = ['#ffffff', '#ffffff', '#ffe2c4', '#cfe0f2', '#f4c9c0', '#d6e8cf', '#f3e3a8', '#b9c2cc']
/** Tips someone over by a radians, about a level axis through their feet. */
export interface Tip { x: number; z: number; a: number }
/** Who this walker is, decided by their number. Children always get out of the way in time. */
export const isKid = (seed: number) => { const r = hash(seed * 91); return r >= 0.17 && r < 0.21 }
const isDhoti = (seed: number) => { const r = hash(seed * 91); return r >= 0.21 && r < 0.33 }
export const dressed = (seed: number) => (hash(seed * 91) < 0.17 ? 'saree' : isKid(seed) ? 'kid' : isDhoti(seed) ? 'dhoti' : 'other')
export const voiceOf = (seed: number): 'm' | 'f' => (hash(seed * 91) < 0.17 ? 'f' : isDhoti(seed) ? 'm' : PEOPLE[Math.floor(hash(seed * 17) * PEOPLE.length)].startsWith('f') ? 'f' : 'm')
export type Act = 'walk' | 'stand' | 'wait' | 'sit' | 'pedal' | 'run' | 'ride' | 'direct' | 'halt' | 'scold'
const FIRST: Act[] = ['walk', 'stand', 'wait', 'sit'] // the clips everyone has, in order; the rest are named
/** Whose handlebar the hands reach for: the order of the frames in the 'ride' clip, set in scripts/models/poses.mjs. */
export const SADDLE = { jupiter: 0, vino: 1, vespa: 2, ola: 3, motorbike: 4, scooter: 5 } as const

/** Walks scanned people through captured motion on the graphics chip: each copy only stores which moment of which clip it is in. */
function posed(model: Model) {
  const m = new THREE.MeshStandardMaterial({ map: model.map, roughness: 0.82, alphaTest: 0.35, side: THREE.DoubleSide, envMapIntensity: 0.7 })
  const head = `#include <common>\nattribute vec4 aBone,aWeight; attribute vec3 aAnim; uniform highp sampler2D tPose;
    mat4 boneAt(float b,float f){ int x=int(b+.5)*3,y=int(f+.5); vec4 r0=texelFetch(tPose,ivec2(x,y),0),r1=texelFetch(tPose,ivec2(x+1,y),0),r2=texelFetch(tPose,ivec2(x+2,y),0); return transpose(mat4(r0,r1,r2,vec4(0.,0.,0.,1.))); }
    mat4 poseAt(float f){ return boneAt(aBone.x,f)*aWeight.x+boneAt(aBone.y,f)*aWeight.y+boneAt(aBone.z,f)*aWeight.z+boneAt(aBone.w,f)*aWeight.w; }`
  const calc = 'mat4 pose=poseAt(aAnim.x)*(1.-aAnim.z)+poseAt(aAnim.y)*aAnim.z;'
  const patch = (s: THREE.WebGLProgramParametersWithUniforms) => { s.uniforms.tPose = { value: model.pose }; s.vertexShader = s.vertexShader.replace('#include <common>', head).replace('#include <begin_vertex>', `vec3 transformed=(pose*vec4(position*${UNPACK.toFixed(5)},1.)).xyz;`).replace('void main() {', `void main() { ${calc}`) }
  m.onBeforeCompile = (s) => { patch(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal=mat3(pose)*normal;'); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', 'float cloth=step(vMapUv.x,.664)*(1.-smoothstep(.1,.3,(diffuseColor.r-diffuseColor.b)/max(diffuseColor.r,.01))); diffuseColor.rgb*=mix(vec3(1.),vColor.rgb,cloth);') }
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = patch; return { m, depth }
}
interface Set3 { mesh: THREE.InstancedMesh; extra: THREE.InstancedBufferAttribute; n: number }

export class Crowd {
  group = new THREE.Group(); private hand: Record<string, Set3> = {}; private folk: Set3[][] = []; private cast: Record<string, Set3> = {}; private every: Set3[] = []; private models: Model[] = []; private clips: Partial<Record<Act, Clip>>[] = []; private o = new THREE.Object3D(); private c = new THREE.Color(); private q = new THREE.Quaternion(); private v = new THREE.Vector3(); private eye = { x: 0, z: 0 }
  constructor(models: Models, max: number) {
    const { m, depth } = personMaterial()
    for (const far of [false, true]) for (const k of ['kid'] as Dress[]) this.hand[k + (far ? '-far' : '')] = this.make(person(k, far ? 0.42 : 1), m, depth, max, 'aWalk', 2, false)
    this.cast.kid = this.make(person('kid', 0.42), m, depth, 12, 'aWalk', 2, true)
    for (const k of FOLK) { const a = models.m[k], mat = posed(a); this.models.push(a); this.clips.push(Object.fromEntries(a.clips!.map((c, i) => [c.name ?? FIRST[i] ?? 'pedal', c]))); const copy = (g: THREE.BufferGeometry) => { const own = new THREE.BufferGeometry(); for (const n in g.attributes) own.setAttribute(n, g.attributes[n]); own.setIndex(g.index); return own }; this.cast[this.folk.length] = this.make(copy(a.lods[1]), mat.m, mat.depth, 16, 'aAnim', 3, true); this.folk.push(a.lods.map((g, l) => this.make(copy(g), mat.m, mat.depth, l === 0 ? 8 : max, 'aAnim', 3, false))) }
    this.every = [...Object.values(this.hand), ...this.folk.flat(), ...Object.values(this.cast)]
  }
  private make(g: THREE.BufferGeometry, m: THREE.Material, depth: THREE.Material, max: number, name: string, size: number, shadow: boolean): Set3 {
    const mesh = new THREE.InstancedMesh(g, m, max), extra = new THREE.InstancedBufferAttribute(new Float32Array(max * size), size); extra.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, extra); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, this.c.set('#fff')); mesh.count = 0; if (shadow) { mesh.customDepthMaterial = depth; mesh.castShadow = true; mesh.layers.set(NEAR_SHADOW) } this.group.add(mesh); return { mesh, extra, n: 0 }
  }
  begin(x: number, z: number) { this.eye = { x, z }; for (const s of this.every) s.n = 0 }
  private pick(seed: number, who: number) { const r = hash(seed * 91); return who >= 0 ? who : r < 0.17 ? SAREE_WOMAN : isDhoti(seed) ? DHOTI_MAN : Math.floor(hash(seed * 17) * PEOPLE.length) }
  /** The two frames of a clip to blend, and how far between them. */
  private when(k: number, act: Act, phase: number) {
    const all = this.clips[k], c = all[act] ?? (act === 'run' ? all.walk! : all.stand!); if (act === 'ride') return [c.at + phase, c.at + phase, 0]
    const turns = act === 'walk' || act === 'pedal' || act === 'run'; let f = 0; if (turns) f = (((phase / 6.2832) % 1) + 1) % 1 * c.n; else { const t = (((phase / c.time) % 2) + 2) % 2; f = (t > 1 ? 2 - t : t) * (c.n - 1.001) }
    const a = Math.floor(f); return [c.at + a, c.at + (turns ? (a + 1) % c.n : Math.min(c.n - 1, a + 1)), f - a]
  }
  private size(seed: number, act: Act) { return act === 'pedal' || act === 'ride' ? 1 : 0.93 + hash(seed * 33) * 0.08 }
  private set(x: number, y: number, z: number, ry: number, h: number, tip?: Tip) { this.o.position.set(x, y, z); this.o.rotation.set(0, ry, 0); if (tip) this.o.quaternion.premultiply(this.q.setFromAxisAngle(this.v.set(tip.x, 0, tip.z), tip.a)); this.o.scale.setScalar(h); this.o.updateMatrix(); return this.o.matrix }
  /** phase is in radians per stride for walking and running, seconds for everything else, and whose seat it is for riding. */
  add(seed: number, x: number, y: number, z: number, ry: number, phase: number, act: Act, who = -1, tip?: Tip) {
    const seen = view.sees(x, y + 0.9, z, 1.1) && Math.hypot(x - view.eye.x, y + 1.2 - view.eye.y, z - view.eye.z) > 1.25, shade = view.shades(x, y + 0.9, z, 1); if (!seen && !shade) return; const d = Math.hypot(x - this.eye.x, z - this.eye.z)
    if (who < 0 && act !== 'sit' && isKid(seed)) {
      const h = 0.68 * (0.95 + hash(seed * 33) * 0.1), M = this.set(x, y, z, ry, h, tip), go = act === 'walk' || act === 'run' ? 1 : 0
      for (const s of [seen ? this.hand[d > 26 ? 'kid-far' : 'kid'] : null, shade ? this.cast.kid : null]) if (s && s.n < s.mesh.instanceMatrix.count) { s.mesh.setMatrixAt(s.n, M); s.mesh.setColorAt(s.n, this.c.set(SAREE[Math.floor(hash(seed * 71) * 8)])); s.extra.setXY(s.n++, phase, go) } return
    }
    const k = this.pick(seed, who), set = this.folk[k], [a, b, f] = this.when(k, act, phase), M = this.set(x, y, z, ry, this.size(seed, act), tip); let l = d < 8 ? 0 : d < 26 ? 1 : 2; if (l === 0 && set[0].n >= set[0].mesh.instanceMatrix.count) l = 1
    for (const s of [seen ? set[l] : null, shade ? this.cast[k] : null]) if (s && s.n < s.mesh.instanceMatrix.count) { s.mesh.setMatrixAt(s.n, M); s.mesh.setColorAt(s.n, this.c.set((k === SAREE_WOMAN ? SAREE : WASH)[Math.floor(hash(seed * 71) * 8)])); s.extra.setXYZ(s.n++, a, b, f) }
  }
  private m4 = new THREE.Matrix4()
  /** Where someone's head is at this moment of what they are doing, for putting a hat on it. */
  head(out: THREE.Matrix4, seed: number, x: number, y: number, z: number, ry: number, phase: number, act: Act, who: number, tip?: Tip) {
    const m = this.models[who], [a, b, f] = this.when(who, act, phase), P = m.pose!.image.data as unknown as Uint16Array, at = (fr: number, i: number) => THREE.DataUtils.fromHalfFloat(P[(fr * m.bones! + m.head!) * 12 + i]), e = Array.from({ length: 12 }, (_, i) => at(a, i) * (1 - f) + at(b, i) * f)
    return out.copy(this.set(x, y, z, ry, this.size(seed, act), tip)).multiply(this.m4.set(e[0], e[1], e[2], e[3], e[4], e[5], e[6], e[7], e[8], e[9], e[10], e[11], 0, 0, 0, 1))
  }
  end() { for (const s of this.every) { s.mesh.count = s.n; s.mesh.visible = s.n > 0; if (!s.n) continue; send(s.mesh.instanceMatrix, s.n); send(s.mesh.instanceColor!, s.n); send(s.extra, s.n) } }
}
