import { type Block, type Building, type City, whole } from './city'

/** How far off ground and buildings are drawn, and how far off they are fetched: one block more, so that every block drawn knows its neighbours. */
export const SEEN = 1500
/** Fetches the city around the rider, a square at a time. */
export class Blocks {
  readonly size: number; private state = new Map<string, 'coming' | 'here'>(); private known: Set<string>; private ready = new Set<string>(); private coming = 0; private fresh = new Map<string, Building[]>()
  private queue: string[] = []; private waits: { keys: string[]; done: () => void }[] = []; private at = { x: 1e9, z: 1e9 }
  /** Called once a block and all its neighbours are here. It may be done in slices. */
  onReady: (key: string, buildings: Building[]) => Generator<void> | void = () => {}
  /** Work waiting to be done a little at a time, so that the ride does not stop for it. */
  private chores: Generator<void>[] = []
  constructor(private city: City, private base: string, public seen = SEEN) { this.size = city.tile * city.block; this.known = new Set(city.blocks) }
  private keysIn(x: number, z: number, r: number) {
    const s = this.size, out: { k: string; d: number }[] = []
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++) for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) { const k = `${i}_${j}`; if (!this.known.has(k)) continue; const d = Math.hypot(Math.max(i * s - x, 0, x - (i + 1) * s), Math.max(j * s - z, 0, z - (j + 1) * s)); if (d < r) out.push({ k, d }) }
    return out.sort((a, b) => a.d - b.d).map((o) => o.k)
  }
  private around(k: string) { const [i, j] = k.split('_').map(Number), out: string[] = []; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const q = `${i + a}_${j + b}`; if (this.known.has(q)) out.push(q) } return out }
  isReady(key: string) { return this.ready.has(key) }
  /** Keeps the city coming as the rider moves. Anything somebody is waiting for stays at the front. */
  update(x: number, z: number) { if (Math.hypot(x - this.at.x, z - this.at.z) < 120) return; this.at = { x, z }; const first = this.waits.flatMap((w) => w.keys.flatMap((k) => this.around(k))); this.queue = [...new Set([...first, ...this.keysIn(x, z, this.seen + this.size * 1.45)])].filter((k) => !this.state.has(k)); this.pump() }
  /** Waits until everything within r metres of a spot is here and ready to draw. */
  need(x: number, z: number, r: number) {
    return new Promise<void>((done) => { this.waits.push({ keys: this.keysIn(x, z, r), done }); this.at = { x: 1e9, z: 1e9 }; this.update(x, z); this.work(); this.settle() })
  }
  has(x: number, z: number, r: number) { return this.keysIn(x, z, r).every((k) => this.ready.has(k)) }
  part(x: number, z: number, r: number) { const k = this.keysIn(x, z, r); return k.length ? k.filter((q) => this.ready.has(q)).length / k.length : 1 }
  private settle() { this.waits = this.waits.filter((w) => { if (!w.keys.every((k) => this.ready.has(k))) return true; w.done(); return false }) }
  private pump() { while (this.coming < 6 && this.queue.length) { const k = this.queue.shift()!; if (!this.state.has(k)) void this.get(k) } }
  private async get(k: string) {
    this.state.set(k, 'coming'); this.coming++
    try { const r = await fetch(`${this.base}data/blocks/${k}.json?v=${__PRINTS__.data}`); if (!r.ok) throw new Error(String(r.status)); const b: Block = await r.json(); this.chores.push(this.take(k, b)); if (this.waits.length) this.work() }
    catch { this.state.delete(k); setTimeout(() => { if (!this.state.has(k)) { this.queue.unshift(k); this.pump() } }, 3000) }
    this.coming--; this.pump()
  }
  /** Does as much of the waiting work as fits in ms milliseconds. */
  work(ms = Infinity) { const until = performance.now() + ms; while (this.chores.length) { if (this.chores[0].next().done) this.chores.shift(); if (performance.now() > until) return } }
  add(k: string, b: Block) { whole(this.take(k, b)) }
  private *take(k: string, b: Block): Generator<void> {
    this.fresh.set(k, yield* this.city.loading(b)); this.state.set(k, 'here')
    for (const q of this.around(k)) if (!this.ready.has(q) && this.state.get(q) === 'here' && this.around(q).every((n) => this.state.get(n) === 'here')) { const g = this.onReady(q, this.fresh.get(q)!); if (g) yield* g; this.ready.add(q); this.fresh.delete(q) }
    this.settle()
  }
}
