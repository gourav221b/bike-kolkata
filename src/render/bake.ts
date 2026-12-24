// The ground and plaster seen close up: broken stone in tar, worn paving, grass, earth. It is worked out on the
// graphics chip while the game loads, so there is nothing to download and nothing borrowed.
import * as THREE from 'three'

/** Layers of the baked sheets, and how many metres each covers before it repeats. */
export const BAKED = { tar: 0, paving: 1, grass: 2, earth: 3, wear: 4, plaster: 5 }, SPAN = [2.6, 3.2, 3.4, 4.2, 13, 2.3]

const LIB = /* glsl */`
precision highp float; precision highp int; varying vec2 v; uniform float uLayer;
uint hu(uvec2 q){ q=q*1664525u+1013904223u; q.x+=q.y*1664525u; q.y+=q.x*1664525u; q=q^(q>>16u); q.x+=q.y*1664525u; q.y+=q.x*1664525u; return q.x^(q.y>>16u); }
float h1(vec2 c,float s){ return float(hu(uvec2(ivec2(c)+ivec2(int(s)*37+4096,int(s)*101+4096)))&0xffffffu)/16777215.; }
vec2 h2(vec2 c,float s){ return vec2(h1(c,s),h1(c,s+51.)); }
/** Smooth noise that repeats every n cells. */
float vn(vec2 p,float n,float s){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); vec2 a=mod(i,n),b=mod(i+1.,n); return mix(mix(h1(a,s),h1(vec2(b.x,a.y),s),f.x),mix(h1(vec2(a.x,b.y),s),h1(b,s),f.x),f.y); }
float fbm(vec2 u,float n,float s){ float a=.5,r=0.; for(int i=0;i<5;i++){ r+=a*vn(u*n,n,s+float(i)*7.); n*=2.; a*=.5; } return r/.97; }
/** Scattered cells, repeating every n: distance to the nearest point and the next, and which cell it was. */
vec4 cells(vec2 p,float n,float s){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; vec2 id=vec2(0.); for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){ vec2 g=vec2(x,y),c=mod(i+g,n),d=g+.1+.8*h2(c,s)-f; float e=dot(d,d); if(e<a){ b=a; a=e; id=c; } else if(e<b) b=e; } return vec4(sqrt(a),sqrt(b),id); }
/** How far p is from the crack between two cells. */
float seam(vec2 p,float n,float s){ vec4 c=cells(p,n,s); return c.y-c.x; }
`
const PAINT = /* glsl */`
// Each returns a colour and a height.
vec4 tar(vec2 u){
  float worn=fbm(u,5.,3.); vec4 a=cells(u*150.,150.,1.),b=cells(u*250.,250.,2.); float ra=h1(a.zw,5.),rb=h1(b.zw,6.);
  float big=smoothstep(.05,.2,a.y-a.x)*step(.42,ra)*smoothstep(.62,.38,a.x),small=smoothstep(.04,.2,b.y-b.x)*step(.25,rb);
  vec3 dust=mix(vec3(.105,.099,.09),vec3(.15,.137,.115),fbm(u,9.,8.)),sa=mix(vec3(.12,.12,.122),vec3(.27,.255,.235),h1(a.zw,9.)*h1(a.zw,10.)),sb=mix(vec3(.10,.10,.10),vec3(.215,.2,.18),h1(b.zw,11.));
  float show=smoothstep(.25,.7,worn); vec3 c=dust; c=mix(c,sb,small*.8); c=mix(c,sa,big*mix(.45,1.,show)); c*=.93+.14*vn(u*420.,420.,4.);
  return vec4(c,.3+small*.16*(.5+rb*.5)+big*(.24+.22*ra)*mix(.6,1.,show)+.05*vn(u*300.,300.,12.));
}
vec4 paving(vec2 u){
  vec2 g=u*8.,i=floor(g),f=fract(g); float r=h1(mod(i,8.),21.),q=h1(mod(i,8.),22.),odd=mod(i.x+i.y,2.); vec2 e=min(f,1.-f); float edge=min(e.x,e.y),lip=smoothstep(.012,.035,edge+.006*(vn(u*160.,160.,3.)-.5));
  vec2 k=fract(f*4.)-.5; float stud=smoothstep(.36,.26,length(k))*smoothstep(.05,.09,edge),dirt=fbm(u,6.,24.),fine=fbm(u,48.,25.);
  vec3 c=odd>.5?mix(vec3(.19,.105,.08),vec3(.245,.15,.115),r):mix(vec3(.225,.205,.17),vec3(.3,.278,.235),r); if(q>.93) c=vec3(.31,.31,.3)*(.8+r*.3); c*=.82+.36*fine; vec3 soil=vec3(.165,.14,.105);
  c=mix(c,soil,(1.-stud)*.3+.12); c=mix(soil*.5,c,lip); c=mix(c,soil*1.15,smoothstep(.36,.78,dirt)*.72); float chip=smoothstep(.10,.0,edge)*step(.6,vn(u*34.,34.,28.)); c=mix(c,soil*.7,chip*.8);
  return vec4(c,.2+lip*(.42+.06*(r-.5))*(1.-chip*.6)+stud*.14+.06*fine);
}
vec4 grass(vec2 u){
  float dry=fbm(u,4.,31.); vec3 c=mix(vec3(.062,.052,.03),vec3(.135,.108,.066),fbm(u,24.,32.)); float h=.12+.12*fbm(u,30.,33.);
  for(int L=0;L<4;L++){ float n=64.+float(L)*9.; vec2 p=u*n,i=floor(p); float sd=40.+float(L)*5.;
    for(int y=-2;y<3;y++) for(int x=-2;x<3;x++){ vec2 o=i+vec2(x,y),m=mod(o,n); float a=h1(m,sd)*6.2832,l=1.+1.35*h1(m,sd+1.),t0=h1(m,sd+2.); vec2 b=o+h2(m,sd+3.),d=p-b; float bend=(t0-.5)*1.3; vec2 dir=vec2(cos(a),sin(a)); float t=clamp(dot(d,dir)/l,0.,1.); vec2 w=dir*l*t+vec2(-dir.y,dir.x)*bend*t*t*l*.45; float k=length(d-w),W=.105*(1.-t*.85);
      if(k<W){ float straw=smoothstep(.35,.75,dry*.6+h1(m,sd+7.)*.55),z=(.25+float(L)*.17)+t*.2; if(z>h){ vec3 g=mix(mix(vec3(.075,.125,.03),vec3(.18,.235,.06),h1(m,sd+8.)),mix(vec3(.23,.195,.09),vec3(.36,.3,.155),h1(m,sd+9.)),straw); c=g*(.5+.17*float(L)+.4*t)*(1.-.35*k/W); h=z; } } } }
  return vec4(c,h);
}
vec4 earth(vec2 u){
  float a=fbm(u,5.,61.),b=fbm(u,20.,62.),d=fbm(u,90.,63.); vec3 c=mix(vec3(.2,.158,.105),vec3(.33,.275,.2),a*.6+b*.4); c*=.82+.36*d; vec4 s=cells(u*70.,70.,64.); float peb=smoothstep(.34,.2,s.x)*step(.72,h1(s.zw,65.)); c=mix(c,mix(vec3(.17,.155,.135),vec3(.33,.29,.235),h1(s.zw,66.)),peb*.7);
  vec4 l=cells(u*34.+.5*vec2(d,fbm(u,60.,71.)),34.,67.); float la=h1(l.zw,72.)*6.28; vec2 lf=(fract(u*34.+.5*vec2(d,fbm(u,60.,71.)))-.5); float leaf=smoothstep(.27,.2,l.x*(1.+.75*abs(sin(atan(lf.y,lf.x)+la))))*step(.86,h1(l.zw,68.)); c=mix(c,mix(vec3(.14,.09,.035),vec3(.3,.2,.07),h1(l.zw,69.)),leaf*.8); float crk=smoothstep(.05,.0,seam(u*12.+.6*vec2(b,d),12.,70.))*smoothstep(.45,.62,a); c*=1.-crk*.5;
  return vec4(c,.25+.3*a+.16*b+.07*d+peb*.22+leaf*.06-crk*.22);
}
// r: how much lighter or darker the tar is, halved. g: cracks. b: how smooth it has been worn.
float box(vec2 p,vec2 c,vec2 h){ vec2 d=abs(fract(p-c+.5)-.5)-h; return max(d.x,d.y); }
vec4 wear(vec2 u){
  float big=fbm(u,3.,81.),mid=fbm(u,11.,82.),fin=fbm(u,64.,83.); float k=.86+.3*big+.16*(mid-.5)+.06*(fin-.5); vec2 w=u+.03*vec2(fbm(u,13.,84.)-.5,fbm(u,13.,85.)-.5)+.006*vec2(fin-.5,fbm(u,70.,86.)-.5);
  float gate=smoothstep(.55,.66,fbm(u,4.,87.)),web=smoothstep(.62,.72,fbm(u,5.,88.)); float c1=smoothstep(.013,.002,seam(w*5.,5.,89.))*gate*(.45+.55*smoothstep(.4,.6,mid)),c2=smoothstep(.07,.02,seam(w*38.,38.,90.))*web; float crack=max(c1,c2*.85); k*=1.-web*.1;
  float seal=0.,smoothed=smoothstep(.55,.8,fbm(u,6.,91.))*.6; for(int i=0;i<5;i++){ vec2 id=vec2(i,3); vec2 hf=mix(vec2(.018,.03),vec2(.07,.055),h2(id,92.)); if(i>2) hf=vec2(.004+.006*h1(id,97.),.17+.2*h1(id,98.)); float d=box(w,h2(id,93.),hf)+.0016*(fin-.5); float in_=smoothstep(.0012,-.0012,d); k=mix(k,(h1(id,94.)>.45?.74:1.13)+.1*(mid-.5),in_*.85); crack*=1.-in_; seal=max(seal,smoothstep(.0032,.0012,abs(d))*step(.35,h1(id,95.))); smoothed=mix(smoothed,.35,in_); }
  k*=1.-seal*.32; vec4 o=cells(u*22.,22.,96.); float oil=smoothstep(.3,.1,o.x+.25*(mid-.5))*step(.93,h1(o.zw,99.)); k*=1.-oil*.3; smoothed=max(smoothed,oil*.8);
  return vec4(clamp(k*.5,0.,1.),crack,smoothed,.5+.06*(mid-.5)-crack*.42+seal*.1);
}
// r: lighter or darker, halved. g: where the paint has come off.
vec4 plaster(vec2 u){
  float a=fbm(u,4.,101.),b=fbm(u,18.,102.),f=fbm(u,90.,103.); vec2 w=u+.03*vec2(b-.5,fbm(u,18.,104.)-.5); float crk=smoothstep(.028,.008,seam(w*4.,4.,105.))*smoothstep(.5,.66,fbm(u,5.,106.)); vec4 p=cells(u*80.,80.,107.); float pit=smoothstep(.22,.08,p.x)*step(.8,h1(p.zw,108.));
  float off=smoothstep(.66,.7,fbm(u,6.,109.)*.8+b*.25); float k=.93+.16*(a-.5)+.14*(b-.5)+.14*(f-.5); k*=1.-crk*.42-pit*.3; return vec4(k*.5,off,crk,.5+.12*b+.14*f-crk*.3-pit*.22-off*.16);
}`

export interface Baked { col: THREE.Texture; dat: THREE.Texture }
/** Colours are kept as square roots, which holds more of the dark ones; heights go in the fourth channel. The second sheet has slopes and how rough it is. */
export function bake(gl: THREE.WebGLRenderer, size: number, aniso: number): Baked {
  const n = SPAN.length, make = () => { const t = new THREE.WebGLArrayRenderTarget(size, size, n, { depthBuffer: false, generateMipmaps: false, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, anisotropy: aniso }); return t }, col = make(), dat = make(), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), layer = { value: 0 }
  const vertexShader = 'varying vec2 v; void main(){ v=uv; gl_Position=vec4(position.xy,0.,1.); }', opts = { vertexShader, depthTest: false, depthWrite: false }
  const paint = new THREE.ShaderMaterial({ ...opts, uniforms: { uLayer: layer }, fragmentShader: `${LIB}${PAINT} void main(){ vec4 c=uLayer<.5?tar(v):uLayer<1.5?paving(v):uLayer<2.5?grass(v):uLayer<3.5?earth(v):uLayer<4.5?wear(v):plaster(v); gl_FragColor=vec4(uLayer>3.5?c.rgb:sqrt(clamp(c.rgb,0.,1.)),clamp(c.a,0.,1.)); }` })
  const carve = new THREE.ShaderMaterial({ ...opts, uniforms: { uLayer: layer, t: { value: col.texture }, uN: { value: size }, uDeep: { value: 1 } }, fragmentShader: `${LIB} precision highp sampler2DArray; uniform sampler2DArray t; uniform float uN,uDeep; float H(vec2 o){ return textureLod(t,vec3(v+o/uN,uLayer),0.).a; }
    void main(){ float x=H(vec2(-1.,0.))-H(vec2(1.,0.)),y=H(vec2(0.,-1.))-H(vec2(0.,1.)),c=H(vec2(0.)),w=(H(vec2(3.,0.))+H(vec2(-3.,0.))+H(vec2(0.,3.))+H(vec2(0.,-3.)))*.25; vec3 n=normalize(vec3(vec2(x,y)*uDeep,1.)); gl_FragColor=vec4(n.xy*.5+.5,clamp(.5+(c-w)*1.6,0.,1.),c); }` })
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), paint); mesh.frustumCulled = false; scene.add(mesh); const was = gl.getRenderTarget()
  for (let k = 0; k < n; k++) { layer.value = k; gl.setRenderTarget(col, k); gl.render(scene, cam) }
  mesh.material = carve; [2.2, 3.4, 2.6, 2.8, 2.4, 2.2].forEach((deep, k) => { layer.value = k; carve.uniforms.uDeep.value = deep; gl.setRenderTarget(dat, k); gl.render(scene, cam) }); gl.setRenderTarget(was)
  const g = gl.getContext() as WebGL2RenderingContext; for (const t of [col, dat]) { const h = (gl.properties.get(t.texture) as { __webglTexture: WebGLTexture }).__webglTexture; gl.state.bindTexture(g.TEXTURE_2D_ARRAY, h); g.generateMipmap(g.TEXTURE_2D_ARRAY); gl.state.unbindTexture() } mesh.geometry.dispose(); paint.dispose(); carve.dispose(); return { col: col.texture, dat: dat.texture }
}
