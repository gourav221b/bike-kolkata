// Skeletons and how to pose them. Shared by folk.mjs and poses.mjs.
import { readFileSync } from 'node:fs'
globalThis.self = globalThis
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) }
export const THREE = await import('three'); const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'), warn = console.warn; console.warn = (...a) => { if (!String(a[0]).includes('No target node')) warn(...a) }
export const V3 = THREE.Vector3, Q = THREE.Quaternion
export const fbx = (p) => { const b = readFileSync(p); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '') }

const SIDE = { l: 'L', r: 'R' }, LONG = { l: 'Left', r: 'Right' }
const TURNS = { hips: ['Bip01_Pelvis', 'Hips'], spine: ['Bip01_Spine', 'Spine'], spine1: ['Bip01_Spine1', 'Spine1'], spine2: ['Bip01_Spine2', 'Spine2'], neck: ['Bip01_Neck', 'Neck'], head: ['Bip01_Head', 'Head'] }
const LIMBS = {}; for (const s of ['l', 'r']) Object.assign(LIMBS, { [s + 'Arm']: ['UpperArm', 'Arm'], [s + 'Fore']: ['Forearm', 'ForeArm'], [s + 'Hand']: ['Hand', 'Hand'], [s + 'Up']: ['Thigh', 'UpLeg'], [s + 'Leg']: ['Calf', 'Leg'], [s + 'Foot']: ['Foot', 'Foot'], [s + 'Toe']: ['Toe0', 'ToeBase'] })
export const NEXT = { Arm: 'Fore', Fore: 'Hand', Up: 'Leg', Leg: 'Foot', Foot: 'Toe' }
const nameIn = (key, long) => TURNS[key]?.[long ? 1 : 0] ?? (long ? LONG[key[0]] + LIMBS[key][1] : `Bip01_${SIDE[key[0]]}_${LIMBS[key][0]}`)

/** A skeleton at rest, in metres, feet on the ground, facing +z. Poses it from turns of the trunk and directions of the limbs. */
export class Rig {
  constructor(joints, long) { // joints: { name, parent, p }
    this.j = joints; this.key = {}; const clean = (n) => n.replace(/^mixamorig:?/, '').replace(/_0\d+$/, '')
    for (const k of [...Object.keys(TURNS), ...Object.keys(LIMBS)]) { const i = joints.findIndex((q) => clean(q.name) === nameIn(k, long)); if (i < 0) throw new Error('no bone for ' + k); this.key[k] = i }
    this.of = Object.fromEntries(Object.entries(this.key).map(([k, i]) => [i, k]))
  }
  at(k) { return this.j[this.key[k]].p }
  pose({ hips, turn, aim }) {
    const done = [], out = new Float32Array(this.j.length * 12), M = new THREE.Matrix4(), go = (i) => {
      if (done[i]) return done[i]; const { p, parent } = this.j[i], k = this.of[i]; let d = new Q(), at = p.clone()
      if (k === 'hips') { d = turn.hips.clone(); at = hips.clone() } else if (parent >= 0) {
        const up = go(parent); d = up.d.clone(); at = p.clone().sub(this.j[parent].p).applyQuaternion(up.d).add(up.at)
        if (turn[k]) d = turn[k].clone(); else if (aim[k]) { const n = this.at(k[0] + NEXT[k.slice(1)]).clone().sub(p).normalize().applyQuaternion(d); d.premultiply(new Q().setFromUnitVectors(n, aim[k])) }
      } return (done[i] = { d, at })
    }
    this.j.forEach((q, i) => { const { d, at } = go(i); M.makeRotationFromQuaternion(d).setPosition(at.sub(q.p.clone().applyQuaternion(d)).clone()); done[i].at = q.p.clone().applyQuaternion(d).add(new V3().setFromMatrixPosition(M)); const e = M.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[i * 12 + r * 4 + c] = e[c * 4 + r] })
    return out
  }
}
/** The four movements everyone has: walking, standing, waiting and sitting. */
export const BASE = (g) => [[`all_animations_max_motextr_xy/${g}_walk_neutral.max.fbx`, 24], [`all_animations_max_motextr_static/${g}_idle_breathe_01.max.fbx`, 16], [`all_animations_max_motextr_static/${g}_idle_waiting_01.max.fbx`, 32], ['all_animations_max_motextr_static/m_sit_chair_idle_neutral_01.max.fbx', 2]]
/** Captured motion, as trunk turns and limb directions that any skeleton can follow. */
export function motion(rb, g, files = BASE(g)) {
  const A = rb + '/Assets/Animations/', root = fbx(`${rb}/Assets/Avatars/Adults/${g === 'm' ? 'Male_Adult_02' : 'Female_Adult_05'}/Export/${g === 'm' ? 'Male_Adult_02' : 'Female_Adult_05'}.fbx`), rig = []; root.traverse((o) => { if (o.isBone) rig.push(o) }); root.updateMatrixWorld(true)
  const bone = Object.fromEntries([...Object.keys(TURNS), ...Object.keys(LIMBS)].map((k) => [k, rig.find((b) => b.name === nameIn(k, false))])), rest = Object.fromEntries(Object.entries(bone).map(([k, b]) => [k, b.getWorldQuaternion(new Q()).invert()])), bind = rig.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() })), high = bone.hips.getWorldPosition(new V3()).y
  return files.map(([file, n]) => {
    const clip = fbx(A + file).animations[0], walk = /walk|run/.test(file), time = Math.min(clip.duration, 7); rig.forEach((b, i) => { b.position.copy(bind[i].p); b.quaternion.copy(bind[i].q) })
    const mix = new THREE.AnimationMixer(root); mix.clipAction(new THREE.AnimationClip('c', clip.duration, clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Bip01.position'))).play(); let home; const hip = rig.find((b) => b.name === 'Bip01')
    const frames = Array.from({ length: n }, (_, k) => {
      mix.setTime((k / n) * time * 0.9999); if (walk) { home ??= hip.position.clone(); hip.position.x = home.x; hip.position.z = home.z; hip.position.y *= bind[rig.indexOf(hip)].p.y / 90.2 } root.updateMatrixWorld(true)
      const at = (b) => b.getWorldPosition(new V3()), aim = {}, turn = {}
      for (const k of Object.keys(TURNS)) turn[k] = bone[k].getWorldQuaternion(new Q()).multiply(rest[k]); for (const s of ['l', 'r']) for (const [a, b] of Object.entries(NEXT)) aim[s + a] = at(bone[s + b]).sub(at(bone[s + a])).normalize()
      const h = at(bone.hips).divideScalar(high); return { hips: h, turn, aim }
    }); mix.stopAllAction(); return { n, time, frames }
  })
}
/** Two-bone reach: from a to b with the middle joint bent towards `to`. Returns the two directions. */
export function reach(a, b, l1, l2, to) { const d = b.clone().sub(a), l = Math.min(d.length(), (l1 + l2) * 0.998), n = d.normalize(), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), side = to.clone().addScaledVector(n, -to.dot(n)).normalize(), mid = n.clone().multiplyScalar(x).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - x * x))); return [mid.clone().normalize(), n.clone().multiplyScalar(l).sub(mid).normalize()] }
/** Sitting on a roadster and turning the pedals. The origin is the ground under the middle of the bicycle. */
export function pedalling(rig, n, B) {
  const X = new V3(1, 0, 0), tip = (a) => new Q().setFromAxisAngle(X, a), len = (a, b) => rig.at(a).distanceTo(rig.at(b)), hips = new V3(0, B.saddle[0] + 0.1, B.saddle[1]), turn = { hips: tip(0.16), spine: tip(0.24), spine1: tip(0.3), spine2: tip(0.34), neck: tip(0.12), head: tip(0.02) }
  return Array.from({ length: n }, (_, k) => {
    const aim = {}, spots = rig.pose({ hips, turn, aim }), place = (key) => { const i = rig.key[key], e = spots.subarray(i * 12, i * 12 + 12), p = rig.at(key); return new V3(e[0] * p.x + e[1] * p.y + e[2] * p.z + e[3], e[4] * p.x + e[5] * p.y + e[6] * p.z + e[7], e[8] * p.x + e[9] * p.y + e[10] * p.z + e[11]) }
    for (const [s, x] of [['l', 1], ['r', -1]]) {
      const a = (k / n) * Math.PI * 2 + (s === 'l' ? 0 : Math.PI), foot = new V3(x * 0.115, B.hub[0] + Math.sin(a) * B.crank + 0.115, B.hub[1] + Math.cos(a) * B.crank - 0.115)
      ;[aim[s + 'Up'], aim[s + 'Leg']] = reach(place(s + 'Up'), foot, len(s + 'Up', s + 'Leg'), len(s + 'Leg', s + 'Foot'), new V3(x * 0.12, 0.35, 1)); aim[s + 'Foot'] = new V3(x * 0.06, -0.45 - Math.cos(a) * 0.12, 1).normalize()
      ;[aim[s + 'Arm'], aim[s + 'Fore']] = reach(place(s + 'Arm'), new V3(x * B.grip[2], B.grip[0] + 0.05, B.grip[1] - 0.05), len(s + 'Arm', s + 'Fore'), len(s + 'Fore', s + 'Hand'), new V3(x * 0.6, -0.8, -0.3))
    } return { hips, turn, aim }
  })
}
export const ROADSTER = { saddle: [1.0, -0.36], hub: [0.29, -0.09], crank: 0.165, grip: [1.02, 0.16, 0.27] }
/** Runs every clip through a skeleton and lays the frames end to end. */
export function film(rig, clips, scale) { const info = [], all = []; for (const c of clips) { info.push({ at: all.length, n: c.n, time: c.time, stride: 0.7 }); for (const f of c.frames) all.push(rig.pose(scale ? { ...f, hips: f.hips.clone().multiplyScalar(rig.at('hips').y) } : f)) } const pose = new Float32Array(all.length * rig.j.length * 12); all.forEach((f, i) => pose.set(f, i * rig.j.length * 12)); return { info, pose, frames: all.length } }

