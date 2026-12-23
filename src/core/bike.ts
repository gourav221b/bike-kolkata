import type { City } from './city'

export interface BikeInput { pedal: number; brake: number; steer: number; sprint: boolean }
export type KindId = 'cycle' | 'jupiter' | 'vino' | 'vespa' | 'ola'
export interface Kind {
  id: KindId; name: string; mass: number; top: number; fast: number; pull: number; hard: number; brake: number; base: number; lock: number; nimble: number; front: number; back: number; grass: number; upset: number
  power: 'legs' | 'petrol' | 'battery'
  /** Petrol or charge used, against the usual. */ thirst: number
  /** What parcels and passengers pay, against the usual. */ parcels: number; fares: number
  /** The first knock does not hurt the parcel. */ padded: boolean
  /** How easily passengers are frightened, against the usual. */ jumpy: number
  /** How far behind the police must fall before they give up, against the usual. */ trail: number
  /** People cannot hear it coming. */ quiet: boolean
}
const SCOOTER = { power: 'petrol', thirst: 1, parcels: 1, fares: 1, padded: false, jumpy: 1, trail: 1, quiet: false } as const
/** Mass includes the rider. top and fast are m/s; upset is the sudden change of speed, in m/s, that throws you off. */
export const KINDS: Record<KindId, Kind> = {
  cycle: { ...SCOOTER, id: 'cycle', name: 'Cycle', mass: 88, top: 7.2, fast: 11, pull: 3, hard: 4.2, brake: 6.5, base: 1.12, lock: 0.62, nimble: 5.5, front: 0.78, back: 0.6, grass: 0.72, upset: 4.3, power: 'legs', quiet: true },
  jupiter: { ...SCOOTER, id: 'jupiter', name: 'TVS Jupiter', mass: 180, top: 12.5, fast: 19.5, pull: 3.4, hard: 4.4, brake: 7.6, base: 1.28, lock: 0.6, nimble: 4.6, front: 0.72, back: 0.68, grass: 0.5, upset: 5, parcels: 1.25, padded: true },
  vino: { ...SCOOTER, id: 'vino', name: 'Yamaha Vino', mass: 152, top: 11.5, fast: 17, pull: 3.7, hard: 4.7, brake: 8.4, base: 1.16, lock: 0.7, nimble: 6.4, front: 0.66, back: 0.6, grass: 0.5, upset: 4.7, thirst: 0.5, trail: 0.6 },
  vespa: { ...SCOOTER, id: 'vespa', name: 'Vespa LX 125', mass: 192, top: 12.5, fast: 20, pull: 3.1, hard: 4.1, brake: 7.6, base: 1.27, lock: 0.6, nimble: 4.7, front: 0.7, back: 0.66, grass: 0.48, upset: 5.1, fares: 1.5, jumpy: 0.5 },
  ola: { ...SCOOTER, id: 'ola', name: 'Ola electric', mass: 205, top: 14, fast: 24, pull: 4.7, hard: 6.6, brake: 8.4, base: 1.34, lock: 0.57, nimble: 4.6, front: 0.74, back: 0.7, grass: 0.46, upset: 5.2, power: 'battery', quiet: true },
}
const FALL = 0.42, LIE = 1.5, RISE = 0.75

/** Two wheels and a rider: slow to start, happy to roll, leans into turns, and falls over if you hit things hard enough. */
export class Bike {
  x = 0; z = 0; y = 0
  heading = 0 // 0 faces north (-z), growing clockwise
  speed = 0; steer = 0; lean = 0; pitch = 0
  crank = 0; wheel = 0; travelled = 0
  bump = 0 // how hard we just hit something, 0 to 1
  surface: 'road' | 'walk' | 'grass' = 'road'
  kind = KINDS.cycle
  kx = 0; kz = 0 // sideways slide, m/s
  spin = 0 // yaw thrown in by a knock, rad/s
  wobble = 0 // how unsteady, 0 to 1
  down = 0 // seconds since a fall began; 0 when riding
  side = 1; tumble = 0 // which way it went over, and how far: 0 upright, 1 flat
  water = 0 // how deep the water is, 0 to 1
  grip = 1 // brakes in the wet
  boost = 1 // a cheat
  wall = 0 // change of speed from the wall hit in this step

  constructor(private city: City) {}
  place(x: number, z: number, heading: number, y = 0) {
    this.x = x; this.z = z; this.heading = heading; this.speed = this.steer = this.lean = this.bump = this.kx = this.kz = this.spin = this.wobble = this.down = this.tumble = 0
    this.y = this.city.height(x, z, y)
  }
  get vx() { return Math.sin(this.heading) * this.speed + this.kx }
  get vz() { return -Math.cos(this.heading) * this.speed + this.kz }
  /** The points that can touch things: the front wheel, the rider and the back wheel. a is metres ahead of the middle. */
  *body() { const s = Math.sin(this.heading), c = Math.cos(this.heading); for (const [a, r] of [[this.kind.front, 0.3], [0, 0.4], [-this.kind.back, 0.26]]) yield { a, r, x: this.x + s * a, z: this.z - c * a } }

  /**
   * Exchanges momentum with something touched at a point a metres ahead of the middle.
   * (nx, nz) points from it towards the bike. m is its mass (Infinity for a wall) and (ox, oz) its velocity.
   * Returns the push in kg m/s, to hand back to the other side.
   */
  knock(a: number, nx: number, nz: number, m: number, ox = 0, oz = 0, bounce = 0.2) {
    const M = this.kind.mass, I = M * 0.42, rx = Math.cos(this.heading), rz = Math.sin(this.heading), arm = a * (nx * rx + nz * rz)
    const vn = -((this.vx - ox) * nx + (this.vz - oz) * nz) - this.spin * arm; if (vn <= 0) return 0
    const j = ((1 + (vn > 1.5 ? bounce : 0)) * vn) / (1 / M + 1 / m + (arm * arm) / I), dv = j / M
    let vx = this.vx + nx * dv, vz = this.vz + nz * dv
    const tx = -nz, tz = nx, vt = (vx - ox) * tx + (vz - oz) * tz, rub = Math.sign(vt) * Math.min(Math.abs(vt), dv * 0.25); vx -= tx * rub; vz -= tz * rub // scraping along it
    const s = Math.sin(this.heading), c = Math.cos(this.heading); this.speed = vx * s - vz * c; this.kx = vx - s * this.speed; this.kz = vz + c * this.speed
    this.spin += Math.max(-5, Math.min(5, (arm * j) / I)); this.bump = Math.max(this.bump, Math.min(1, dv / 6)); this.wobble = Math.min(1, this.wobble + dv / 5)
    if (dv > this.kind.upset && !this.down) this.fall(Math.sign(nx * rx + nz * rz) || Math.sign(this.spin) || 1)
    return j
  }
  /** Over we go. The bike slides on its side and the rider picks it up again. */
  fall(side: number) { this.down = 1e-3; this.side = side; const s = Math.sin(this.heading), c = Math.cos(this.heading); this.kx += s * this.speed; this.kz -= c * this.speed; this.speed = 0 }

  step(dt: number, i: BikeInput) {
    const c = this.city, K = this.kind, near = c.nearest(this.x, this.z, this.y); this.wall = 0
    this.surface = near && near.d < near.edge.w / 2 ? 'road' : near && near.d < near.edge.w / 2 + near.edge.walk ? 'walk' : 'grass'
    const on = this.down ? { pedal: 0, brake: 0, steer: 0, sprint: false } : i
    const top = (on.sprint ? K.fast : K.top) * (this.surface === 'grass' ? K.grass : 1) * (1 - this.water * 0.55) * this.boost
    if (on.pedal > 0) this.speed += Math.max(0, 1 - this.speed / top) * (on.sprint ? K.hard : K.pull) * this.boost ** 1.5 * on.pedal * dt
    const drag = 0.12 + this.speed * this.speed * 0.006 + (this.surface === 'grass' ? 0.5 : 0) + this.water * 2.6 * Math.min(1, Math.abs(this.speed) / 4)
    if (this.speed > 0) this.speed = Math.max(0, this.speed - drag * dt - on.brake * K.brake * this.grip * dt)
    if (on.brake > 0 && this.speed <= 0.02) this.speed = Math.max(-1.3, this.speed - 1.6 * on.brake * dt) // walk it backwards
    else if (this.speed < 0) this.speed = Math.min(0, this.speed + 3 * dt)

    if (near?.edge.y && !this.down) { const e = near.edge, on = Math.sin(this.heading) * near.dx - Math.cos(this.heading) * near.dz, rise = (c.at(e, Math.min(e.len, near.s + 2)).y - c.at(e, Math.max(0, near.s - 2)).y) / 4; if (Math.abs(this.speed) > 0.3 || on * rise < -0.02) this.speed -= 9.8 * 0.55 * rise * on * dt } // uphill and down

    const v = Math.abs(this.speed), limit = K.lock / (1 + v * v * 0.035)
    this.steer += (on.steer * limit - this.steer) * Math.min(1, dt * K.nimble)
    const yaw = (this.speed / K.base) * Math.tan(this.steer)
    this.heading += (yaw + this.spin) * dt; this.spin *= Math.exp(-dt * (this.down ? 3 : 7))
    this.wobble = Math.max(0, this.wobble - dt * 0.9)
    this.lean += (Math.atan((this.speed * yaw) / 9.8) - this.lean) * Math.min(1, dt * 6)

    // Tyres kill a sideways slide quickly; metal on tar takes longer.
    const slide = Math.hypot(this.kx, this.kz); if (slide > 0) { const k = Math.max(0, slide - (this.down ? (this.surface === 'grass' ? 7 : 5) : 11) * dt) / slide; this.kx *= k; this.kz *= k }
    const ox = this.x, oz = this.z
    this.x += this.vx * dt; this.z += this.vz * dt
    for (const b of this.body()) {
      const p = { x: b.x, z: b.z }; if (b.a < 0 && !this.down || !c.push(p, b.r, this.y)) continue
      const dx = p.x - b.x, dz = p.z - b.z, l = Math.hypot(dx, dz); if (l < 1e-5) continue
      this.x += dx; this.z += dz; this.wall = Math.max(this.wall, this.knock(b.a, dx / l, dz / l, Infinity) / K.mass)
    }
    { const p = { x: this.x, z: this.z }; if (c.keep(p, 0.6, this.y)) { const dx = p.x - this.x, dz = p.z - this.z, l = Math.hypot(dx, dz); if (l > 1e-5) { this.x = p.x; this.z = p.z; this.wall = Math.max(this.wall, this.knock(0, dx / l, dz / l, Infinity) / K.mass) } } }
    const [x0, z0, x1, z1] = c.bounds
    this.x = Math.max(x0, Math.min(x1, this.x)); this.z = Math.max(z0, Math.min(z1, this.z))
    if (this.y < 0.5 && c.isWater(this.x, this.z)) { this.x = ox; this.z = oz; this.speed = this.kx = this.kz = 0 }

    if (this.down) {
      this.down += dt; const up = this.down - FALL - LIE
      this.tumble = up > 0 ? 1 - ease(up / RISE) : Math.min(1, (this.down / FALL) ** 2)
      if (up > 0 && Math.hypot(this.kx, this.kz) > 0.2) this.down -= dt // not before it stops sliding
      if (up >= RISE) { this.down = this.tumble = this.kx = this.kz = this.spin = 0 }
    }

    const y = c.height(this.x, this.z, this.y), was = this.y
    this.y += (y - this.y) * Math.min(1, dt * 14)
    this.pitch += ((this.y - was) / Math.max(dt, 1e-3) * 0.05 - this.pitch) * Math.min(1, dt * 8)
    this.bump = Math.max(0, this.bump - dt * 2.2)
    if (on.pedal > 0 && this.speed > 0) this.crank += (this.speed / 5.2) * Math.PI * 2 * dt * 0.95
    this.wheel += (this.speed / 0.34) * dt; this.travelled += v * dt
  }
}
const ease = (t: number) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t) }
