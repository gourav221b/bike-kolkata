// The police motorbike's boxes and beacon, and the mirror you watch him in.
import * as THREE from 'three'
import { solidMaterial } from './materials'
import { Mesher } from './mesher'
import { BN } from './paint'
import type { Look } from './vehicles'

/** What turns a motorbike into a police one: white boxes with the word on them, and a beacon on a stalk. */
export function policeKit(): Look {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d')!; g.fillStyle = '#f7f7f2'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#b3202c'; g.fillRect(0, 196, 512, 36); g.fillStyle = '#12336e'; g.fillRect(0, 0, 512, 128); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `700 92px ${BN}`; g.fillText('পুলিশ', 128, 70, 230); g.fillText('POLICE', 384, 72, 236)
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = new Mesher(), W = [0.02, 0.3, 0.02, 0.3], label = (u: number) => [u, 0.52, u + 0.5, 0.98], uv = () => { for (let i = 0; i < m.uv.length; i += 2) if (!m.uv[i] && !m.uv[i + 1]) { m.uv[i] = W[0]; m.uv[i + 1] = W[1] } }
  m.color('#f4f4ef'); for (const s of [-1, 1]) m.box(0.13, 0.3, 0.42, s * 0.24, 0.42, -0.62); m.box(0.34, 0.26, 0.3, 0, 0.74, -0.82); m.color('#b3202c'); for (const s of [-1, 1]) m.box(0.134, 0.05, 0.424, s * 0.24, 0.45, -0.62); m.box(0.344, 0.04, 0.304, 0, 0.77, -0.82)
  m.color('#ffffff'); for (const s of [-1, 1]) { const x = s * 0.307, a = -0.62 - s * -0.19, b = -0.62 + s * -0.19; m.quad([x, 0.53, a], [x, 0.53, b], [x, 0.69, b], [x, 0.69, a], label(s > 0 ? 0 : 0.5)) } m.quad([0.15, 0.84, -0.973], [-0.15, 0.84, -0.973], [-0.15, 0.97, -0.973], [0.15, 0.97, -0.973], label(0.5))
  m.color('#2a2d30').tube([[0, 0.98, -0.88], [0, 1.42, -0.9]], 0.013, 6).box(0.3, 0.03, 0.07, 0, 1.4, -0.9); uv()
  return { lods: [m.build()], mat: solidMaterial(t, { roughness: 0.4, envMapIntensity: 1 }) }
}
/** The street motorbike, resprayed white for the police. */
export function whiteBike(look: Look): Look {
  const mat = (look.mat as THREE.MeshStandardMaterial).clone(), was = look.mat.onBeforeCompile; mat.customProgramCacheKey = () => 'police-white'
  mat.onBeforeCompile = (s, r) => { was(s, r); s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\nfloat hi=max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b)),lo=min(diffuseColor.r,min(diffuseColor.g,diffuseColor.b)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(min(.86,hi*1.25)),smoothstep(.25,.5,(hi-lo)/max(hi,.02)));') }
  return { ...look, mat }
}
/** Where the two halves of the beacon sit on the police motorbike: across, up, ahead. */
export const BEACON = [0.085, 1.455, -0.9]

/** The flashing red and blue on the police motorbike. */
export class Beacon {
  group = new THREE.Group(); private lamp: { ball: THREE.Mesh; glow: THREE.Sprite; col: THREE.Color }[]
  constructor(glow: THREE.Texture) {
    this.lamp = ['#ff2418', '#2a6bff'].map((c) => { const col = new THREE.Color(c), ball = new THREE.Mesh(new THREE.SphereGeometry(0.055, 12, 8), new THREE.MeshBasicMaterial({ color: col, toneMapped: false })), g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, toneMapped: false })); this.group.add(ball, g); return { ball, glow: g, col } }); this.group.visible = false
  }
  /** Which lamp is lit: 0 red, 1 blue. `still` keeps both on, for people who asked for less motion. */
  draw(on: boolean, x: number, y: number, z: number, h: number, t: number, far: number, still: boolean) {
    this.group.visible = on; if (!on) return 0; const s = Math.sin(h), c = Math.cos(h), lit = Math.floor(t * 5) % 2
    this.lamp.forEach((l, i) => { const a = (i ? -1 : 1) * BEACON[0], X = x + c * a + s * BEACON[2], Z = z - s * a + c * BEACON[2], up = still || (i === lit && (t * 20) % 4 < 3); l.ball.position.set(X, y + BEACON[1], Z); l.glow.position.copy(l.ball.position); (l.ball.material as THREE.MeshBasicMaterial).color.copy(l.col).multiplyScalar(up ? 1.6 : 0.25); l.glow.visible = up; l.glow.scale.setScalar(0.9 + Math.min(2.6, far * 0.035)) }); return lit
  }
}
/** Shows the road behind you, the right way round for a mirror. */
export class Mirror {
  private rt = new THREE.WebGLRenderTarget(800, 250, { colorSpace: THREE.SRGBColorSpace, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); private cam = new THREE.PerspectiveCamera(15, 3.2, 0.3, 700); private quad = new THREE.Scene(); private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); private odd = true
  constructor() {
    // Marked this way, the picture is finished exactly like the main one, so no material has to be prepared twice. That took three seconds.
    (this.rt as unknown as { isXRRenderTarget: boolean }).isXRRenderTarget = true
    this.quad.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { t: { value: this.rt.texture } }, depthTest: false, vertexShader: 'varying vec2 v; void main() { v = vec2(1. - uv.x, uv.y); gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = vec4(texture2D(t, v).rgb, 1.); }' })))
  }
  /** Looks back every other frame. The shadows are the ones already drawn for the main view. */
  look(gl: THREE.WebGLRenderer, scene: THREE.Scene, x: number, y: number, z: number, heading: number) {
    if ((this.odd = !this.odd)) return; const s = Math.sin(heading), c = Math.cos(heading); this.cam.position.set(x - s * 1.1, y + 1.75, z + c * 1.1); this.cam.lookAt(x - s * 16, y + 1.15, z + c * 16)
    gl.shadowMap.autoUpdate = false; gl.setRenderTarget(this.rt); gl.render(scene, this.cam); gl.setRenderTarget(null); gl.shadowMap.autoUpdate = true
  }
  /** Draws it over the picture, in the frame the page has left for it. */
  show(gl: THREE.WebGLRenderer, r: DOMRect) { if (r.width < 4) return; const y = innerHeight - r.bottom, clear = gl.autoClear; gl.autoClear = false; gl.setScissorTest(true); gl.setScissor(r.left, y, r.width, r.height); gl.setViewport(r.left, y, r.width, r.height); gl.render(this.quad, this.flat); gl.setScissorTest(false); gl.setViewport(0, 0, innerWidth, innerHeight); gl.autoClear = clear }
}
