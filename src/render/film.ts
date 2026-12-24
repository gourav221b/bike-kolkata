// What happens to the picture between being drawn and being seen: shading where things meet, light spilling
// from bright places, rays of sun through the trees, an eye that gets used to the light, and film colour.
import * as THREE from 'three'
import { GLOW, OPEN } from './light'

/** How the finished colours lean at each hour. */
export interface Grade { exposure: number; /** How bright the middle of the picture should be. */ key: number; warm: [number, number, number]; /** Strength of the sun's rays, and of light spilling over. */ rays: number; spill: number; contrast: number; colour: number }

const VERT = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }'
/** AgX, Troy Sobotka's film curve in Benjamin Wrensch's short form: bright colours fade towards white the way film does, instead of clipping. */
const FILM = `
  ${OPEN}
  uniform float uExposure,uContrast,uColour; uniform vec3 uWarm; uniform sampler2D tEye;
  vec3 agx(vec3 c){
    c=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*c;
    c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); vec3 x=c*c,y=x*x; c=15.5*y*x-40.14*y*c+31.96*y-6.868*x*c+.4298*x+.1191*c-.00232;
    c=pow(max(c,0.),vec3(uContrast)); float l=dot(c,vec3(.2126,.7152,.0722)); c=max(l+uColour*(c-l),0.);
    c=mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*c;
    return clamp(c,0.,1.);
  }
  vec3 film(vec3 c){ return agx(c*uWarm*uExposure*texture2D(tEye,vec2(.5)).r); }`

const quad = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial()), stage = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
quad.geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); quad.geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); quad.frustumCulled = false; stage.add(quad); stage.matrixWorldAutoUpdate = false
const mat = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: `varying vec2 v; ${fragmentShader}`, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra })

export class Film {
  /** Share of the full width and height that is really drawn, 0.5 to 1. It can change every frame without making anything anew. */
  scale = 1; shading = true; rays = true; spilling = true
  private rt: THREE.WebGLRenderTarget; private w = 1; private h = 1; private ao: THREE.WebGLRenderTarget[]; private mips: THREE.WebGLRenderTarget[]; private beam: THREE.WebGLRenderTarget[]; private eye: THREE.WebGLRenderTarget[]; private odd = 0; private fresh = true
  private u = {
    uS: { value: new THREE.Vector2(1, 1) }, uPx: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uTan: { value: new THREE.Vector2() }, uTime: { value: 0 },
    uExposure: { value: 1 }, uContrast: { value: 1 }, uColour: { value: 1 }, uWarm: { value: new THREE.Vector3(1, 1, 1) }, tEye: { value: null as THREE.Texture | null }, uSpill: { value: 0.05 }, uRays: { value: 0 }, uShade: { value: 1 }, uKey: { value: 0.2 }, uEase: { value: 1 }, uSunAt: { value: new THREE.Vector3() },
  }
  m: Record<'ao' | 'soft' | 'first' | 'down' | 'up' | 'mask' | 'ray' | 'eye' | 'last' | 'glass', THREE.ShaderMaterial>; private grade!: Grade; private sun = new THREE.Vector3(); private inv = new THREE.Vector3()

  constructor(private gl: THREE.WebGLRenderer, lite: boolean) {
    const deep = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float'), type = deep ? THREE.HalfFloatType : THREE.UnsignedByteType, make = (o: THREE.RenderTargetOptions = {}) => { const t = new THREE.WebGLRenderTarget(4, 4, { type, depthBuffer: false, generateMipmaps: false, ...o }); t.scissorTest = true; return t }
    this.rt = make({ samples: 4, depthBuffer: true }); this.rt.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); this.rt.depthTexture.minFilter = this.rt.depthTexture.magFilter = THREE.NearestFilter
    this.ao = [make({ format: deep ? THREE.RGFormat : THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), make({ format: deep ? THREE.RGFormat : THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })]
    this.mips = Array.from({ length: lite ? 4 : 5 }, () => make()); this.beam = [make(), make()]; this.eye = [make(), make()]; for (const t of this.eye) t.setSize(1, 1)
    const u = this.u, depth = { tDepth: { value: this.rt.depthTexture } }, scene = { tScene: { value: this.rt.texture } }
    const LIN = 'uniform sampler2D tDepth; uniform vec2 uS,uPx,uNF,uTan; float lin(vec2 q){ float d=texture2D(tDepth,q).r; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }'
    this.m = {
      // Scalable ambient obscurance (McGuire and others, 2012), at half size.
      ao: mat(`${LIN} vec3 pt(ivec2 i){ float d=texelFetch(tDepth,i,0).r,z=uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); return vec3(((vec2(i)+.5)*uPx/uS*2.-1.)*uTan*z,-z); } vec3 at(vec2 q){ return pt(ivec2(q*uS/uPx)); }
        float b2(vec2 a){ a=floor(a); return fract(a.x*.5+a.y*a.y*.75); }
        void main(){ ivec2 I=ivec2(gl_FragCoord.xy)*2; /* whole pixels: halfway between two, a pixel could be taken for its own neighbour */ vec3 P=pt(I); float z=-P.z; if(z>150.){ gl_FragColor=vec4(1.,z,0.,1.); return; }
          vec3 r=pt(I+ivec2(1,0))-P,l=P-pt(max(I-ivec2(1,0),ivec2(0))),t=pt(I+ivec2(0,1))-P,b=P-pt(max(I-ivec2(0,1),ivec2(0))); if(I.x==0) l=r; if(I.y==0) b=t; vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l,abs(t.z)<abs(b.z)?t:b));
          const float R=1.7; const int K=${lite ? 7 : 11}; float s=0.,phi=(b2(gl_FragCoord.xy*.5)*.25+b2(gl_FragCoord.xy))*6.2832,ru=min(.22,R*.5/(uTan.y*z)); vec2 asp=vec2(uTan.y/uTan.x,1.);
          for(int i=0;i<K;i++){ float a=(float(i)+.6)/float(K),g=float(i)*2.4+phi; vec3 Q=at(clamp(v+vec2(cos(g),sin(g))*asp*a*ru,.001,.999))-P; float vv=dot(Q,Q),f=max(R*R-vv,0.); s+=f*f*f*max((dot(Q,n)-.02-z*.002)/(.012+vv),0.); }
          float o=max(0.,1.-s*3.6/(R*R*R*R*R*R*float(K))); gl_FragColor=vec4(mix(o,1.,smoothstep(80.,150.,z)),z,0.,1.); }`, { ...depth, ...u }),
      soft: mat(`uniform sampler2D tAo; uniform vec2 uA; void main(){ ivec2 p=ivec2(gl_FragCoord.xy),hi=ivec2(uA)-1; vec2 c=texelFetch(tAo,p,0).rg; float s=0.,w=0.;
          for(int y=-2;y<2;y++) for(int x=-2;x<2;x++){ vec2 q=texelFetch(tAo,clamp(p+ivec2(x,y),ivec2(0),hi),0).rg; float k=max(.0001,1.-abs(q.g-c.g)*9./(.3+c.g*.12)); s+=q.r*k; w+=k; } gl_FragColor=vec4(s/w,c.g,0.,1.); }`, { tAo: { value: this.ao[0].texture }, uA: { value: new THREE.Vector2() } }),
      first: mat(`${OPEN} uniform sampler2D tScene; uniform vec2 uS,uPx; vec3 g(vec2 q){ return min(open(texture2D(tScene,clamp(q,uPx,uS-uPx)).rgb),9.); } void main(){ vec2 q=v*uS; vec4 s=vec4(0.); for(int i=0;i<4;i++){ vec3 c=g(q+uPx*(vec2(i&1,i>>1)*2.-1.)); float k=1./(1.+max(c.r,max(c.g,c.b))); s+=vec4(c*k,k); } gl_FragColor=vec4(s.rgb/s.a,1.); }`, { ...scene, ...u }),
      down: mat('uniform sampler2D t; uniform vec2 uP,uE; vec3 g(vec2 q){ return texture2D(t,min(q,uE)).rgb; } void main(){ vec2 q=v*(uE+uP*.5); gl_FragColor=vec4((g(q)*4.+g(q+uP)+g(q-uP)+g(q+vec2(uP.x,-uP.y))+g(q+vec2(-uP.x,uP.y)))*.125,1.); }', { t: { value: null }, uP: { value: new THREE.Vector2() }, uE: { value: new THREE.Vector2() } }),
      up: mat('uniform sampler2D t; uniform vec2 uP,uE; vec3 g(vec2 q){ return texture2D(t,min(q,uE)).rgb; } void main(){ vec2 q=v*(uE+uP*.5),h=uP*.5; gl_FragColor=vec4((g(q+vec2(-uP.x,0.))+g(q+vec2(uP.x,0.))+g(q+vec2(0.,uP.y))+g(q-vec2(0.,uP.y))+(g(q+h)+g(q-h)+g(q+vec2(h.x,-h.y))+g(q+vec2(-h.x,h.y)))*2.)/12.*1.15,1.); }', { t: { value: null }, uP: { value: new THREE.Vector2() }, uE: { value: new THREE.Vector2() } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation }),
      mask: mat(`${OPEN} uniform sampler2D tScene,tDepth; uniform vec2 uS; uniform vec3 uSunAt; uniform vec2 uTan; void main(){ vec2 q=v*uS; float sky=step(.99999,texture2D(tDepth,q).r); vec2 d=(v-uSunAt.xy)*vec2(uTan.x/uTan.y,1.); gl_FragColor=vec4(min(open(texture2D(tScene,q).rgb),3.)*sky*exp(-dot(d,d)*2.6),1.); }`, { ...scene, ...depth, ...u }),
      ray: mat('uniform sampler2D t; uniform vec2 uE; uniform vec3 uSunAt; uniform float uLen; void main(){ vec2 d=(uSunAt.xy-v)*uLen; vec3 s=vec3(0.); float w=0.; for(int i=0;i<8;i++){ float k=float(i)/8.; s+=texture2D(t,clamp(v+d*k,0.,1.)*uE).rgb*(1.-k*.55); w+=1.-k*.55; } gl_FragColor=vec4(s/w,1.); }', { t: { value: null }, uE: { value: new THREE.Vector2() }, uSunAt: u.uSunAt, uLen: { value: 0 } }),
      eye: mat('uniform sampler2D t,tEye; uniform vec2 uE; uniform float uKey,uEase; void main(){ float s=0.,w=0.; for(int y=0;y<5;y++) for(int x=0;x<7;x++){ vec2 q=(vec2(x,y)+.5)/vec2(7.,5.); float k=1.-abs(q.x-.5)*.8; vec3 c=texture2D(t,q*uE).rgb; s+=log2(dot(c,vec3(.2126,.7152,.0722))+.004)*k; w+=k; } float want=clamp(pow(uKey/exp2(s/w),.62),.74,1.9); gl_FragColor=vec4(mix(texture2D(tEye,vec2(.5)).r,want,uEase)); }', { t: { value: null }, uE: { value: new THREE.Vector2() }, ...u }),
      last: mat(`${FILM} ${LIN} uniform sampler2D tScene,tAo,tSpill,tRays; uniform vec2 uSpillE,uRaysE,uA; uniform float uSpill,uRays,uShade,uTime,uNorm,uLook;
        float h(vec2 p){ vec3 q=fract(p.xyx*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
        void main(){ vec2 q=v*uS,lo=uPx*.5,hi=uS-uPx*.5; vec3 c=texture2D(tScene,q).rgb,a=texture2D(tScene,min(q+vec2(uPx.x,0.),hi)).rgb,b=texture2D(tScene,max(q-vec2(uPx.x,0.),lo)).rgb,d=texture2D(tScene,min(q+vec2(0.,uPx.y),hi)).rgb,e=texture2D(tScene,max(q-vec2(0.,uPx.y),lo)).rgb;
          c=clamp(c+(c-(a+b+d+e)*.25)*.38,min(c,min(min(a,b),min(d,e))),max(c,max(max(a,b),max(d,e)))); c=open(c);
          if(uShade>0.){ float z=lin(q); vec2 g=v*uA-.5; ivec2 i=ivec2(floor(g)),m=ivec2(uA)-1; vec2 f=fract(g); float s=0.,w=0.; for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); vec2 t=texelFetch(tAo,clamp(i+o,ivec2(0),m),0).rg; float y=mix(1.-f.x,f.x,float(o.x))*mix(1.-f.y,f.y,float(o.y))*max(.002,1.-abs(t.g-z)*8./(.3+z*.1)); s+=t.r*y; w+=y; }
            float o=mix(1.,s/w,uShade),l=dot(c,vec3(.2126,.7152,.0722))*uExposure; o=mix(o,1.,smoothstep(.3,1.3,l)*.55); c*=mix(vec3(o),vec3(1.),vec3(.09,.05,.02)*(1.-o)); }
          c=mix(c,texture2D(tSpill,v*uSpillE).rgb*uNorm,uSpill); if(uRays>0.) c+=texture2D(tRays,v*uRaysE).rgb*uRays;
          vec2 r=(v-.5)*vec2(1.,.82); c*=1.-dot(r,r)*.62; c=film(c);
          float g=h(gl_FragCoord.xy+fract(uTime)*91.7)-h(gl_FragCoord.yx+fract(uTime*.7)*57.3); c+=g*(.0045+.006*(1.-c.g)); gl_FragColor=vec4(c,1.); if(uLook>.5) gl_FragColor=vec4(vec3(texelFetch(tAo,ivec2(v*uA),0).r),1.); }`,
        { ...scene, ...depth, ...u, tAo: { value: this.ao[1].texture }, tSpill: { value: this.mips[0].texture }, tRays: { value: this.beam[1].texture }, uSpillE: { value: new THREE.Vector2() }, uRaysE: { value: new THREE.Vector2() }, uA: { value: new THREE.Vector2() }, uNorm: { value: 1 / Array.from({ length: lite ? 4 : 5 }, (_, i) => 1.15 ** i).reduce((a, b) => a + b) }, uLook: { value: 0 } }),
      glass: mat(`${FILM} uniform sampler2D t; void main(){ gl_FragColor=vec4(film(open(texture2D(t,vec2(1.-v.x,v.y)).rgb)),1.); }`, { t: { value: null }, ...u }),
    }
    void GLOW
  }

  setSize(w: number, h: number) {
    w = Math.max(8, Math.round(w)); h = Math.max(8, Math.round(h)); if (w === this.w && h === this.h) return; this.w = w; this.h = h; this.rt.setSize(w, h); for (const t of this.ao) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); this.mips.forEach((t, i) => t.setSize(Math.ceil(w / 2 ** (i + 1)), Math.ceil(h / 2 ** (i + 1)))); for (const t of this.beam) t.setSize(Math.ceil(w / 4), Math.ceil(h / 4)); this.fresh = true
  }
  set(g: Grade) { this.grade = g; const u = this.u; u.uExposure.value = g.exposure; u.uContrast.value = g.contrast; u.uColour.value = g.colour; u.uWarm.value.fromArray(g.warm); u.uKey.value = g.key; this.fresh = true }

  /** The eye takes in the light at once, as after a jump to somewhere else. */
  settle() { this.fresh = true }

  private pass(m: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null, w = 0, h = 0) { if (to) { to.viewport.set(0, 0, w, h); to.scissor.set(0, 0, w, h) } quad.material = m as unknown as THREE.MeshBasicMaterial; this.gl.setRenderTarget(to); this.gl.render(stage, flat) }
  /** Has materials prepared the way they will be drawn, so nothing is prepared twice. */
  within<T>(f: () => T): T { this.gl.setRenderTarget(this.rt); const r = f(); this.gl.setRenderTarget(null); return r }
  /** Draws the scene and develops it on to the screen. sun is where the sun stands, or null when there is none to see. */
  render(scene: THREE.Scene, cam: THREE.PerspectiveCamera, sun: THREE.Vector3 | null, dt: number) {
    const gl = this.gl, u = this.u, w = Math.max(8, Math.round(this.w * this.scale)), h = Math.max(8, Math.round(this.h * this.scale)); this.rt.viewport.set(0, 0, w, h); this.rt.scissor.set(0, 0, w, h)
    gl.setRenderTarget(this.rt); gl.render(scene, cam); const auto = gl.autoClear; gl.autoClear = false
    u.uS.value.set(w / this.w, h / this.h); u.uPx.value.set(1 / this.w, 1 / this.h); u.uNF.value.set(cam.near, cam.far); const t = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom; u.uTan.value.set(t * cam.aspect, t); u.uTime.value = (u.uTime.value + dt) % 64
    const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), last = this.m.last.uniforms; u.uShade.value = this.shading ? 1 : 0
    if (this.shading) { this.pass(this.m.ao, this.ao[0], hw, hh); this.m.soft.uniforms.uA.value.set(hw, hh); this.pass(this.m.soft, this.ao[1], hw, hh); last.uA.value.set(hw, hh) }
    // Light spilling over: five smaller and smaller copies, blurred back up into each other.
    const size = this.mips.map((m, i) => [Math.min(m.width, Math.ceil(w / 2 ** (i + 1))), Math.min(m.height, Math.ceil(h / 2 ** (i + 1)))]), feed = (m: THREE.ShaderMaterial, i: number) => { const s = this.mips[i]; m.uniforms.t.value = s.texture; m.uniforms.uP?.value.set(1 / s.width, 1 / s.height); m.uniforms.uE.value.set((size[i][0] - 0.5) / s.width, (size[i][1] - 0.5) / s.height) }
    this.pass(this.m.first, this.mips[0], size[0][0], size[0][1]); for (let i = 1; i < size.length; i++) { feed(this.m.down, i - 1); this.pass(this.m.down, this.mips[i], size[i][0], size[i][1]) }
    { const was = this.eye[this.odd], now = this.eye[this.odd ^= 1]; feed(this.m.eye, size.length - 1); u.tEye.value = was.texture; u.uEase.value = this.fresh ? 1 : 1 - Math.exp(-dt * 1.5); this.fresh = false; this.pass(this.m.eye, now, 1, 1); u.tEye.value = now.texture }
    if (this.spilling) for (let i = size.length - 2; i >= 0; i--) { feed(this.m.up, i + 1); this.pass(this.m.up, this.mips[i], size[i][0], size[i][1]) } u.uSpill.value = this.spilling ? this.grade.spill : 0; last.uSpillE.value.set(size[0][0] / this.mips[0].width, size[0][1] / this.mips[0].height)
    // Rays: the bright sky near the sun, smeared away from it.
    u.uRays.value = 0; if (sun && this.rays && this.grade.rays > 0) {
      const s = this.sun.copy(sun).multiplyScalar(1000).add(cam.position), front = this.inv.copy(sun).transformDirection(cam.matrixWorldInverse).z; s.project(cam); const off = Math.max(Math.abs(s.x), Math.abs(s.y)), k = front < -0.1 ? Math.max(0, Math.min(1, (1.9 - off) / 0.8)) : 0
      if (k > 0) { u.uSunAt.value.set(s.x * 0.5 + 0.5, s.y * 0.5 + 0.5, 0); u.uRays.value = this.grade.rays * k; const b = this.beam[0], bw = Math.ceil(w / 4), bh = Math.ceil(h / 4), R = this.m.ray.uniforms, step = (from: number, len: number) => { R.t.value = this.beam[from].texture; R.uE.value.set((bw - 0.5) / b.width, (bh - 0.5) / b.height); R.uLen.value = len; this.pass(this.m.ray, this.beam[from ^ 1], bw, bh) }; this.pass(this.m.mask, this.beam[0], bw, bh); step(0, 0.75); step(1, 0.16); step(0, 0.03); last.uRaysE.value.set(bw / b.width, bh / b.height) }
    }
    this.pass(this.m.last, null); gl.autoClear = auto
  }
  /** Develops another picture taken in the same light, such as the one in the mirror, straight on to the screen. */
  develop(t: THREE.Texture) { this.m.glass.uniforms.t.value = t; const auto = this.gl.autoClear; this.gl.autoClear = false; this.pass(this.m.glass, null); this.gl.autoClear = auto }
}
