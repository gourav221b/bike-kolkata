// Landmarks east of the old city, each a simplified design of our own rather than a survey.
import type { City } from '../core/city'
import type { Mesher } from './mesher'

type Put = (id: string, ry: number, f: (m: Mesher, block: (w: number, d: number, x?: number, z?: number) => void) => void) => void
export function east(city: City, put: Put) {
  const TAU = Math.PI * 2
  /** The turn that puts four feet, r metres out, furthest from any street. */
  const clear = (id: string, r: number) => { const p = city.places.find((o) => o.id === id)!; let best = 0, gap = -1e9; for (let k = 0; k < 45; k++) { const a = (k / 45) * (Math.PI / 2); let g = 1e9; for (let q = 0; q < 4; q++) { const h = city.nearest(p.x + Math.cos(a + (q * Math.PI) / 2) * r, p.z - Math.sin(a + (q * Math.PI) / 2) * r); if (h) g = Math.min(g, h.d - h.edge.w / 2) } if (g > gap) { gap = g; best = a } } return best }

  put('sciencecity', 0.4, (m, block) => {
    m.color('#d9d4c4').box(74, 0.5, 74); block(46, 46); m.color('#e9e4d6').lathe([[25, 0.5], [25, 8], [26.5, 8.4], [26.5, 9.6]], 48); m.color('#c9b78e').lathe([[26.5, 9.6], [22, 14], [15, 17.4], [7, 19], [0, 19.5]], 48) // the auditorium
    for (let k = 0; k < 24; k++) { const a = (k / 24) * TAU; m.push(Math.cos(a) * 25.2, 0.5, Math.sin(a) * 25.2, Math.PI / 2 - a); m.color('#f4f0e4').box(0.8, 8.2, 0.9); m.color('#4b6b7a').box(4.6, 5.4, 0.2, 3.3, 1.2, -0.25); m.pop() }
    m.push(-8, 0, 35); m.color('#b9c4c9').ball(9, 9, 9, 0, 11, 0, 32, 20); m.color('#5a6a72'); for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; m.tube([[Math.cos(a) * 9, 0.4, Math.sin(a) * 9], [Math.cos(a) * 7, 6.4, Math.sin(a) * 7]], 0.28, 8) } for (const y of [5, 11, 17]) { const r = Math.sqrt(81 - (y - 11) ** 2) + 0.05; m.tube(Array.from({ length: 33 }, (_, i) => [Math.cos((i / 32) * TAU) * r, y, Math.sin((i / 32) * TAU) * r]), 0.12, 5, false) } m.pop(); block(12, 12, -8, 35)
    m.push(30, 0, 24); m.color('#c4502e').box(13, 11, 13, 0, 0.5, 0, 0.02); m.color('#e9b13a').box(4, 3.4, 4, 0, 8.3, 0, 0.02); m.pop(); block(12, 12, 30, 24)
    m.push(-32, 0, -22); m.color('#e4e0d2').lathe([[3, 0.5], [2, 6], [1.6, 22], [2.2, 23]], 16); m.color('#2a6f97').lathe([[2.2, 23], [7.5, 25], [7.5, 26.4], [3, 28], [0, 28.6]], 32); m.color('#fff0c0'); m.glow = 2; for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; m.box(1, 0.5, 1, Math.cos(a) * 7.1, 25.4, Math.sin(a) * 7.1) } m.glow = 0; m.pop(); block(6, 6, -32, -22)
  })

  put('niccopark', 0.5, (m, block) => { // the big wheel, and a coaster behind it
    const R = 14, H = 16.5, hues = ['#d8412f', '#efb02e', '#2e78b8', '#3c9a5f']; m.color('#d9d4c4').box(44, 0.12, 26)
    for (const s of [-1, 1]) { m.color('#e8e6de'); for (const x of [-7, 7]) m.tube([[x, 0, s * 3.4], [0, H, s * 1.7]], 0.32, 8); const ring = (r: number) => m.tube(Array.from({ length: 49 }, (_, i) => [Math.cos((i / 48) * TAU) * r, H + Math.sin((i / 48) * TAU) * r, s * 1.3]), 0.13, 6, false); m.color('#d8412f'); ring(R); m.color('#e8e6de'); ring(R * 0.72); for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; m.tube([[0, H, s * 1.3], [Math.cos(a) * R, H + Math.sin(a) * R, s * 1.3]], 0.06, 4, false); m.color('#fff1c8'); m.glow = 4; m.ball(0.16, 0.16, 0.16, Math.cos(a) * R, H + Math.sin(a) * R, s * 1.5, 6, 4); m.glow = 0; m.color('#e8e6de') } }
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU, x = Math.cos(a) * R, y = H + Math.sin(a) * R; m.color(hues[k % 4]).box(1.7, 1, 1.8, x, y - 1.9, 0).box(1.9, 0.12, 2, x, y - 0.1, 0); m.color('#8a8f92').cyl(0.05, 1.7, x - 0.7, y - 0.95, 0, 5).cyl(0.05, 1.7, x + 0.7, y - 0.95, 0, 5) }
    m.color('#7c868c').cyl(0.6, 4, 0, H - 0.6, -2, 10); block(16, 8)
    const loop = Array.from({ length: 61 }, (_, i) => { const a = (i / 60) * TAU; return [Math.cos(a) * 27, 6 + Math.sin(a * 3) * 4 + Math.sin(a * 2 + 1) * 1.4, Math.sin(a) * 17 - 2] }); for (const o of [-0.5, 0.5]) { m.color('#2e78b8'); m.tube(loop.map(([x, y, z]) => [x * (1 + o / 27), y, z * (1 + o / 17)]), 0.14, 6, false) } m.color('#e8e6de'); for (let i = 0; i < 60; i += 4) { const [x, y, z] = loop[i]; m.cyl(0.14, y, x, 0, z, 6) }
    m.push(0, 0, 24); m.color('#d8412f'); for (const x of [-6, 6]) m.box(1.6, 8, 1.6, x); m.color('#efb02e').box(15, 2, 1.2, 0, 7, 0); m.color('#fff1c8'); m.glow = 3; for (let k = -6; k <= 6; k++) m.ball(0.2, 0.2, 0.2, k, 9.2, 0, 6, 4); m.glow = 0; m.pop()
  })

  // Two parabolas crossing 55 metres up, carrying a glazed ring 60 metres across at 25 metres.
  put('gate', clear('gate', 43), (m, block) => {
    const S = 43, H = 55
    for (let q = 0; q < 2; q++) {
      m.push(0, 0, 0, (q * Math.PI) / 2); const pts = Array.from({ length: 41 }, (_, i) => { const t = i / 20 - 1; return [t * S, H * (1 - t * t), 0] }), r = pts.map((_, i) => 1.15 + 0.85 * Math.abs(i / 20 - 1)); m.color('#eef0ee'); m.glow = 0.5; m.tube(pts, r, 14); m.glow = 0
      m.color('#ffe9b8'); m.glow = 5; for (let i = 1; i < 40; i++) m.box(0.5, 0.12, 0.12, pts[i][0], pts[i][1], r[i] + 0.02); m.glow = 0; m.color('#b8b2a4'); for (const s of [-1, 1]) m.box(6, 1.6, 6, s * S, 0, 0, 0.8); m.pop()
    }
    block(5.4, 5.4, S, 0); block(5.4, 5.4, -S, 0); block(5.4, 5.4, 0, S); block(5.4, 5.4, 0, -S)
    m.color('#d7dbdc').lathe([[27.6, 25], [32.2, 25], [32.6, 25.4], [32.6, 25.9]], 72); m.color('#6fa3bd'); m.glow = 0.9; m.lathe([[32.3, 25.9], [32.3, 29]], 72, 0, 0, 0, true); m.lathe([[27.9, 29], [27.9, 25.9]], 72, 0, 0, 0, true); m.glow = 0; m.color('#eef0ee').lathe([[32.7, 29], [32.7, 29.5], [30, 30.3], [27.5, 29.5], [27.5, 29], [32.7, 29]], 72)
    m.color('#c9d0d2'); for (let k = 0; k < 48; k++) { const a = (k / 48) * TAU; m.box(0.16, 3.1, 0.16, Math.cos(a) * 32.4, 25.9, Math.sin(a) * 32.4) }
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU, t = Math.sqrt(1 - 40 / H); m.tube([[Math.cos(a) * S * t, 40, Math.sin(a) * S * t], [Math.cos(a) * 30, 30, Math.sin(a) * 30]], 0.12, 5, false) }
  })

  put('ecopark', 0.2, (m, block) => { // the iron tower, a third of the way to the real one's first floor
    const leg = (y: number) => 9.5 * Math.exp(-y / 17) + 0.35, tops = [0, 4, 8, 12.5, 18, 24, 31, 39, 47]; m.color('#cfc7b2').box(26, 0.6, 26); m.color('#7a5f45')
    for (let k = 0; k + 1 < tops.length; k++) { const a = tops[k], b = tops[k + 1], p = leg(a), q = leg(b), w = Math.max(0.12, 0.42 - a * 0.007); for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) { m.tube([[x * p, a + 0.6, z * p], [x * q, b + 0.6, z * q]], w, 5, false); m.tube([[x * p, a + 0.6, z * p], [-z * q, b + 0.6, x * q]], w * 0.4, 4, false); m.tube([[-z * p, a + 0.6, x * p], [x * q, b + 0.6, z * q]], w * 0.4, 4, false) } }
    for (const y of [12.5, 24]) m.box(leg(y) * 2 + 2, 0.7, leg(y) * 2 + 2, 0, y + 0.4, 0); m.cyl(0.12, 6, 0, 47, 0, 6); m.color('#ffd27a'); m.glow = 4; for (let k = 1; k < tops.length; k++) for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) m.ball(0.22, 0.22, 0.22, x * leg(tops[k]), tops[k] + 0.6, z * leg(tops[k]), 6, 4); m.glow = 0
    for (const [x, z] of [[1, 1], [1, -1], [-1, -1], [-1, 1]]) block(1.6, 1.6, x * 9.2, z * 9.2)
  })
}
