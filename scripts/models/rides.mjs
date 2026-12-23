// Packs the downloaded scooters, with their paint, polish and dents on shared texture sheets.
// Usage: node scripts/models/rides.mjs <folder of unzipped glTF downloads>
// The scanned Vespa goes through vespa.py first. See credits/assets.html for the makers.
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import * as THREE from 'three'
import sharp from 'sharp'
import { mesh, save } from './pack.mjs'
sharp.cache(false)
const src = process.argv[2], only = process.env.ONLY, io = new NodeIO().registerExtensions(ALL_EXTENSIONS), out = 'public/models/'
/** len: real length in metres. cells: where each material's textures sit on the sheet, [x, y, w, h]. gloss: scales roughness, for lacquered paint. */
const RIDES = {
  vino: { dir: 'vino', len: 1.66, size: [4096, 2048], t: [195000, 60000], cells: { Main_Body: [0, 0, 2048, 2048], SmallParts: [2048, 0, 1536, 2048], Tire: [3584, 0, 512, 1024], Lamp__Glass: [3584, 1024, 512, 1024] }, gloss: { Main_Body: 0.55 } },
  ola: { dir: 'ola_electric_scooter_blue_color', len: 1.86, size: [4096, 2048], t: [186000, 60000], cells: { Base: [0, 0, 2048, 2048], Second: [2048, 0, 1536, 2048], Wheel: [3584, 0, 512, 2048] }, gloss: {} },
  vespa: { dir: 'vespa_clean', len: 1.77, size: [3072, 3072], t: [180000, 60000], cells: { scan: [0, 0, 3072, 3072] }, gloss: {}, flat: true },
}
for (const [name, R] of Object.entries(RIDES)) {
  if (only && only !== name) continue
  const doc = await io.read(`${src}/${R.dir}/scene.gltf`), V = [], N = [], T = [], p = new THREE.Vector3(), M = new THREE.Matrix4(), nm = new THREE.Matrix3(), [W, H] = R.size, mats = new Map()
  for (const node of doc.getRoot().listNodes()) for (const q of node.getMesh()?.listPrimitives() ?? []) {
    const mat = q.getMaterial(), cell = R.cells[mat.getName()]; if (!cell) continue; mats.set(mat.getName(), mat)
    const alpha = mat.getAlphaMode() === 'BLEND' && mat.getBaseColorTexture() ? await sharp(mat.getBaseColorTexture().getImage()).ensureAlpha().extractChannel(3).resize(1024, 1024).raw().toBuffer() : null
    M.fromArray(node.getWorldMatrix()); nm.getNormalMatrix(M); const P = q.getAttribute('POSITION'), No = q.getAttribute('NORMAL'), U = q.getAttribute('TEXCOORD_0'), I = q.getIndices(), a = [], e = 3
    for (let i = 0; i < I.getCount(); i += 3) {
      const k = [0, 1, 2].map((j) => I.getScalar(i + j)), uv = k.map((j) => U.getElement(j, []))
      if (alpha) { const u = uv.reduce((s, q) => s + q[0], 0) / 3, v = uv.reduce((s, q) => s + q[1], 0) / 3; if (alpha[Math.min(1023, v * 1024 | 0) * 1024 + Math.min(1023, u * 1024 | 0)] < 40) continue } // clear covers over the lamps
      for (const [j, c] of k.entries()) { V.push(p.fromArray(P.getElement(c, a)).applyMatrix4(M).toArray()); N.push(p.fromArray(No.getElement(c, a)).applyMatrix3(nm).normalize().toArray()); T.push([(cell[0] + e + uv[j][0] * (cell[2] - 2 * e)) / W, (cell[1] + e + uv[j][1] * (cell[3] - 2 * e)) / H]) }
    }
  }
  const box = V.reduce((b, q) => { q.forEach((x, c) => { b[c] = Math.min(b[c], x); b[c + 3] = Math.max(b[c + 3], x) }); return b }, [9e9, 9e9, 9e9, -9e9, -9e9, -9e9]), s = R.len / (box[5] - box[2]), mid = [(box[0] + box[3]) / 2, box[1], (box[2] + box[5]) / 2]
  const m = mesh({ n: V.length, pos: (i) => V[i].map((x, c) => (x - mid[c]) * s), nor: (i) => N[i], uv: (i) => T[i], tag: () => 0 }, R.t, 0.002)
  save(name, { verts: m.order.length, lods: m.ranges, size: [0, 1, 2].map((c) => (box[c + 3] - box[c]) * s) }, m.arrays)
  const sheet = async (pick, k, back, change) => sharp({ create: { width: W * k, height: H * k, channels: 3, background: back } }).composite(await Promise.all([...mats].map(async ([n, mat]) => { const c = R.cells[n], t = pick(mat); let q = t ? sharp(t.getImage()).removeAlpha().toColourspace('srgb') : sharp({ create: { width: 8, height: 8, channels: 3, background: back } }); q = q.resize(c[2] * k, c[3] * k, { fit: 'fill', kernel: 'lanczos3' }); if (change) q = change(q, n); return { input: await q.png({ compressionLevel: 1 }).toBuffer(), left: c[0] * k, top: c[1] * k } }))).png({ compressionLevel: 1 }).toBuffer()
  const put = async (b, f, q) => { const r = await sharp(b).webp({ quality: q, effort: 6, smartSubsample: true }).toFile(out + f); console.log(f, r.width, r.height, (r.size / 1024).toFixed(), 'KB') }
  await put(await sheet((q) => q.getBaseColorTexture(), 1, '#808080'), `${name}.webp`, R.flat ? 80 : 84); if (R.flat) continue
  await put(await sheet((q) => q.getNormalTexture(), 0.5, '#8080ff'), `${name}-n.webp`, 86)
  await put(await sheet((q) => q.getMetallicRoughnessTexture(), 0.5, '#ff8000', (q, n) => (R.gloss[n] ? q.linear([1, R.gloss[n], 1], [0, 0, 0]) : q)), `${name}-m.webp`, 82)
}
