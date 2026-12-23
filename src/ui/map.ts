import type { City, Edge } from '../core/city'

interface P { x: number; z: number }
/** What to draw on top of the streets: where parcels wait, where you are going and how to get there, where petrol is, and whoever is chasing you. */
export interface Marks { shops: P[]; to: P | null; way: number[]; pumps: P[]; fares: P[]; pin: P | null; police?: P | null }

const INK = { road: '#fdfcf4', main: '#ffd34d', edge: '#b9a986', green: '#5f9166', water: '#7fb0cf', block: '#d9cdb2', tram: '#c4281c', deck: '#8a5a12', metro: '#8d7bb0' }
const MAIN = /motorway|trunk|primary|secondary/
/** Draws the streets fresh each time, so the map stays sharp at any zoom. */
export class StreetMap {
  /** The large map: its middle, and pixels to the metre. */
  view = { x: 0, z: 0, s: 0 }; private box: Float32Array; private order: Edge[]
  constructor(private c: City) {
    this.order = [...c.edges].sort((a, b) => Number(!!a.y) - Number(!!b.y) || a.w - b.w); this.box = new Float32Array(c.edges.length * 4)
    for (const e of c.edges) { let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let i = 0; i < e.pts.length; i += 2) { x0 = Math.min(x0, e.pts[i]); x1 = Math.max(x1, e.pts[i]); z0 = Math.min(z0, e.pts[i + 1]); z1 = Math.max(z1, e.pts[i + 1]) } this.box.set([x0, z0, x1, z1], e.id * 4) }
  }
  private streets(g: CanvasRenderingContext2D, x: number, z: number, s: number, r: number) {
    const c = this.c, B = this.box, line = (p: ArrayLike<number>, close = false) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) { const X = (p[i] - x) * s, Y = (p[i + 1] - z) * s; i ? g.lineTo(X, Y) : g.moveTo(X, Y) } if (close) g.closePath() }
    for (const p of c.green) { line(p, true); g.fillStyle = INK.green; g.fill() } g.fillStyle = INK.water; for (const p of c.river) { line(p, true); g.fill() } for (const p of c.ponds) { line(p, true); g.fill() } g.lineCap = g.lineJoin = 'round'
    const seen = this.order.filter((e) => { const i = e.id * 4; return B[i] < x + r && B[i + 2] > x - r && B[i + 1] < z + r && B[i + 3] > z - r && (s > 0.16 || e.w > 6 || MAIN.test(e.cls)) }), wide = (e: Edge) => Math.max(MAIN.test(e.cls) ? 3.2 : 1.6, e.w * s * 0.95) * (s < 0.12 ? 0.75 : 1)
    for (const p of c.metro) { line(p); g.strokeStyle = INK.metro; g.lineWidth = Math.max(1.5, 5 * s); g.stroke() }
    for (const e of seen) { line(e.pts); if (e.y) { g.strokeStyle = INK.deck; g.lineWidth = wide(e) + Math.max(2, 3 * s); g.stroke() } g.strokeStyle = MAIN.test(e.cls) ? INK.main : INK.road; g.lineWidth = wide(e); g.stroke() }
    g.strokeStyle = INK.tram; g.lineWidth = Math.max(1, 3 * s); g.setLineDash([9 * s + 2, 6 * s + 2]); for (const t of c.tram) { line(t); g.stroke() } g.setLineDash([])
  }
  private marks(g: CanvasRenderingContext2D, m: Marks, at: (x: number, z: number) => readonly [number, number], r: number, up: number, reach?: [number, number, number]) {
    const seen = (x: number, z: number): readonly [number, number] => { const [a, b] = at(x, z); if (!reach) return [a, b]; const d = Math.hypot(a - reach[0], b - reach[1]), k = Math.min(1, reach[2] / (d || 1)); return [reach[0] + (a - reach[0]) * k, reach[1] + (b - reach[1]) * k] }
    if (m.way.length > 3) { g.beginPath(); for (let i = 0; i < m.way.length; i += 2) { const [a, b] = at(m.way[i], m.way[i + 1]); i ? g.lineTo(a, b) : g.moveTo(a, b) } g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = r * 1.05; g.stroke(); g.strokeStyle = '#1d4fa3'; g.lineWidth = r * 0.66; g.stroke() }
    const badge = (p: readonly [number, number], fill: string, draw: () => void) => { g.save(); g.translate(p[0], p[1]); g.rotate(up); g.fillStyle = fill; g.strokeStyle = '#fff'; g.lineWidth = r * 0.24; g.beginPath(); g.rect(-r, -r, r * 2, r * 2); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle = '#fff'; draw(); g.restore() }
    for (const p of m.pumps) badge(at(p.x, p.z), '#15375f', () => { g.beginPath(); g.moveTo(0, -r * 0.68); g.bezierCurveTo(r * 0.2, -r * 0.2, r * 0.5, 0, r * 0.5, r * 0.22); g.arc(0, r * 0.22, r * 0.5, 0, Math.PI); g.bezierCurveTo(-r * 0.5, 0, -r * 0.2, -r * 0.2, 0, -r * 0.68); g.fill() })
    for (const [i, p] of m.shops.entries()) badge((i ? at : seen)(p.x, p.z), '#c4281c', () => { g.lineWidth = r * 0.2; g.strokeRect(-r * 0.52, -r * 0.3, r * 1.04, r * 0.8); g.beginPath(); g.moveTo(-r * 0.52, -r * 0.3); g.lineTo(0, r * 0.1); g.lineTo(r * 0.52, -r * 0.3); g.stroke() })
    for (const p of m.fares) badge(at(p.x, p.z), '#2f74d8', () => { g.beginPath(); g.arc(0, -r * 0.36, r * 0.27, 0, 7); g.fill(); g.beginPath(); g.moveTo(-r * 0.5, r * 0.66); g.bezierCurveTo(-r * 0.5, -r * 0.05, r * 0.5, -r * 0.05, r * 0.5, r * 0.66); g.fill() })
    if (m.to) badge(seen(m.to.x, m.to.z), '#d98e00', () => { g.fillRect(-r * 0.45, -r * 0.65, r * 0.18, r * 1.3); g.beginPath(); g.moveTo(-r * 0.27, -r * 0.65); g.lineTo(r * 0.6, -r * 0.28); g.lineTo(-r * 0.27, r * 0.1); g.fill() })
    if (m.police) { const [a, b] = seen(m.police.x, m.police.z), on = performance.now() % 400 < 200; g.save(); g.translate(a, b); g.rotate(up); g.beginPath(); g.arc(0, 0, r * 1.15, 0, 7); g.fillStyle = on ? '#d8201a' : '#1f55d6'; g.fill(); g.lineWidth = r * 0.26; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(-r * 0.62, r * 0.12); g.quadraticCurveTo(0, -r * 0.95, r * 0.62, r * 0.12); g.closePath(); g.fill(); g.fillRect(-r * 0.75, r * 0.22, r * 1.5, r * 0.2); g.restore() }
    if (m.pin) { const [a, b] = seen(m.pin.x, m.pin.z); g.save(); g.translate(a, b); g.rotate(up); g.scale(r * 0.16, r * 0.16); g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(-3, -6, -7, -9, -7, -14); g.arc(0, -14, 7, Math.PI, 0); g.bezierCurveTo(7, -9, 3, -6, 0, 0); g.fillStyle = '#c4281c'; g.fill(); g.lineWidth = 1.6; g.strokeStyle = '#fff'; g.stroke(); g.beginPath(); g.arc(0, -14, 2.6, 0, 7); g.fillStyle = '#fff'; g.fill(); g.restore() }
  }
  mini(g: CanvasRenderingContext2D, x: number, z: number, h: number, found: Set<string>, m: Marks) {
    const { width: w, height: e } = g.canvas, k = w / 200, s = 0.78 * k; g.save(); g.fillStyle = INK.block; g.fillRect(0, 0, w, e); g.translate(w / 2, e * 0.6); g.rotate(-h); this.streets(g, x, z, s, 170)
    const at = (a: number, b: number) => [(a - x) * s, (b - z) * s] as const; for (const p of this.c.places) if (Math.abs(p.x - x) < 200 && Math.abs(p.z - z) < 200) this.dot(g, ...at(p.x, p.z), found.has(p.id), 5.5 * k); this.marks(g, m, at, 6.5 * k, h, [0, 0, 58 * k]); g.restore(); this.arrow(g, w / 2, e * 0.6, 0, 9 * k)
  }
  /** Opens the large map around one spot. */
  centre(x: number, z: number, w: number) { this.view = { x, z, s: w / 3600 } }
  private least(w: number, e: number) { const [x0, z0, x1, z1] = this.c.bounds; return Math.min(w / (x1 - x0), e / (z1 - z0)) * 0.96 }
  /** Zooms by a factor, keeping the point under (px, py) still. */
  zoom(f: number, px: number, py: number, w: number, e: number) { const v = this.view, s = Math.max(this.least(w, e), Math.min(1.6, v.s * f)), dx = px - w / 2, dy = py - e / 2; v.x += dx / v.s - dx / s; v.z += dy / v.s - dy / s; v.s = s; this.keep() }
  pan(dx: number, dy: number) { this.view.x -= dx / this.view.s; this.view.z -= dy / this.view.s; this.keep() }
  private keep() { const [x0, z0, x1, z1] = this.c.bounds, v = this.view; v.x = Math.max(x0, Math.min(x1, v.x)); v.z = Math.max(z0, Math.min(z1, v.z)) }
  big(g: CanvasRenderingContext2D, x: number, z: number, h: number, found: Set<string>, hot: string | null, m: Marks) {
    const { width: w, height: e } = g.canvas, d = devicePixelRatio, v = this.view, s = v.s * d; g.fillStyle = INK.block; g.fillRect(0, 0, w, e); g.save(); g.translate(w / 2, e / 2); this.streets(g, v.x, v.z, s, Math.max(w, e) / s / 2)
    const at = (a: number, b: number) => [(a - v.x) * s, (b - v.z) * s] as const; for (const p of this.c.places) { const [a, b] = at(p.x, p.z); this.dot(g, a, b, found.has(p.id), (p.id === hot ? 12 : 7) * d); if (p.id === hot || v.s > 0.17) { g.font = `600 ${(p.id === hot ? 16 : 13) * d}px 'Anek Bangla Variable', sans-serif`; g.textBaseline = 'middle'; g.lineWidth = 4 * d; g.strokeStyle = '#fffdf2'; g.strokeText(p.name, a + 12 * d, b); g.fillStyle = '#14161a'; g.fillText(p.name, a + 12 * d, b) } }
    this.marks(g, m, at, 9 * d, 0); this.arrow(g, ...at(x, z), h, 14 * d); g.restore()
  }
  pick(w: number, e: number, x: number, y: number) { const v = this.view; return [(x - w / 2) / v.s + v.x, (y - e / 2) / v.s + v.z] as const }
  private dot(g: CanvasRenderingContext2D, x: number, y: number, done: boolean, r: number) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = done ? '#c4281c' : '#fff'; g.fill(); g.lineWidth = r * 0.45; g.strokeStyle = done ? '#fff' : '#c4281c'; g.stroke() }
  private arrow(g: CanvasRenderingContext2D, x: number, y: number, h: number, r: number) { g.save(); g.translate(x, y); g.rotate(h); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.42); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.fillStyle = '#12336e'; g.fill(); g.lineWidth = r * 0.22; g.strokeStyle = '#fff'; g.stroke(); g.restore() }
}
