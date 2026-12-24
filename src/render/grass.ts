// Blades of grass standing round the rider on the Maidan and in the parks. Beyond them the ground is only a picture.
import * as THREE from 'three'
import type { City } from '../core/city'
import { hash } from '../core/city'
import { U } from './materials'
import { send, view } from './view'

/** The green is planted in squares of this many metres, each worked out once. */
const PLOT = 6
export class Grass {
  mesh: THREE.InstancedMesh; private plots = new Map<string, Float32Array | null>(); private at = { x: 1e9, z: 1e9, yaw: 9 }; private spot: THREE.InstancedBufferAttribute
  constructor(private city: City, private reach: number, private thick: number) {
    const pos: number[] = [], up: number[] = [], n = 6
    for (let i = 0; i < n; i++) { const a = i * 2.4, r = 0.02 + hash(i * 3.3) * 0.14, x = Math.cos(a) * r, z = Math.sin(a) * r, h = 0.045 + hash(i * 7.1) * 0.06, w = 0.006 + hash(i * 5.7) * 0.003, b = i * 2.4 + 1.1 + hash(i) * 2, dx = Math.cos(b), dz = Math.sin(b), lean = 0.02 + hash(i * 9.1) * 0.06; pos.push(x - dz * w, 0, z + dx * w, x + dz * w, 0, z - dx * w, x + dx * lean, h, z + dz * lean); for (const u of [0, 0, 1]) up.push(u, hash(i * 11.7)) }
    const g = new THREE.BufferGeometry(), max = Math.ceil(Math.PI * reach * reach * thick * 0.55); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aUp', new THREE.Float32BufferAttribute(up, 2)); this.spot = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); g.setAttribute('aSpot', this.spot)
    const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75, envMapIntensity: 0.8, transparent: true, depthWrite: false, forceSinglePass: true }) // drawn after the solid things, and left out of the contact shading, which would blacken it
    m.onBeforeCompile = (s) => {
      s.uniforms.uTime = U.time; s.uniforms.uReach = { value: reach }
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aUp; attribute vec4 aSpot; uniform float uTime,uReach; varying vec3 vBlade; varying float vHigh;
        float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }`)
        .replace('#include <begin_vertex>', `vec2 P=aSpot.xy; float away=distance(P,cameraPosition.xz),c=cos(aSpot.z),n=sin(aSpot.z); vec3 transformed=vec3(position.x*c-position.z*n,position.y,position.x*n+position.z*c);
          float dry=vn(P*.03+31.)*.65+vn(P*.16+7.)*.35,bare=smoothstep(.54,.62,dry); transformed*=vec3(aSpot.w)*vec3(1.+away*.07,1.,1.+away*.07); transformed.y*=(1.-bare)*smoothstep(uReach,uReach*.55,away)*(.75+.5*vn(P*.4));
          transformed.xz+=(vec2(sin(uTime*1.7+P.x*.6+P.y*.3),cos(uTime*1.3+P.y*.7))*.5+.35)*.035*aUp.x*aUp.x; transformed+=vec3(P.x,.08,P.y);
          float straw=smoothstep(.35,.8,dry*.7+aUp.y*.45); vBlade=mix(mix(vec3(.085,.14,.034),vec3(.19,.25,.065),aUp.y),mix(vec3(.24,.2,.095),vec3(.38,.32,.165),aUp.y),straw)*mix(vec3(.74,1.02,.58),vec3(1.05,1.05,.72),vn(P*.012)*.6+vn(P*.09)*.4); vHigh=aUp.x;`)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade; varying float vHigh;').replace('#include <color_fragment>', 'diffuseColor.rgb=vBlade*mix(.66,1.18,vHigh);').replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal); vec3 nonPerturbedNormal=normal;')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse+=directionalLights[0].color*sunSeen*diffuseColor.rgb*pow(saturate(dot(-geometryViewDir,directionalLights[0].direction)),3.)*vHigh*.5*RECIPROCAL_PI;')
    }
    this.mesh = new THREE.InstancedMesh(g, m, max); const one = new THREE.Matrix4(); for (let i = 0; i < max; i++) this.mesh.setMatrixAt(i, one); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.visible = false
  }
  private plant(i: number, j: number) {
    const c = this.city, x0 = i * PLOT, z0 = j * PLOT, mid = PLOT / 2; if (![[0, 0], [mid, mid], [PLOT, 0], [0, PLOT], [PLOT, PLOT]].some(([a, b]) => c.isGreen(x0 + a, z0 + b))) return null
    const near = c.nearest(x0 + mid, z0 + mid), clear = !near || near.d > near.edge.w / 2 + near.edge.walk + PLOT, whole = [[0, 0], [PLOT, 0], [0, PLOT], [PLOT, PLOT]].every(([a, b]) => c.isGreen(x0 + a, z0 + b)), n = Math.round(PLOT * PLOT * this.thick), out: number[] = []; let q = Math.abs(i * 7919 + j * 104729) % 65521 + 1; const R = () => hash(q++ * 2.71)
    for (let k = 0; k < n; k++) { const x = x0 + R() * PLOT, z = z0 + R() * PLOT, r = R() * 6.283, s = 0.7 + R() * 0.75; if (!whole && !c.isGreen(x, z)) continue; if (!clear) { const h = c.nearest(x, z); if (h && h.d < h.edge.w / 2 + h.edge.walk + 0.15) continue } out.push(x, z, r, s) }
    return out.length ? Float32Array.from(out) : null
  }
  update(x: number, y: number, z: number) {
    if (Math.hypot(x - this.at.x, z - this.at.z) < 2 && Math.abs(Math.atan2(Math.sin(view.yaw - this.at.yaw), Math.cos(view.yaw - this.at.yaw))) < 0.12) return; this.at = { x, z, yaw: view.yaw }
    let n = 0; const a = this.spot.array as Float32Array, R = this.reach, i0 = Math.floor((x - R) / PLOT), i1 = Math.floor((x + R) / PLOT), j0 = Math.floor((z - R) / PLOT), j1 = Math.floor((z + R) / PLOT)
    if (y < 1.5) for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cx = (i + 0.5) * PLOT, cz = (j + 0.5) * PLOT; if (Math.hypot(cx - x, cz - z) > R + PLOT * 0.6 || !view.sees(cx, 0.2, cz, PLOT * 0.75 + 2.5)) continue
      const k = `${i},${j}`; let p = this.plots.get(k); if (p === undefined) { p = this.plant(i, j); this.plots.set(k, p) } if (!p) continue; const room = a.length - n * 4; if (room < p.length) break; a.set(p, n * 4); n += p.length / 4
    }
    if (this.plots.size > 3000) this.plots.clear(); this.mesh.count = n; this.mesh.visible = n > 0; if (n) send(this.spot, n)
  }
}
