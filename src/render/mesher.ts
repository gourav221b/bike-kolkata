import * as THREE from 'three'

const C = new THREE.Color(), V = new THREE.Vector3(), N = new THREE.Vector3(), M3 = new THREE.Matrix3()
export type Col = number | string

/** Collects simple shapes into one mesh. Colours are per vertex; uv (0,0) is plain. */
export class Mesher {
  pos: number[] = []; nor: number[] = []; col: number[] = []; uv: number[] = []; idx: number[] = []
  m = new THREE.Matrix4(); private stack: THREE.Matrix4[] = []
  /** Below 1, round shapes use fewer sides. */
  detail = 1
  /** Lay texture round tubes, for bark. */
  wrap = false
  glow = 0; extra: number[] = [] // per-vertex light, used after dark
  get count() { return this.pos.length / 3 }
  push(x = 0, y = 0, z = 0, ry = 0, s = 1) {
    this.stack.push(this.m.clone())
    this.m.multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, s, s)))
    return this
  }
  rot(axis: 'x' | 'y' | 'z', a: number) { this.m.multiply(new THREE.Matrix4()[axis === 'x' ? 'makeRotationX' : axis === 'y' ? 'makeRotationY' : 'makeRotationZ'](a)); return this }
  pop() { this.m = this.stack.pop()!; return this }
  v(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = 0, w = 0) {
    V.set(x, y, z).applyMatrix4(this.m); this.pos.push(V.x, V.y, V.z)
    N.set(nx, ny, nz).applyMatrix3(M3.setFromMatrix4(this.m)).normalize(); this.nor.push(N.x, N.y, N.z)
    this.col.push(C.r, C.g, C.b); this.uv.push(u, w); this.extra.push(this.glow)
    return this.count - 1
  }
  color(c: Col, k = 1) { C.set(c).multiplyScalar(k); return this }
  quad(a: number[], b: number[], c: number[], d: number[], uv?: number[]) {
    const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], f = [d[0] - a[0], d[1] - a[1], d[2] - a[2]]
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]]
    const u = uv ?? [0, 0, 0, 0], q = uv ? [[u[0], u[1]], [u[2], u[1]], [u[2], u[3]], [u[0], u[3]]] : [[0, 0], [0, 0], [0, 0], [0, 0]]
    const i = this.count;[a, b, c, d].forEach((p, k) => this.v(p[0], p[1], p[2], n[0], n[1], n[2], q[k][0], q[k][1]))
    this.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); return this
  }
  /** Box centred on x,z and standing on y. */
  box(w: number, h: number, d: number, x = 0, y = 0, z = 0, taper = 1) {
    const a = w / 2, b = d / 2, e = a * taper, f = b * taper, t = y + h
    const p = [[x - a, y, z + b], [x + a, y, z + b], [x + a, y, z - b], [x - a, y, z - b], [x - e, t, z + f], [x + e, t, z + f], [x + e, t, z - f], [x - e, t, z - f]]
    this.quad(p[0], p[1], p[5], p[4]).quad(p[1], p[2], p[6], p[5]).quad(p[2], p[3], p[7], p[6]).quad(p[3], p[0], p[4], p[7])
    return this.quad(p[4], p[5], p[6], p[7]).quad(p[3], p[2], p[1], p[0])
  }
  /** Turned shape: [radius, height] pairs from the bottom up. */
  lathe(prof: number[][], seg = 16, x = 0, y = 0, z = 0, flat = false) {
    seg = Math.max(4, Math.round(seg * this.detail))
    for (let k = 0; k + 1 < prof.length; k++) {
      const [r0, y0] = prof[k], [r1, y1] = prof[k + 1]
      const pv = prof[k - 1], nx = prof[k + 2]
      const seg2 = (a: number[], b: number[]) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l] }
      const n = seg2(prof[k], prof[k + 1])
      const soft = (o?: number[]) => o && n[0] * o[0] + n[1] * o[1] > 0.75 ? [(n[0] + o[0]) / 2, (n[1] + o[1]) / 2] : n
      const n0 = flat ? n : soft(pv && seg2(pv, prof[k])), n1 = flat ? n : soft(nx && seg2(prof[k + 1], nx)), base = this.count
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a)
        this.v(x + c * r0, y + y0, z + s * r0, c * n0[0], n0[1], s * n0[0]); this.v(x + c * r1, y + y1, z + s * r1, c * n1[0], n1[1], s * n1[0])
      }
      for (let i = 0; i < seg; i++) { const o = base + i * 2; if (r0 > 1e-4) this.idx.push(o, o + 1, o + 2); if (r1 > 1e-4) this.idx.push(o + 1, o + 3, o + 2) }
    }
    return this
  }
  cyl(r: number, h: number, x = 0, y = 0, z = 0, seg = 10, r2 = r) { return this.lathe([[r, 0], [r2, h], [0, h]], seg, x, y, z) }
  ball(rx: number, ry: number, rz: number, x = 0, y = 0, z = 0, seg = 12, rows = 8) {
    seg = Math.max(4, Math.round(seg * this.detail)); rows = Math.max(3, Math.round(rows * this.detail))
    const base = this.count
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= seg; i++) {
      const p = (j / rows) * Math.PI, a = (i / seg) * Math.PI * 2, sx = Math.sin(p) * Math.cos(a), sy = -Math.cos(p), sz = Math.sin(p) * Math.sin(a)
      this.v(x + sx * rx, y + sy * ry, z + sz * rz, sx / rx, sy / ry, sz / rz)
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const o = base + j * (seg + 1) + i, u = o + seg + 1; this.idx.push(o, u, o + 1, o + 1, u, u + 1) }
    return this
  }
  /** Tube through points. */
  tube(pts: number[][], r: number | number[], seg = 8, cap = true) {
    seg = Math.max(3, Math.round(seg * this.detail))
    const up = new THREE.Vector3(), t = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), base = this.count
    a.set(0, 0, 0)
    let far = 0
    pts.forEach((p, k) => {
      if (k) far += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]) / 1.6
      const q0 = pts[Math.max(0, k - 1)], q1 = pts[Math.min(pts.length - 1, k + 1)]
      t.set(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).normalize()
      if (!k) { up.set(0, 1, 0); if (Math.abs(t.y) > 0.9) up.set(1, 0, 0); a.crossVectors(up, t).normalize() } else a.addScaledVector(t, -a.dot(t)).normalize()
      b.crossVectors(t, a); const R = typeof r === 'number' ? r : r[k]
      for (let i = 0; i <= seg; i++) { const g = (i / seg) * Math.PI * 2, c = Math.cos(g), s = Math.sin(g), nx = a.x * c + b.x * s, ny = a.y * c + b.y * s, nz = a.z * c + b.z * s; this.v(p[0] + nx * R, p[1] + ny * R, p[2] + nz * R, nx, ny, nz, this.wrap ? (i / seg) * 2 : 0, this.wrap ? far : 0) }
    })
    for (let k = 0; k + 1 < pts.length; k++) for (let i = 0; i < seg; i++) { const o = base + k * (seg + 1) + i, u = o + seg + 1; this.idx.push(o, o + 1, u, o + 1, u + 1, u) }
    if (cap) for (const k of [0, pts.length - 1]) {
      const p = pts[k], q = pts[k ? k - 1 : 1], n = [p[0] - q[0], p[1] - q[1], p[2] - q[2]], c = this.v(p[0], p[1], p[2], n[0], n[1], n[2])
      const ring: number[] = []
      for (let i = 0; i <= seg; i++) { const o = (base + k * (seg + 1) + i) * 3; const id = this.count; this.pos.push(this.pos[o], this.pos[o + 1], this.pos[o + 2]); this.nor.push(...this.nor.slice(c * 3, c * 3 + 3)); this.col.push(C.r, C.g, C.b); this.uv.push(0, 0); this.extra.push(this.glow); ring.push(id) }
      for (let i = 0; i < seg; i++) k ? this.idx.push(c, ring[i], ring[i + 1]) : this.idx.push(c, ring[i + 1], ring[i])
    }
    return this
  }
  build() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('aGlow', new THREE.Float32BufferAttribute(this.extra, 1))
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1)); g.computeBoundingSphere()
    return g
  }
}
