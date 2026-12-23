// Flyovers you can ride on, and the metro line above the road. Drawn after street photographs of the
// Maa and AJC Bose flyovers: two carriageways on one row of piers, with diamonds painted on the parapets.
import * as THREE from 'three'
import type { City } from '../core/city'
import { leads, sideOf } from '../core/survey'
import { Mesher } from './mesher'

const CONCRETE = '#b3afa2', SOFFIT = '#a09c90', PALE = '#cdd3d5', BLUE = '#2f5f9c', GREY = '#8a9fb6', LOW = 3.2 // under this height the sides are walled to the ground
/** Every flyover, ramp and bridge, in pieces about a kilometre across so that far ones can be skipped. */
export function decks(city: City, solid: THREE.Material, ground: THREE.Material) {
  const group = new THREE.Group(), parts = new Map<string, Mesher>(), tar = new Map<Mesher, { pos: number[]; kind: number[]; idx: number[] }>(), part = (x: number, z: number) => { const k = `${Math.floor(x / 900)},${Math.floor(z / 900)}`; let m = parts.get(k); if (!m) parts.set(k, (m = new Mesher())); return m }
  /** A piece of road surface: 0 for tar, 5 for white paint, 5.5 for yellow. */
  const road = (m: Mesher, kind: number, ...q: number[][]) => { let t = tar.get(m); if (!t) tar.set(m, (t = { pos: [], kind: [], idx: [] })); const i = t.pos.length / 3; for (const p of q) { t.pos.push(p[0], p[1], p[2]); t.kind.push(Math.floor(kind), kind % 1 ? 1 : 0) } for (let k = 2; k < q.length; k++) t.idx.push(i, i + k - 1, i + k) }
  const free = (x: number, z: number, r: number) => { const h = city.nearest(x, z); return !h || h.d > h.edge.w / 2 + r }
  const pier = (m: Mesher, x: number, z: number, h: number, r: number, trim: string) => { m.color('#b5b0a3').cyl(r, h, x, 0, z, 14); m.color(trim).cyl(r + 0.015, 1.1, x, 0.5, z, 14); city.addSolid(Float32Array.of(x - r, z - r, x + r, z - r, x + r, z + r, x - r, z + r), h) }
  /** A square pier with a head that spreads out to carry the whole width of the deck. */
  const hammer = (m: Mesher, x: number, z: number, h: number, ry: number, wide: number) => {
    const t = 1.7, W = wide / 2, n = Math.min(1.5, W * 0.6), d = 0.95, y0 = h - t; m.push(x, 0, z, ry); m.color('#b9b5a9').box(1.7, y0 + 0.05, n * 2); m.color(BLUE).box(1.74, 0.5, n * 2 + 0.04, 0, 0.5, 0); m.color('#e4e7e6').box(1.74, 0.5, n * 2 + 0.04, 0, 1, 0)
    m.color('#bdb9ad'); for (const s of [1, -1]) { const a = [s * d, y0, s * n], b = [s * d, y0, s * -n], c = [s * d, h - 0.55, s * -W], e = [s * d, h - 0.55, s * W], f = [s * d, h, s * -W], g = [s * d, h, s * W]; m.quad(a, b, c, e).quad(e, c, f, g); m.quad([-d * s, y0, s * n], [d * s, y0, s * n], [d * s, h - 0.55, s * W], [-d * s, h - 0.55, s * W]); m.quad([-d * s, h - 0.55, s * W], [d * s, h - 0.55, s * W], [d * s, h, s * W], [-d * s, h, s * W]) } m.pop()
    const s = Math.sin(ry), c = Math.cos(ry), P = [[-0.85, -n], [0.85, -n], [0.85, n], [-0.85, n]].flatMap(([a, b]) => [x + a * c + b * s, z - a * s + b * c]); city.addSolid(Float32Array.from(P), h)
  }
  for (const e of city.edges) {
    if (!e.y) continue
    const P = e.pts, Y = e.y, G = e.gap, n = Y.length, m = part(P[0], P[1]), w = e.w / 2, S = sideOf(e), top = Math.max(...Y), steel = top > 11.5
    // The direction across the deck at each point, shared by the pieces either side so there are no gaps on bends.
    const N = Array.from({ length: n }, (_, i) => { let x = 0, z = 0; for (const [a, b] of [[i - 1, i], [i, i + 1]]) if (a >= 0 && b < n) { const dx = P[b * 2] - P[a * 2], dz = P[b * 2 + 1] - P[a * 2 + 1], l = Math.hypot(dx, dz) || 1; x += -dz / l; z += dx / l } const l = Math.hypot(x, z) || 1; return [x / l, z / l] })
    const at = (i: number, s: number, y: number) => [P[i * 2] + N[i][0] * s, y, P[i * 2 + 1] + N[i][1] * s], other = (i: number, s: number) => { const q = at(i, s * (w + 0.5), 0), h = city.deck(q[0], q[2], Y[i]); return h > 0.35 && h > Y[i] - 0.8 && h < Y[i] + 0.76 }
    const mix = (a: number[], b: number[], k: number, y = 0) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k + y, a[2] + (b[2] - a[2]) * k]
    let since = 14, joint = 0, dash = 0
    for (let i = 0; i + 1 < n; i++) {
      const a = Y[i], b = Y[i + 1], j = i + 1; if (Math.max(a, b) < 0.03) continue; const low = Math.min(a, b) <= LOW, len = Math.hypot(P[j * 2] - P[i * 2], P[j * 2 + 1] - P[i * 2 + 1])
      road(m, 0, at(i, w, a + 0.015), at(j, w, b + 0.015), at(j, -w, b + 0.015), at(i, -w, a + 0.015))
      const paint = (o: number, half = 0.07) => road(m, 5, at(i, o + half, a + 0.03), at(j, o + half, b + 0.03), at(j, o - half, b + 0.03), at(i, o - half, a + 0.03))
      if (dash++ % 2 === 0) { const k = Math.max(e.oneway ? 2 : 1, S.lanes); if (e.oneway) for (let q = 1; q < k; q++) paint(-w + (q * e.w) / k); else if (e.w >= 7.5) paint(0) } if (e.w > 6 && top > 3) { paint(-w + 0.32, 0.05); paint(w - 0.32, 0.05) }
      if ((joint += len) > 42 && !low) { joint = 0; for (const o of [0.2, 0.5]) { const p = mix(at(i, w, a + 0.035), at(j, w, b + 0.035), o), q = mix(at(i, w, a + 0.035), at(j, w, b + 0.035), o + 0.03), r = mix(at(i, -w, a + 0.035), at(j, -w, b + 0.035), o + 0.03), t = mix(at(i, -w, a + 0.035), at(j, -w, b + 0.035), o); road(m, 5, p, q, r, t) } }
      // The box girder beneath: a thin edge, sloping sides and a flat belly. The highest ramps ride on steel beams instead.
      const E = w + 0.14, lip = 0.38, deep = steel ? 1.7 : 1.45, B = steel ? w * 0.8 : w * 0.52, web = steel ? '#2f6fb3' : SOFFIT
      if (!low) m.color(web).quad(at(i, -B, a - deep), at(j, -B, b - deep), at(j, B, b - deep), at(i, B, a - deep))
      for (const s of [-1, 1]) {
        const [p, q, u, v] = s > 0 ? [i, j, a, b] : [j, i, b, a]; if (Math.max(a, b) < 0.35) continue
        if (low) m.color(CONCRETE).quad(at(p, s * E, 0), at(q, s * E, 0), at(q, s * E, v), at(p, s * E, u))
        else m.color(CONCRETE).quad(at(p, s * E, u - lip), at(q, s * E, v - lip), at(q, s * E, v), at(p, s * E, u)).color(web).quad(at(p, s * B, u - deep), at(q, s * B, v - deep), at(q, s * E, v - lip), at(p, s * E, u - lip))
        const shared = s > 0 && !!G && G[i] > 0 && G[j] > 0
        if (shared && S.median === 'slab') { // painted slabs between two kerbs, each carriageway laying its own half
          const gi = Math.max(w + 0.2, G![i] / 2 + 0.02), gj = Math.max(w + 0.2, G![j] / 2 + 0.02), k = 3; for (let t = 0; t < k; t++) { const f = t / k, g = (t + 1) / k, a0 = mix(at(i, w, a), at(j, w, b), f), a1 = mix(at(i, w, a), at(j, w, b), g), b0 = mix(at(i, gi, a), at(j, gj, b), f), b1 = mix(at(i, gi, a), at(j, gj, b), g), up = (q: number[]) => [q[0], q[1] + 0.27, q[2]]; const odd = (i * k + t) % 2; m.color(odd ? '#4d86c0' : '#dfe4e6').quad(up(b0), up(b1), up(a1), up(a0)); m.color(odd ? '#e9ebe8' : '#2a2d30').quad(a1, a0, up(a0), up(a1)) }
          continue
        }
        if (!shared && (other(i, s) || other(j, s))) continue
        const H = 0.95, O = s * E, I = s * (w - 0.12), plain = !S.diamonds
        m.color(plain ? (i % 2 ? '#e6e8e4' : BLUE) : PALE).quad(at(p, O, u), at(q, O, v), at(q, O, v + H), at(p, O, u + H)).quad(at(q, I, v), at(p, I, u), at(p, I, u + H), at(q, I, v + H))
        m.color('#aeb4b4').quad(at(p, O, u + H), at(q, O, v + H), at(q, I, v + H), at(p, I, u + H))
        if (plain) continue
        const count = Math.max(1, Math.round(len / 1.7)); for (const [x, y, o, yy, d, both] of [[q, p, I, [v, u], -s * 0.014, true], [p, q, O, [u, v], s * 0.014, !shared]] as [number, number, number, number[], number, boolean][]) if (both) for (let t = 0; t < count; t++) {
          const A = at(x, o + d, yy[0]), C = at(y, o + d, yy[1]), f = t / count, h = (t + 0.5) / count, g = (t + 1) / count; m.color((t + i * count) % 2 ? GREY : BLUE).quad(mix(A, C, f, 0.46), mix(A, C, h, 0.1), mix(A, C, g, 0.46), mix(A, C, h, 0.84))
        }
      }
      // Where the ramp's side walls stop, close off the end of them.
      for (const [k, next] of [[i, i - 1], [j, j + 1]]) if (low && next >= 0 && next < n && Math.min(Y[k], Y[next]) > LOW) { m.color(CONCRETE).quad(at(k, -w, 0), at(k, w, 0), at(k, w, Y[k]), at(k, -w, Y[k])).quad(at(k, w, 0), at(k, -w, 0), at(k, -w, Y[k]), at(k, w, Y[k])) }
      since += len; if (!low && since > 30 && b > 4) {
        const h = b - deep, x = P[j * 2], z = P[j * 2 + 1], ry = Math.atan2(N[j][0], N[j][1]), g = G?.[j] ?? 0
        if (g) { const X = x + (N[j][0] * g) / 2, Z = z + (N[j][1] * g) / 2; if (free(X, Z, 1)) { since = 0; if (leads(N[j][1], -N[j][0])) hammer(m, X, Z, h, ry, g + e.w * 0.62); continue } }
        const feet = free(x, z, 1.1) ? [0] : [-w + 0.7, w - 0.7].filter((o) => free(x + N[j][0] * o, z + N[j][1] * o, 1)); if (!feet.length) continue; since = 0
        if (feet.length === 1 && !feet[0]) hammer(m, x, z, h, ry, e.w * 0.72); else { for (const o of feet) pier(m, x + N[j][0] * o, z + N[j][1] * o, h - 0.85, 0.6, BLUE); m.push(x, h - 0.9, z, ry); m.color('#b5b0a3').box(1.5, 0.92, e.w * 0.9, 0, 0, 0); m.pop() }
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
