// Vehicles are lofted shells, with doors, windows and lettering painted on by
// projection from each side. Every model faces +z.
import * as THREE from 'three'
import { Mesher } from './mesher'
import { BN, HAND } from './paint'
import { solidMaterial, U } from './materials'
import { FLAT, type Models, packedMaterial } from './models'
import { type KindId, KINDS } from '../core/bike'
import { NEAR_SHADOW } from './light'
import { send, view } from './view'

interface St { z: number; hw: number; y0: number; y1: number; n?: number; top?: number }
interface Dim { len: number; w: number; h: number }
const PX = 2048
const R = { L: [0, 16, 2048, 620], Rr: [0, 640, 2048, 620], T: [0, 1264, 1200, 780], F: [1204, 1264, 420, 420], B: [1626, 1264, 420, 420] } as const

class Skin {
  c: CanvasRenderingContext2D
  constructor(public d: Dim, base: string) {
    const k = document.createElement('canvas'); k.width = k.height = PX; this.c = k.getContext('2d')!; this.c.fillStyle = base; this.c.fillRect(0, 0, PX, PX); this.c.fillStyle = '#fff'; this.c.fillRect(0, 0, PX, 14)
  }
  /** Paint both sides at once. x is metres back from the nose, y metres up. */
  side(f: (c: CanvasRenderingContext2D, text: (s: string, x: number, y: number, size: number, col: string, font?: string, max?: number) => void, left: boolean) => void) {
    for (const [r, flip] of [[R.L, false], [R.Rr, true]] as const) {
      const c = this.c, sx = r[2] / this.d.len, sy = r[3] / this.d.h; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip()
      if (flip) c.setTransform(-sx, 0, 0, -sy, r[0] + r[2], r[1] + r[3]); else c.setTransform(sx, 0, 0, -sy, r[0], r[1] + r[3])
      f(c, (s, x, y, size, col, font = BN, max) => { c.save(); c.transform(flip ? -0.01 * (sy / sx) : 0.01 * (sy / sx), 0, 0, -0.01, x, y); c.font = `700 ${size * 100}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0, max && (max * 100 * sx) / sy); c.restore() }, !flip); c.restore()
    }
  }
  /** Front (or back) view. x is metres from the centre line. */
  end(which: 'F' | 'B', f: (c: CanvasRenderingContext2D, text: (s: string, x: number, y: number, size: number, col: string, font?: string) => void) => void) {
    const r = R[which], c = this.c, sx = r[2] / this.d.w, sy = r[3] / this.d.h; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.setTransform(sx, 0, 0, -sy, r[0] + r[2] / 2, r[1] + r[3])
    f(c, (s, x, y, size, col, font = BN) => { c.save(); c.transform(0.01 * (sy / sx), 0, 0, -0.01, x, y); c.font = `700 ${size * 100}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0); c.restore() }); c.restore()
  }
  top(f: (c: CanvasRenderingContext2D) => void) { const r = R.T, c = this.c; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip(); c.setTransform(r[2] / this.d.len, 0, 0, r[3] / this.d.w, r[0], r[1] + r[3] / 2); f(c); c.restore() }
  tex() { const t = new THREE.CanvasTexture(this.c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t }
}
const rr = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, col: string) => { c.fillStyle = col; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill() }

function loft(m: Mesher, d: Dim, st: St[], seg = 28) {
  const ring = (s: St) => Array.from({ length: seg }, (_, i) => {
    const a = ((i + 0.5) / seg) * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), n = 2 / (s.n ?? 4), py = Math.sign(q) * Math.abs(q) ** n, hh = (s.y1 - s.y0) / 2
    return [Math.sign(c) * Math.abs(c) ** n * s.hw * (1 + ((s.top ?? 1) - 1) * (py + 1) / 2), (s.y0 + s.y1) / 2 + py * hh, s.z]
  })
  const g = st.map(ring), nrm = g.map((r, k) => r.map((_, i) => {
    const a = r[(i + 1) % seg], b = r[(i + seg - 1) % seg], c = (g[k + 1] ?? r)[i], e = (g[k - 1] ?? r)[i]
    return new THREE.Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - e[0], c[1] - e[1], c[2] - e[2])).normalize()
  }))
  const uv = (p: number[], f: 'L' | 'Rr' | 'T' | 'F' | 'B') => {
    const r = R[f], fromNose = (d.len / 2 - p[2]) / d.len, up = 1 - p[1] / d.h, e = (v: number) => Math.max(0.004, Math.min(0.996, v))
    const [a, b] = f === 'L' ? [fromNose, up] : f === 'Rr' ? [1 - fromNose, up] : f === 'T' ? [fromNose, 0.5 + p[0] / d.w] : [f === 'F' ? 0.5 + p[0] / d.w : 0.5 - p[0] / d.w, up]
    return [(r[0] + e(a) * r[2]) / PX, (r[1] + e(b) * r[3]) / PX]
  }
  const face = (x: number, y: number, z: number) => Math.abs(z) > 0.5 && Math.abs(z) > Math.abs(x) ? (z > 0 ? 'F' : 'B') : y > 0.72 ? 'T' : x > 0 ? 'L' : 'Rr'
  m.color('#ffffff')
  for (let k = 0; k + 1 < g.length; k++) for (let i = 0; i < seg; i++) {
    const j = (i + 1) % seg, ps = [g[k][i], g[k][j], g[k + 1][j], g[k + 1][i]], ns = [nrm[k][i], nrm[k][j], nrm[k + 1][j], nrm[k + 1][i]]
    const s = ns.reduce((o, v) => o.add(v), new THREE.Vector3()), f = face(s.x / 4, s.y / 4, s.z / 4), o = m.count
    ps.forEach((p, q) => m.v(p[0], p[1], p[2], ns[q].x, ns[q].y, ns[q].z, ...(uv(p, f) as [number, number]))); m.idx.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }
  for (const [k, z, f] of [[0, -1, 'B'], [g.length - 1, 1, 'F']] as const) {
    const s = st[k], c = m.v(0, (s.y0 + s.y1) / 2, s.z, 0, 0, z, ...(uv([0, (s.y0 + s.y1) / 2, s.z], f) as [number, number])), o = m.count
    g[k].forEach((p) => m.v(p[0], p[1], p[2], 0, 0, z, ...(uv(p, f) as [number, number]))); for (let i = 0; i < seg; i++) z > 0 ? m.idx.push(c, o + i, o + (i + 1) % seg) : m.idx.push(c, o + (i + 1) % seg, o + i)
  }
}
function wheels(m: Mesher, r: number, x: number, zs: number[], hub = '#c9cdce', w = 0.17) {
  for (const z of zs) for (const s of [-1, 1]) { m.push(x * s, r, z); m.rot('z', -Math.PI / 2 * s); m.color('#17181a').lathe([[r * 0.6, w / 2], [r * 0.93, w / 2], [r, w * 0.3], [r, -w * 0.3], [r * 0.9, -w / 2]].reverse(), 18); m.color(hub).lathe([[r * 0.6, w * 0.3], [r * 0.52, w * 0.24], [r * 0.34, w * 0.3], [r * 0.3, w * 0.5], [0, w * 0.56]], 14); m.pop() }
}
const lampPair = (m: Mesher, x: number, y: number, z: number, r: number) => { for (const s of [-1, 1]) { m.push(x * s, y, z); m.rot('x', Math.PI / 2); m.color('#d5d8d8').lathe([[r * 1.25, -0.08], [r * 1.25, 0], [r, 0.03]], 14); m.color('#fff6dc'); m.glow = 6; m.lathe([[r, 0.02], [r * 0.6, 0.05], [0, 0.06]], 14); m.glow = 0; m.pop() } }
const tails = (m: Mesher, x: number, y: number, z: number, w = 0.12, h = 0.16) => { m.color('#b3140f'); m.glow = 3; for (const s of [-1, 1]) m.box(w, h, 0.05, x * s, y, z); m.glow = 0 }

function tram() {
  const d = { len: 8.6, w: 2.1, h: 3.1 }, s = new Skin(d, '#f1efe4'), m = new Mesher()
  s.side((c, text) => { c.fillStyle = '#23559f'; c.fillRect(0, 0, 9, 1.42); c.fillStyle = '#e9b51e'; c.fillRect(0, 1.4, 9, 0.06); c.fillRect(0, 0.62, 9, 0.04); for (let i = 0; i < 8; i++) { rr(c, 0.92 + i * 0.87, 1.56, 0.74, 0.8, 0.05, '#1a262c'); c.fillStyle = '#d8d3c1'; c.fillRect(0.92 + i * 0.87, 1.98, 0.74, 0.035) } for (const x of [0.12, 7.66]) rr(c, x, 0.4, 0.72, 2.0, 0.03, '#12181b'); text('কলিকাতা ট্রামওয়েজ', 4.3, 1.06, 0.34, '#f6e7b0', HAND, 5); text('ধর্মতলা – ময়দান', 4.3, 2.58, 0.2, '#23559f', BN, 4) })
  for (const e of ['F', 'B'] as const) s.end(e, (c, text) => { c.fillStyle = '#23559f'; c.fillRect(-2, 0, 4, 1.42); c.fillStyle = '#e9b51e'; c.fillRect(-2, 1.4, 4, 0.06); for (const x of [-0.9, -0.28, 0.34]) rr(c, x, 1.58, 0.56, 0.78, 0.05, '#1a262c'); rr(c, -0.55, 2.46, 1.1, 0.32, 0.03, '#111'); text('ধর্মতলা', 0, 2.61, 0.26, '#ffd96b'); text('৩৬', 0, 1.1, 0.34, '#f6e7b0', HAND) })
  for (const car of [4.5, -4.5]) { m.push(0, 0, car); loft(m, d, [{ z: -4.28, hw: 0.72, y0: 0.45, y1: 2.72, n: 6 }, { z: -3.9, hw: 1.0, y0: 0.38, y1: 2.9, n: 7 }, { z: 3.9, hw: 1.0, y0: 0.38, y1: 2.9, n: 7 }, { z: 4.28, hw: 0.72, y0: 0.45, y1: 2.72, n: 6 }], 32); m.color('#d8d3c1').box(1.1, 0.24, 7, 0, 2.88, 0); wheels(m, 0.32, 0.72, [2.4, 1.3, -1.3, -2.4], '#5a4a3a', 0.12); m.color('#3a3029').box(1.5, 0.2, 5.4, 0, 0.22, 0); m.pop() }
  m.push(0, 0, 8.79); lampPair(m, 0, 1.24, 0, 0.13); m.pop(); m.color('#2b2f31').tube([[0, 3.1, 4.4], [0, 4.2, 3.2], [0, 5.35, 2.4]], 0.035, 6).box(1.2, 0.05, 0.08, 0, 5.35, 2.4).box(0.12, 0.12, 0.8, 0, 0.5, 0)
  return { geo: m.build(), tex: s.tex(), len: 17.6 }
}
/** The blue and yellow private bus. The door is on the left, and the maker's badge is left off. */
function bluebus() {
  const d = { len: 10.4, w: 2.5, h: 3.2 }, s = new Skin(d, '#1f6fc4'), m = new Mesher(), BLUE = '#1f6fc4', DEEP = '#1a5da8', YEL = '#f2a91c', SILVER = '#c9ced1', GLASS = '#1c262c'
  const band = (c: CanvasRenderingContext2D, x: number, w: number) => { c.fillStyle = YEL; c.fillRect(x, 1.12, w, 0.5); c.fillStyle = SILVER; c.fillRect(x, 1.62, w, 0.12); c.fillStyle = '#8f979b'; for (const y of [1.65, 1.69]) c.fillRect(x, y, w, 0.012) }
  s.side((c, text, left) => {
    band(c, 0, 11); c.fillStyle = '#c23321'; c.fillRect(0.9, 1.12, 8.9, 0.09); c.fillStyle = '#1e7a3c'; for (let x = 0.9; x < 9.8; x += 0.26) { c.beginPath(); c.moveTo(x, 1.12); c.lineTo(x + 0.13, 1.21); c.lineTo(x + 0.26, 1.12); c.fill() }
    rr(c, 0.22, 1.86, 0.46, 0.86, 0.12, GLASS); for (let i = 0; i < 10; i++) { const x = 0.86 + i * 0.93; if (left && (i === 1 || i === 9)) continue; rr(c, x, 1.84, 0.8, 0.88, 0.06, SILVER); rr(c, x + 0.05, 1.89, 0.7, 0.36, 0.03, GLASS); rr(c, x + 0.05, 2.3, 0.7, 0.36, 0.03, i % 3 ? '#dfe4e2' : GLASS) }
    if (left) for (const x of [1.78, 9.22]) { rr(c, x, 0.42, 0.84, 2.3, 0.04, '#0e1417'); c.fillStyle = '#d8b13a'; c.fillRect(x + 0.4, 0.9, 0.04, 1.5) } else { rr(c, 1.7, 1.0, 0.9, 0.05, 0, DEEP); text('Emergency gate', 1.95, 1.4, 0.13, '#b3202c', HAND) }
    text('ধর্মতলা', 4.0, 1.4, 0.32, '#12336e', HAND, 1.5); text('পার্ক স্ট্রিট', 5.8, 1.4, 0.32, '#b3202c', HAND, 1.7); text('পার্ক সার্কাস', 7.7, 1.4, 0.32, '#12336e', HAND, 1.7); text('হাত দেখালে থামবে', 5.6, 0.82, 0.24, '#f7d774', HAND, 3); c.fillStyle = DEEP; c.fillRect(0, 0.3, 11, 0.1)
  })
  s.end('F', (c, text) => {
    band(c, -2, 4); for (const x of [-1.12, 0.03]) { rr(c, x, 1.82, 1.09, 0.84, 0.06, SILVER); rr(c, x + 0.05, 1.87, 0.99, 0.74, 0.04, GLASS) } c.strokeStyle = '#0c0e0f'; c.lineWidth = 0.025; for (const x of [-0.75, 0.4]) { c.beginPath(); c.moveTo(x, 1.86); c.lineTo(x + 0.42, 2.25); c.stroke() }
    c.fillStyle = '#123f74'; for (const [x, w] of [[-1.08, 0.5], [-0.48, 0.96], [0.58, 0.5]]) for (let k = 0; k < 6; k++) c.fillRect(x, 0.62 + k * 0.075, w, 0.038); text('কলকাতা', 0, 1.38, 0.24, '#12336e', HAND); c.fillStyle = '#e8641c'; c.fillRect(-1.12, 1.3, 0.2, 0.1); c.fillRect(0.92, 1.3, 0.2, 0.1); c.fillStyle = DEEP; c.fillRect(-2, 0.28, 4, 0.3); text('আস্তে চলুন', -0.62, 0.44, 0.17, '#f7d774', HAND); text('৪০ কিমি', 0.66, 0.44, 0.17, '#f7d774', HAND)
  })
  s.end('B', (c, text) => { band(c, -2, 4); rr(c, -0.95, 1.86, 1.9, 0.76, 0.08, GLASS); text('হর্ন দিন', 0, 0.86, 0.34, '#f7d774', HAND); text('আবার দেখা হবে', 0, 1.39, 0.26, '#12336e', HAND) })
  loft(m, d, [{ z: -5.2, hw: 1.06, y0: 0.55, y1: 2.86, n: 6 }, { z: -4.95, hw: 1.22, y0: 0.42, y1: 3.02, n: 6, top: 0.94 }, { z: 4.7, hw: 1.22, y0: 0.42, y1: 3.02, n: 6, top: 0.94 }, { z: 5.04, hw: 1.2, y0: 0.42, y1: 2.94, n: 6, top: 0.92 }, { z: 5.2, hw: 1.13, y0: 0.5, y1: 2.72, n: 6, top: 0.9 }], 36)
  // Roof board, bumper, mirrors, rails
  m.color(BLUE).box(1.36, 0.5, 0.42, 0, 2.86, 4.84); m.color('#f3efe0'); m.glow = 1.2; m.box(1.18, 0.36, 0.02, 0, 2.93, 5.06); m.glow = 0; m.color('#b3202c').box(0.4, 0.32, 0.012, 0, 2.95, 5.075); m.color('#12336e'); for (const x of [-0.4, 0.4]) m.box(0.26, 0.05, 0.012, x, 3.14, 5.075).box(0.3, 0.05, 0.012, x, 3.02, 5.075)
  m.color('#fff6d8'); for (const [x, w] of [[-0.09, 0.05], [0.09, 0.05]]) m.box(w, 0.22, 0.012, x, 3, 5.084)
  m.color(DEEP).box(2.46, 0.22, 0.16, 0, 0.34, 5.24); m.color('#ffd21f').box(0.52, 0.13, 0.02, 0, 0.2, 5.3); m.color('#22282b'); for (const x of [-1, 1]) m.box(0.05, 0.05, 0.3, 1.24 * x, 2.3, 5).box(0.09, 0.36, 0.2, 1.36 * x, 2.05, 5.12)
  m.color(SILVER); for (const x of [-0.7, 0.7]) m.box(0.04, 0.05, 6.4, x, 3.08, -0.6); m.color('#17181a').box(2, 0.26, 9, 0, 0.26, 0); lampPair(m, 0.92, 0.86, 5.19, 0.12); tails(m, 1.0, 0.8, -5.2, 0.12, 0.2); wheels(m, 0.48, 1.1, [3.25, -2.75], '#8a9094', 0.26)
  return { geo: m.build(), tex: s.tex(), len: 10.4 }
}
function rickshaw() {
  const m = new Mesher(); for (const s of [-1, 1]) { m.push(0.52 * s, 0.5, 0); m.rot('z', Math.PI / 2); const ring = Array.from({ length: 25 }, (_, i) => [Math.cos((i / 24) * 6.2832) * 0.48, 0, Math.sin((i / 24) * 6.2832) * 0.48]); m.color('#2a211a').tube(ring, 0.028, 6, false); m.color('#a5341f'); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; m.tube([[0, 0, 0], [Math.cos(a) * 0.47, 0, Math.sin(a) * 0.47]], 0.012, 4, false) } m.cyl(0.07, 0.14, 0, -0.07, 0, 8); m.pop() }
  m.color('#7a4a24').box(0.92, 0.07, 0.8, 0, 0.62, -0.02).box(0.92, 0.3, 0.06, 0, 0.62, 0.36); m.color('#a01f22').box(0.86, 0.13, 0.48, 0, 0.78, -0.12); m.push(0, 0.85, -0.36); m.rot('x', -0.16); m.box(0.86, 0.5, 0.09); m.pop(); m.color('#7a4a24'); for (const s of [-1, 1]) { m.tube([[0.4 * s, 0.62, -0.4], [0.4 * s, 0.6, 0.5], [0.33 * s, 0.3, 1.5], [0.3 * s, 0.1, 2.0]], 0.026, 6); m.tube([[0.44 * s, 0.7, 0.2], [0.46 * s, 1.02, 0.12], [0.45 * s, 1.0, -0.38]], 0.02, 5) } m.tube([[-0.3, 0.13, 1.94], [0.3, 0.13, 1.94]], 0.022, 6)
  m.color('#1c1d20'); const hood = [[-0.42, 1.05], [-0.52, 1.35], [-0.42, 1.66], [-0.12, 1.84], [0.2, 1.8]]; for (let i = 0; i + 1 < hood.length; i++) { const [z0, y0] = hood[i], [z1, y1] = hood[i + 1]; m.quad([-0.46, y0, z0], [-0.46, y1, z1], [0.46, y1, z1], [0.46, y0, z0]); m.quad([0.46, y0, z0], [0.46, y1, z1], [-0.46, y1, z1], [-0.46, y0, z0]) } m.color('#c9a13a').tube(hood.map(([z, y]) => [0.46, y, z]), 0.012, 4).tube(hood.map(([z, y]) => [-0.46, y, z]), 0.012, 4)
  return { geo: m.build(), tex: null, len: 2.6 }
}
function scooter() {
  const m = new Mesher(); for (const z of [-0.62, 0.62]) { m.push(0, 0.27, z); m.rot('z', Math.PI / 2); m.color('#17181a').lathe([[0.16, -0.05], [0.26, -0.045], [0.27, 0], [0.26, 0.045], [0.16, 0.05]], 16); m.color('#9a9fa1').lathe([[0.16, -0.03], [0, -0.05]], 12).lathe([[0.16, 0.03], [0, 0.05]], 12); m.pop() }
  m.color('#ffffff').ball(0.17, 0.22, 0.5, 0, 0.56, -0.42, 12, 8).box(0.3, 0.05, 0.5, 0, 0.3, 0.12); m.push(0, 0.3, 0.42); m.rot('x', -0.3); m.box(0.36, 0.62, 0.07); m.pop(); m.ball(0.11, 0.1, 0.24, 0, 0.5, 0.62, 10, 6); m.color('#1b1c1e').ball(0.15, 0.08, 0.42, 0, 0.78, -0.38, 12, 6); m.color('#c4c8c8').tube([[-0.34, 1.0, 0.14], [-0.1, 0.98, 0.28], [0.1, 0.98, 0.28], [0.34, 1.0, 0.14]], 0.018, 6); m.color('#ffffff').ball(0.12, 0.11, 0.1, 0, 0.96, 0.32, 10, 6); m.color('#fff6dc'); m.glow = 4; m.ball(0.06, 0.06, 0.03, 0, 0.96, 0.42, 8, 5); m.glow = 0; tails(m, 0.05, 0.6, -0.92, 0.07, 0.06)
  return { geo: m.build(), tex: null, len: 1.8 }
}

export type VType = 'taxi' | 'car' | 'nano' | 'lorry' | 'bus' | 'bluebus' | 'auto' | 'tram' | 'rickshaw' | 'cyclerick' | 'scooter' | 'motorbike' | 'cart'
export const VLEN: Record<VType, number> = { taxi: 4.3, car: 3.9, nano: 3.1, lorry: 8.4, cyclerick: 2.65, cart: 1.55, bus: 11.2, bluebus: 10.6, auto: 2.8, tram: 17.6, rickshaw: 2.6, scooter: 1.8, motorbike: 2.1 }
export interface Look { lods: THREE.BufferGeometry[]; mat: THREE.Material; depth?: THREE.Material; lamps?: THREE.BufferGeometry }
/** The bicycle you ride, seen from outside. */
export function roadster(models: Models): Look { const { m, depth } = packedMaterial(models.tex.bicycle, { roughness: 0.4, metalness: 0.2, vertexColors: true, envMapIntensity: 1.2, side: THREE.DoubleSide }); return { lods: models.m.bicycle.lods, mat: m, depth } }
/** Head and tail lamps of each scooter: [across, up, ahead, wide, tall]. */
const LAMPS: Record<Exclude<KindId, 'cycle'>, { front: number[]; back: number[] }> = {
  jupiter: { front: [0, 0.98, 0.62, 0.07, 0.05], back: [0, 0.62, -0.9, 0.09, 0.04] }, vino: { front: [0, 0.86, 0.545, 0.062, 0.062], back: [0, 0.565, -0.835, 0.045, 0.05] },
  vespa: { front: [0, 1.075, 0.475, 0.07, 0.07], back: [0, 0.7, -0.84, 0.085, 0.045] }, ola: { front: [0, 1.105, 0.435, 0.1, 0.035], back: [0, 0.6, -0.86, 0.08, 0.02] },
}
/** The scooter you ride. */
export function scooterLook(models: Models, id: Exclude<KindId, 'cycle'>, lite: boolean): Look {
  const flat = FLAT.includes(id), polish = models.tex[id + '-m'], { m, depth } = packedMaterial(models.tex[id], flat ? { roughness: 0.5, metalness: 0.08, envMapIntensity: 1, side: THREE.DoubleSide } : { normalMap: models.tex[id + '-n'], roughnessMap: polish, metalnessMap: polish, aoMap: polish, roughness: 1, metalness: 1, envMapIntensity: 1.15, side: THREE.DoubleSide }), L = LAMPS[id], q = new Mesher(), lods = models.m[id].lods
  q.glow = 6; q.color('#fff2cf').ball(L.front[3], L.front[4], 0.025, L.front[0], L.front[1], L.front[2], 10, 6); q.color('#c01a10').ball(L.back[3], L.back[4], 0.025, L.back[0], L.back[1], L.back[2], 10, 6); return { lods: lite ? lods.slice(1) : lods, mat: m, depth, lamps: q.build() }
}
export function vehicleModels(models: Models) {
  const make = { tram, bluebus, rickshaw, scooter }
  const out = Object.fromEntries(Object.entries(make).map(([k, f]) => { const o = f(); return [k, { lods: [o.geo], mat: solidMaterial(o.tex, { roughness: 0.34, metalness: 0.08, envMapIntensity: 1.1, side: k === 'rickshaw' ? THREE.DoubleSide : THREE.FrontSide }) }] })) as unknown as Record<VType, Look>
  // Head and tail lamps for the downloaded models: [x, y, z front, z back, size].
  for (const [k, file, l, two] of [
    ['auto', 'auto', [[0.3, 0.72, 1.3, -1.32, 0.07], [-0.3, 0.72, 1.3, -1.32, 0.07]]], ['bus', 'bus', [[0.9, 0.75, 5.5, -5.56, 0.12], [-0.9, 0.75, 5.5, -5.56, 0.12]], true], ['motorbike', 'motorbike', [[0, 0.82, 0.78, -0.95, 0.07]]],
    ['taxi', 'ambassador', [[0.62, 0.72, 2.02, -2.1, 0.08], [-0.62, 0.72, 2.02, -2.1, 0.08]]], ['car', 'swift', [[0.62, 0.72, 1.78, -1.86, 0.08], [-0.62, 0.72, 1.78, -1.86, 0.08]]], ['nano', 'nano', [[0.55, 0.72, 1.36, -1.5, 0.08], [-0.55, 0.72, 1.36, -1.5, 0.08]]],
    ['lorry', 'lorry', [[0.95, 0.95, 4.16, -3.9, 0.11], [-0.95, 0.95, 4.16, -3.9, 0.11]], true], ['cyclerick', 'cyclerick', [], true], ['cart', 'cart', [], true],
  ] as [VType, string, number[][], boolean?][]) {
    const m = models.m[file], painted = !['auto', 'bus'].includes(k), shiny = k === 'taxi' || k === 'car' || k === 'nano', { m: mat, depth } = packedMaterial(m.map ?? null, { roughness: shiny ? 0.16 : 0.5, metalness: k === 'motorbike' ? 0.35 : shiny ? 0 : 0.05, vertexColors: painted, envMapIntensity: 1.1, side: two ? THREE.DoubleSide : THREE.FrontSide }, shiny), q = new Mesher(); q.glow = 6
    for (const [x, y, f, b, r] of l) { q.color('#fff2cf').ball(r, r, 0.03, x, y, f, 8, 5); q.color('#c01a10').ball(r, r * 0.8, 0.03, x, y, b, 8, 5) } out[k] = { lods: m.lods, mat, depth, lamps: l.length ? q.build() : undefined }
  }
  return out
}
const LIT: Partial<Record<VType, number>> = { taxi: 1, car: 1, nano: 0.9, lorry: 1.3, bus: 1.3, bluebus: 1.3, auto: 0.8, scooter: 0.6, motorbike: 0.7, tram: 1.2 }
/** The light each vehicle throws on the road ahead after dark. */
export class Beams {
  mesh: THREE.InstancedMesh; private o = new THREE.Object3D(); private n = 0; private mat: THREE.MeshBasicMaterial
  constructor(max = 90) {
    const k = document.createElement('canvas'); k.width = 64; k.height = 128; const c = k.getContext('2d')!, im = c.createImageData(64, 128)
    for (let y = 0; y < 128; y++) for (let x = 0; x < 64; x++) { const v = 1 - y / 127, half = 0.16 + v * 0.78, u = Math.abs((x - 31.5) / 32) / half, a = Math.max(0, 1 - u * u) * Math.min(1, v * 9) * (1 - v) ** 1.5 * 1.5 * Math.max(0, 1 - u * u) ** 1.2, i = (y * 64 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = Math.min(255, a * 255); im.data[i + 3] = 255 }
    c.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(k), g = new THREE.PlaneGeometry(5.4, 13).rotateX(-Math.PI / 2).rotateY(Math.PI).translate(0, 0, 6.5)
    this.mat = new THREE.MeshBasicMaterial({ map: t, color: '#ffdca0', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }); this.mesh = new THREE.InstancedMesh(g, this.mat, max); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3
  }
  begin() { this.n = 0 }
  add(t: VType | KindId, x: number, y: number, z: number, ry: number) { const own = t in KINDS, s = t === 'cycle' ? 0.6 : own ? 1 : LIT[t as VType]; if (!s || this.n >= this.mesh.instanceMatrix.count) return; const f = own ? 0.7 : VLEN[t as VType] / 2 - 0.1; this.o.position.set(x + Math.sin(ry) * f, y + 0.035, z + Math.cos(ry) * f); this.o.rotation.y = ry; this.o.scale.set(s, 1, s); this.o.updateMatrix(); this.mesh.setMatrixAt(this.n++, this.o.matrix) }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0 && U.night.value > 0.05; this.mat.opacity = U.night.value * 0.3; this.mesh.instanceMatrix.needsUpdate = true }
}
/** Half the width, half the length and the height of each vehicle, for telling when the camera is inside it. */
export const BULK: Partial<Record<VType, [number, number, number]>> = { taxi: [0.95, 2.16, 1.75], car: [0.95, 1.95, 1.7], nano: [0.9, 1.55, 1.6], lorry: [1.3, 4.2, 3.4], bus: [1.25, 5.6, 2.8], bluebus: [1.25, 5.3, 3.4], auto: [0.7, 1.4, 1.8], tram: [1.05, 8.8, 3.1], rickshaw: [0.6, 1.3, 1.9], cyclerick: [0.6, 1.4, 2], cart: [1, 0.8, 2.4], scooter: [0.4, 0.95, 1.2], motorbike: [0.4, 1.1, 1.2] }
/** How far off each lighter copy takes over, in metres. */
const NEARER = [11, 30]
/** A pool of one vehicle that can be refilled every frame, with lighter copies for distance. Shadows come from a light copy of their own, so a car out of sight can still throw one. */
export class Fleet {
  group = new THREE.Group(); private sets: { mesh: THREE.InstancedMesh; n: number }[]; private cast: { mesh: THREE.InstancedMesh; n: number }; private lamps?: THREE.InstancedMesh; private k = 0; private o = new THREE.Object3D(); private c = new THREE.Color(); private eye = { x: 0, z: 0 }; private r: number
  constructor(look: Look, max: number, lampMat: THREE.Material, private bulk?: [number, number, number]) {
    this.r = bulk ? Math.hypot(...bulk) : 1.6
    this.sets = look.lods.map((g) => { const mesh = new THREE.InstancedMesh(g, look.mat, max); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, this.c.set('#fff')); mesh.count = 0; mesh.visible = false; this.group.add(mesh); return { mesh, n: 0 } })
    const c = new THREE.InstancedMesh(look.lods[look.lods.length - 1], look.mat, Math.min(max, 30)); if (look.depth) c.customDepthMaterial = look.depth; c.castShadow = true; c.frustumCulled = false; c.count = 0; c.layers.set(NEAR_SHADOW); this.group.add(c); this.cast = { mesh: c, n: 0 }
    if (look.lamps) { this.lamps = new THREE.InstancedMesh(look.lamps, lampMat, max); this.lamps.frustumCulled = false; this.lamps.count = 0; this.group.add(this.lamps) }
  }
  begin(x: number, z: number) { this.eye.x = x; this.eye.z = z; this.k = this.cast.n = 0; for (const s of this.sets) s.n = 0 }
  add(x: number, y: number, z: number, ry: number, tint = '#ffffff', roll = 0, pitch = 0) {
    const seen = view.sees(x, y + 1, z, this.r), shade = view.shades(x, y + 1, z, this.r); if (!seen && !shade) return
    this.o.position.set(x, y, z); this.o.rotation.set(pitch, ry, roll, 'YXZ'); this.o.updateMatrix(); if (shade && this.cast.n < this.cast.mesh.instanceMatrix.count) this.cast.mesh.setMatrixAt(this.cast.n++, this.o.matrix); if (!seen) return
    // Something driving up behind would fill the picture with the inside of its bonnet.
    if (this.bulk) { const [w, l, h] = this.bulk, dx = view.eye.x - x, dz = view.eye.z - z, a = dx * Math.sin(ry) + dz * Math.cos(ry), b = dx * Math.cos(ry) - dz * Math.sin(ry); if (Math.abs(a) < l + 0.45 && Math.abs(b) < w + 0.3 && view.eye.y < y + h + 0.35 && view.eye.y > y - 0.5) return }
    const d = Math.hypot(x - this.eye.x, z - this.eye.z), last = this.sets.length - 1, s = this.sets[d > NEARER[1] ? last : d > NEARER[0] ? Math.min(1, Math.max(0, last - 1)) : 0]; if (s.n >= s.mesh.instanceMatrix.count) return
    s.mesh.setMatrixAt(s.n, this.o.matrix); s.mesh.setColorAt(s.n++, this.c.set(tint)); if (this.lamps && this.k < this.lamps.instanceMatrix.count) this.lamps.setMatrixAt(this.k++, this.o.matrix)
  }
  end() { for (const s of this.sets) { s.mesh.count = s.n; s.mesh.visible = s.n > 0; if (s.n) { send(s.mesh.instanceMatrix, s.n); send(s.mesh.instanceColor!, s.n) } } { const c = this.cast; c.mesh.count = c.n; c.mesh.visible = c.n > 0; if (c.n) send(c.mesh.instanceMatrix, c.n) } if (this.lamps) { this.lamps.count = this.k; this.lamps.visible = this.k > 0 && U.night.value > 0.05; if (this.k) send(this.lamps.instanceMatrix, this.k) } }
}
export const PAINTS = ['#ffffff', '#c9ccce', '#8b1a1a', '#26364f', '#d9d2c0', '#3c4042', '#6d7f8c', '#f4f4f0']
/** A vehicle's colour, picked by its number. */
export const paintOf = (t: VType, s: number) => t === 'motorbike' ? BIKES[Math.floor(s * 5)] : t === 'car' || t === 'nano' || t === 'scooter' ? PAINTS[Math.floor(s * PAINTS.length)] : '#ffffff'
export const BIKES = ['#ffffff', '#ff8a7a', '#9fc0ff', '#ffffff', '#c9c9c9']
