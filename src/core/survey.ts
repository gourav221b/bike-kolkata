// What each part of the city and each main road is really like, from data/survey.json.
import raw from '../../data/survey.json'
import { type Edge, hash, insidePoly } from './city'

export type Mix = 'town' | 'work' | 'calm' | 'express'
export type Leaf = 'rain' | 'banyan' | 'neem' | 'palm'
type Row = (typeof raw)['zones'][number]
export interface Zone extends Omit<Row, 'at' | 'low' | 'mid' | 'high' | 'tint' | 'mix'> { at: Float32Array; low: string[]; mid: string[]; high: string[]; tint: 'new' | 'faded' | 'cream'; mix: Mix; rail: number }
interface Road { wide?: number; both?: number; lanes?: number; trees?: number; kinds?: string; big?: number; rail?: number; hoard?: number; gantry?: number; stalls?: number; parked?: number; folk?: number; cars?: number; mix?: string; median?: string; board?: number; parapet?: string }

const KX = 111320 * Math.cos((22.553 * Math.PI) / 180), KZ = 110750
/** "flats3 office1" becomes a bag to draw from: three flats and one office. */
const bag = (s: string) => s.split(' ').flatMap((w) => { const m = /^([a-z]+)(\d+)$/i.exec(w)!; return Array.from({ length: Number(m[2]) }, () => m[1]) })
const RAIL: Record<string, number> = { newtown: 0.85, sector5: 0.55, parkstreet: 0.4, newmarket: 0.4, bbd: 0.6, maidan: 0.5, saltlake: 0.25, parkcircus: 0.35 }
export const ZONES: Zone[] = raw.zones.map((z) => ({ ...z, at: Float32Array.from(z.at.flatMap(([lon, lat]) => [(lon - 88.349) * KX, (22.553 - lat) * KZ])), low: bag(z.low), mid: bag(z.mid), high: bag(z.high), tint: z.tint as Zone['tint'], mix: z.mix as Mix, rail: RAIL[z.id] ?? 0.2 }))
const ELSEWHERE = ZONES.find((z) => z.id === 'topsia')!, cells = new Map<number, Zone>()
/** The part of town a spot is in. Looked up on a 40 metre grid, since it is asked thousands of times. */
export function zoneAt(x: number, z: number) {
  const i = Math.floor(x / 40), j = Math.floor(z / 40), k = (i + 4096) * 8192 + j + 4096; let q = cells.get(k)
  if (!q) cells.set(k, (q = ZONES.find((o) => insidePoly(o.at, i * 40 + 20, j * 40 + 20)) ?? ELSEWHERE)); return q
}

export interface Side { zone: Zone; main: boolean; lanes: number; trees: number; kinds: Leaf[]; big: boolean; rail: number; hoard: number; gantry: number; stalls: number; parked: number; folk: number; cars: number; mix: Mix; median: 'fence' | 'garden' | 'slab' | 'walls'; board: boolean; diamonds: boolean }
const known = new WeakMap<Edge, Side>(), LEAVES: Leaf[] = ['neem', 'neem', 'rain', 'neem', 'rain', 'neem']
/** What lines a street. */
export function sideOf(e: Edge): Side {
  let s = known.get(e); if (s) return s
  const k = (e.pts.length >> 2) * 2, zone = zoneAt(e.pts[k], e.pts[k + 1]), r = ((raw.roads as Record<string, Road>)[e.name] ?? {}), main = /trunk|primary|secondary/.test(e.cls), mid = e.cls === 'tertiary'
  s = {
    zone, main, lanes: r.lanes ?? Math.max(1, Math.round((e.w - 0.6) / (e.oneway ? 3.3 : 3.2))), trees: r.trees ?? zone.trees * (main ? 0.85 : mid ? 0.6 : 0.3), kinds: (r.kinds?.split(' ') as Leaf[]) ?? LEAVES, big: !!r.big, rail: r.rail ?? (main ? zone.rail : mid ? zone.rail * 0.25 : 0),
    hoard: r.hoard ?? (main ? 0.25 : 0), gantry: r.gantry ?? 0, stalls: r.stalls ?? zone.stalls * (main ? 1 : mid ? 0.8 : 0.3), parked: r.parked ?? zone.parked * (main ? 0.8 : 1), folk: r.folk ?? zone.folk * (main ? 1.1 : mid ? 1 : 0.7), cars: r.cars ?? zone.cars, mix: (r.mix as Mix) ?? zone.mix,
    median: (r.median as Side['median']) ?? (e.y ? 'walls' : zone.id === 'newtown' ? 'garden' : 'fence'), board: !!r.board, diamonds: r.parapet === 'diamond' || /Flyover/.test(e.name),
  }
  if (e.name === 'Maa Flyover') s.median = 'slab'
  known.set(e, s); return s
}
/** One of a list, the same every time for the same number. */
export const choose = <T,>(l: readonly T[], n: number) => l[Math.floor(hash(n) * l.length) % l.length]
/** On a divided road, one of the two carriageways looks after what stands between them. */
export const leads = (dx: number, dz: number) => dx * 0.93 + dz * 0.37 > 0
