// Bakes the Sketchfab street models: one mesh and one small texture sheet each.
// Usage: node scripts/models/street.mjs <folder of unzipped glTF downloads> [name ...]
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import sharp from 'sharp'
import * as THREE from 'three'
import { mesh, save } from './pack.mjs'

const [src, ...want] = process.argv.slice(2), io = new NodeIO().registerExtensions(ALL_EXTENSIONS), GLASS = [0.012, 0.018, 0.022]
/** white, grey: take the maker's paint off, so that the game can spray each car its own colour. len: real length in metres along z. turn: spins it to face +z. cell: pixels given to each texture. drop: parts nobody sees. dark: glass. panes: where pale windows sit on the sheet, to be darkened. */
const LIST = {
  ambassador: { dir: 'ambassador', panes: [[0, 0.5, 0.09, 0.82], [0.3, 0.5, 0.4, 0.82], [0.49, 0.735, 0.71, 0.81]], len: 4.32, turn: 0, cell: 1024, t: [45000, 7500], err: 0.02 },
  swift: { dir: 'swift_2024', grey: true, len: 3.86, turn: 0, cell: 2048, t: [1, 0.12], err: 0.004 },
  nano: { dir: 'tata_nano', len: 3.1, turn: Math.PI / 2, white: /carpaint/, cell: 256, t: [45000, 7500], err: 0.02, drop: /sedacky|lether|carpet|wood|radio|klima|display|speaker|perfored|kuze/, dark: /Glass/ },
  lorry: { dir: 'indian_truck', len: 8.4, turn: 0, cell: 512, t: [54000, 8000], err: 0.02, dark: /Surface8SG/ },
  cyclerick: { dir: 'rickshaw', len: 2.65, turn: Math.PI / 2, cell: 64, t: [45000, 7500], err: 0.03 },
  bicycle: { dir: 'bicycle', len: 1.86, turn: -Math.PI / 2, cell: 1024, t: [69000, 9000], err: 0.01, drop: /Lab/ },
  cart: { dir: 'bhelpuri_shop_by_ajay_indian_local_shop', len: 1.55, turn: 0, cell: 512, t: [1, 0.3], err: 0.02 },
}
/** Turns pale grey into dark glass inside the given boxes. */
async function shade(png, boxes) {
  const { data: d, info: { width: w, height: h, channels: n } } = await sharp(png).raw().toBuffer({ resolveWithObject: true })
  for (const [x0, y0, x1, y1] of boxes) for (let y = Math.floor(y0 * h); y < y1 * h; y++) for (let x = Math.floor(x0 * w); x < x1 * w; x++) { const i = (y * w + x) * n, hi = Math.max(d[i], d[i + 1], d[i + 2]), lo = Math.min(d[i], d[i + 1], d[i + 2]); if (hi > 80 && (hi - lo) / hi < 0.12) { d[i] = 26; d[i + 1] = 33; d[i + 2] = 37 } }
  return sharp(d, { raw: { width: w, height: h, channels: n } }).png().toBuffer()
}
for (const [name, o] of Object.entries(LIST)) {
  if (want.length && !want.includes(name)) continue
  const doc = await io.read(`${src}/${o.dir}/scene.gltf`), root = doc.getRoot(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), p = new THREE.Vector3(), spin = new THREE.Matrix4().makeRotationY(o.turn), V = [], N = [], T = [], C = [], sheets = new Map()
  for (const node of root.listNodes()) for (const q of node.getMesh()?.listPrimitives() ?? []) {
    const mat = q.getMaterial(), mn = mat.getName(); if (o.drop?.test(mn)) continue
    M.fromArray(node.getWorldMatrix()).premultiply(spin); nm.getNormalMatrix(M); const flip = M.determinant() < 0, P = q.getAttribute('POSITION'), No = q.getAttribute('NORMAL'), U = q.getAttribute('TEXCOORD_0'), I = q.getIndices(), tex = o.dark?.test(mn) ? null : mat.getBaseColorTexture() ?? mat.getExtension('KHR_materials_pbrSpecularGlossiness')?.getDiffuseTexture(), col = o.dark?.test(mn) ? GLASS : o.white?.test(mn) ? [0.82, 0.82, 0.82] : mat.getBaseColorFactor().slice(0, 3), a = []
    let cell = 0; if (tex && U) { if (!sheets.has(tex)) sheets.set(tex, sheets.size + 1); cell = sheets.get(tex) }
    const n = I ? I.getCount() : P.getCount()
    for (let i = 0; i < n; i += 3) { const tri = flip ? [i, i + 2, i + 1] : [i, i + 1, i + 2], ks = tri.map((x) => I ? I.getScalar(x) : x), uv = ks.map((k) => cell ? U.getElement(k, []) : [0.5, 0.5]), lo = [0, 1].map((c) => Math.floor(Math.min(...uv.map((u) => u[c])) + 1e-4)), hi = [0, 1].map((c) => Math.max(1, Math.max(...uv.map((u) => u[c])) - lo[c]))
      ks.forEach((k, j) => { V.push(p.fromArray(P.getElement(k, a)).applyMatrix4(M).toArray()); N.push(p.fromArray(No.getElement(k, a)).applyMatrix3(nm).normalize().toArray()); T.push([cell, ...uv[j].map((u, c) => (u - lo[c]) / hi[c])]); C.push(col) }) }
  }
  // Lay the textures out in a grid. Cell 0 is plain white, for painted parts.
  const alone = sheets.size === 1 && !T.some((t) => !t[0]), side = alone ? 1 : Math.ceil(Math.sqrt(sheets.size + 1)), S = side * o.cell, put = [{ input: { create: { width: o.cell, height: o.cell, channels: 3, background: '#ffffff' } }, left: 0, top: 0 }]
  for (const [tex, k] of sheets) { const c = alone ? 0 : k; put.push({ input: await sharp(tex.getImage(), { limitInputPixels: false }).flatten({ background: '#808080' })[o.grey ? 'recomb' : 'removeAlpha'](o.grey ? [[0.95, 0, 0], [0.95, 0, 0], [0.95, 0, 0]] : undefined).resize(o.cell, o.cell, { fit: 'fill' }).removeAlpha().toBuffer(), left: (c % side) * o.cell, top: Math.floor(c / side) * o.cell }) }
  if (sheets.size) await sharp({ create: { width: S, height: S, channels: 3, background: '#808080' } }).composite(put).png().toBuffer().then((b) => o.panes ? shade(b, o.panes) : b).then((b) => sharp(b).webp({ quality: 82, effort: 6 }).toFile(`public/models/${name}.webp`))
  const pad = 1.5 / o.cell, place = ([c, u, v]) => { const k = alone ? 0 : c; return [(k % side + pad + Math.max(0, Math.min(1, u)) * (1 - 2 * pad)) / side, (Math.floor(k / side) + pad + Math.max(0, Math.min(1, v)) * (1 - 2 * pad)) / side] }
  const box = V.reduce((b, q) => { q.forEach((x, c) => { b[c] = Math.min(b[c], x); b[c + 3] = Math.max(b[c + 3], x) }); return b }, [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]), s = o.len / (box[5] - box[2]), mid = [(box[0] + box[3]) / 2, box[1], (box[2] + box[5]) / 2]
  const m = mesh({ n: V.length, pos: (i) => V[i].map((x, c) => (x - mid[c]) * s), nor: (i) => N[i], uv: (i) => place(T[i]), tag: (i) => T[i][0] + C[i].map((x) => x.toFixed(2)).join() }, o.t, o.err), col = new Uint8Array(m.order.length * 4)
  m.order.forEach((i, k) => { for (let c = 0; c < 3; c++) col[k * 4 + c] = Math.round(C[i][c] * 255); col[k * 4 + 3] = 255 })
  save(name, { verts: m.order.length, lods: m.ranges, size: [0, 1, 2].map((c) => +((box[c + 3] - box[c]) * s).toFixed(3)) }, { ...m.arrays, col }); console.log('  size', [0, 1, 2].map((c) => ((box[c + 3] - box[c]) * s).toFixed(2)).join(' x '), 'sheet', sheets.size ? S : 'none')
}
