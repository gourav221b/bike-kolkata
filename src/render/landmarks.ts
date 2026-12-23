import * as THREE from 'three'
import type { City } from '../core/city'
import { Mesher } from './mesher'
import { U } from './materials'
import { signUV } from './paint'

type P2 = [number, number]
/** Each landmark is modelled by hand, standing at its own origin. */
export function landmarks(city: City, solid: THREE.Material) {
  const g = new THREE.Group()
  const put = (id: string, ry: number, f: (m: Mesher, block: (w: number, d: number, x?: number, z?: number) => void) => void) => {
    const p = city.places.find((o) => o.id === id); if (!p) return
    const m = new Mesher(), c = Math.cos(ry), s = Math.sin(ry), at = (x: number, z: number): P2 => [p.x + x * c + z * s, p.z - x * s + z * c]
    m.push(p.x, 0.08, p.z, ry); f(m, (w, d, x = 0, z = 0) => city.addSolid(Float32Array.from([at(x - w / 2, z - d / 2), at(x + w / 2, z - d / 2), at(x + w / 2, z + d / 2), at(x - w / 2, z + d / 2)].flat())))
    const o = new THREE.Mesh(m.build(), solid); o.castShadow = o.receiveShadow = true; g.add(o)
  }
  const col = (m: Mesher, x: number, z: number, y: number, h: number, r: number, seg = 10) => m.box(r * 2.7, h * 0.05, r * 2.7, x, y, z).lathe([[r * 1.15, h * 0.05], [r, h * 0.1], [r * 0.86, h * 0.9], [r * 1.2, h * 0.94]], seg, x, y, z).box(r * 2.7, h * 0.06, r * 2.7, x, y + h * 0.94, z)
  const dome = (m: Mesher, x: number, y: number, z: number, r: number, k = 1.15, seg = 28) => m.lathe([...Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * Math.PI * 0.47; return [Math.cos(a) * r, Math.sin(a) * r * k] }), [r * 0.1, r * k * 1.02], [r * 0.12, r * k * 1.12], [r * 0.03, r * k * 1.2], [0, r * k * 1.5]], seg, x, y, z)
  const arch = (m: Mesher, x: number, y: number, z: number, w: number, h: number, dark = '#3a3835') => { // dark opening on a +z wall
    m.color(dark); const n = 10, b = m.v(x, y, z, 0, 0, 1), r = w / 2, ys = h - r; m.v(x - r, y, z, 0, 0, 1); for (let i = 0; i <= n; i++) { const a = Math.PI - (i / n) * Math.PI; m.v(x + Math.cos(a) * r, y + ys + Math.sin(a) * r, z, 0, 0, 1) } m.v(x + r, y, z, 0, 0, 1); for (let i = 1; i < n + 3; i++) m.idx.push(b, b + i + 1, b + i)
  }
  const around = (m: Mesher, w: number, d: number, f: (len: number) => void) => { for (const [a, o, l] of [[0, d / 2, w], [Math.PI / 2, w / 2, d], [Math.PI, d / 2, w], [-Math.PI / 2, w / 2, d]]) { m.push(Math.sin(a) * o, 0, Math.cos(a) * o, a); f(l); m.pop() } }

  // Victoria Memorial. The front looks north over the pond.
  put('victoria', Math.PI - 0.185, (m, block) => {
    const white = '#efece4', shade = '#ddd8cc', glow = 0.28
    m.glow = glow; m.color(shade).box(112, 1.6, 74); m.color(white).box(108, 1.2, 70, 0, 1.6); const y = 2.8
    m.box(46, 16, 46, 0, y); for (const s of [-1, 1]) { m.box(24, 13, 30, s * 34, y); m.box(17, 17, 17, s * 41, y, 19).box(17, 17, 17, s * 41, y, -19) }
    for (const [w, d, x, z, h] of [[46, 46, 0, 0, 16], [17, 17, 41, 19, 17], [17, 17, -41, 19, 17], [17, 17, 41, -19, 17], [17, 17, -41, -19, 17], [24, 30, 34, 0, 13], [24, 30, -34, 0, 13]]) {
      m.push(x, y, z); m.color(white); m.box(w + 1.4, 0.7, d + 1.4, 0, h - 0.5).box(w + 0.7, 0.5, d + 0.7, 0, h - 1.4).box(w + 0.6, 0.5, d + 0.6, 0, h * 0.52); around(m, w + 0.8, d + 0.8, (l) => { m.color(white); for (let k = 0; k <= l / 1.1; k++) m.lathe([[0.16, 0], [0.24, 0.4], [0.13, 0.75], [0.2, 1]], 6, -l / 2 + k * 1.1, h + 0.2, -0.3); m.box(l, 0.22, 0.5, 0, h + 1.2, -0.3) }); m.pop()
    }
    for (const sg of [1, -1]) { // north and south fronts
      m.push(0, y, 0, sg > 0 ? 0 : Math.PI); m.color(white); m.box(17, 21, 3.4, 0, 0, 23.6); m.box(18.6, 0.9, 4.4, 0, 20.4, 23.6); arch(m, 0, 0, 25.34, 9.6, 16.4, '#4b4741'); arch(m, 0, 0, 25.4, 6.2, 11.6, '#26241f'); m.color(shade); for (const s of [-1, 1]) { col(m, s * 6.6, 25.9, 0, 14.6, 0.62, 12); col(m, s * 8.0, 25.7, 0, 14.6, 0.62, 12) } m.color(white); m.quad([-8.6, 21.3, 25.6], [8.6, 21.3, 25.6], [0, 24.6, 25.6], [0, 24.6, 25.6]); m.quad([8.6, 21.3, 23], [-8.6, 21.3, 23], [0, 24.6, 23], [0, 24.6, 23])
      for (const s of [-1, 1]) { for (let k = 0; k < 3; k++) { arch(m, s * (12 + k * 4), 0.6, 23.06, 2.3, 7, '#514c44'); arch(m, s * (12 + k * 4), 9.6, 23.06, 1.8, 4.4, '#514c44') } for (let k = 0; k < 5; k++) { arch(m, s * (26 + k * 3.6), 0.6, 15.06, 2.2, 7, '#4b463f'); m.color(white); col(m, s * (24.4 + k * 3.6), 16.2, 0, 8.6, 0.42) } m.color(white).box(18, 0.8, 2.6, s * 33, 8.6, 16.2); arch(m, s * 41, 0.6, 27.56, 4.6, 10.6, '#4b463f'); m.color(shade); for (const q of [-1, 1]) { col(m, s * 41 + q * 3.6, 28, 0, 11, 0.45); col(m, s * 41 + q * 6.6, 28, 0, 11, 0.45) } }
      m.color('#d8d2c5'); for (let k = 0; k < 8; k++) m.box(24 + (8 - k) * 1.2, 0.35, 0.8, 0, -y + k * 0.35, 38.2 - k * 0.8 - 0.6); m.pop()
    }
    for (const s of [-1, 1]) for (const q of [-1, 1]) { m.push(s * 41, y + 17.4, q * 19); m.color(white); m.lathe([[6, 0], [6, 1.4]], 8, 0, 0, 0, true).cyl(5.6, 0.4, 0, 1.2, 0, 8); for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283 + 0.39; col(m, Math.cos(a) * 4.6, Math.sin(a) * 4.6, 1.5, 4.6, 0.34, 8) } m.color('#6d675d').cyl(3.3, 4.6, 0, 1.5, 0, 12); m.color(white).cyl(5.6, 0.7, 0, 6.1, 0, 16); dome(m, 0, 6.8, 0, 4.6, 1.05, 20); m.pop() }
    m.push(0, y + 16, 0); m.color(white); m.box(34, 4.5, 34).lathe([[16, 4.5], [16, 6], [14.4, 6.2], [14.4, 8]], 32); for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; col(m, Math.cos(a) * 14, Math.sin(a) * 14, 8, 6.6, 0.5, 8) } m.color('#77716a').cyl(11.9, 6.6, 0, 8, 0, 28); m.color(white).lathe([[15, 14.6], [15.2, 15.4], [13.4, 15.6], [13, 18], [13.4, 18.4]], 32); dome(m, 0, 18.2, 0, 12.8, 0.98, 40); m.color('#e6e1d6').lathe([[2.4, 30.2], [2.3, 32], [2.7, 32.2], [1, 34], [0.5, 35]], 14)
    m.glow = 0; m.color('#23272a').lathe([[0.9, 35], [0.5, 36.4], [0.55, 37.6], [0.2, 38.6]], 10).ball(0.36, 0.42, 0.36, 0, 39, 0).tube([[0.3, 37.8, 0], [1.4, 38.8, 0.6]], 0.13, 6).tube([[1.3, 38.8, 0.5], [2.1, 39.2, 1.3]], [0.06, 0.3], 7); for (const s of [-1, 1]) m.quad([0, 37.8, -0.2], [s * 1.7, 39.4, -1.1], [s * 1.2, 37.4, -1.1], [0, 36.6, -0.3]).quad([0, 36.6, -0.3], [s * 1.2, 37.4, -1.1], [s * 1.7, 39.4, -1.1], [0, 37.8, -0.2]); m.pop()
    block(108, 70); m.color('#c9b79a').box(12, 0.06, 74, 0, 0.02, 74).box(150, 0.06, 6, 0, 0.02, 48); m.color('#d7cfbd'); for (const s of [-1, 1]) { m.box(44, 0.5, 0.8, s * 32, 0, 58).box(44, 0.5, 0.8, s * 32, 0, 98).box(0.8, 0.5, 40, s * 10, 0, 78).box(0.8, 0.5, 40, s * 54, 0, 78); m.color('#5a7672'); m.quad([s * 32 - 21.6, 0.3, 97.6], [s * 32 + 21.6, 0.3, 97.6], [s * 32 + 21.6, 0.3, 58.4], [s * 32 - 21.6, 0.3, 58.4]); m.color('#d7cfbd'); block(45, 41, s * 32, 78); m.color('#3f5a35'); for (let k = 0; k < 9; k++) m.lathe([[1, 0], [1.15, 0.8], [0.7, 2.6], [0, 4.2]], 9, s * 8, 0, 44 + k * 7); m.color('#d7cfbd') }
  })
  put('cathedral', -1.742, (m, block) => {
    const w = '#e9e6dc'; m.glow = 0.12; m.color(w).box(18, 13, 60, 0, 0, 0); m.color('#8b8479'); m.quad([-10, 13, 30.4], [10, 13, 30.4], [0, 20, 30.4], [0, 20, 30.4]); m.quad([10, 13, 30], [10, 13, -30], [0, 20, -30], [0, 20, 30]); m.quad([-10, 13, -30], [-10, 13, 30], [0, 20, 30], [0, 20, -30]); m.color(w).box(9, 36, 9, 0, 0, 6).box(10, 1, 10, 0, 34, 6)
    for (const a of [-1, 1]) for (const b of [-1, 1]) m.lathe([[0.9, 34], [0.8, 41], [0, 46]], 8, a * 4.3, 0, 6 + b * 4.3); for (let k = 0; k < 9; k++) for (const s of [-1, 1]) { m.push(s * 9, 0, -26 + k * 6.6, s * Math.PI / 2); arch(m, 0, 2, 0.06, 2.4, 8.4, '#33424d'); m.color(w).box(0.9, 12, 1.5, 3.3, 0, 0.6, 0.7); m.pop() } for (const s of [0, 1, 2, 3]) { m.push(0, 0, 6, (s * Math.PI) / 2); arch(m, 0, 22, 4.56, 2.6, 9, '#4a4740'); m.pop() } arch(m, 0, 0, 30.1, 4.6, 8.4, '#3a2f26'); m.color(w); for (const s of [-1, 1]) m.box(2, 17, 2, s * 9, 0, 30).lathe([[1.1, 17], [0, 21]], 6, s * 9, 0, 30); m.glow = 0; block(20, 62)
  })
  put('planetarium', 0, (m, block) => { m.glow = 0.3; m.color('#e4dfd2').lathe([[19, 0], [19, 1], [17.5, 1], [17.5, 6.4], [18.2, 6.6], [18.2, 7.4], [15.6, 7.6]], 48); m.color('#f1eee6').lathe([[15.6, 7.6], [15.7, 9], [15, 12.4], [12.6, 16.4], [8.6, 19.4], [4, 21], [0, 21.4]], 48); m.color('#e4dfd2').box(4.6, 2.2, 4.6, 0, 21).box(6, 0.4, 6, 0, 23.2).lathe([[2, 23.6], [1.6, 24.4], [1, 25], [0.5, 27], [0, 28.4]], 12); for (let k = 0; k < 28; k++) { const a = (k / 28) * 6.283; m.push(Math.sin(a) * 17.6, 0, Math.cos(a) * 17.6, a); m.color('#3d3a35').box(2.2, 3.8, 0.1, 0, 1.6, 0); m.color('#f1eee6').box(0.5, 5.4, 0.7, 1.95, 1, 0.1); m.pop() } m.glow = 0; block(35, 35) })
  put('minar', 0, (m, block) => { m.glow = 0.22; m.color('#e8e3d4').box(9, 2, 9).box(7, 5, 7, 0, 2).box(7.6, 0.6, 7.6, 0, 7).lathe([[2.5, 7.6], [2.7, 8.4], [2.2, 9], [1.75, 31], [2.1, 31.4], [3, 32], [3, 32.4], [2.9, 33.4], [1.5, 33.4], [1.35, 41], [1.6, 41.4], [2.3, 42], [2.3, 43], [1.1, 43], [1.1, 44.4]], 24); m.color('#bfb9a8'); dome(m, 0, 44.4, 0, 1.35, 1.2, 18); m.color('#5a5348').box(1.4, 3, 0.1, 0, 2.4, 3.52); for (let k = 0; k < 7; k++) m.box(0.4, 1.1, 0.1, 0, 11 + k * 3, 2.16 - k * 0.055); m.glow = 0; block(9, 9) })
  put('tower42', -0.28, (m, block) => { m.color('#c9c5ba').box(32, 9, 26); for (const y of [0.4, 3.4, 6.2]) { m.color('#33434b').box(32.2, y < 1 ? 2.6 : 1.9, 26.2, 0, y); m.color('#d9d8d2'); for (let k = -4; k <= 4; k++) m.box(32.6, 2.7, 0.5, 0, y, k * 3).box(0.5, 2.7, 26.6, k * 3.7, y, 0) } block(32, 26); for (let f = 0; f < 62; f++) { const y = 9 + f * 4, w = 27, d = 20; m.color('#d9d8d2').box(w + 0.9, 0.7, d + 0.9, 0, y); m.color(f % 9 === 8 ? '#4a5258' : '#5c7480'); m.glow = (f * 37) % 5 < 2 ? 0.9 : 0.05; m.box(w, 3.4, d, 0, y + 0.6); m.glow = 0 } m.color('#e4e2db'); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.box(3, 252, 3, x * 13, 9, z * 9.6); m.box(18, 9, 15, 0, 257); m.color('#a9adad').cyl(0.2, 14, 0, 266, 0, 6) })
  put('esplanade', 0.6, (m, block) => { m.color('#e8e4d6').box(4, 3.4, 9); m.color('#1d4fa3').box(5, 0.4, 10, 0, 3.4).box(4.04, 0.5, 9.04, 0, 0.9); m.color('#26323a').box(4.06, 1, 6, 0, 1.7); block(4, 9); m.color('#8b4a34').box(5, 0.2, 14, 5, 3.6); m.color('#59646a'); for (const z of [-6, 0, 6]) m.box(0.15, 3.6, 0.15, 5, 0, z); m.color('#fff'); m.glow = 0.8; m.push(0, 0, 4.6); m.quad([-1.8, 2.1, 0], [1.8, 2.1, 0], [1.8, 3.3, 0], [-1.8, 3.3, 0], signUV(17)); m.pop(); m.glow = 0 })
  put('eden', 0, (m, block) => {
    const N = 48, ring = (r: number, k: number) => { const a = (k / N) * 6.2832; return [Math.cos(a) * r, Math.sin(a) * r] }
    m.color('#5f8f45').cyl(76, 0.1, 0, 0, 0, 64); m.color('#6f9f52').cyl(66, 0.12, 0, 0, 0, 64); m.color('#c9b083').box(4, 0.16, 24)
    for (let k = 0; k < N; k++) {
      const q = (r: number, kk: number, y: number) => { const [x, z] = ring(r, kk); return [x, y, z] }, seat = ['#2a5cab', '#d9a21f', '#2f7d55'][Math.floor(k / 4) % 3]
      for (let s = 0; s < 6; s++) { const r0 = 80 + s * 6.4, y0 = 1.5 + s * 2.9 + s * s * 0.18, y1 = 1.5 + (s + 1) * 2.9 + (s + 1) ** 2 * 0.18; m.color(s % 2 ? seat : '#cfcabd'); m.quad(q(r0, k, y0), q(r0, k + 1, y0), q(r0 + 6.4, k + 1, y1), q(r0 + 6.4, k, y1)); m.quad(q(r0 + 6.4, k, y1), q(r0 + 6.4, k + 1, y1), q(r0, k + 1, y0), q(r0, k, y0)) }
      m.color(k % 2 ? '#dcd7c9' : '#c9c3b3'); m.quad(q(119.5, k + 1, 0), q(119.5, k, 0), q(119.5, k, 26), q(119.5, k + 1, 26)); const a = ((k + 0.5) / N) * 6.2832; m.push(Math.cos(a) * 119.6, 0, Math.sin(a) * 119.6, Math.PI / 2 - a); m.color('#2b3136'); for (const y of [1, 8, 15]) m.box(9, 4.6, 0.3, 0, y, 0.1); m.color('#e9e5d8').box(1.4, 27, 2.2, 7.6, 0, 0.6); m.pop()
      if (k % 48 < 40) { m.color('#e7e9e8'); m.quad(q(121, k + 1, 28), q(121, k, 28), q(94, k, 30.5), q(94, k + 1, 30.5)); m.quad(q(94, k + 1, 30.4), q(94, k, 30.4), q(121, k, 27.9), q(121, k + 1, 27.9)) }
    }
    for (const k of [6, 18, 30, 42]) { const [x, z] = ring(129, k); m.color('#aeb4b6').cyl(1.3, 62, x, 0, z, 10, 0.7); m.push(x, 60, z, Math.atan2(-x, -z)); m.color('#5a6063').box(13, 9, 0.8); m.color('#fffbe8'); m.glow = 4; for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) m.box(1.5, 1.4, 0.3, -5 + i * 2, 0.6 + j * 2.1, 0.5); m.glow = 0; m.pop() }
    const p = city.places.find((o) => o.id === 'eden')!; for (let k = 0; k < 24; k++) { const a = ((k + 0.5) / 24) * 6.2832, c = Math.cos(a), s = Math.sin(a), at = (u: number, v: number) => [p.x + c * u - s * v, p.z + s * u + c * v]; city.addSolid(Float32Array.from([at(112, -16.5), at(121, -16.5), at(121, 16.5), at(112, 16.5)].flat())) } void block
  })
  put('rajbhavan', 0.35, (m) => { m.glow = 0.15; m.color('#efe9da').lathe([[9, 15], [9, 19], [7.6, 19.3], [7.6, 22]], 24); for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; col(m, Math.cos(a) * 8.2, Math.sin(a) * 8.2, 19, 3.6, 0.34, 8) } m.lathe([[9, 22.6], [9, 23.3], [7.4, 23.4]], 24); m.color('#d9d4c6'); dome(m, 0, 23.3, 0, 7.2, 0.86, 28); m.glow = 0 })
  put('cemetery', 0.3, (m, block) => { for (let i = 0; i < 96; i++) { const h = (n: number) => { const s = Math.sin(i * 91.7 + n * 47.3) * 43758.5; return s - Math.floor(s) }, x = -58 + h(1) * 116, z = -52 + h(2) * 104, w = city.places.find((p) => p.id === 'cemetery')!, c = Math.cos(0.3), s = Math.sin(0.3), hx = w.x + x * c + z * s, hz = w.z - x * s + z * c, e = city.nearest(hx, hz); if (e && e.d < e.edge.w / 2 + e.edge.walk + 5 || city.blocked(hx, hz) || Math.abs(x) < 3) continue; m.push(x, 0, z, Math.round(h(3) * 4) * 1.571); m.color(['#b9b1a0', '#a39a87', '#c7bda8', '#8f8a7c'][i % 4]); const t = h(4), k = 0.7 + h(5) * 0.9; if (t < 0.35) m.box(3 * k, 1.3 * k, 3 * k).box(2.3 * k, 1 * k, 2.3 * k, 0, 1.3 * k).box(1.5 * k, 6.5 * k, 1.5 * k, 0, 2.3 * k, 0, 0.35); else if (t < 0.6) m.box(3.6 * k, 1.5 * k, 3.6 * k).box(3 * k, 5 * k, 3 * k, 0, 1.5 * k, 0, 0.02); else if (t < 0.8) { m.box(3.4 * k, 0.8 * k, 3.4 * k); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) col(m, a * 1.2 * k, b * 1.2 * k, 0.8 * k, 2.7 * k, 0.2 * k, 7); m.box(3.4 * k, 0.4 * k, 3.4 * k, 0, 3.5 * k); dome(m, 0, 3.9 * k, 0, 1.4 * k, 0.9, 12) } else m.box(2.4 * k, 1.1, 1.3 * k).box(2.1 * k, 0.4, 1.1 * k, 0, 1.1); m.pop(); if (t < 0.8) block(3 * k, 3 * k, x, z) } })

  // Domes, towers and gables for the buildings drawn after photographs. Their walls are in tiles.ts.
  const stand = (x: number, z: number, ry: number, f: (m: Mesher) => void) => { const m = new Mesher(); m.push(x, 0, z, ry); f(m); const o = new THREE.Mesh(m.build(), solid); o.castShadow = o.receiveShadow = true; g.add(o) }
  const GOLD = '#d2a23c', DARK = '#2b2620'
  /** Open lantern under a dome: a drum, eight arches between columns, a cornice, a cap. */
  const lantern = (m: Mesher, y: number, r: number, h: number, wall: string, cap: string, clock = false) => {
    m.color(wall).lathe([[r * 1.22, 0], [r * 1.22, 0.5], [r * 1.1, 0.7], [r * 1.1, 1.5], [r * 1.16, 1.6], [r * 1.16, 1.8], [r * 0.9, 1.8], [r * 0.9, h - 1.2], [r * 1.12, h - 1], [r * 1.2, h - 0.5], [r * 1.2, h - 0.2], [r * 1.02, h]], 32, 0, y, 0)
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.2832; m.push(Math.sin(a) * r * 0.9, y, Math.cos(a) * r * 0.9, a); arch(m, 0, 1.9, 0.06, r * 0.42, h - 3.5, DARK); m.pop(); const b = a + 0.3927; m.color(wall); col(m, Math.sin(b) * r, Math.cos(b) * r, y + 1.8, h - 3, r * 0.085, 8) }
    if (clock) for (let k = 0; k < 4; k++) { const a = (k / 4) * 6.2832; m.push(Math.sin(a) * r * 0.98, y + h + r * 0.2, Math.cos(a) * r * 0.98, a); m.push().rot('x', Math.PI / 2); m.color(wall).cyl(r * 0.33, 0.35, 0, -0.1, 0, 24); m.glow = 0.5; m.color('#f7f4ea').cyl(r * 0.26, 0.42, 0, -0.1, 0, 24); m.glow = 0; m.pop(); m.color('#1c1c1c').box(0.08, r * 0.2, 0.05, 0, 0, 0.36).box(r * 0.16, 0.08, 0.05, r * 0.07, 0, 0.36); m.pop() }
    m.color(cap); dome(m, 0, y + h, 0, r * 1.02, 1.12); m.color(wall); for (let k = 0; k < 8; k++) m.push(0, y + h, 0, (k / 8) * 6.2832 + 0.39).box(0.14, 0.5, 0.3, 0, 0, r * 1.02).pop()
  }
  /** Shaped gable standing on the cornice, facing +z. */
  const gable = (m: Mesher, w: number, h: number, wall: string, y: number) => { m.color(wall).box(w, h * 0.45, 0.9, 0, y, 0).box(w * 0.62, h * 0.3, 0.8, 0, y + h * 0.45, 0).box(w * 0.3, h * 0.22, 0.7, 0, y + h * 0.75, 0).box(w + 0.5, 0.22, 1.2, 0, y + h * 0.45, 0).box(w * 0.68, 0.2, 1.1, 0, y + h * 0.75, 0); m.push(0, y + h * 0.32, 0.46).rot('x', Math.PI / 2).color('#b8ac90').cyl(h * 0.13, 0.1, 0, 0, 0, 16).pop(); m.color(wall); for (const k of [-1, 1]) m.ball(0.34, 0.42, 0.34, k * w * 0.42, y + h * 0.45 + 0.5, 0, 10, 6) }
  /** Gables spaced along a wall that runs from a to b with the street on its right-hand side. */
  const gables = (a: P2, b: P2, at: number[], w: number, h: number, wall: string, y: number) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l; for (const t of at) stand(a[0] + dx * t - nx * 0.2, a[1] + dz * t - nz * 0.2, Math.atan2(nx, nz), (m) => gable(m, w, h, wall, y)) }
  const CREAM = '#efe6d0', IVORY = '#f4eedd'
  stand(430.5, 50.5, 0.6, (m) => { m.color(CREAM).cyl(3.7, 3.4, 0, 14.7, 0, 28); lantern(m, 17.8, 2.7, 7.6, CREAM, GOLD) }) // Park Mansions
  for (const [x, z] of [[462, -26.5], [468.5, 101]]) stand(x, z, 0.3, (m) => { m.color(CREAM).cyl(3.4, 1.6, 0, 14.7, 0, 24); lantern(m, 16.1, 2.3, 5.4, CREAM, GOLD) })
  gables([467.4, 106.2], [425.9, 55.2], [0.35, 0.72], 7, 2.6, CREAM, 14.8); gables([430.3, 37.4], [449.5, -15.9], [0.3, 0.7], 7, 2.6, CREAM, 14.8)
  stand(250.6, -1166.4, 0.7, (m) => { m.color(IVORY).cyl(5, 3.4, 0, 14.7, 0, 32); lantern(m, 18, 3.5, 9, IVORY, GOLD, true) }) // Metropolitan Building
  for (const [x, z] of [[255.6, -1210.8], [340.8, -1134.5]]) stand(x, z, 0.2, (m) => { m.color(IVORY).box(6.4, 2.6, 6.4, 0, 14.7, 0); lantern(m, 17.2, 2.4, 6, IVORY, GOLD) })
  gables([338, -1130.4], [252.9, -1162.4], [0.2, 0.45, 0.7], 8.5, 3.2, IVORY, 14.8); gables([247.3, -1169.2], [253.5, -1207.9], [0.5], 9, 3.4, IVORY, 14.8)
  for (const [x, z] of [[252.9, -79.6], [264, -76.4]]) stand(x, z, 0.4, (m) => { m.color('#cbc6b7').box(5, 1.4, 5, 0, 25.2, 0); lantern(m, 26.4, 1.9, 5, '#cbc6b7', '#5d605a') }) // Queens Mansion
  stand(374.6, 40, 0, (m) => { const y = [4.2, 7.7, 11.2, 14.7, 18.2, 21.7, 25.2]; m.color('#cdb274').cyl(5.1, 14.7, 0, 0, 0, 36); m.color('#9f9580').cyl(5, 14.6, 0, 14.7, 0, 36); m.color('#a99f88'); for (const [h, r] of [[4.1, 5.6], [14.6, 5.9], [25.2, 5.5], [29, 5.4]]) m.cyl(r, 0.35, 0, h, 0, 36); for (const h of y) for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.2832; m.push(Math.sin(a) * 5.1, h + 0.9, Math.cos(a) * 5.1, a); m.color('#a99f88').box(1.5, 0.14, 0.24, 0, -0.14, 0.02); m.color('#262b2c').box(1.3, 1.7, 0.1, 0, 0, 0); m.pop() } for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.2832; m.push(Math.sin(a) * 5, 0, Math.cos(a) * 5, a); m.color('#e4d6b0').box(3.1, 0.5, 0.5, 0, 3.3, 0); m.color('#3a2c20').box(2.5, 3.1, 0.3, 0, 0.1, 0.05); m.glow = 0.8; m.color('#8a6236').box(2.1, 1.5, 0.3, 0, 1.2, 0.1); m.glow = 0; m.pop() } m.color('#6b6b66').tube([[0, 29, 0], [0, 35, 0]], 0.06, 5) }) // Stephen Court
  stand(-14, 565.2, -0.273, (m) => { m.color('#c9c3b3'); for (const s of [-1, 1]) { m.box(1.1, 64.6, 18.8, s * 34.1, 0, 0); for (let k = -4; k <= 4; k++) m.box(0.5, 60, 0.4, s * 34.8, 4, k * 2.1) } m.box(69, 1.2, 18.8, 0, 63.7, 0).box(50, 3.4, 11, 0, 64.4, 0) }) // Tata Centre

  // Indian Museum: two tall pavilions stand forward of the arcade.
  const WHITE = '#efece4'
  const pavilion = (m: Mesher) => {
    const w = 17.4; m.glow = 0.05; m.color(WHITE).box(w, 18.4, 1.3, 0, 0, 0).box(w, 3.7, 9, 0, 14.7, -4.8).box(w + 1.4, 0.5, 2.6, 0, 8.6, 0.4).box(w + 0.8, 0.35, 2.2, 0, 8.2, 0.3).box(w + 1.6, 0.6, 2.8, 0, 15.2, 0.4).box(w + 1, 0.4, 2.3, 0, 14.8, 0.3).box(w + 0.8, 0.45, 10.4, 0, 18.3, -4.3).box(5, 1, 0.9, 0, 18.7, 0.5)
    for (let k = 0; k < 40; k++) m.box(0.2, 0.25, 0.4, -w / 2 - 0.4 + (k * (w + 0.8)) / 39, 14.6, 1.4)
    for (const x of [-5.4, 0, 5.4]) {
      m.color(WHITE).box(4.6, 0.35, 0.5, x, 4.7, 0.6); arch(m, x, 0.25, 0.68, 4, 7.4, '#fbf9f3'); arch(m, x, 0.25, 0.72, 3.4, 6.9, '#2c2823'); m.color('#16191b').box(3.3, 0.07, 0.07, x, 2.1, 0.8).box(3.3, 0.07, 0.07, x, 0.6, 0.8); for (let k = 0; k <= 12; k++) m.box(0.05, 2.2, 0.05, x - 1.6 + k * 0.267, 0.2, 0.8); m.color('#b9683f'); for (let k = 0; k <= 12; k++) m.box(0.09, 0.26, 0.09, x - 1.6 + k * 0.267, 2.4, 0.8, 0.1)
      arch(m, x, 9.9, 0.68, 2.9, 4.4, '#fbf9f3'); arch(m, x, 9.95, 0.72, 2.3, 4, '#5a6060'); m.color('#d9d6ca').box(1.06, 2.7, 0.08, x - 0.57, 9.95, 0.72).box(1.06, 2.7, 0.08, x + 0.57, 9.95, 0.72); m.color('#a9a598'); for (let k = 0; k < 13; k++) m.box(2.1, 0.05, 0.05, x, 10.1 + k * 0.2, 0.77)
      m.color(WHITE); for (const a of [0.6, 1.1, 1.57, 2.04, 2.54]) m.tube([[x, 12.85, 0.76], [x + Math.cos(a) * 1.1, 12.85 + Math.sin(a) * 1.1, 0.76]], 0.035, 4)
      m.color('#4e5452').box(2, 1.2, 0.1, x, 16.4, 0.66); m.color('#d9d6ca').box(0.9, 1.1, 0.1, x - 0.5, 16.45, 0.7); m.color(WHITE).box(3.6, 0.16, 0.4, x, 10, 1.5).box(3.6, 0.14, 0.3, x, 9.1, 1.5); for (let k = 0; k < 11; k++) m.box(0.14, 0.75, 0.14, x - 1.6 + k * 0.32, 9.2, 1.5)
    }
    for (const x of [-8.1, -2.7, 2.7, 8.1]) { m.color(WHITE).box(1.9, 1.3, 1.6, x, 0, 1.1); col(m, x, 1.15, 1.3, 7, 0.68, 14); for (const d of Math.abs(x) > 5 ? [-0.5, 0.5] : [0]) col(m, x + d, 1.1, 9.1, 5.8, 0.36, 10) }
    for (const s of [-1, 1]) for (let k = 0; k < 2; k++) { m.push(s * w / 2, 0, -2.8 - k * 4, s * Math.PI / 2); m.color('#4e5452').box(2, 1.2, 0.1, 0, 16.4, 0.02); m.pop() } m.glow = 0
  }
  const outside = (a: P2, b: P2) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz); return { x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx: dz / l, nz: -dx / l } }
  for (const [a, b] of [[[166.6, -542.5], [168.4, -559.3]], [[155.3, -460.6], [157.1, -478.3]]] as [P2, P2][]) { let f = outside(a, b); if (f.nx > 0) f = { ...f, nx: -f.nx, nz: -f.nz }; stand(f.x - f.nx * 0.5, f.z - f.nz * 0.5, Math.atan2(f.nx, f.nz), pavilion) }

  // New Market: pointed brick gables, a porch, and the clock tower at the Lindsay Street end.
  const BRICK = '#9d3a27', PALE = '#f0eadb', RUST = '#8f2f20', SOUTH = -0.142
  const slab = (m: Mesher, x0: number, y0: number, x1: number, y1: number, t: number, d: number, z: number) => { const l = Math.hypot(x1 - x0, y1 - y0); m.push((x0 + x1) / 2, (y0 + y1) / 2, z).rot('z', Math.atan2(y1 - y0, x1 - x0)).box(l + 0.2, t, d, 0, -t / 2, 0).pop() }
  const point = (m: Mesher, w: number, base: number, peak: number, z: number, d: number) => { // brick gable, both faces
    m.color(BRICK).box(w, base, d, 0, 0, z); for (const s of [1, -1]) { const q = z + (s * d) / 2; m.quad([-s * w / 2, base, q], [s * w / 2, base, q], [0, peak, q], [0, peak, q]) } m.color(RUST); slab(m, -w / 2 - 0.3, base, 0, peak + 0.15, 0.28, d + 0.3, z); slab(m, 0, peak + 0.15, w / 2 + 0.3, base, 0.28, d + 0.3, z)
  }
  const pinnacle = (m: Mesher, x: number, y: number, z: number, h: number) => { m.color(BRICK).box(0.62, h * 0.45, 0.62, x, y, z); m.color(PALE).box(0.8, 0.18, 0.8, x, y + h * 0.45, z).lathe([[0.42, 0], [0, h * 0.55]], 4, x, y + h * 0.45 + 0.18, z, true).ball(0.11, 0.14, 0.11, x, y + h + 0.2, z, 6, 5) }
  const brickGable = (w: number, h: number) => (m: Mesher) => { m.push(0, 8.2, 0); point(m, w, h * 0.35, h, 0, 0.7); arch(m, 0, h * 0.24, 0.37, w * 0.36, h * 0.42, PALE); arch(m, 0, h * 0.27, 0.4, w * 0.26, h * 0.34, '#2b2a28'); m.color(PALE); for (let k = -2; k <= 2; k++) m.box(0.34, 0.12, 0.06, k * w * 0.18, h * 0.12, 0.37); for (const s of [-1, 1]) pinnacle(m, s * (w / 2 + 0.35), -0.4, 0, 3); m.pop() }
  const alongMarket = (a: P2, b: P2, at: number[], w: number, h: number) => { const f = outside(a, b); for (const t of at) stand(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, Math.atan2(f.nx, f.nz), brickGable(w, h)) }
  alongMarket([466, -728], [414.8, -735.3], [0.12, 0.37, 0.62, 0.87], 6.4, 3); alongMarket([396.6, -738.1], [374.8, -741.4], [0.28, 0.75], 6.4, 3); alongMarket([414.2, -731.4], [396.6, -733.9], [0.5], 12, 5); alongMarket([365, -742.8], [341.5, -746.1], [0.25, 0.72], 6.4, 3); alongMarket([340.9, -741.8], [318.5, -745.1], [0.27, 0.73], 7, 3.4)
  alongMarket([318.5, -745.1], [339.4, -876.8], [0.08, 0.22, 0.36, 0.5, 0.64, 0.78, 0.92], 7, 3.2); alongMarket([497, -858], [477.8, -726.3], [0.1, 0.3, 0.5, 0.7], 7, 3.2)
  stand(369.8, -738.6, SOUTH, (m) => { // porch
    m.push(0, 0, 3.2); m.color('#7a5a45'); for (const s of [-1, 1]) { m.quad([s * 5.2, 4.4, 3.4], [s * 5.2, 4.4, -3.4], [0, 7.2, -3.4], [0, 7.2, 3.4]); m.quad([0, 7.17, 3.4], [0, 7.17, -3.4], [s * 5.2, 4.37, -3.4], [s * 5.2, 4.37, 3.4]) }
    m.color('#2c5f9e'); slab(m, -5.2, 4.4, 0, 7.3, 0.22, 0.12, 3.4); slab(m, 0, 7.3, 5.2, 4.4, 0.22, 0.12, 3.4); m.box(10.2, 0.16, 0.12, 0, 4.3, 3.4).box(0.1, 2.8, 0.1, 0, 4.4, 3.4); for (const s of [-1, 1]) { m.tube([[s * 2.4, 4.4, 3.4], [s * 1.1, 6.6, 3.4]], 0.05, 5).tube([[s * 2.4, 4.4, 3.4], [s * 3.4, 5.3, 3.4]], 0.05, 5); for (const q of [-3.2, 3.2]) m.cyl(0.12, 4.4, s * 4.9, 0, q, 10) } m.color('#1f56a8').box(6.4, 1.3, 0.14, 0, 2.95, 3.35); m.color('#f4f4ee').box(5.6, 0.12, 0.02, 0, 3.75, 3.43).box(4.4, 0.1, 0.02, 0, 3.4, 3.43); m.pop()
  })
  stand(474.2, -731.2, SOUTH, (m) => { // clock tower
    const w = 7.6, h = w / 2; m.color(BRICK).box(w + 1, 9.4, w + 1).box(w, 11.6, w, 0, 9.4, 0); m.color(PALE); for (const [y, e] of [[4.3, 1.4], [9.2, 1.7], [16.6, 0.5]]) m.box(w + e, 0.28, w + e, 0, y, 0); m.color(RUST).box(w + 1.3, 0.3, w + 1.3, 0, 8.6, 0)
    around(m, w, w, () => {
      arch(m, 0, 4.7, 0.56, 5.2, 3.2, PALE); arch(m, 0, 4.7, 0.6, 3.9, 2.5, '#27483a')
      for (const x of [-1.9, 0, 1.9]) { arch(m, x, 10.6, 0.05, 1.5, 4.7, PALE); arch(m, x, 10.6, 0.09, 1.1, 4.4, '#2b6a4c'); m.color('#1c4a35'); for (let k = 0; k < 14; k++) m.box(0.9, 0.05, 0.04, x, 10.8 + k * 0.25, 0.1) }
      m.color(PALE); for (const y of [15.7, 17.3, 17.8]) for (let k = -3; k <= 3; k++) m.box(0.42, 0.14, 0.06, k * 0.85, y, 0.03)
      m.quad([-h, 21, 0.02], [h, 21, 0.02], [h, 21, 0.02], [-h, 21, 0.02]); m.push(0, 18.4, -0.2); point(m, w - 0.9, 2.6, 6, 0, 0.5); m.pop()
      m.push(0, 20.8, 0.06).rot('x', Math.PI / 2); m.color(PALE).cyl(1.62, 0.12, 0, 0, 0, 28); m.color('#1e1e1e').cyl(1.42, 0.15, 0, 0, 0, 28); m.glow = 0.9; m.color('#f8f5ea').cyl(1.3, 0.18, 0, 0, 0, 28); m.glow = 0; m.pop()
      m.color('#1b1b1b').box(0.1, 1.05, 0.04, 0, 20.8, 0.26).box(0.7, 0.1, 0.04, 0.32, 20.75, 0.26); for (let k = 0; k < 12; k++) { const a = (k / 12) * 6.2832; m.box(0.1, 0.1, 0.03, Math.cos(a) * 1.12, 20.75 + Math.sin(a) * 1.12, 0.26) }
    })
    for (const x of [-1, 1]) for (const z of [-1, 1]) { m.color(PALE).box(0.85, 11.4, 0.85, x * h, 9.6, z * h); pinnacle(m, x * h, 21, z * h, 3.6) }
    m.color('#3f7a62').lathe([[4.6, 21], [2, 25.2], [2, 26.6], [1.5, 26.8], [0.8, 28.4], [0, 28.6]], 4, 0, 0, 0, true); m.color('#29503f').box(3.2, 0.12, 3.2, 0, 26.8, 0); for (let k = 0; k < 4; k++) { m.push(0, 26.8, 0, (k * Math.PI) / 2); for (let q = -4; q <= 4; q++) m.box(0.05, 0.9, 0.05, q * 0.38, 0, 1.55); m.box(3.1, 0.06, 0.06, 0, 0.85, 1.55); m.pop() } m.color('#3b3f40').cyl(0.06, 7, 0, 28.4, 0, 6)
  })

  // Tram rails, and the wire above them.
  const r = new Mesher(); for (const line of city.tram) for (let i = 0; i + 3 < line.length; i += 2) {
    const [ax, az, bx, bz] = line.slice(i, i + 4), l = Math.hypot(bx - ax, bz - az), a = Math.atan2(bx - ax, bz - az); if (l < 0.5) continue; r.push((ax + bx) / 2, 0, (az + bz) / 2, a); const onRoad = (x: number, z: number) => { const h = city.nearest(x, z); return !!h && h.d < h.edge.w / 2 + h.edge.walk + 1 }; for (let k = -l / 2 + 1; k < l / 2; k += 2) if (!onRoad((ax + bx) / 2 + Math.sin(a) * k, (az + bz) / 2 + Math.cos(a) * k)) r.color('#7c6f5e').box(2.7, 0.1, 2.02, 0, 0.02, k); r.color('#8f8b85'); for (const s of [-1, 1]) for (let k = -l / 2; k < l / 2; k += 6) { const n = Math.min(6, l / 2 - k), m = k + n / 2; r.box(0.07, onRoad((ax + bx) / 2 + Math.sin(a) * m, (az + bz) / 2 + Math.cos(a) * m) ? 0.018 : 0.17, n + 0.05, s * 0.72, 0, m) }; r.color('#26282a').box(0.025, 0.025, l, 0, 5.4)
    for (let k = -l / 2 + 6; k < l / 2; k += 32) if (!onRoad((ax + bx) / 2 + Math.sin(a) * k + Math.cos(a) * 2.6, (az + bz) / 2 + Math.cos(a) * k - Math.sin(a) * 2.6)) r.color('#6d7a80').box(0.14, 6.2, 0.14, 2.6, 0, k).box(3, 0.07, 0.07, 1.3, 5.7, k); r.pop()
  }
  const rail = new THREE.Mesh(r.build(), solid); rail.receiveShadow = rail.castShadow = true; g.add(rail)
  return g
}

/** Flyovers, carried on piers above the street. You ride underneath. */
export function flyovers(city: City, solid: THREE.Material) {
  const m = new Mesher()
  for (const d of city.over) {
    const p = d.pts, n = p.length / 2, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1])); const L = cum[n - 1]; if (L < 20) continue
    // Ends that meet another deck stay up; loose ends come down to the road.
    const meets = (x: number, z: number) => city.over.some((o) => o !== d && Array.from({ length: o.pts.length / 2 }, (_, i) => Math.hypot(o.pts[i * 2] - x, o.pts[i * 2 + 1] - z)).some((v) => v < 9)), up0 = meets(p[0], p[1]), up1 = meets(p[n * 2 - 2], p[n * 2 - 1]), river = city.nodes.length ? -1950 : 0
    const at = (s: number) => { let i = 1; while (i < n - 1 && cum[i] < s) i++; const t = (s - cum[i - 1]) / (cum[i] - cum[i - 1] || 1), dx = p[i * 2] - p[i * 2 - 2], dz = p[i * 2 + 1] - p[i * 2 - 1], l = Math.hypot(dx, dz) || 1, x = p[i * 2 - 2] + dx * t, z = p[i * 2 - 1] + dz * t; const ramp = (v: number) => Math.min(1, Math.max(0, v / Math.min(130, L * 0.45))); const k = Math.min(up0 ? 1 : ramp(s), up1 ? 1 : ramp(L - s)); return { x, z, dx: dx / l, dz: dz / l, y: 7.2 * k * k * (3 - 2 * k) + Math.max(0, Math.min(1, (river - x) / 260)) * 18 } }
    const step = 6, N = Math.max(2, Math.ceil(L / step)), w = d.w / 2; let a = at(0)
    for (let i = 1; i <= N; i++) {
      const b = at((i / N) * L), q = (o: ReturnType<typeof at>, s: number, y: number) => [o.x - o.dz * s, o.y + y, o.z + o.dx * s]
      if (a.y > 0.5 || b.y > 0.5) { m.color('#5f5e5a').quad(q(a, w, 0), q(b, w, 0), q(b, -w, 0), q(a, -w, 0)); m.color('#a9a598').quad(q(a, -w, -1.1), q(b, -w, -1.1), q(b, w, -1.1), q(a, w, -1.1)); for (const s of [-1, 1]) { const o = (h: ReturnType<typeof at>, k: number, y: number) => q(h, s * (w + k), y); const f = s > 0 ? [a, b] : [b, a]; m.color(i % 2 ? '#e6e8e4' : '#2a5cab').quad(o(f[1], 0.12, -0.2), o(f[0], 0.12, -0.2), o(f[0], 0.12, 0.95), o(f[1], 0.12, 0.95)).quad(o(f[0], -0.12, 0), o(f[1], -0.12, 0), o(f[1], -0.12, 0.95), o(f[0], -0.12, 0.95)); m.color('#b3afa2').quad(o(f[1], 0.12, -1.1), o(f[0], 0.12, -1.1), o(f[0], 0.12, -0.2), o(f[1], 0.12, -0.2)).quad(o(f[0], 0.12, 0.95), o(f[0], -0.12, 0.95), o(f[1], -0.12, 0.95), o(f[1], 0.12, 0.95)) } }
      if (i % 4 === 0 && b.y > 3.6) { const h = b.y - 1.1; m.push(b.x, 0, b.z, Math.atan2(b.dx, b.dz)); m.color('#b5b0a3').cyl(0.72, h - 0.9, 0, 0, 0, 14).box(d.w * 0.86, 0.9, 1.5, 0, h - 0.9, 0); m.color('#2a5cab').cyl(0.735, 1.1, 0, 0.5, 0, 14); m.pop(); const r = 0.75; city.addSolid(Float32Array.of(b.x - r, b.z - r, b.x + r, b.z - r, b.x + r, b.z + r, b.x - r, b.z + r)) }
      a = b
    }
  }
  const o = new THREE.Mesh(m.build(), solid); o.castShadow = o.receiveShadow = true; return o
}

/** The river, both big bridges, and the haze of rooftops beyond the map. */
export function horizon(city: City, solid: THREE.Material) {
  const g = new THREE.Group(), [x0, z0, x1, z1] = city.bounds
  const base = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8f8876', roughness: 1 })); base.position.set((x0 + x1) / 2, -2.5, (z0 + z1) / 2); g.add(base)
  const water = new THREE.MeshStandardMaterial({ color: '#5f6a5c', roughness: 0.16, metalness: 0.1, envMapIntensity: 1.5 }); water.onBeforeCompile = (s) => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp=(modelMatrix*vec4(position,1.)).xyz;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; uniform float uTime;').replace('#include <normal_fragment_maps>', 'float fd=1./(1.+length(vViewPosition)*.006); vec2 w=vec2(sin(vWp.x*.9+vWp.z*.35+uTime*1.3)+sin(vWp.x*.37-vWp.z*.8+uTime)+sin(vWp.x*2.3+vWp.z*1.7-uTime*2.1)*.6,sin(vWp.z*1.1-vWp.x*.3+uTime*1.1)+sin(vWp.z*.43+vWp.x*.6-uTime*.8)+sin(vWp.z*2.7-vWp.x*1.3+uTime*1.9)*.6)*.05*fd; normal=normalize(normal+(viewMatrix*vec4(w.x,0.,w.y,0.)).xyz);') }
  for (const r of city.river) { const s = new THREE.Shape(); for (let i = 0; i < r.length; i += 2) i ? s.lineTo(r[i], -r[i + 1]) : s.moveTo(r[i], -r[i + 1]); const o = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), water); o.position.y = -0.45; o.receiveShadow = true; g.add(o) }
  const n = 5200, far = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshStandardMaterial({ roughness: 1 }), n), o = new THREE.Object3D(), c = new THREE.Color(); let k = 0, q = 1; const R = () => { const s = Math.sin(q++ * 12.9898) * 43758.5; return s - Math.floor(s) }
  for (let i = 0; i < 30000 && k < n; i++) { const x = x0 - 1900 + R() * (x1 - x0 + 3700), z = z0 - 1900 + R() * (z1 - z0 + 3700); if (x > x0 - 10 && x < x1 + 20 && z > z0 - 10 && z < z1 + 20) continue; if (city.isWater(x, z) || city.isWater(x + 40, z) || city.isWater(x - 40, z)) continue; const h = R() < 0.05 ? 30 + R() * 50 : 6 + R() * 14; o.position.set(x, -2.6, z); o.rotation.y = R() * 0.5; o.scale.set(14 + R() * 24, h, 14 + R() * 24); o.updateMatrix(); far.setMatrixAt(k, o.matrix); far.setColorAt(k++, c.set(['#c9b79a', '#d8cfba', '#b58a6a', '#a9a598', '#cfc9bb'][Math.floor(R() * 5)])) } far.count = k; far.frustumCulled = false; g.add(far)
  const m = new Mesher(); // Vidyasagar Setu, then Howrah Bridge upriver.
  m.push(-2322, 0, -592, -0.714); m.color('#cfd0c8').box(820, 3, 34, 0, 34); for (const x of [-228, 228]) { for (const s of [-1, 1]) m.box(5, 122, 5, x, 0, s * 17); m.box(4, 5, 34, x, 100).box(4, 5, 34, x, 60); m.color('#d9b64a'); for (const s of [-1, 1]) for (let i = 1; i < 13; i++) for (const d of [-1, 1]) m.tube([[x, 118 - i * 1.6, s * 17], [x + d * i * 17, 37, s * 17]], 0.28, 4, false); m.color('#cfd0c8') } for (let x = -400; x <= 400; x += 80) if (Math.abs(x) > 230) m.box(6, 34, 24, x); m.pop()
  m.push(-226, 0, -3555, 0.5); m.color('#7f888c').box(700, 3, 30, 0, 12); for (const s of [-1, 1]) { for (let i = -20; i <= 20; i++) { const f = (v: number) => { const a = Math.abs(v * 17); return a < 230 ? 40 + 44 * ((a / 230) ** 1.7) : 84 - 58 * (a - 230) / 115 }, a = i * 17, b = (i + 1) * 17; if (i < 20) { m.tube([[a, f(i), s * 14], [b, f(i + 1), s * 14]], 1, 4, false); m.tube([[a, 15, s * 14], [b, f(i + 1), s * 14]], 0.6, 4, false) } m.tube([[a, 15, s * 14], [a, f(i), s * 14]], 0.7, 4, false) } for (const x of [-230, 230]) m.box(5, 86, 4, x, 0, s * 14) } m.pop()
  g.add(new THREE.Mesh(m.build(), solid)); return g
}
