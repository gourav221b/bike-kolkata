import { type City, hash } from '../core/city'

export type DayId = 'plain' | 'puja' | 'rain' | 'match'
export interface Day { id: DayId; name: string; bn: string; line: string; surge: number; cars: number; folk: number }
export const DAYS: Day[] = [
  { id: 'plain', name: 'Ordinary day', bn: 'সাধারণ দিন', line: 'Usual traffic, usual pay.', surge: 1, cars: 1, folk: 1 },
  { id: 'puja', name: 'Durga Puja', bn: 'দুর্গাপুজো', line: 'Four pandals, lights over the streets, and everyone out walking. Pay is up by 30%.', surge: 1.3, cars: 0.8, folk: 1.5 },
  { id: 'rain', name: 'Monsoon', bn: 'বর্ষাকাল', line: 'Flooded streets and weak brakes. Pay is up by 60%.', surge: 1.6, cars: 0.85, folk: 0.55 },
  { id: 'match', name: 'Match day at Eden', bn: 'ইডেনে ম্যাচ', line: 'Crowds at the gates and jams around them. Pay is up by 40%.', surge: 1.4, cars: 1.3, folk: 1.25 },
]
/** Open plots where the pandals go up. ry faces the road. */
export const PANDALS = [{ x: 1046.2, z: 565.2, ry: 2.271 }, { x: 541.3, z: 902.5, ry: 2.997 }, { x: 210.7, z: -866.3, ry: -0.08 }, { x: -204, z: 1300.6, ry: 1.436 }]
export function atPandal(x: number, z: number, gap = 0) { return PANDALS.some((p) => { const dx = x - p.x, dz = z - p.z, s = Math.sin(p.ry), c = Math.cos(p.ry); return Math.abs(dx * c - dz * s) < 10 + gap && Math.abs(dx * s + dz * c) < 6.4 + gap }) }

/** Streets that always flood. */
export class Floods {
  pools: { x: number; z: number; r: number }[] = []
  constructor(c: City) { for (const e of c.edges) { if (e.y || e.w < 6 || e.len < 70 || hash(e.id * 1.7 + 4) > 0.2) continue; const p = c.at(e, e.len * (0.35 + hash(e.id) * 0.3)); if (this.pools.length < 420 && !c.isWater(p.x, p.z) && this.pools.every((o) => Math.hypot(o.x - p.x, o.z - p.z) > 90)) this.pools.push({ x: p.x, z: p.z, r: 13 + hash(e.id * 5) * 15 }) } }
  /** How deep it is here, 0 to 1. */
  depth(x: number, z: number) { for (const p of this.pools) { const d = Math.hypot(p.x - x, p.z - z); if (d < p.r) return Math.min(1, (p.r - d) / 5) } return 0 }
}
