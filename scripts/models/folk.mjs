// Bakes the saree and dhoti walkers, giving them the crowd's captured motion, and teaches two people to pedal.
// Usage: node scripts/models/folk.mjs <Microsoft-Rocketbox folder> <folder of unzipped glTF downloads>
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import sharp from 'sharp'
import { half, mesh, save } from './pack.mjs'
globalThis.self = globalThis
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) }
const THREE = await import('three'), { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js'), warn = console.warn; console.warn = (...a) => { if (!String(a[0]).includes('No target node')) warn(...a) }
const [rb, src] = process.argv.slice(2), V3 = THREE.Vector3, Q = THREE.Quaternion, io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const fbx = (p) => { const b = readFileSync(p); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '') }

const SIDE = { l: 'L', r: 'R' }, LONG = { l: 'Left', r: 'Right' }
const TURNS = { hips: ['Bip01_Pelvis', 'Hips'], spine: ['Bip01_Spine', 'Spine'], spine1: ['Bip01_Spine1', 'Spine1'], spine2: ['Bip01_Spine2', 'Spine2'], neck: ['Bip01_Neck', 'Neck'], head: ['Bip01_Head', 'Head'] }
const LIMBS = {}; for (const s of ['l', 'r']) Object.assign(LIMBS, { [s + 'Arm']: ['UpperArm', 'Arm'], [s + 'Fore']: ['Forearm', 'ForeArm'], [s + 'Hand']: ['Hand', 'Hand'], [s + 'Up']: ['Thigh', 'UpLeg'], [s + 'Leg']: ['Calf', 'Leg'], [s + 'Foot']: ['Foot', 'Foot'], [s + 'Toe']: ['Toe0', 'ToeBase'] })
const NEXT = { Arm: 'Fore', Fore: 'Hand', Up: 'Leg', Leg: 'Foot', Foot: 'Toe' }
const nameIn = (key, long) => TURNS[key]?.[long ? 1 : 0] ?? (long ? LONG[key[0]] + LIMBS[key][1] : `Bip01_${SIDE[key[0]]}_${LIMBS[key][0]}`)

/** A skeleton at rest, in metres, feet on the ground, facing +z. Poses it from turns of the trunk and directions of the limbs. */
class Rig {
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
/** Captured motion, as trunk turns and limb directions that any skeleton can follow. */
function motion(g) {
  const A = rb + '/Assets/Animations/', root = fbx(`${rb}/Assets/Avatars/Adults/${g === 'm' ? 'Male_Adult_02' : 'Female_Adult_05'}/Export/${g === 'm' ? 'Male_Adult_02' : 'Female_Adult_05'}.fbx`), rig = []; root.traverse((o) => { if (o.isBone) rig.push(o) }); root.updateMatrixWorld(true)
  const bone = Object.fromEntries([...Object.keys(TURNS), ...Object.keys(LIMBS)].map((k) => [k, rig.find((b) => b.name === nameIn(k, false))])), rest = Object.fromEntries(Object.entries(bone).map(([k, b]) => [k, b.getWorldQuaternion(new Q()).invert()])), bind = rig.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() })), high = bone.hips.getWorldPosition(new V3()).y
  return [[`all_animations_max_motextr_xy/${g}_walk_neutral.max.fbx`, 24], [`all_animations_max_motextr_static/${g}_idle_breathe_01.max.fbx`, 16], [`all_animations_max_motextr_static/${g}_idle_waiting_01.max.fbx`, 32], ['all_animations_max_motextr_static/m_sit_chair_idle_neutral_01.max.fbx', 2]].map(([file, n]) => {
    const clip = fbx(A + file).animations[0], walk = file.includes('walk'), time = Math.min(clip.duration, 7); rig.forEach((b, i) => { b.position.copy(bind[i].p); b.quaternion.copy(bind[i].q) })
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
function reach(a, b, l1, l2, to) { const d = b.clone().sub(a), l = Math.min(d.length(), (l1 + l2) * 0.998), n = d.normalize(), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), side = to.clone().addScaledVector(n, -to.dot(n)).normalize(), mid = n.clone().multiplyScalar(x).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - x * x))); return [mid.clone().normalize(), n.clone().multiplyScalar(l).sub(mid).normalize()] }
/** Sitting on a roadster and turning the pedals. The origin is the ground under the middle of the bicycle. */
function pedalling(rig, n, B) {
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
const ROADSTER = { saddle: [1.0, -0.36], hub: [0.29, -0.09], crank: 0.165, grip: [1.02, 0.16, 0.27] }
/** Runs every clip through a skeleton and lays the frames end to end. */
function film(rig, clips, scale) { const info = [], all = []; for (const c of clips) { info.push({ at: all.length, n: c.n, time: c.time, stride: 0.7 }); for (const f of c.frames) all.push(rig.pose(scale ? { ...f, hips: f.hips.clone().multiplyScalar(rig.at('hips').y) } : f)) } const pose = new Float32Array(all.length * rig.j.length * 12); all.forEach((f, i) => pose.set(f, i * rig.j.length * 12)); return { info, pose, frames: all.length } }

async function person(name, { dir, tall, sex, t, narrow = 0, sheet, mend, raw }) {
  const root = (await io.read(`${src}/${dir}/scene.gltf`)).getRoot(), skin = root.listSkins()[0], bones = skin.listJoints(), ibm = skin.getInverseBindMatrices(), M = bones.map((b, i) => new THREE.Matrix4().fromArray(b.getWorldMatrix()).multiply(new THREE.Matrix4().fromArray(ibm.getElement(i, [])))), pos = [], nor = [], uv = [], ji = [], jw = [], cell = [], cells = new Map(), v = new V3(), W = new THREE.Matrix4()
  for (const node of root.listNodes()) if (node.getSkin()) for (const q of node.getMesh().listPrimitives()) {
    const mat = q.getMaterial(), key = mat.getName(); if (!cells.has(key)) cells.set(key, { k: cells.size, mat }); const c = cells.get(key).k, [P, N, U, J, w] = ['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].map((s) => q.getAttribute(s)), I = q.getIndices()
    for (let i = 0; i < I.getCount(); i++) { const k = I.getScalar(i), a = J.getElement(k, []), b = w.getElement(k, []), e = new Array(16).fill(0); a.forEach((j, x) => M[j].elements.forEach((m, y) => { e[y] += m * b[x] })); W.fromArray(e); pos.push(v.fromArray(mend ? mend(P.getElement(k, []), key) : P.getElement(k, [])).applyMatrix4(raw ? ONE : W).toArray()); nor.push(v.fromArray(N.getElement(k, [])).transformDirection(raw ? ONE : W).toArray()); uv.push(U ? U.getElement(k, []) : [0.5, 0.5]); ji.push(a); jw.push(b); cell.push(c) }
  }
  if (raw) { // this file's skin matrices stretch him, but the unskinned shape already fits the skeleton: z is up, y runs left to right
    const hand = bones.findIndex((b) => /LeftHand_/.test(b.getName())), left = pos.reduce((m, p, i) => m + (ji[i][jw[i].indexOf(Math.max(...jw[i]))] === hand ? p[1] : 0), 0) > 0 ? 1 : -1
    pos.forEach((p, i) => { pos[i] = [p[0] * raw, p[2] * raw, p[1] * raw * left]; const n = nor[i]; nor[i] = [n[0], n[2], n[1] * left] })
  }
  const lo = [0, 1, 2].map((c) => pos.reduce((m, p) => Math.min(m, p[c]), 9e9)), top = pos.reduce((m, p) => Math.max(m, p[1]), -9e9), s = tall / (top - lo[1]), where = bones.map((b) => new V3().setFromMatrixPosition(new THREE.Matrix4().fromArray(b.getWorldMatrix()))), hip = where[bones.findIndex((b) => /Hips/.test(b.getName()))], find = (r) => where[bones.findIndex((b) => r.test(b.getName()))], toes = find(/LeftToeBase/).clone().sub(find(/LeftFoot/)), yaw = Math.round(Math.atan2(toes.x, toes.z) / (Math.PI / 2)) * (Math.PI / 2), c0 = Math.cos(yaw), s0 = Math.sin(yaw), face = ([x, y, z]) => [x * c0 - z * s0, y, x * s0 + z * c0] // turn them to face +z
  const fit = (p) => face([(p[0] - hip.x) * s, (p[1] - lo[1]) * s, (p[2] - hip.z) * s]), rig = new Rig(bones.map((b, i) => ({ name: b.getName(), parent: bones.indexOf(b.getParentNode()), p: new V3(...fit(where[i].toArray())) })), true)
  const side = Math.ceil(Math.sqrt(cells.size)), put = ([u, w], c) => { const f = (x) => (x > 1 || x < 0 ? x - Math.floor(x) : x), e = cells.size > 1 ? 0.01 : 0; return [((c % side) + e + f(u) * (1 - 2 * e)) / side * 0.66, (Math.floor(c / side) + e + f(w) * (1 - 2 * e)) / side] }
  const m = mesh({ n: pos.length, pos: (i) => fit(pos[i]), nor: (i) => face(nor[i]), uv: (i) => put(uv[i], cell[i]), tag: (i) => cell[i] }, t, 0.03), si = new Uint8Array(m.order.length * 4), sw = new Uint8Array(m.order.length * 4)
  m.order.forEach((i, k) => { let sum = 0; for (let c = 0; c < 4; c++) { si[k * 4 + c] = ji[i][c] ?? 0; const w = Math.round((jw[i][c] ?? 0) * 255); sw[k * 4 + c] = w; sum += w } sw[k * 4] += 255 - sum })
  let clips = MOTION[sex] ??= motion(sex); if (narrow) clips = clips.map((c, i) => i ? c : { ...c, frames: c.frames.map((f) => ({ ...f, aim: Object.fromEntries(Object.entries(f.aim).map(([k, d]) => [k, /Up|Leg/.test(k) ? d.clone().lerp(new V3(0, -1, 0), narrow).normalize() : d])) })) }) // a saree shortens the stride
  const F = film(rig, clips, true), P = sex === 'm' ? film(rig, [{ n: 24, time: 1, frames: pedalling(rig, 24, ROADSTER) }]) : null, frames = F.frames + (P?.frames ?? 0), pose = new Float32Array(frames * bones.length * 12); pose.set(F.pose); if (P) { pose.set(P.pose, F.pose.length); F.info.push({ ...P.info[0], at: F.frames }) }
  save(name, { verts: m.order.length, lods: m.ranges, bones: bones.length, frames, clips: F.info }, { ...m.arrays, si, sw, pose: half(pose) })
  // Clothes go on the left two thirds of the sheet, which is where the crowd's shader looks for cloth to dye.
  const S = Math.floor(1024 / side), parts = []; for (const { k, mat } of cells.values()) { const tex = mat.getBaseColorTexture(), f = mat.getBaseColorFactor().map((x) => Math.round(255 * Math.max(0, x) ** (1 / 2.2))), flat = sharp({ create: { width: 8, height: 8, channels: 3, background: { r: f[0], g: f[1], b: f[2] } } }).png(); parts.push({ input: await sharp(tex ? tex.getImage() : await flat.toBuffer()).removeAlpha().resize(Math.ceil(S * 0.99), Math.ceil(S), { fit: 'fill' }).toBuffer(), left: Math.round((k % side) * S * 0.99), top: Math.floor(Math.floor(k / side) * S) }) }
  await sharp({ create: { width: 1536, height: 1024, channels: 3, background: '#808080' } }).composite(parts).png().toFile(`/tmp/${name}.png`); await sheet(`/tmp/${name}.png`, `public/models/${name}.webp`)
}
const ONE = new THREE.Matrix4(), MOTION = {}, plain = (a, b) => sharp(a).webp({ quality: 82, effort: 6 }).toFile(b)
/** Bleaches the yellow silk, so that every saree can be dyed its own colour. */
async function bleach(a, b) {
  const { data, info } = await sharp(a).raw().toBuffer({ resolveWithObject: true })
  for (let i = 0; i < data.length; i += info.channels) { const [r, g, u] = [data[i], data[i + 1], data[i + 2]], hi = Math.max(r, g, u), lo = Math.min(r, g, u), sat = hi ? (hi - lo) / hi : 0, k = Math.max(0, Math.min(1, (sat - 0.5) * 6)) * Math.max(0, Math.min(1, (g / Math.max(1, r) - 0.68) * 9)); const y = Math.min(255, hi * 1.08); data[i] = r + (y - r) * k; data[i + 1] = g + (y * 0.985 - g) * k; data[i + 2] = u + (y * 0.95 - u) * k }
  await sharp(data, { raw: info }).webp({ quality: 82, effort: 6 }).toFile(b)
}
await person('saree', { dir: 'sareewoman', tall: 1.62, sex: 'f', t: [42000, 15000, 4500], narrow: 0.55, sheet: bleach })
await person('dhoti', { dir: 'indian_man_in_dhoti', tall: 1.7, sex: 'm', t: [39000, 15000, 4500], sheet: plain, raw: 0.612,
  // His dhoti is stored several times too big; bring it in to the waist.
  mend: ([x, y, z], m) => (/^Material\.00[12]$/.test(m) ? [(x - 0.07) * 0.345 - 0.05, y * 0.375, 0.26 + (z - 0.31) * 0.64] : [x, y, z]) })

// The rider seen from behind: one of the Rocketbox men, given the pedalling frames.
{
  const who = 'Male_Adult_13', root = fbx(`${rb}/Assets/Avatars/Adults/${who}/Export/${who}.fbx`); let sk; root.traverse((o) => { if (o.isSkinnedMesh) sk = o }); root.updateMatrixWorld(true)
  const rest = new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).multiply(sk.matrixWorld).multiply(sk.bindMatrixInverse), bones = sk.skeleton.bones, rig = new Rig(bones.map((b, i) => ({ name: b.name, parent: bones.indexOf(b.parent), p: new V3().setFromMatrixPosition(rest.clone().multiply(sk.skeleton.boneInverses[i].clone().invert())) })), false)
  const f = `public/models/${who.toLowerCase()}.binz`, buf = gunzipSync(readFileSync(f)), l = buf.readUInt32LE(0), h = JSON.parse(buf.subarray(4, 4 + l)), at = (4 + l + 3) & ~3, T = { Int16Array, Int8Array, Uint16Array, Uint8Array, Uint32Array }, a = Object.fromEntries(Object.entries(h.arrays).map(([k, [t, o, n]]) => [k, new T[t](Uint8Array.from(buf.subarray(at + o, at + o + n * T[t].BYTES_PER_ELEMENT)).buffer)]))
  if (h.clips.length > 4) { h.frames = h.clips[4].at; h.clips.length = 4; a.pose = a.pose.slice(0, h.frames * h.bones * 12) }
  const P = film(rig, [{ n: 24, time: 1, frames: pedalling(rig, 24, ROADSTER) }]), extra = half(P.pose), pose = new Uint16Array(a.pose.length + extra.length); pose.set(a.pose); pose.set(extra, a.pose.length); h.clips.push({ ...P.info[0], at: h.frames }); h.frames += P.frames; delete h.arrays; save(who.toLowerCase(), h, { ...a, pose })
}
