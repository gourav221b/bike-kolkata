import * as THREE from 'three'
import { U } from './materials'

export interface Hour { id: string; label: string; az: number; el: number; sun: string; power: number; sky: string; ground: string; fill: number; top: string; low: string; fog: string; dense: number; night: number; exposure: number }
export const HOURS: Hour[] = [
  { id: 'afternoon', label: 'Winter afternoon', az: 232, el: 31, sun: '#ffd9a3', power: 4.1, sky: '#a9c6e4', ground: '#8f7a5c', fill: 0.95, top: '#4f86bd', low: '#d9dcd2', fog: '#cfd2c8', dense: 0.00088, night: 0, exposure: 0.92 },
  { id: 'evening', label: 'Dusk', az: 256, el: 5.5, sun: '#ff9a55', power: 2.7, sky: '#8f93b8', ground: '#7a5a48', fill: 0.85, top: '#4a5f8e', low: '#f2b98a', fog: '#d3a78a', dense: 0.00125, night: 0.55, exposure: 0.98 },
  { id: 'night', label: 'Night', az: 150, el: 42, sun: '#8ea6d8', power: 0.32, sky: '#33405f', ground: '#3a2c22', fill: 0.62, top: '#0a1022', low: '#3d3036', fog: '#2a2630', dense: 0.0017, night: 1, exposure: 1.12 },
  { id: 'morning', label: 'Misty morning', az: 118, el: 13, sun: '#ffd6a6', power: 2.5, sky: '#b9c6d2', ground: '#8d8272', fill: 1.05, top: '#93a9bd', low: '#ead9c0', fog: '#dcd2c2', dense: 0.0034, night: 0.12, exposure: 0.95 },
]

export class Sky {
  dome: THREE.Mesh; sun = new THREE.DirectionalLight(); hemi = new THREE.HemisphereLight(); hour = HOURS[0]; dir = new THREE.Vector3()
  private u = { top: { value: new THREE.Color() }, low: { value: new THREE.Color() }, sunC: { value: new THREE.Color() }, dir: { value: this.dir }, uTime: U.time, night: U.night, bare: { value: 0 } }
  private pm: THREE.PMREMGenerator; private env?: THREE.WebGLRenderTarget; private es = new THREE.Scene()
  constructor(private r: THREE.WebGLRenderer, private scene: THREE.Scene, shadow: number) {
    this.pm = new THREE.PMREMGenerator(r)
    const mat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: `
      varying vec3 d; uniform vec3 top,low,sunC,dir; uniform float uTime,night,bare;
      float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      float fbm(vec2 p){ float a=.5,s=0.; for(int i=0;i<5;i++){ s+=a*n(p); p=p*2.03+17.; a*=.5; } return s; }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(low,top,1.-exp(-y*3.1)); float s=max(dot(v,dir),0.);
        c+=sunC*(pow(s,6.)*.16+pow(s,64.)*.32)*(1.-night*.75)*(1.-y*.4);
        if(bare<.5){ if(v.y>.02){ vec2 q=v.xz/(v.y+.16)*1.25+uTime*.0035; float f=fbm(q*vec2(1.,1.7)); float k=smoothstep(.5,.82,f)*smoothstep(.02,.22,v.y); float lit=fbm(q*1.0+dir.xz*.22); vec3 cc=mix(low*1.04+sunC*.12,mix(low,top,.4)*.84,smoothstep(.35,.7,lit)); c=mix(c,cc*(1.-night*.5),k*.62); }
          c+=sunC*smoothstep(.99955,.9998,s)*mix(9.,2.4,night); vec2 g=floor(v.xz/(v.y+.4)*190.); c+=step(.9975,h(g))*night*night*smoothstep(.15,.6,v.y)*h(g+3.)*.8; }
        if(v.y<0.) c=mix(low,low*.7,min(1.,-v.y*3.)); gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), mat); this.dome.frustumCulled = false; this.dome.renderOrder = -1; scene.add(this.dome, this.sun, this.sun.target, this.hemi)
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(shadow, shadow); this.sun.shadow.bias = -0.00025; this.sun.shadow.normalBias = 0.05; const c = this.sun.shadow.camera; c.left = c.bottom = -78; c.right = c.top = 78; c.near = 10; c.far = 420
    scene.fog = new THREE.FogExp2('#fff', 0.001)
  }
  set(h: Hour) {
    this.hour = h; const a = (h.az * Math.PI) / 180, e = (h.el * Math.PI) / 180; this.dir.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); U.night.value = h.night
    this.u.top.value.set(h.top); this.u.low.value.set(h.low); this.u.sunC.value.set(h.sun); this.sun.color.set(h.sun); this.sun.intensity = h.power; this.hemi.color.set(h.sky); this.hemi.groundColor.set(h.ground); this.hemi.intensity = h.fill
    const f = this.scene.fog as THREE.FogExp2; f.color.set(h.fog); f.density = h.dense; this.r.toneMappingExposure = h.exposure
    const tone = this.r.toneMapping; this.r.toneMapping = THREE.NoToneMapping; this.u.bare.value = 1; this.es.add(this.dome); const env = this.pm.fromScene(this.es, 0, 0.1, 100); this.scene.add(this.dome); this.u.bare.value = 0; this.r.toneMapping = tone; this.env?.dispose(); this.env = env; this.scene.environment = env.texture; this.scene.environmentIntensity = 0.55
  }
  follow(x: number, y: number, z: number, wide = 1) {
    const s = 156 / this.sun.shadow.mapSize.x, q = (v: number) => Math.round(v / (s * 8)) * s * 8; this.sun.target.position.set(q(x), 0, q(z)); this.sun.position.copy(this.sun.target.position).addScaledVector(this.dir, 230); void y; void wide
  }
}
