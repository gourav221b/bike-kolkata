// Vehicles are lofted shells, with doors, windows and lettering painted on by
// projection from each side. Every model faces +z.
import * as THREE from 'three'
import { Mesher } from './mesher'
import { BN, HAND } from './paint'
import { solidMaterial } from './materials'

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
  side(f: (c: CanvasRenderingContext2D, text: (s: string, x: number, y: number, size: number, col: string, font?: string, max?: number) => void) => void) {
    for (const [r, flip] of [[R.L, false], [R.Rr, true]] as const) {
      const c = this.c, sx = r[2] / this.d.len, sy = r[3] / this.d.h; c.save(); c.beginPath(); c.rect(r[0], r[1], r[2], r[3]); c.clip()
      if (flip) c.setTransform(-sx, 0, 0, -sy, r[0] + r[2], r[1] + r[3]); else c.setTransform(sx, 0, 0, -sy, r[0], r[1] + r[3])
      f(c, (s, x, y, size, col, font = BN, max) => { c.save(); c.transform(flip ? -0.01 * (sy / sx) : 0.01 * (sy / sx), 0, 0, -0.01, x, y); c.font = `700 ${size * 100}px ${font}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = col; c.fillText(s, 0, 0, max && (max * 100 * sx) / sy); c.restore() }); c.restore()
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
const poly = (c: CanvasRenderingContext2D, p: number[][], col: string) => { c.fillStyle = col; c.beginPath(); p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y)); c.closePath(); c.fill() }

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

function sedan(taxi: boolean) {
  const d = { len: 4.32, w: 1.68, h: 1.6 }, body = taxi ? '#f5b400' : '#f2f2ee', s = new Skin(d, body), m = new Mesher(), glass = '#141c20'
  s.side((c, text) => {
    // Glasshouse, with the pillars left in body colour.
    poly(c, [[1.52, 0.98], [1.86, 1.46], [2.27, 1.49], [2.27, 0.98]], glass); poly(c, [[2.34, 0.98], [2.34, 1.49], [2.8, 1.46], [3.02, 1.3], [3.1, 0.98]], glass); c.fillStyle = body; c.fillRect(1.78, 0.98, 0.03, 0.42)
    c.strokeStyle = '#0006'; c.lineWidth = 0.014; for (const x of [1.42, 2.3, 3.0]) { c.beginPath(); c.moveTo(x, 0.34); c.lineTo(x, 0.98); c.stroke() } c.beginPath(); c.moveTo(1.42, 0.36); c.lineTo(3.0, 0.36); c.stroke()
    c.fillStyle = '#cfd3d2'; c.fillRect(0.3, 0.8, 3.7, 0.018); c.fillRect(2.08, 0.86, 0.16, 0.026); c.fillRect(2.8, 0.86, 0.16, 0.026)
    if (taxi) { c.fillStyle = '#1b4f9c'; c.fillRect(0, 0.56, 4.4, 0.1); text('TAXI', 1.86, 0.745, 0.13, '#1a1a1a'); text('ট্যাক্সি', 2.65, 0.745, 0.13, '#1a1a1a') }
    for (const x of [0.86, 3.4]) { c.fillStyle = '#0c0c0d'; c.beginPath(); c.arc(x, 0.32, 0.375, 0, 7); c.fill() } c.fillStyle = '#26221d66'; c.fillRect(0, 0.2, 4.4, 0.14)
  })
  s.end('F', (c, text) => { rr(c, -0.6, 1.02, 1.2, 0.46, 0.09, glass); rr(c, -0.42, 0.42, 0.84, 0.28, 0.08, '#c9cdcc'); c.fillStyle = '#1a1c1d'; for (let i = 0; i < 9; i++) c.fillRect(-0.36 + i * 0.082, 0.45, 0.05, 0.22); text(taxi ? 'WB 04' : 'WB 02', 0, 0.33, 0.09, '#111') })
  s.end('B', (c, text) => { rr(c, -0.55, 1.0, 1.1, 0.4, 0.12, glass); rr(c, -0.26, 0.5, 0.52, 0.13, 0.01, taxi ? '#fff7d0' : '#fff'); text('WB 04 F', 0, 0.565, 0.1, '#111'); if (taxi) text('TAXI', 0, 0.76, 0.1, '#1a1a1a') })
  s.top((c) => { c.fillStyle = '#0003'; c.fillRect(0.5, -0.012, 0.85, 0.024) })
  loft(m, d, [{ z: -2.14, hw: 0.6, y0: 0.42, y1: 0.7 }, { z: -2.08, hw: 0.7, y0: 0.32, y1: 0.8 }, { z: -1.85, hw: 0.77, y0: 0.27, y1: 0.93 }, { z: -1.2, hw: 0.82, y0: 0.25, y1: 1.0 }, { z: 0.7, hw: 0.83, y0: 0.25, y1: 1.0 }, { z: 1.3, hw: 0.82, y0: 0.26, y1: 0.97, n: 3.4 }, { z: 1.8, hw: 0.79, y0: 0.3, y1: 0.9, n: 3 }, { z: 2.06, hw: 0.72, y0: 0.36, y1: 0.78, n: 3 }, { z: 2.13, hw: 0.6, y0: 0.42, y1: 0.7, n: 3 }])
  loft(m, d, [{ z: -1.2, hw: 0.6, y0: 0.8, y1: 1.02, top: 0.9 }, { z: -0.95, hw: 0.73, y0: 0.8, y1: 1.34, top: 0.84 }, { z: -0.6, hw: 0.77, y0: 0.8, y1: 1.52, top: 0.8 }, { z: -0.1, hw: 0.78, y0: 0.8, y1: 1.59, top: 0.79 }, { z: 0.25, hw: 0.77, y0: 0.8, y1: 1.54, top: 0.8 }, { z: 0.48, hw: 0.74, y0: 0.8, y1: 1.32, top: 0.84 }, { z: 0.78, hw: 0.64, y0: 0.8, y1: 1.0, top: 0.92 }])
  // Bulbous hood and wings, the shape everybody here grew up with.
  m.push(0, 0.86, 1.3); m.color('#ffffff'); m.pop(); lampPair(m, 0.56, 0.68, 2.07, 0.095)
  m.color('#d3d6d5'); m.tube([[-0.8, 0.36, 1.95], [-0.68, 0.36, 2.2], [0.68, 0.36, 2.2], [0.8, 0.36, 1.95]], 0.05, 8); m.tube([[-0.8, 0.4, -1.95], [-0.68, 0.4, -2.2], [0.68, 0.4, -2.2], [0.8, 0.4, -1.95]], 0.05, 8); for (const x of [-0.35, 0.35]) m.box(0.06, 0.16, 0.06, x, 0.3, 2.23)
  tails(m, 0.66, 0.6, -2.09); wheels(m, 0.32, 0.72, [1.3, -1.24]); m.color('#22262a').box(0.03, 0.09, 0.14, 0.9, 1.0, 0.62).box(0.03, 0.09, 0.14, -0.9, 1.0, 0.62)
  if (taxi) { m.color('#fff8dc'); m.glow = 2.5; m.box(0.42, 0.13, 0.14, 0, 1.58, 0.05); m.glow = 0 }
  return { geo: m.build(), tex: s.tex(), len: 4.4 }
}
function bus() {
  const d = { len: 9.2, w: 2.5, h: 3.05 }, s = new Skin(d, '#1c57a8'), m = new Mesher(), glass = '#18242a'
  s.side((c, text) => {
    c.fillStyle = '#f2c019'; c.fillRect(0, 1.18, 9.3, 0.34); c.fillStyle = '#e8ece9'; c.fillRect(0, 2.5, 9.3, 0.7); c.fillStyle = '#b8231f'; c.fillRect(0, 1.52, 9.3, 0.05); c.fillRect(0, 1.13, 9.3, 0.05)
    for (let i = 0; i < 7; i++) { rr(c, 0.55 + i * 1.18, 1.66, 1.02, 0.76, 0.05, glass); c.fillStyle = '#c8cdcc'; for (const q of [0.22, 0.44]) c.fillRect(0.55 + i * 1.18, 1.66 + q, 1.02, 0.03) } rr(c, 1.72, 0.42, 0.88, 2.0, 0.03, '#0f1619'); rr(c, 7.1, 0.42, 0.88, 2.0, 0.03, '#0f1619')
    text('গড়িয়া – হাওড়া', 4.85, 1.35, 0.27, '#8c1212', HAND, 3.6); text('পার্ক স্ট্রিট • ধর্মতলা • বিবাদী বাগ', 4.85, 2.72, 0.2, '#17336b', BN, 4); text('আবার দেখা হবে', 4.85, 0.82, 0.26, '#fbe08a', HAND, 3)
    for (const x of [1.15, 6.6]) { c.fillStyle = '#0b0c0d'; c.beginPath(); c.arc(x, 0.48, 0.58, 0, 7); c.fill() } c.fillStyle = '#4b3d2b77'; c.fillRect(0, 0.2, 9.3, 0.32)
  })
  s.end('F', (c, text) => { c.fillStyle = '#e8ece9'; c.fillRect(-2, 2.45, 4, 0.8); rr(c, -1.12, 1.4, 1.08, 0.98, 0.08, glass); rr(c, 0.04, 1.4, 1.08, 0.98, 0.08, glass); rr(c, -0.85, 2.5, 1.7, 0.36, 0.04, '#101010'); text('২১৮ হাওড়া', 0, 2.67, 0.3, '#ffb31a'); c.fillStyle = '#f2c019'; c.fillRect(-2, 1.0, 4, 0.3); text('জয় মা তারা', 0, 1.14, 0.25, '#8c1212', HAND); rr(c, -0.5, 0.56, 1, 0.34, 0.05, '#15181a') })
  s.end('B', (c, text) => { c.fillStyle = '#e8ece9'; c.fillRect(-2, 2.45, 4, 0.8); rr(c, -1, 1.55, 2, 0.8, 0.08, glass); c.fillStyle = '#f2c019'; c.fillRect(-2, 1.02, 4, 0.34); text('HORN PLEASE', 0, 1.2, 0.27, '#8c1212'); text('২১৮', 0, 0.78, 0.3, '#fff', HAND) })
  loft(m, d, [{ z: -4.58, hw: 1.14, y0: 0.45, y1: 2.85, n: 8 }, { z: -4.45, hw: 1.22, y0: 0.38, y1: 2.98, n: 9 }, { z: 4.3, hw: 1.22, y0: 0.38, y1: 2.98, n: 9 }, { z: 4.52, hw: 1.17, y0: 0.42, y1: 2.9, n: 8 }, { z: 4.58, hw: 1.1, y0: 0.5, y1: 2.8, n: 8 }], 36)
  lampPair(m, 0.86, 0.75, 4.57, 0.12); tails(m, 1.02, 0.7, -4.6, 0.16, 0.24); wheels(m, 0.48, 1.08, [3.45, -2.0], '#b9402c', 0.28); m.color('#c9cdcc').box(2.3, 0.2, 0.12, 0, 0.42, 4.64).box(2.3, 0.2, 0.12, 0, 0.42, -4.64); m.color('#8d8d86'); for (const x of [-0.9, 0.9]) m.box(0.04, 0.16, 6, x, 2.98, -0.6); m.color('#6d4a2d').box(1.2, 0.35, 0.8, 0, 2.98, -2)
  return { geo: m.build(), tex: s.tex(), len: 9.4 }
}
function auto() {
  const d = { len: 2.7, w: 1.34, h: 1.76 }, s = new Skin(d, '#157a43'), m = new Mesher()
  s.side((c, text) => { c.fillStyle = '#efb71b'; c.fillRect(0, 1.06, 3, 0.9); poly(c, [[0.5, 0.72], [0.72, 1.5], [1.25, 1.54], [1.25, 0.52], [0.85, 0.42]], '#12100e'); poly(c, [[1.34, 0.84], [1.34, 1.52], [2.0, 1.48], [2.1, 0.84]], '#12100e'); c.fillStyle = '#e9e6da'; c.fillRect(0.2, 0.8, 0.2, 0.05); text('অটো', 1.75, 0.66, 0.17, '#ffe9a0', HAND) })
  s.end('F', (c, text) => { rr(c, -0.5, 0.94, 1, 0.56, 0.06, '#1c262b'); text('পার্ক সার্কাস', 0, 1.6, 0.13, '#8c1212'); c.fillStyle = '#efb71b'; c.fillRect(-0.3, 0.55, 0.6, 0.08) }); s.end('B', (c, text) => { c.fillStyle = '#efb71b'; c.fillRect(-1, 1.06, 2, 0.8); rr(c, -0.32, 1.16, 0.64, 0.26, 0.05, '#1c262b'); text('মায়ের আশীর্বাদ', 0, 0.86, 0.13, '#ffe9a0', HAND) })
  loft(m, d, [{ z: -1.32, hw: 0.56, y0: 0.36, y1: 1.5 }, { z: -1.2, hw: 0.63, y0: 0.28, y1: 1.68, n: 5 }, { z: 0.35, hw: 0.64, y0: 0.26, y1: 1.74, n: 5 }, { z: 0.78, hw: 0.56, y0: 0.28, y1: 1.62, n: 4 }, { z: 1.02, hw: 0.42, y0: 0.32, y1: 1.05, n: 3 }, { z: 1.24, hw: 0.24, y0: 0.4, y1: 0.86, n: 2.6 }])
  lampPair(m, 0.2, 0.66, 1.17, 0.07); tails(m, 0.48, 0.55, -1.33, 0.1, 0.12); wheels(m, 0.23, 0.55, [-0.8], '#8d9294', 0.12); m.push(0, 0.23, 1.0); m.rot('z', Math.PI / 2); m.color('#17181a').lathe([[0.13, -0.06], [0.22, -0.05], [0.23, 0], [0.22, 0.05], [0.13, 0.06]], 16); m.pop()
  return { geo: m.build(), tex: s.tex(), len: 2.8 }
}
function tram() {
  const d = { len: 8.6, w: 2.1, h: 3.1 }, s = new Skin(d, '#f1efe4'), m = new Mesher()
  s.side((c, text) => { c.fillStyle = '#23559f'; c.fillRect(0, 0, 9, 1.42); c.fillStyle = '#e9b51e'; c.fillRect(0, 1.4, 9, 0.06); c.fillRect(0, 0.62, 9, 0.04); for (let i = 0; i < 8; i++) { rr(c, 0.92 + i * 0.87, 1.56, 0.74, 0.8, 0.05, '#1a262c'); c.fillStyle = '#d8d3c1'; c.fillRect(0.92 + i * 0.87, 1.98, 0.74, 0.035) } for (const x of [0.12, 7.66]) rr(c, x, 0.4, 0.72, 2.0, 0.03, '#12181b'); text('কলিকাতা ট্রামওয়েজ', 4.3, 1.06, 0.34, '#f6e7b0', HAND, 5); text('ধর্মতলা – ময়দান', 4.3, 2.58, 0.2, '#23559f', BN, 4) })
  for (const e of ['F', 'B'] as const) s.end(e, (c, text) => { c.fillStyle = '#23559f'; c.fillRect(-2, 0, 4, 1.42); c.fillStyle = '#e9b51e'; c.fillRect(-2, 1.4, 4, 0.06); for (const x of [-0.9, -0.28, 0.34]) rr(c, x, 1.58, 0.56, 0.78, 0.05, '#1a262c'); rr(c, -0.55, 2.46, 1.1, 0.32, 0.03, '#111'); text('ধর্মতলা', 0, 2.61, 0.26, '#ffd96b'); text('৩৬', 0, 1.1, 0.34, '#f6e7b0', HAND) })
  for (const car of [4.5, -4.5]) { m.push(0, 0, car); loft(m, d, [{ z: -4.28, hw: 0.72, y0: 0.45, y1: 2.72, n: 6 }, { z: -3.9, hw: 1.0, y0: 0.38, y1: 2.9, n: 7 }, { z: 3.9, hw: 1.0, y0: 0.38, y1: 2.9, n: 7 }, { z: 4.28, hw: 0.72, y0: 0.45, y1: 2.72, n: 6 }], 32); m.color('#d8d3c1').box(1.1, 0.24, 7, 0, 2.88, 0); wheels(m, 0.32, 0.72, [2.4, 1.3, -1.3, -2.4], '#5a4a3a', 0.12); m.color('#3a3029').box(1.5, 0.2, 5.4, 0, 0.22, 0); m.pop() }
  m.push(0, 0, 8.79); lampPair(m, 0, 1.24, 0, 0.13); m.pop(); m.color('#2b2f31').tube([[0, 3.1, 4.4], [0, 4.2, 3.2], [0, 5.35, 2.4]], 0.035, 6).box(1.2, 0.05, 0.08, 0, 5.35, 2.4).box(0.12, 0.12, 0.8, 0, 0.5, 0)
  return { geo: m.build(), tex: s.tex(), len: 17.6 }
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

export type VType = 'taxi' | 'car' | 'bus' | 'auto' | 'tram' | 'rickshaw' | 'scooter'
export const VLEN: Record<VType, number> = { taxi: 4.4, car: 4.4, bus: 9.4, auto: 2.8, tram: 17.6, rickshaw: 2.6, scooter: 1.8 }
export function vehicleModels() {
  const make = { taxi: () => sedan(true), car: () => sedan(false), bus, auto, tram, rickshaw, scooter }
  return Object.fromEntries(Object.entries(make).map(([k, f]) => { const o = f(); return [k, { geo: o.geo, mat: solidMaterial(o.tex, { roughness: 0.34, metalness: 0.08, envMapIntensity: 1.1, side: k === 'rickshaw' ? THREE.DoubleSide : THREE.FrontSide }) }] })) as unknown as Record<VType, { geo: THREE.BufferGeometry; mat: THREE.Material }>
}
/** A pool of one model that can be refilled every frame. */
export class Fleet {
  mesh: THREE.InstancedMesh; n = 0; private o = new THREE.Object3D(); private c = new THREE.Color()
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, max: number) { this.mesh = new THREE.InstancedMesh(geo, mat, max); this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.setColorAt(0, this.c.set('#fff')); this.mesh.count = 0 }
  begin() { this.n = 0 }
  add(x: number, y: number, z: number, ry: number, tint = '#ffffff') { if (this.n >= this.mesh.instanceMatrix.count) return; this.o.position.set(x, y, z); this.o.rotation.y = ry; this.o.updateMatrix(); this.mesh.setMatrixAt(this.n, this.o.matrix); this.mesh.setColorAt(this.n++, this.c.set(tint)) }
  end() { this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor!.needsUpdate = true }
}
export const PAINTS = ['#ffffff', '#c9ccce', '#8b1a1a', '#26364f', '#d9d2c0', '#3c4042', '#6d7f8c', '#f4f4f0']
