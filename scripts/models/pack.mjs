// Turns triangles into the compact files the game loads. Shared by bake.mjs and street.mjs.
import { writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { MeshoptSimplifier as MS } from 'meshoptimizer'
import { DataUtils } from 'three'
await MS.ready
const out = 'public/models/'

/** Header length, JSON header, then each array aligned to four bytes. */
export function save(name, head, arrays) {
  let at = 0; const parts = []
  head.arrays = Object.fromEntries(Object.entries(arrays).map(([k, a]) => { const o = [a.constructor.name, at, a.length]; parts.push([at, a]); at = (at + a.byteLength + 3) & ~3; return [k, o] }))
  const h = Buffer.from(JSON.stringify(head)), start = (4 + h.length + 3) & ~3, buf = Buffer.alloc(start + at); buf.writeUInt32LE(h.length, 0); h.copy(buf, 4)
  for (const [o, a] of parts) Buffer.from(a.buffer, a.byteOffset, a.byteLength).copy(buf, start + o)
  const z = gzipSync(buf, { level: 9 }); writeFileSync(out + name + '.binz', z); console.log(name, `${(z.length / 1024).toFixed(0)} KB`, head.verts, 'verts', head.lods.map((l) => l[1] / 3 | 0).join(' / '), 'triangles')
}
/** Weld, make lighter versions, and drop vertices nothing uses. */
export function mesh(v, targets, error = 0.02) {
  const map = new Map(), idx = new Uint32Array(v.n), keep = []
  for (let i = 0; i < v.n; i++) { const k = [v.pos(i).map((q) => Math.round(q * 4000)), v.uv(i).map((q) => Math.round(q * 4096)), v.nor(i).map((q) => Math.round(q * 6)), v.tag?.(i)].join(); let j = map.get(k); if (j === undefined) { map.set(k, (j = keep.length)); keep.push(i) } idx[i] = j }
  const P = new Float32Array(keep.flatMap((i) => v.pos(i))), A = new Float32Array(keep.flatMap((i) => [...v.nor(i), ...v.uv(i)]))
  const lods = targets.map((t) => { const n = Math.min(idx.length, Math.floor((t <= 1 ? idx.length * t : t) / 3) * 3); if (n >= idx.length) return idx; const s = MS.simplifyWithAttributes(idx, P, 3, A, 5, [0.25, 0.25, 0.25, 0.6, 0.6], null, n, error, [])[0]; return s.length < n * 1.6 ? s : MS.simplifySloppy(idx, P, 3, null, n, 0.3)[0] })
  const used = new Map(), order = [], index = new Uint32Array(lods.reduce((s, l) => s + l.length, 0)); let o = 0
  for (const l of lods) for (const i of l) { let j = used.get(i); if (j === undefined) { used.set(i, (j = order.length)); order.push(keep[i]) } index[o++] = j }
  let s = 0; const ranges = lods.map((l) => { const r = [s, l.length]; s += l.length; return r })
  const pos = new Int16Array(order.length * 4), nor = new Int8Array(order.length * 4), uv = new Uint16Array(order.length * 2)
  order.forEach((i, k) => { v.pos(i).forEach((q, c) => { pos[k * 4 + c] = Math.round(q * 2000) }); v.nor(i).forEach((q, c) => { nor[k * 4 + c] = Math.round(q * 127) }); v.uv(i).forEach((q, c) => { uv[k * 2 + c] = Math.round(Math.max(0, Math.min(1, q)) * 65535) }) })
  return { order, ranges, arrays: { pos, nor, uv, index: order.length < 65536 ? Uint16Array.from(index) : index } }
}
export function half(f) { return Uint16Array.from(f, (x) => DataUtils.toHalfFloat(x)) }
