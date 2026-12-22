import type { City } from './city'

export interface BikeInput { pedal: number; brake: number; steer: number; sprint: boolean }

/** A heavy steel roadster: slow to start, happy to roll, leans into turns. */
export class Bike {
  x = 0; z = 0; y = 0
  heading = 0 // 0 faces north (-z), growing clockwise
  speed = 0; steer = 0; lean = 0; pitch = 0
  crank = 0; wheel = 0; travelled = 0
  bump = 0 // how hard we just hit something, 0 to 1
  surface: 'road' | 'walk' | 'grass' = 'road'

  constructor(private city: City) {}
  place(x: number, z: number, heading: number) {
    this.x = x; this.z = z; this.heading = heading; this.speed = this.steer = this.lean = this.bump = 0
    this.y = this.city.height(x, z)
  }
  step(dt: number, i: BikeInput) {
    const c = this.city, near = c.nearest(this.x, this.z)
    this.surface = near && near.d < near.edge.w / 2 ? 'road' : near && near.d < near.edge.w / 2 + near.edge.walk ? 'walk' : 'grass'
    const top = (i.sprint ? 11 : 7.2) * (this.surface === 'grass' ? 0.72 : 1)
    if (i.pedal > 0) this.speed += Math.max(0, 1 - this.speed / top) * (i.sprint ? 4.2 : 3) * i.pedal * dt
    const drag = 0.12 + this.speed * this.speed * 0.006 + (this.surface === 'grass' ? 0.5 : 0)
    if (this.speed > 0) this.speed = Math.max(0, this.speed - drag * dt - i.brake * 6.5 * dt)
    if (i.brake > 0 && this.speed <= 0.02) this.speed = Math.max(-1.3, this.speed - 1.6 * i.brake * dt) // walk it backwards
    else if (this.speed < 0) this.speed = Math.min(0, this.speed + 3 * dt)

    const v = Math.abs(this.speed), limit = 0.62 / (1 + v * v * 0.035)
    this.steer += (i.steer * limit - this.steer) * Math.min(1, dt * 5.5)
    const yaw = (this.speed / 1.12) * Math.tan(this.steer)
    this.heading += yaw * dt
    this.lean += (Math.atan((this.speed * yaw) / 9.8) - this.lean) * Math.min(1, dt * 6)

    const ox = this.x, oz = this.z
    this.x += Math.sin(this.heading) * this.speed * dt; this.z -= Math.cos(this.heading) * this.speed * dt
    if (c.push(this, 0.45)) {
      const moved = ((this.x - ox) * Math.sin(this.heading) - (this.z - oz) * Math.cos(this.heading)) / dt
      const lost = this.speed - moved
      if (this.speed > 0 && lost > 0.5) { this.bump = Math.max(this.bump, Math.min(1, lost / 6)); this.speed = Math.max(0, moved) * 0.96 }
    }
    const [x0, z0, x1, z1] = c.bounds
    this.x = Math.max(x0, Math.min(x1, this.x)); this.z = Math.max(z0, Math.min(z1, this.z))
    if (c.isWater(this.x, this.z)) { this.x = ox; this.z = oz; this.speed = 0 }

    const y = c.height(this.x, this.z), was = this.y
    this.y += (y - this.y) * Math.min(1, dt * 14)
    this.pitch += ((this.y - was) / Math.max(dt, 1e-3) * 0.05 - this.pitch) * Math.min(1, dt * 8)
    this.bump = Math.max(0, this.bump - dt * 2.2)
    if (i.pedal > 0 && this.speed > 0) this.crank += (this.speed / 5.2) * Math.PI * 2 * dt * 0.95
    this.wheel += (this.speed / 0.34) * dt; this.travelled += v * dt
  }
}
