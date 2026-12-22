import type { City } from '../core/city'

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
  mini(g: CanvasRenderingContext2D, x: number, z: number, h: number, found: Set<string>) {
    const { width: w, height: e } = g.canvas, s = w / 200, [px, py] = this.px(x, z), q = 0.78 * s / this.k; g.save(); g.fillStyle = INK.block; g.fillRect(0, 0, w, e); g.translate(w / 2, e * 0.6); g.rotate(-h); g.scale(q, q); g.drawImage(this.art, -px, -py); for (const p of this.c.places) { const [a, b] = this.px(p.x, p.z); this.pin(g, a - px, b - py, found.has(p.id), (5.5 * s) / q) } g.restore(); this.arrow(g, w / 2, e * 0.6, 0, 9 * s)
  }
  big(g: CanvasRenderingContext2D, x: number, z: number, h: number, found: Set<string>, hot: string | null) {
    const { width: w, height: e } = g.canvas, q = this.fit(w, e), d = devicePixelRatio; g.clearRect(0, 0, w, e); g.drawImage(this.art, q.x, q.y, this.art.width * q.s, this.art.height * q.s); for (const p of this.c.places) { const [a, b] = this.px(p.x, p.z); this.pin(g, q.x + a * q.s, q.y + b * q.s, found.has(p.id), (p.id === hot ? 13 : 8) * d) } const [a, b] = this.px(x, z); this.arrow(g, q.x + a * q.s, q.y + b * q.s, h, 14 * d)
  }
  private fit(w: number, e: number) { const s = Math.min(w / this.art.width, e / this.art.height); return { s, x: (w - this.art.width * s) / 2, y: (e - this.art.height * s) / 2 } }
  pick(w: number, e: number, x: number, y: number) { const q = this.fit(w, e); return [(x - q.x) / q.s / this.k + this.o[0], (y - q.y) / q.s / this.k + this.o[1]] as const }
  private pin(g: CanvasRenderingContext2D, x: number, y: number, done: boolean, r: number) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = done ? '#c4281c' : '#fff'; g.fill(); g.lineWidth = r * 0.45; g.strokeStyle = done ? '#fff' : '#c4281c'; g.stroke() }
  private arrow(g: CanvasRenderingContext2D, x: number, y: number, h: number, r: number) { g.save(); g.translate(x, y); g.rotate(h); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.42); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.fillStyle = '#12336e'; g.fill(); g.lineWidth = r * 0.22; g.strokeStyle = '#fff'; g.stroke(); g.restore() }
}
