// Keeping the ride smooth: drawing between the fixed steps of the ride, and drawing less finely only for as long as it is needed.

type Bag = Record<string, number>
/** Beyond this many metres in one step something was put somewhere else, not moved. */
const JUMP = 4, TAU = Math.PI * 2
/**
 * The ride is worked out 60 times a second, but screens refresh when they like. This remembers where things were one step ago,
 * and moves them to where they would be at the moment of the picture, then puts them back.
 */
export class Between<T extends object> {
  private was = new WeakMap<T, Float64Array>(); private now = new Map<T, Float64Array>(); private pool: Float64Array[] = []
  /** line: plain numbers, starting with x and z if they have a place. turn: angles, which take the short way round. */
  constructor(private line: (keyof T & string)[], private turn: (keyof T & string)[] = []) {}
  /** Call before each step. */
  mark(list: Iterable<T>) { const L = this.line, A = this.turn, n = L.length; for (const o of list) { let w = this.was.get(o); if (!w) this.was.set(o, (w = new Float64Array(n + A.length))); const b = o as unknown as Bag; for (let i = 0; i < n; i++) w[i] = b[L[i]]; for (let i = 0; i < A.length; i++) w[n + i] = b[A[i]] } }
  /** k is how far the picture is from the last step to the next: 0 to 1. */
  blend(list: Iterable<T>, k: number) {
    const L = this.line, A = this.turn, n = L.length
    for (const o of list) {
      const w = this.was.get(o); if (!w) continue; const b = o as unknown as Bag; if (Math.abs(b[L[0]] - w[0]) + Math.abs(b[L[1]] - w[1]) > JUMP) continue
      const keep = this.pool.pop() ?? new Float64Array(n + A.length); this.now.set(o, keep)
      for (let i = 0; i < n; i++) { const v = (keep[i] = b[L[i]]); b[L[i]] = w[i] + (v - w[i]) * k }
      for (let i = 0; i < A.length; i++) { const v = (keep[n + i] = b[A[i]]); let d = (v - w[n + i]) % TAU; if (d > Math.PI) d -= TAU; else if (d < -Math.PI) d += TAU; b[A[i]] = w[n + i] + d * k }
    }
  }
  /** Puts everything back where the ride left it. */
  restore() { const L = this.line, A = this.turn, n = L.length; for (const [o, keep] of this.now) { const b = o as unknown as Bag; for (let i = 0; i < n; i++) b[L[i]] = keep[i]; for (let i = 0; i < A.length; i++) b[A[i]] = keep[n + i]; this.pool.push(keep) } this.now.clear() }
}

/** The same easing whatever the frame rate: the share of the way to go in dt seconds, at `rate` per second. */
export const ease = (rate: number, dt: number) => 1 - Math.exp(-rate * dt)

/**
 * Watches how long frames take and says how finely to draw, from `low` to 1. It drops at once when the machine cannot keep up,
 * climbs back when it can, and waits longer before trying again each time that turns out to be too much.
 */
export class Governor {
  scale = 1; /** Luxuries given up, 0 to 3, once drawing more coarsely is not enough. */ thrift = 0
  private late = 0; private calm = 0; private wait = 5; private raised = 1e9; private mean = 1 / 60; private before = 0; private vain = 0
  constructor(private low = 0.6, private aim = 1 / 60) {}
  frame(dt: number) {
    if (dt > 0.25) return; this.raised += dt; this.mean += (dt - this.mean) * 0.06 // longer than that is a pause, not a slow frame
    // One long frame is a hiccup. Several in a row mean there is too much to draw.
    if (dt > this.aim * 1.35) { this.late += dt; this.calm = Math.max(0, this.calm - dt * 4) } else { this.late = Math.max(0, this.late - dt * 1.5); this.calm += dt }
    if (this.late > 0.35) {
      this.late = 0; this.calm = 0
      // If drawing less has not helped, the screen or the battery saver is holding it back, so give the detail back and settle for that.
      if (this.before && this.mean > this.before * 0.93) { if (++this.vain >= 3) { this.scale = 1; this.thrift = 0; this.aim = Math.max(this.aim, this.mean * 1.05); this.before = this.vain = 0; return } } else this.vain = 0; this.before = this.mean
      if (this.raised < 6) this.wait = Math.min(90, this.wait * 2.5); if (this.scale > this.low + 0.01) this.scale = Math.max(this.low, this.scale * 0.88); else this.thrift = Math.min(3, this.thrift + 1); return
    }
    if (this.calm > this.wait) { this.calm = 0; if (this.thrift) { this.thrift--; this.raised = 0 } else if (this.scale < 1) { this.scale = Math.min(1, this.scale + 0.06); this.raised = 0 } }
  }
}
