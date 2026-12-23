import type { City } from '../core/city'

/** What the errands want drawn: where parcels wait, where one is going and how to get there, and where petrol is. */
export interface Marks { shops: { x: number; z: number }[]; to: { x: number; z: number } | null; way: number[]; pumps: { x: number; z: number }[]; fares: { x: number; z: number }[] }

const INK = { road: '#fdfcf4', main: '#ffd34d', green: '#5f9166', water: '#7fb0cf', block: '#d9cdb2', tram: '#c4281c' }
/** Draws the street map once, then the small and large maps both reuse it. */
export class StreetMap {
  readonly art = document.createElement('canvas'); readonly k: number; private o: [number, number]
  constructor(private c: City) {
    const [x0, z0, x1, z1] = c.bounds; this.k = Math.min(0.62, 2600 / (x1 - x0)); this.o = [x0, z0]; this.art.width = (x1 - x0) * this.k; this.art.height = (z1 - z0) * this.k; const g = this.art.getContext('2d')!
    const line = (p: ArrayLike<number>, close = false) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) { const [x, y] = this.px(p[i], p[i + 1]); i ? g.lineTo(x, y) : g.moveTo(x, y) } if (close) g.closePath() }
    g.fillStyle = INK.block; g.fillRect(0, 0, this.art.width, this.art.height); for (const r of c.green) { line(r, true); g.fillStyle = INK.green; g.fill() } for (const r of c.river) { line(r, true); g.fillStyle = INK.water; g.fill() } g.lineCap = g.lineJoin = 'round'
    for (const e of [...c.edges].sort((a, b) => a.w - b.w)) { line(e.pts); g.strokeStyle = /trunk|primary|secondary/.test(e.cls) ? INK.main : INK.road; g.lineWidth = Math.max(4, e.w * this.k * 0.95); g.stroke() } for (const t of c.tram) { line(t); g.strokeStyle = INK.tram; g.lineWidth = 2; g.setLineDash([7, 5]); g.stroke(); g.setLineDash([]) }
  }
  px(x: number, z: number) { return [(x - this.o[0]) * this.k, (z - this.o[1]) * this.k] as const }
  private errands(g: CanvasRenderingContext2D, m: Marks, at: (x: number, z: number) => readonly [number, number], r: number, up: number, reach?: [number, number, number]) {
    const seen = (x: number, z: number): readonly [number, number] => { const [a, b] = at(x, z); if (!reach) return [a, b]; const d = Math.hypot(a - reach[0], b - reach[1]), k = Math.min(1, reach[2] / (d || 1)); return [reach[0] + (a - reach[0]) * k, reach[1] + (b - reach[1]) * k] }
    if (m.way.length > 3) { g.beginPath(); for (let i = 0; i < m.way.length; i += 2) { const [a, b] = at(m.way[i], m.way[i + 1]); i ? g.lineTo(a, b) : g.moveTo(a, b) } g.lineCap = g.lineJoin = 'round'; g.strokeStyle = '#fff'; g.lineWidth = r * 1.05; g.stroke(); g.strokeStyle = '#1d4fa3'; g.lineWidth = r * 0.66; g.stroke() }
    const badge = (p: readonly [number, number], fill: string, draw: () => void) => { g.save(); g.translate(p[0], p[1]); g.rotate(up); g.fillStyle = fill; g.strokeStyle = '#fff'; g.lineWidth = r * 0.24; g.beginPath(); g.rect(-r, -r, r * 2, r * 2); g.fill(); g.stroke(); g.fillStyle = g.strokeStyle = '#fff'; draw(); g.restore() }
    for (const p of m.pumps) badge(at(p.x, p.z), '#15375f', () => { g.beginPath(); g.moveTo(0, -r * 0.68); g.bezierCurveTo(r * 0.2, -r * 0.2, r * 0.5, 0, r * 0.5, r * 0.22); g.arc(0, r * 0.22, r * 0.5, 0, Math.PI); g.bezierCurveTo(-r * 0.5, 0, -r * 0.2, -r * 0.2, 0, -r * 0.68); g.fill() })
    for (const [i, p] of m.shops.entries()) badge((i ? at : seen)(p.x, p.z), '#c4281c', () => { g.lineWidth = r * 0.2; g.strokeRect(-r * 0.52, -r * 0.3, r * 1.04, r * 0.8); g.beginPath(); g.moveTo(-r * 0.52, -r * 0.3); g.lineTo(0, r * 0.1); g.lineTo(r * 0.52, -r * 0.3); g.stroke() })
    for (const p of m.fares) badge(at(p.x, p.z), '#2f74d8', () => { g.beginPath(); g.arc(0, -r * 0.36, r * 0.27, 0, 7); g.fill(); g.beginPath(); g.moveTo(-r * 0.5, r * 0.66); g.bezierCurveTo(-r * 0.5, -r * 0.05, r * 0.5, -r * 0.05, r * 0.5, r * 0.66); g.fill() })
    if (m.to) badge(seen(m.to.x, m.to.z), '#d98e00', () => { g.fillRect(-r * 0.45, -r * 0.65, r * 0.18, r * 1.3); g.beginPath(); g.moveTo(-r * 0.27, -r * 0.65); g.lineTo(r * 0.6, -r * 0.28); g.lineTo(-r * 0.27, r * 0.1); g.fill() })
  }
  mini(g: CanvasRenderingContext2D, x: number, z: number, h: number, found: Set<string>, m: Marks) {
    const { width: w, height: e } = g.canvas, s = w / 200, [px, py] = this.px(x, z), q = 0.78 * s / this.k; g.save(); g.fillStyle = INK.block; g.fillRect(0, 0, w, e); g.translate(w / 2, e * 0.6); g.rotate(-h); g.scale(q, q); g.drawImage(this.art, -px, -py); for (const p of this.c.places) { const [a, b] = this.px(p.x, p.z); this.pin(g, a - px, b - py, found.has(p.id), (5.5 * s) / q) } this.errands(g, m, (a, b) => { const [c, d] = this.px(a, b); return [c - px, d - py] }, (6.5 * s) / q, h, [0, 0, (58 * s) / q]); g.restore(); this.arrow(g, w / 2, e * 0.6, 0, 9 * s)
  }
  big(g: CanvasRenderingContext2D, x: number, z: number, h: number, found: Set<string>, hot: string | null, m: Marks) {
    const { width: w, height: e } = g.canvas, q = this.fit(w, e), d = devicePixelRatio; g.clearRect(0, 0, w, e); g.drawImage(this.art, q.x, q.y, this.art.width * q.s, this.art.height * q.s); for (const p of this.c.places) { const [a, b] = this.px(p.x, p.z); this.pin(g, q.x + a * q.s, q.y + b * q.s, found.has(p.id), (p.id === hot ? 13 : 8) * d) } this.errands(g, m, (i, j) => { const [c, e] = this.px(i, j); return [q.x + c * q.s, q.y + e * q.s] }, 9 * d, 0); const [a, b] = this.px(x, z); this.arrow(g, q.x + a * q.s, q.y + b * q.s, h, 14 * d)
  }
  private fit(w: number, e: number) { const s = Math.min(w / this.art.width, e / this.art.height); return { s, x: (w - this.art.width * s) / 2, y: (e - this.art.height * s) / 2 } }
  pick(w: number, e: number, x: number, y: number) { const q = this.fit(w, e); return [(x - q.x) / q.s / this.k + this.o[0], (y - q.y) / q.s / this.k + this.o[1]] as const }
  private pin(g: CanvasRenderingContext2D, x: number, y: number, done: boolean, r: number) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = done ? '#c4281c' : '#fff'; g.fill(); g.lineWidth = r * 0.45; g.strokeStyle = done ? '#fff' : '#c4281c'; g.stroke() }
  private arrow(g: CanvasRenderingContext2D, x: number, y: number, h: number, r: number) { g.save(); g.translate(x, y); g.rotate(h); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.42); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.fillStyle = '#12336e'; g.fill(); g.lineWidth = r * 0.22; g.strokeStyle = '#fff'; g.stroke(); g.restore() }
}
