// Bakes the saree and dhoti walkers, giving them the crowd's captured motion.
// Usage: node scripts/models/folk.mjs <Microsoft-Rocketbox folder> <folder of unzipped glTF downloads>
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import sharp from 'sharp'
import { half, mesh, save } from './pack.mjs'
import { film, motion, pedalling, Rig, ROADSTER, THREE, V3 } from './rig.mjs'
const [rb, src] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS)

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
  let clips = MOTION[sex] ??= motion(rb, sex); if (narrow) clips = clips.map((c, i) => i ? c : { ...c, frames: c.frames.map((f) => ({ ...f, aim: Object.fromEntries(Object.entries(f.aim).map(([k, d]) => [k, /Up|Leg/.test(k) ? d.clone().lerp(new V3(0, -1, 0), narrow).normalize() : d])) })) }) // a saree shortens the stride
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
console.log('Now run poses.mjs, which adds riding, running and police poses.')
