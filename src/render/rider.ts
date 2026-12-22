import * as THREE from 'three'
import type { Bike } from '../core/bike'
import { Mesher } from './mesher'

/** What you see looking down: a black roadster, rod brakes, a brass-domed bell and your own two hands. */
export class RiderView {
  group = new THREE.Group(); private bars = new THREE.Group(); private bell: THREE.Object3D; private wheel: THREE.Mesh; private ding = 0; private knees: THREE.Mesh[] = []; private hands: THREE.Mesh[] = []
  lamp = new THREE.SpotLight('#ffe2b0', 0, 34, 0.5, 0.7, 1.4)
  constructor() {
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.05, envMapIntensity: 1 }), chrome = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.2, metalness: 0.92, envMapIntensity: 1.5 }), cloth = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88 })
    const add = (m: Mesher, k: THREE.Material, to: THREE.Object3D) => { const o = new THREE.Mesh(m.build(), k); o.castShadow = o.receiveShadow = true; to.add(o); return o }
    // Local frame: -z is ahead, the steering axis is the origin of `bars`.
    const c = new Mesher(); c.color('#e8eaea'); c.tube([[0, -0.2, 0.05], [0, 0.0, 0.01], [0, 0.06, -0.03]], 0.014, 10); const bar = [[0, 0.06, -0.03], [0.1, 0.066, -0.045], [0.2, 0.082, -0.03], [0.262, 0.088, 0.03], [0.284, 0.08, 0.11], [0.292, 0.066, 0.26]]
    const curve = (s: number) => new THREE.CatmullRomCurve3(bar.map(([x, y, z]) => new THREE.Vector3(x * s, y, z))).getPoints(26).map((p) => [p.x, p.y, p.z]); for (const s of [-1, 1]) { c.tube(curve(s), 0.0115, 12); const b = curve(s).map(([x, y, z]) => [x * 0.985, y - 0.034, z - 0.004]).slice(5); c.tube(b, 0.0045, 7); c.tube([[s * 0.08, 0.02, -0.04], b[0]], 0.0045, 7); c.tube([[s * 0.05, 0.02, -0.035], [s * 0.05, -0.34, -0.12]], 0.004, 6) } c.tube([[-0.09, 0.02, -0.04], [0.09, 0.02, -0.04]], 0.005, 7); c.lathe([[0.02, 0], [0.022, 0.012], [0.014, 0.024], [0, 0.027]], 14, 0, 0.066, -0.03); add(c, chrome, this.bars)
    const g = new Mesher(); g.color('#171717'); for (const s of [-1, 1]) g.tube([[s * 0.287, 0.075, 0.15], [s * 0.291, 0.069, 0.22], [s * 0.293, 0.063, 0.29]], [0.0165, 0.018, 0.0175], 12); g.color('#101113').tube([[0, -0.6, 0.18], [0, -0.16, 0.045]], 0.019, 10); g.push(0, -0.04, -0.13); g.rot('x', Math.PI / 2); g.lathe([[0, -0.1], [0.035, -0.085], [0.052, -0.04], [0.056, 0]].reverse(), 18); g.pop(); g.color('#cfa23a').box(0.05, 0.03, 0.002, 0, -0.105, 0.052); add(g, mat, this.bars)
    // Headlamp rim faces forward; the bell sits by the left thumb.
    const bl = new Mesher(); bl.color('#f0d9a0').lathe([[0.029, 0], [0.0285, 0.007], [0.025, 0.016], [0.015, 0.024], [0.004, 0.027], [0.004, 0.031], [0, 0.032]], 24); bl.color('#d7dada').lathe([[0.02, -0.014], [0.026, -0.002]], 18).box(0.036, 0.004, 0.009, 0.03, -0.007, 0.012); this.bell = new THREE.Group(); add(bl, chrome, this.bell); this.bell.position.set(-0.172, 0.098, -0.034); this.bell.rotation.set(0.25, 0, 0.12); this.bars.add(this.bell)
    for (const s of [-1, 1]) this.hands.push(add(hand(s), cloth, this.bars))
    // Front wheel, mudguard and the brass badge.
    const f = new Mesher(), arc = (r: number, a0: number, a1: number, n: number) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [0, Math.sin(a) * r, -Math.cos(a) * r] }); f.push(0, -0.77, -0.34); f.color('#121315'); for (const x of [-0.018, -0.006, 0.006, 0.018]) f.tube(arc(0.375, -0.25, 2.5, 26).map(([, y, z]) => [x, y - Math.abs(x) * 0.35, z]), 0.0085, 6); f.color('#e9e3cf').tube(arc(0.386, -0.25, 2.5, 26), 0.0035, 5); f.pop(); for (const s of [-1, 1]) f.color('#121315').tube([[s * 0.035, -0.3, -0.05], [s * 0.05, -0.5, -0.16], [s * 0.055, -0.77, -0.34]], 0.012, 8); add(f, mat, this.bars)
    const w = new Mesher(); w.color('#1a1b1c').tube(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 6.2832; return [0, Math.sin(a) * 0.335, Math.cos(a) * 0.335] }), 0.019, 8, false); w.color('#d8dbdb').tube(Array.from({ length: 41 }, (_, i) => { const a = (i / 40) * 6.2832; return [0, Math.sin(a) * 0.31, Math.cos(a) * 0.31] }), 0.009, 6, false); w.color('#b9bdbd'); for (let i = 0; i < 32; i++) { const a = (i / 32) * 6.2832; w.tube([[i % 2 ? 0.018 : -0.018, 0, 0], [0, Math.sin(a) * 0.31, Math.cos(a) * 0.31]], 0.0013, 3, false) } this.wheel = add(w, mat, this.bars); this.wheel.position.set(0, -0.77, -0.34)
    this.bars.position.set(0, 1.17, -0.74); this.group.add(this.bars)
    const t = new Mesher(); t.color('#101113').tube([[0, 0.86, -0.42], [0, 0.84, 0.12]], 0.0165, 10).tube([[0, 0.7, -0.4], [0, 0.32, 0.0]], 0.019, 10); t.color('#d9b04a').box(0.034, 0.004, 0.22, 0, 0.862, -0.16); add(t, mat, this.group)
    for (const s of [-1, 1]) { const k = new Mesher(); k.color('#5b6472').tube([[s * 0.1, 0.92, 0.26], [s * 0.12, 0.88, 0.02], [s * 0.12, 0.84, -0.16]], [0.092, 0.08, 0.066], 14); k.color('#535c69').ball(0.068, 0.07, 0.07, s * 0.12, 0.835, -0.17, 14, 9); k.tube([[s * 0.12, 0.83, -0.17], [s * 0.12, 0.42, -0.06]], [0.063, 0.052], 12); this.knees.push(add(k, cloth, this.group)) }
    this.lamp.position.set(0, -0.02, -0.2); this.lamp.target.position.set(0, -1.1, -9); this.bars.add(this.lamp, this.lamp.target)
  }
  ring() { this.ding = 1 }
  update(b: Bike, dt: number, t: number, look: number) {
    this.hands.forEach((h) => { h.visible = Math.abs(look) < 1.05 })
    const v = Math.abs(b.speed), shake = b.surface === 'road' ? 0.0008 : 0.0026; this.group.position.set(b.x, b.y + (Math.sin(t * 31) + Math.sin(t * 47)) * shake * Math.min(1, v / 5), b.z); this.group.rotation.set(b.pitch, -b.heading, -b.lean, 'YXZ'); this.bars.rotation.y = -b.steer * 1.05; this.wheel.rotation.x = -b.wheel
    this.knees.forEach((k, i) => { const a = b.crank + i * Math.PI; k.position.y = Math.sin(a) * 0.075 - 0.09; k.position.z = Math.cos(a) * 0.03 + 0.05 }); this.ding = Math.max(0, this.ding - dt * 2.4); this.bell.rotation.z = 0.12 + Math.sin(this.ding * 40) * this.ding * 0.12
  }
}
function hand(s: number) {
  const m = new Mesher(), sk = '#8a5a3c', dk = '#7c4e33', wx = s * 0.291, wy = 0.069, wz = 0.215; m.color(sk)
  const palm = m.count; m.ball(0.031, 0.019, 0.047, wx - s * 0.004, wy + 0.022, wz + 0.012, 16, 10); for (let i = palm; i < m.count; i++) if (m.pos[i * 3 + 1] > wy + 0.036) m.pos[i * 3 + 1] = wy + 0.036 + (m.pos[i * 3 + 1] - wy - 0.036) * 0.55
  for (let f = 0; f < 4; f++) { const z = wz - 0.032 + f * 0.0205, l = [0.95, 1.05, 1, 0.85][f], r = [0.0094, 0.0098, 0.0094, 0.0083][f], K = [[-0.012, 0.031], [0.014, 0.0335], [0.031, 0.017], [0.0305, -0.007], [0.013, -0.024], [-0.006, -0.0235]], pts = new THREE.CatmullRomCurve3(K.map(([x, y]) => new THREE.Vector3(wx + s * x * l, wy + y * l, z))).getPoints(14).map((p) => [p.x, p.y, p.z]); m.color(sk); m.tube(pts, pts.map((_, i) => r * (1 - i * 0.012 + (i === 4 || i === 8 ? 0.06 : 0))), 10); m.color(dk).ball(r * 1.04, r * 0.8, r * 1.02, wx + s * 0.0145 * l, wy + 0.0345 * l, z, 9, 6) }
  m.color(sk); const th = new THREE.CatmullRomCurve3([[-0.016, 0.026, 0.016], [-0.031, 0.02, -0.012], [-0.031, 0.006, -0.038], [-0.02, -0.004, -0.056]].map(([x, y, z]) => new THREE.Vector3(wx + s * x, wy + y, wz + z))).getPoints(10).map((p) => [p.x, p.y, p.z]); m.tube(th, th.map((_, i) => 0.0128 - i * 0.00035), 10); m.color('#c79a80').box(0.009, 0.002, 0.011, wx - s * 0.0215, wy + 0.0065, wz - 0.052)
  m.color(sk).tube([[wx - s * 0.002, wy + 0.022, wz + 0.038], [wx - s * 0.006, wy + 0.026, wz + 0.09], [wx - s * 0.012, wy + 0.03, wz + 0.13]], [0.0245, 0.0225, 0.026], 14)
  // Hand-knitted winter sweater, and a red thread on the right wrist.
  const kn = '#7a2430'; m.color('#5f1a25').tube([[wx - s * 0.009, wy + 0.028, wz + 0.108], [wx - s * 0.012, wy + 0.031, wz + 0.142]], [0.033, 0.034], 16); m.color(kn).tube([[wx - s * 0.011, wy + 0.031, wz + 0.135], [wx - s * 0.02, wy + 0.055, wz + 0.26], [wx - s * 0.04, wy + 0.13, wz + 0.44], [wx - s * 0.06, wy + 0.26, wz + 0.56]], [0.037, 0.046, 0.055, 0.062], 18); if (s > 0) m.color('#c4281c').tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * 6.2832; return [wx - 0.005 + Math.cos(a) * 0.0245, wy + 0.025 + Math.sin(a) * 0.0245, wz + 0.083] }), 0.0022, 5, false); else { m.color('#cfd2d2').cyl(0.017, 0.008, wx + 0.004, wy + 0.046, wz + 0.08, 18); m.color('#f3efe2').cyl(0.0145, 0.0095, wx + 0.004, wy + 0.046, wz + 0.08, 18); m.color('#3a2418').tube(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * 6.2832; return [wx + 0.004 + Math.cos(a) * 0.0255, wy + 0.025 + Math.sin(a) * 0.0255, wz + 0.08] }), 0.0065, 6, false) }
  return m
}
