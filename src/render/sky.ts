import * as THREE from 'three'
import { AIR, FAR_SHADOW, GLOW, NEAR_SHADOW, SQUEEZE } from './light'
import { U } from './materials'
import type { Grade } from './film'
import { view } from './view'

export interface Hour { id: string; label: string; az: number; el: number; sun: string; power: number; sky: string; ground: string; fill: number; /** How strongly the sky and the street around light and reflect in things. */ env: number; top: string; low: string; fog: string; /** How much brighter the sky and the air are than what they light. */ glare: number; dense: number; /** Haze close by, per metre. */ haze: number; night: number; grade: Grade }
export const HOURS: Hour[] = [
  { id: 'afternoon', label: 'Winter afternoon', az: 232, el: 31, sun: '#ffdcae', power: 6.6, sky: '#b4c6da', ground: '#8f7a5c', fill: 0.2, env: 0.74, top: '#497cb3', low: '#d6dbdc', fog: '#d6dbdc', glare: 1.5, dense: 0.00066, haze: 0.00034, night: 0, grade: { exposure: 2.3, key: 0.25, warm: [1.03, 1, 0.965], rays: 0.16, spill: 0.07, contrast: 1.36, colour: 1.2 } },
  { id: 'evening', label: 'Dusk', az: 256, el: 5.5, sun: '#ff9550', power: 5.2, sky: '#8f93b8', ground: '#7a5a48', fill: 0.25, env: 0.7, top: '#48609a', low: '#f0b184', fog: '#f0b184', glare: 1.12, dense: 0.0009, haze: 0.0006, night: 0.55, grade: { exposure: 1.9, key: 0.19, warm: [1.02, 1, 1], rays: 0.45, spill: 0.12, contrast: 1.36, colour: 1.18 } },
  { id: 'night', label: 'Night', az: 150, el: 42, sun: '#8ea6d8', power: 0.36, sky: '#4a567c', ground: '#5a4230', fill: 0.4, env: 0.9, top: '#0a1022', low: '#3a2f38', fog: '#332b36', glare: 1, dense: 0.0013, haze: 0.0006, night: 1, grade: { exposure: 2.2, key: 0.066, warm: [1, 1, 1.03], rays: 0, spill: 0.15, contrast: 1.42, colour: 1.16 } },
  { id: 'morning', label: 'Misty morning', az: 118, el: 13, sun: '#ffd29a', power: 4.4, sky: '#b9c6d2', ground: '#8d8272', fill: 0.28, env: 0.8, top: '#8aa6c2', low: '#ead9c0', fog: '#ead9c0', glare: 1.3, dense: 0.0022, haze: 0.0028, night: 0.12, grade: { exposure: 1.7, key: 0.27, warm: [1.03, 1, 0.97], rays: 0.4, spill: 0.12, contrast: 1.34, colour: 1.14 } },
]
/** How far to each side of the rider the two shadows reach, in metres. */
const NEAR = 31, WIDE = 205

export class Sky {
  dome: THREE.Mesh; sun = new THREE.DirectionalLight(); wide: THREE.DirectionalLight | null = null; hemi = new THREE.HemisphereLight(); hour = HOURS[0]; dir = new THREE.Vector3()
  private u = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, dir: { value: this.dir }, uTime: U.time, night: U.night, bare: { value: 0 }, power: { value: 1 }, glare: { value: 1 } }
  private pm: THREE.PMREMGenerator; private env?: THREE.WebGLRenderTarget; private es = new THREE.Scene(); private at = new THREE.Vector3(1e9, 0, 0); private age = 0; private X = new THREE.Vector3(); private Y = new THREE.Vector3()
  constructor(r: THREE.WebGLRenderer, private scene: THREE.Scene, shadow: number, lite: boolean) {
    this.pm = new THREE.PMREMGenerator(r)
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `
      ${SQUEEZE} ${GLOW} varying vec3 d; uniform vec3 top,low,sunC,dir; uniform float uTime,night,bare,power,glare;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=mat2(1.62,1.22,-1.22,1.62)*p+17.; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.),s=max(dot(v,dir),0.); vec3 air=sunC*(1.-night*.75); vec3 c=mix(low,top,1.-exp(-pow(y,.82)*2.9));
        c+=air*(sunGlow(s)+pow(s,180.)*.5)*(1.-y*.35);
        if(bare<.5){ if(v.y>.015){
            // Thin high cloud, brighter towards the sun and thicker low down.
            vec2 q=v.xz/(v.y+.14)*1.1+uTime*.0032; float w=fbm(q*.55+3.),f=fbm(q*vec2(1.,1.55)+w*1.3),k=smoothstep(.46,.86,f)*smoothstep(.015,.2,v.y),toSun=fbm(q*vec2(1.,1.55)+w*1.3+dir.xz*.28);
            vec3 cc=mix(low*.92+top*.12,low*1.12+air*(.2+.9*pow(s,10.)),clamp(.55+(f-toSun)*2.6,0.,1.)); c=mix(c,cc*(1.-night*.55),k*.7); }
          c+=sunC*smoothstep(.99955,.9998,s)*mix(26.,2.6,night); vec2 g=floor(v.xz/(v.y+.4)*420.); c+=step(.9988,h(g))*night*night*smoothstep(.15,.6,v.y)*h(g+3.)*.8; if(v.y<0.) c=mix(c,low*.8,min(1.,-v.y*3.)); }
        else {
          // What a street reflects: a road below, and a ragged line of houses with the sky above it.
          float az=atan(v.z,v.x)*4.3,cell=floor(az),el=v.y/max(.05,length(v.xz)),hgt=(.16+.42*h(vec2(cell,3.)))*step(.16,h(vec2(cell,31.))); vec3 amb=mix(low,top,.4);
          vec3 lamp=vec3(1.,.62,.3)*night*night*.5;
          if(v.y<0.) c=vec3(.17,.165,.155)*(amb*.8+sunC*power*max(dir.y,0.)*.22)+lamp*.5; else if(el<hgt){ vec3 wall=mix(vec3(.6,.5,.35),vec3(.46,.47,.46),h(vec2(cell,9.))); vec2 w=vec2(fract(az*3.),fract(el*22.)); float win=step(.28,w.x)*step(w.x,.72)*step(.25,w.y)*step(w.y,.78);
            c=wall*(amb*.55+sunC*power*max(0.,dot(normalize(-v.xz),dir.xz))*.2+lamp*(1.-el*2.)); c=mix(c,vec3(.05,.06,.07)+vec3(1.,.7,.38)*night*1.3*step(.45,h(floor(vec2(az*3.,el*22.)))),win*.8); } }
        gl_FragColor=vec4(bare<.5?squeeze(c*glare):c,1.); }` })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -1; scene.add(this.dome, this.sun, this.sun.target, this.hemi)
    const set = (l: THREE.DirectionalLight, reach: number, size: number, bias: number, off: number, soft: number, layer: number) => { l.castShadow = true; const s = l.shadow, c = s.camera; s.mapSize.set(size, size); s.bias = bias; s.normalBias = off; s.radius = soft; c.left = c.bottom = -reach; c.right = c.top = reach; c.near = 10; c.far = 480; c.layers.set(layer) }
    set(this.sun, lite ? 40 : NEAR, shadow, -0.00012, 0.022, lite ? 1.6 : 2.6, NEAR_SHADOW); this.sun.shadow.camera.layers.enable(0)
    if (!lite) { this.wide = new THREE.DirectionalLight(); scene.add(this.wide, this.wide.target); set(this.wide, WIDE, shadow, -0.0006, 0.22, 1.5, FAR_SHADOW); this.wide.shadow.autoUpdate = false }
    scene.fog = new THREE.FogExp2('#fff', 0.001)
  }
  set(h: Hour) {
    this.hour = h; const a = (h.az * Math.PI) / 180, e = (h.el * Math.PI) / 180; this.dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); U.night.value = h.night
    this.u.top.value.set(h.top); this.u.low.value.set(h.low); this.u.sunC.value.set(h.sun); this.u.power.value = h.power; this.sun.color.set(h.sun); this.sun.intensity = h.power; this.hemi.color.set(h.sky); this.hemi.groundColor.set(h.ground); this.hemi.intensity = h.fill
    const f = this.scene.fog as THREE.FogExp2; f.color.set(h.fog).multiplyScalar(h.glare); f.density = h.dense; this.u.glare.value = h.glare; AIR.uSunDir.value.copy(this.dir); AIR.uSunAir.value.set(h.sun).multiplyScalar((1 - h.night * 0.75) * h.glare); AIR.uHaze.value.x = h.haze
    this.u.bare.value = 1; this.es.add(this.dome); const env = this.pm.fromScene(this.es, 0, 0.1, 100); this.scene.add(this.dome); this.u.bare.value = 0; this.env?.dispose(); this.env = env; this.scene.environment = env.texture; this.scene.environmentIntensity = h.env
    this.X.set(this.dir.z, 0, -this.dir.x).normalize(); this.Y.crossVectors(this.dir, this.X); this.at.x = 1e9
  }
  /** Moves a shadow in whole steps of its own grid, so its edges do not crawl as the rider moves. */
  private place(l: THREE.DirectionalLight, x: number, y: number, z: number) {
    const s = (l.shadow.camera.right * 2) / l.shadow.mapSize.x, p = l.target.position.set(x, y, z), u = p.dot(this.X), v = p.dot(this.Y); p.addScaledVector(this.X, Math.round(u / s) * s - u).addScaledVector(this.Y, Math.round(v / s) * s - v)
    l.position.copy(p).addScaledVector(this.dir, 250); l.target.updateMatrixWorld(); l.updateMatrixWorld()
  }
  /** x, z is the middle of what can be seen close by. */
  follow(x: number, y: number, z: number) {
    this.place(this.sun, x, y, z); view.mid.copy(this.sun.target.position); view.X.copy(this.X); view.Y.copy(this.Y); view.reach = this.sun.shadow.camera.right; const w = this.wide; if (!w) return
    if (Math.hypot(x - this.at.x, z - this.at.z) > 14 || ++this.age > 45) { this.age = 0; this.at.set(x, y, z); this.place(w, x, 0, z); w.intensity = this.sun.intensity; w.shadow.needsUpdate = true }
  }
  /** The wide shadow is drawn again as soon as there is something new in it. */
  stale() { this.age = 99 }
}
