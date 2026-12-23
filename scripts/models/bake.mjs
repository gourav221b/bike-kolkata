// Turns downloaded models into the compact files the game loads.
// Usage: node scripts/models/bake.mjs <Microsoft-Rocketbox folder> <folder of glTF vehicles>
// See credits/assets.html for who made each model and its licence.
import { mkdirSync, readFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { half, mesh, save } from './pack.mjs'
globalThis.self = globalThis
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) }
const THREE = await import('three'), { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js')
const warn = console.warn; console.warn = (...a) => { if (!String(a[0]).includes('No target node')) warn(...a) }
const only = process.env.ONLY // bake just this vehicle, without the Rocketbox folder
const [rb, gltf] = process.argv.slice(2), out = 'public/models/'
mkdirSync(out, { recursive: true })
const fbx = (p) => { const b = readFileSync(p); return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '') }

const fract = (v) => (v > 1.0001 || v < -0.0001 ? v - Math.floor(v) : v)
// Where each texture sits on a person's sheet: body, head, then hair and lashes.
const RECT = { body: [0, 0, 2 / 3, 1], head: [2 / 3, 0, 1 / 3, 0.5], opacity: [2 / 3, 0.5, 1 / 3, 0.5] }

const A = rb + '/Assets/Animations/', clips = {}
for (const g of only ? [] : ['m', 'f']) clips[g] = [
  { file: `all_animations_max_motextr_xy/${g}_walk_neutral.max.fbx`, n: 24 }, { file: `all_animations_max_motextr_static/${g}_idle_breathe_01.max.fbx`, n: 16 }, { file: `all_animations_max_motextr_static/${g}_idle_waiting_01.max.fbx`, n: 32 },
  { file: 'all_animations_max_motextr_static/m_sit_chair_idle_neutral_01.max.fbx', n: 2 },
].map((c) => ({ ...c, clip: fbx(A + c.file).animations[0] }))

export const PEOPLE = ['Male_Adult_02', 'Male_Adult_03', 'Male_Adult_08', 'Male_Adult_10', 'Male_Adult_13', 'Male_Adult_14', 'Male_Adult_15', 'Male_Adult_20', 'Female_Adult_03', 'Female_Adult_05', 'Female_Adult_06', 'Female_Adult_09', 'Female_Adult_10', 'Female_Adult_14']
for (const who of only ? [] : PEOPLE) {
  const root = fbx(`${rb}/Assets/Avatars/Adults/${who}/Export/${who}.fbx`); let sk; root.traverse((o) => { if (o.isSkinnedMesh) sk = o })
  root.updateMatrixWorld(true); const g = sk.geometry, mats = [].concat(sk.material), at = g.attributes, matOf = new Uint8Array(at.position.count); for (const r of g.groups) matOf.fill(r.materialIndex, r.start, r.start + r.count)
  const rest = new THREE.Matrix4().makeScale(0.01, 0.01, 0.01).multiply(sk.matrixWorld), p = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(sk.matrixWorld)
  const v = { n: at.position.count, pos: (i) => p.fromBufferAttribute(at.position, i).applyMatrix4(rest).toArray(), nor: (i) => p.fromBufferAttribute(at.normal, i).applyMatrix3(nm).normalize().toArray(), tag: (i) => matOf[i],
    uv: (i) => { const r = RECT[Object.keys(RECT).find((k) => mats[matOf[i]].name.includes(k)) ?? 'body']; return [r[0] + fract(at.uv.getX(i)) * r[2], r[1] + (1 - fract(at.uv.getY(i))) * r[3]] } }
  const m = mesh(v, [1, 0.42, 0.13], 0.05), si = new Uint8Array(m.order.length * 4), sw = new Uint8Array(m.order.length * 4)
  m.order.forEach((i, k) => { let sum = 0; for (let c = 0; c < 4; c++) { si[k * 4 + c] = at.skinIndex.getComponent(i, c); const w = Math.round(at.skinWeight.getComponent(i, c) * 255); sw[k * 4 + c] = w; sum += w } sw[k * 4] += 255 - sum })
  const bones = sk.skeleton.bones, total = clips.m.reduce((s, c) => s + c.n, 0), pose = new Float32Array(total * bones.length * 12), M = new THREE.Matrix4(), inv = rest.clone().invert(); let f = 0; const info = [], rig = []; root.traverse((o) => { if (o.isBone) rig.push(o) }); const hip = rig.find((b) => b.name === 'Bip01'), hipY = hip.position.y
  const bind = rig.map((b) => ({ p: b.position.clone(), q: b.quaternion.clone() }))
  for (const c of clips[who[0].toLowerCase()]) {
    rig.forEach((b, i) => { b.position.copy(bind[i].p); b.quaternion.copy(bind[i].q) })
    // Borrow rotations only, so each person keeps their own proportions; the hips also take the bob.
    const tr = c.clip.tracks.filter((t) => t.name.endsWith('.quaternion') || t.name === 'Bip01.position'), mix = new THREE.AnimationMixer(root); mix.clipAction(new THREE.AnimationClip('c', c.clip.duration, tr)).play(); const start = f, foot = []; let home
    for (let k = 0; k < c.n; k++, f++) {
      mix.setTime((k / c.n) * Math.min(c.clip.duration, 7) * 0.9999); if (c.file.includes('walk')) { if (!k) home = hip.position.clone(); hip.position.x = home.x; hip.position.z = home.z } if (c.file.includes('walk')) hip.position.y *= hipY / 90.2; root.updateMatrixWorld(true)
      foot.push(rig.find((b) => b.name === 'Bip01_L_Foot').getWorldPosition(new THREE.Vector3()).toArray())
      bones.forEach((b, j) => { M.multiplyMatrices(b.matrixWorld, sk.skeleton.boneInverses[j]).multiply(sk.bindMatrix).premultiply(sk.bindMatrixInverse).premultiply(rest).multiply(inv); const e = M.elements, o = (f * bones.length + j) * 12; for (let r = 0; r < 3; r++) for (let q = 0; q < 4; q++) pose[o + r * 4 + q] = e[q * 4 + r] })
    }
    mix.stopAllAction(); const fz = foot.map((q) => q[2]), lx = foot.map((q) => q[0]); info.push({ at: start, n: c.n, time: Math.min(c.clip.duration, 7), stride: (Math.max(...fz) - Math.min(...fz)) / 100 })
  }
  save(who.toLowerCase(), { verts: m.order.length, lods: m.ranges, bones: bones.length, frames: total, clips: info }, { ...m.arrays, si, sw, pose: half(pose) })
}

for (const [who, t] of only ? [] : [['Goat_Brown_01', [1, 0.3]], ['Dog_GermanShepard_01', [1, 0.3]]]) {
  const root = fbx(`${rb}/Assets/Animals/${who}/Export/${who}.fbx`); let sk; root.traverse((o) => { if (o.isSkinnedMesh) sk = o }); root.updateMatrixWorld(true); const at = sk.geometry.attributes, p = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(sk.matrixWorld)
  const m = mesh({ n: at.position.count, pos: (i) => p.fromBufferAttribute(at.position, i).applyMatrix4(sk.matrixWorld).multiplyScalar(0.01).toArray(), nor: (i) => p.fromBufferAttribute(at.normal, i).applyMatrix3(nm).normalize().toArray(), uv: (i) => [fract(at.uv.getX(i)), 1 - fract(at.uv.getY(i))] }, t)
  save(who.split('_')[0].toLowerCase(), { verts: m.order.length, lods: m.ranges }, m.arrays)
}

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
// len: real length in metres. turn: spins the model to face +z.
for (const { dir, name, len, turn, t, err } of [{ dir: 'auto_rickshaw', name: 'auto', len: 2.75, turn: -Math.PI / 2, t: [42000, 9000], err: 0.05 }, { dir: 'bus', name: 'bus', len: 11.2, turn: 0, t: [1, 0.4], err: 0.02 }, { dir: 'two_wheeler', name: 'motorbike', len: 2.15, turn: -Math.PI / 2, t: [27000, 6000], err: 0.04 }, { dir: 'jupiter', name: 'jupiter', len: 1.834, turn: 0, t: [96000, 9000], err: 0.01 }].filter((v) => !only || v.name === only)) {
  const doc = await io.read(`${gltf}/${dir}/scene.gltf`), V = [], N = [], T = [], C = [], p = new THREE.Vector3(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), spin = new THREE.Matrix4().makeRotationY(turn)
  for (const node of doc.getRoot().listNodes()) for (const q of node.getMesh()?.listPrimitives() ?? []) {
    if (q.getMaterial()?.getName().includes('Mask')) continue
    M.fromArray(node.getWorldMatrix()).premultiply(spin); nm.getNormalMatrix(M); const P = q.getAttribute('POSITION'), No = q.getAttribute('NORMAL'), U = q.getAttribute('TEXCOORD_0'), I = q.getIndices(), col = q.getMaterial().getBaseColorFactor(), a = []
    for (let i = 0; i < I.getCount(); i++) { const k = I.getScalar(i); V.push(p.fromArray(P.getElement(k, a)).applyMatrix4(M).toArray()); N.push(p.fromArray(No.getElement(k, a)).applyMatrix3(nm).normalize().toArray()); T.push(U ? U.getElement(k, []).map(fract) : [0, 0]); C.push(col) }
  }
  const box = V.reduce((b, q) => { q.forEach((x, c) => { b[c] = Math.min(b[c], x); b[c + 3] = Math.max(b[c + 3], x) }); return b }, [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]), s = len / (box[5] - box[2]), mid = [(box[0] + box[3]) / 2, box[1], (box[2] + box[5]) / 2]
  const m = mesh({ n: V.length, pos: (i) => V[i].map((x, c) => (x - mid[c]) * s), nor: (i) => N[i], uv: (i) => T[i], tag: (i) => C[i].map((x) => x.toFixed(2)).join() }, t, err), col = new Uint8Array(m.order.length * 4)
  m.order.forEach((i, k) => { for (let c = 0; c < 3; c++) col[k * 4 + c] = Math.round(C[i][c] * 255); col[k * 4 + 3] = 255 }); save(name, { verts: m.order.length, lods: m.ranges, size: [0, 1, 2].map((c) => (box[c + 3] - box[c]) * s) }, { ...m.arrays, col })
}
