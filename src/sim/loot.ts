import type { Bike } from '../core/bike'

export interface Drop { x: number; z: number; rupees: number; age: number }
/** Notes that fall out of people's pockets. Ride over them to pick them up. */
export class Loot {
  drops: Drop[] = []
  spill(x: number, z: number, rupees: number) { for (let left = rupees, i = 0; left > 0 && i < 6; i++) { const r = i === 5 ? left : Math.min(left, 10 * (1 + Math.floor(Math.random() * 4))), a = i * 2.4 + x; left -= r; this.drops.push({ x: x + Math.cos(a) * (0.5 + i * 0.3), z: z + Math.sin(a) * (0.5 + i * 0.3), rupees: r, age: 0 }) } }
  /** Returns what was picked up in this step. */
  step(dt: number, b: Bike) { let got = 0; this.drops = this.drops.filter((d) => { d.age += dt; if (d.age > 0.7 && Math.hypot(d.x - b.x, d.z - b.z) < 1.7) { got += d.rupees; return false } return d.age < 45 }); return got }
}
/** Words to type in Options. */
export const CHEATS: { word: string; does: string }[] = [
  { word: 'taka', does: '₹1,000 in your pocket' }, { word: 'lokkhi', does: '₹10,000 in your pocket' }, { word: 'tel', does: 'a full tank' }, { word: 'phuchka', does: 'full energy' },
  { word: 'chhuti', does: 'the police take five minutes off' }, { word: 'jhor', does: 'much more speed for a minute' },
]
