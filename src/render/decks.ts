// Flyovers you can ride on, and the metro line above the road.
import * as THREE from 'three'
import type { City } from '../core/city'
import { Mesher } from './mesher'

const CONCRETE = '#b3afa2', SOFFIT = '#a9a598', LOW = 3.2 // under this height the sides are walled to the ground
/** Every flyover, ramp and bridge, in pieces about a kilometre across so that far ones can be skipped. */
export function decks(city: City, solid: THREE.Material, ground: THREE.Material) {
  const group = new THREE.Group(), parts = new Map<string, Mesher>(), tar = new Map<Mesher, { pos: number[]; kind: number[]; idx: number[] }>(), part = (x: number, z: number) => { const k = `${Math.floor(x / 900)},${Math.floor(z / 900)}`; let m = parts.get(k); if (!m) parts.set(k, (m = new Mesher())); return m }
  /** A piece of road surface: 0 for tar, 5 for white paint, 5.5 for yellow. */
  const road = (m: Mesher, kind: number, ...q: number[][]) => { let t = tar.get(m); if (!t) tar.set(m, (t = { pos: [], kind: [], idx: [] })); const i = t.pos.length / 3; for (const p of q) { t.pos.push(p[0], p[1], p[2]); t.kind.push(Math.floor(kind), kind % 1 ? 1 : 0) } for (let k = 2; k < q.length; k++) t.idx.push(i, i + k - 1, i + k) }
  const free = (x: number, z: number, r: number) => { const h = city.nearest(x, z); return !h || h.d > h.edge.w / 2 + r }
  const pier = (m: Mesher, x: number, z: number, h: number, r: number, trim: string) => { m.color('#b5b0a3').cyl(r, h, x, 0, z, 14); m.color(trim).cyl(r + 0.015, 1.1, x, 0.5, z, 14); city.addSolid(Float32Array.of(x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r), h) }
  for (const e of city.edges) {
    if (!e.y) continue
    const P = e.pts, Y = e.y, n = Y.length, m = part(P[0], P[1]), w = e.w / 2
    // The direction across the deck at each point, shared by the pieces either side so there are no gaps on bends.
    const N = Array.from({ length: n }, (_, i) => { let x = 0, z = 0; for (const [a, b] of [[i - 1, i], [i, i + 1]]) if (a >= 0 && b < n) { const dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dz) || 1; x += -dz / l; z += dx / l } const l = Math.hypot(x, z) || 1; return [x / l, z / l] })
    const at = (i: number, s: number, y: number) => [P[i * 2] + N[i][0] * s, y, P[i * 2 + 1] + N[i][1] * s], other = (i: number, s: number) => { const q = at(i, s * (w + 0.5), 0), h = city.deck(q[0], q[2], Y[i]); return h > 0.35 && h > Y[i] - 0.8 && h < Y[i] + 0.76 }
    let dash = 0, since = 9
    for (let i = 0; i + 1 < n; i++) {
      const a = Y[i], b = Y[i + 1], j = i + 1; if (Math.max(a, b) < 0.03) continue; const low = Math.min(a, b) <= LOW, len = Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1])
      road(m, 0, at(i, w, a + 0.015), at(j, w, b + 0.015), at(j, -w, b + 0.015), at(i, -w, a + 0.015))
      if (!low) m.color(SOFFIT).quad(at(i, -w, a - 1), at(j, -w, b - 1), at(j, w, b - 1), at(i, w, a - 1))
      if (e.w >= 7.5 && (dash++ % 2 === 0)) { const s = e.w > 11 && !e.oneway ? [-0.2, 0.2] : [0]; for (const o of s) road(m, s.length > 1 ? 5.5 : 5, at(i, o + 0.07, a + 0.03), at(j, o + 0.07, b + 0.03), at(j, o - 0.07, b + 0.03), at(i, o - 0.07, a + 0.03)) }
      for (const s of [-1, 1]) {
        const [p, q, u, v] = s > 0 ? [j, i, b, a] : [i, j, a, b], foot = (y: number) => (low ? 0 : y - 1); if (Math.max(a, b) < 0.35) continue
        m.color(CONCRETE).quad(at(p, s * (w + 0.12), foot(u)), at(q, s * (w + 0.12), foot(v)), at(q, s * (w + 0.12), v), at(p, s * (w + 0.12), u))
        if (other(i, s) || other(j, s)) continue
        m.color(i % 2 ? '#e6e8e4' : '#2a5cab').quad(at(p, s * (w + 0.12), u), at(q, s * (w + 0.12), v), at(q, s * (w + 0.12), v + 0.95), at(p, s * (w + 0.12), u + 0.95)).quad(at(q, s * (w - 0.12), v), at(p, s * (w - 0.12), u), at(p, s * (w - 0.12), u + 0.95), at(q, s * (w - 0.12), v + 0.95))
        m.color(CONCRETE).quad(at(p, s * (w + 0.12), u + 0.95), at(q, s * (w + 0.12), v + 0.95), at(q, s * (w - 0.12), v + 0.95), at(p, s * (w - 0.12), u + 0.95))
      }
      // Where the ramp's side walls stop, close off the end of them.
      for (const [k, next] of [[i, i - 1], [j, j + 1]]) if (low && next >= 0 && next < n && Math.min(Y[k], Y[next]) > LOW) { m.color(CONCRETE).quad(at(k, -w, 0), at(k, w, 0), at(k, w, Y[k]), at(k, -w, Y[k])).quad(at(k, w, 0), at(k, -w, 0), at(k, -w, Y[k]), at(k, w, Y[k])) }
      since += len; if (!low && since > 24 && b > 4) {
        const h = b - 1.9, x = P[j * 2], z = P[j * 2 + 1], ry = Math.atan2(N[j][0], N[j][1]) + Math.PI / 2, feet = free(x, z, 1.1) ? [0] : [-w + 0.7, w - 0.7].filter((o) => free(x + N[j][0] * o, z + N[j][1] * o, 1)); if (!feet.length) continue; since = 0
        for (const o of feet) pier(m, x + N[j][0] * o, z + N[j][1] * o, h, feet.length > 1 || w < 4 ? 0.55 : 0.8, '#2a5cab'); m.push(x, h, z, ry); m.color('#b5b0a3').box(1.5, 0.92, e.w * 0.9, 0, 0, 0); m.pop()
      }
    }
    // A round patch over each joint, so that ramps meet the main deck cleanly.
    for (const i of [0, n - 1]) if (Y[i] > 0.4) { const c = [P[i * 2], Y[i] + 0.012, P[i * 2 + 1]]; road(m, 0, ...Array.from({ length: 16 }, (_, k) => [c[0] + Math.cos((k / 16) * -6.2832) * w, c[1], c[2] + Math.sin((k / 16) * -6.2832) * w])) }
  }
  // The metro: a trough of concrete on single piers, with the rails inside.
  for (const line of city.metro) {
    let left = 0
    for (let i = 0; i + 3 < line.length; i += 2) {
      const [ax, az, bx, bz] = line.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az); if (l < 0.5) continue; const m = part(ax, az), ry = Math.atan2(bx - ax, bz - az), top = 11
      m.push((ax + bx) / 2, top, (az + bz) / 2, ry); m.color('#c4c1b6').box(9, 0.6, l + 0.4, 0, -0.6, 0); for (const s of [-1, 1]) { m.color('#cfccc1').box(0.25, 1.3, l + 0.4, s * 4.4, 0, 0); m.color('#d9822b').box(0.27, 0.22, l + 0.4, s * 4.4, 0.75, 0); m.color('#5c5650'); for (const q of [-0.72, 0.72]) m.box(0.08, 0.16, l + 0.1, s * 2 + q, 0, 0) } m.pop()
      for (; left < l; left += 28) { const x = ax + ((bx - ax) * left) / l, z = az + ((bz - az) * left) / l; m.push(x, 0, z, ry); m.color('#bab6aa').box(6.4, 1.1, 1.8, 0, 9.3, 0, 1); m.pop(); if (free(x, z, 1.3)) pier(m, x, z, 9.4, 0.95, '#d9822b'); else for (const o of [-9, 9]) { const X = x + Math.cos(ry) * o, Z = z - Math.sin(ry) * o; if (free(X, Z, 0.9)) { pier(m, X, Z, 9.4, 0.7, '#d9822b'); m.push(x, 0, z, ry); m.color('#bab6aa').box(9.4, 1, 1.4, o / 2, 9.35, 0); m.pop() } } } left -= l
    }
  }
  for (const m of parts.values()) { if (!m.count) continue; const o = new THREE.Mesh(m.build(), solid); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; group.add(o) }
  for (const t of tar.values()) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(t.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(t.pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(t.kind, 2)); g.setIndex(t.idx); g.computeBoundingSphere(); const o = new THREE.Mesh(g, ground); o.castShadow = o.receiveShadow = true; o.matrixAutoUpdate = false; group.add(o) }
  return group
}
