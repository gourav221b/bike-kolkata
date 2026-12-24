import * as THREE from 'three'
import { type Baked, SPAN } from './bake'
import { facades, signAtlas } from './paint'

/** Values every shader shares. night runs 0 to 1, and so does wet. */
export const U = { night: { value: 0 }, time: { value: 0 }, wet: { value: 0 } }

const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`

/** Sheets where the glass is new and the walls are clad, so nothing peels. */
const CLAD = 'float clad=step(4.5,lay)*step(lay,6.5)+step(24.5,lay)*step(lay,25.5)+step(27.5,lay);'
export function facadeMaterial(aniso: number, baked: Baked) {
  const [col, data] = facades(aniso)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tCol: { value: col }, tDat: { value: data }, tBake: { value: baked.col }, tDent: { value: baked.dat }, uNight: U.night, uWet: U.wet })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying vec3 vFace; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=aFace; vWp=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tCol,tDat,tBake,tDent; uniform float uNight,uWet; varying vec3 vFace; varying vec3 vWp; vec3 indoors=vec3(0.);\n${NOISE}`)
      .replace('#include <map_fragment>', `
        float lay=floor(vFace.z+.5); vec3 fuv=vec3(vFace.xy,lay); vec4 dat=texture(tDat,fuv); vec3 tc=texture(tCol,fuv).rgb; ${CLAD}
        float glassK=dat.b,far=length(vViewPosition),close=1.-smoothstep(18.,55.,far); vec3 wn=normalize(vNormal)*mat3(viewMatrix); bool upright=abs(wn.y)<.4; vec2 wt=normalize(vec2(wn.z,-wn.x)+1e-5); float along=dot(vWp.xz,wt); vec2 dent=vec2(0.);
        float big=vn(vWp.xz*.11+vWp.y*.13)*.6+vn(vWp.xz*.6+vec2(vWp.y*.5,0.))*.4;
        if(close>0.){ vec3 q=vec3((upright?vec2(along,vWp.y):vWp.xz)/2.3,5.); vec4 pl=texture(tBake,q); float bare=(1.-glassK)*close; tc*=mix(1.,pl.r*2.,bare*.9); tc=mix(tc,tc*vec3(.62,.58,.54)+vec3(.03,.026,.022),pl.g*bare*(1.-clad)*smoothstep(.35,.6,big)); dent=(texture(tDent,q).rg*2.-1.)*bare; }
        tc*=mix(.74,1.12,big);
        if(upright){ float run=vn(vec2(along*1.7,vWp.y*.16+3.))*.65+vn(vec2(along*6.3,vWp.y*.3))*.35; tc*=1.-smoothstep(.52,.86,run)*(.34-.2*clad)*(1.-glassK); tc*=mix(vec3(.6,.57,.53),vec3(1.),smoothstep(0.,1.3+run,vWp.y)); }
        diffuseColor.rgb*=tc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness-uWet*.35*(1.-wn.y*wn.y),.07,glassK);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=0.;')
      .replace('#include <normal_fragment_maps>', `
        vec3 upV=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        if(abs(dot(normal,upV))<.9){ vec3 tv=normalize(cross(upV,normal)); vec2 nn=(dat.rg*2.-1.)*(1.-glassK*.8)+dent*.7; if(glassK>.5) nn+=(vec2(vn(vWp.xz*2.3+vWp.y),vn(vWp.xz*1.9-vWp.y*2.1))-.5)*.035*(1.-clad*.6); float nz=sqrt(max(.05,1.-dot(nn,nn))); normal=normalize(tv*nn.x-upV*nn.y+normal*nz); }`)
      .replace('#include <emissivemap_fragment>', `
        vec2 room=floor(vec2(fuv.x*4.,-fuv.y*3.)); float rh=h21(room+floor(vWp.xz*.04)*7.3);
        float shop=step(7.5,lay)*step(lay,11.5); float on=max(shop,step(.52,rh));
        vec3 warm=mix(vec3(1.,.62,.27),vec3(.75,.92,1.),step(.86,fract(rh*7.7))); float lit=dat.a*on*uNight;
        if(glassK>.5&&shop<.5&&upright&&far<90.){
          // There is a room behind each window: follow the eye in until it meets a wall, the floor, the ceiling or a curtain.
          vec3 e=normalize(vWp-cameraPosition); vec3 d=vec3(dot(e.xz,wt),e.y,max(.04,-dot(e,wn))); vec3 size=vec3(3.2,3.3,3.4+rh*2.); vec3 p=vec3(fract(fuv.x*4.)*size.x,fract(-fuv.y*3.)*size.y,0.);
          vec3 t=vec3(((d.x>0.?size.x:0.)-p.x)/(abs(d.x)<1e-3?1e-3:d.x),((d.y>0.?size.y:0.)-p.y)/(abs(d.y)<1e-3?1e-3:d.y),size.z/d.z); float k=min(t.x,min(t.y,t.z)); vec3 h=p+d*k;
          vec3 paint=mix(vec3(.55,.62,.52),mix(vec3(.62,.52,.4),vec3(.46,.56,.62),step(.66,fract(rh*3.3))),step(.33,fract(rh*3.3))); vec3 c=k==t.y?(d.y>0.?vec3(.66):vec3(.3,.22,.16)):paint*(k==t.z?.8:1.);
          if(k==t.z){ float shelf=step(.62,fract(rh*5.1)); vec2 q=h.xy/size.xy; c=mix(c,vec3(.16,.1,.07)*(.7+.6*h21(floor(q*vec2(9.,7.)))),shelf*step(.2,q.x)*step(q.x,.62)*step(q.y,.62)); }
          float drape=step(.45,fract(rh*11.3)),half_=.18+.3*fract(rh*17.); vec2 cu=p.xy+d.xy*(.12/d.z); float cx=cu.x/size.x; float cloth=drape*max(step(cx,half_),step(1.-half_*.8,cx)); vec3 dye=mix(vec3(.55,.2,.16),mix(vec3(.2,.34,.44),vec3(.66,.58,.42),step(.6,fract(rh*23.))),step(.3,fract(rh*23.)))*(.6+.4*sin(cu.x*34.)); float deep=h.z/size.z;
          vec3 day=c*mix(.17,.025,deep)*(1.-uNight*.92); vec3 night=c*warm*(1.35-.5*deep)*lit*1.5; indoors=mix(day+night,dye*(.13*(1.-uNight*.92)+lit*.55*warm),cloth); indoors*=close*.4+.6; diffuseColor.rgb*=.16; }
        else totalEmissiveRadiance+=lit*mix(warm*(.35+rh*.9),tc*2.6,shop);`)
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor=mix(material.specularColor,vec3(.1+.09*clad),glassK); material.specularColorBlended=mix(material.specularColorBlended,vec3(.1+.09*clad),glassK);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\ntotalEmissiveRadiance+=indoors*(1.-.6*pow(1.-saturate(dot(geometryNormal,geometryViewDir)),4.));')
  }
  return m
}

export const KIND = { road: 0, walk: 1, grass: 2, plot: 3, kerb: 4, paint: 5, bank: 6 }
const SP = SPAN.map((n) => n.toFixed(2))
export function groundMaterial(baked: Baked) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tCol: { value: baked.col }, tDat: { value: baked.dat }, uNight: U.night, uWet: U.wet })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aKind; varying vec2 vKind; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=aKind; vWp=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tCol,tDat; uniform float uWet; varying vec2 vKind; varying vec3 vWp; float gloss=0.;\n${NOISE}
        /** Another copy, turned and larger, takes over with distance so the repeat does not show. */
        vec3 lay3(vec2 p,float k,float span,float far,out vec4 dt){ vec4 a=texture(tCol,vec3(p/span,k)); dt=texture(tDat,vec3(p/span,k)); vec2 r=vec2(p.x*.829-p.y*.559,p.x*.559+p.y*.829)/(span*3.3)+.37; vec3 b=texture(tCol,vec3(r,k)).rgb; vec3 c=mix(a.rgb,b,.18+.42*far); return c*c; }`)
      .replace('#include <map_fragment>', `
        float kd=floor(vKind.x+.5),dist=length(vViewPosition),far=smoothstep(9.,70.,dist),rgh=.95; vec2 P=vWp.xz,slope=vec2(0.); vec3 tc; vec4 dt;
        float big=vn(P*.045)*.6+vn(P*.21)*.4;
        if(kd<.5||kd>4.5){
          vec4 g=texture(tCol,vec3(P/${SP[0]},0.)); dt=texture(tDat,vec3(P/${SP[0]},0.)); vec2 r=vec2(P.x*.961-P.y*.276,P.x*.276+P.y*.961)/${SP[4]}; vec4 w=texture(tCol,vec3(r,4.)),wd=texture(tDat,vec3(r,4.)); vec2 wn=wd.xy*2.-1.; wn=vec2(wn.x*.961+wn.y*.276,-wn.x*.276+wn.y*.961);
          float crk=smoothstep(.3,.75,w.g+(.55-g.a)*.7*(1.-far)); tc=g.rgb*g.rgb*w.r*2.*(1.-crk*.5)*mix(.74,1.12,dt.b)*mix(.86,1.1,big); rgh=mix(.93,.6,w.b*.9+.1)-g.a*.08; slope=(dt.xy*2.-1.)*(1.-far)*.55+wn*.5;
          if(kd>4.5&&kd<5.5){ float worn=vn(P*5.)*.32+vn(P*.8+3.)*.4+g.a*.42; vec3 pc=vKind.y>.5?vec3(.62,.37,.05):vec3(.62,.61,.57); float on=smoothstep(.44,.6,worn)*(1.-crk); tc=mix(tc,pc*(.78+.3*g.a),on*.9); rgh=mix(rgh,.68,on); slope*=1.-on*.5; }
          if(kd>5.5) tc*=vec3(1.05,1.,.9); }
        else if(kd<1.5){ tc=lay3(P,1.,${SP[1]},far*.3,dt)*mix(.72,1.14,big); rgh=.86; slope=(dt.xy*2.-1.)*(1.-far)*.8; tc*=mix(.7,1.08,dt.b); }
        else if(kd<2.5){ float dry=vn(P*.03+31.)*.65+vn(P*.16+7.)*.35; tc=lay3(P,2.,${SP[2]},far,dt)*mix(vec3(.74,1.02,.58),vec3(1.05,1.05,.72),vn(P*.012)*.6+vn(P*.09)*.4); vec4 de; vec3 e=lay3(P,3.,${SP[3]},far,de)*vec3(.95,.9,.8); float k=smoothstep(.55,.68,dry+(.5-dt.a)*.22); tc=mix(tc,e,k*.9); dt=mix(dt,de,k); slope=(dt.xy*2.-1.)*(1.-far); tc*=mix(.6,1.12,dt.b); }
        else if(kd<3.5){ float gr=vKind.y,wild=smoothstep(.78-gr*.62,.9-gr*.5,vn(P*.031+3.)*.65+vn(P*.17)*.35); tc=lay3(P,3.,${SP[3]},far,dt)*vec3(1.,.95,.87)*mix(.8,1.12,big); if(wild>0.){ vec4 dg; vec3 g=lay3(P,2.,${SP[2]},far,dg)*mix(vec3(.76,1.02,.6),vec3(1.02,1.03,.7),vn(P*.05)); float k=wild*smoothstep(.2,.6,wild+dg.a-.3); tc=mix(tc,g,k); dt=mix(dt,dg,k); } slope=(dt.xy*2.-1.)*(1.-far)*.9; tc*=mix(.66,1.1,dt.b); }
        else { vec2 q=vec2(vKind.y,vWp.y*1.3+dot(P,vec2(.37,.21)))/${SP[5]}; vec4 pl=texture(tCol,vec3(q,5.)); float st=step(.5,fract(vKind.y*.5)),worn=smoothstep(.3,.62,vn(vec2(vKind.y*3.,vWp.y*22.))*.55+vn(P*1.3)*.5-pl.g*.25); tc=vec3(.2,.19,.17)*pl.r*2.; tc=mix(tc,mix(vec3(.6,.62,.6),vec3(.05,.15,.42),st)*pl.r*2.*mix(.6,1.,smoothstep(0.,.12,vWp.y)),worn*.88); rgh=.8; }
        if(uWet>0.){ float low=smoothstep(.42,.72,vn(P*.3+5.)*.6+vn(P*.9)*.4)*step(kd,5.6); gloss=uWet*(kd<.5||kd>4.5?.55+.45*low:kd<1.5?.5+.3*low:.3*low); tc*=mix(1.,.5,uWet*(kd<3.5?1.:.6)); rgh=mix(rgh,.1,gloss); slope*=1.-gloss*.85; }
        diffuseColor.rgb=tc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', 'if(kd<3.5||kd>4.5) normal=normalize(normal+(viewMatrix*vec4(slope.x,0.,slope.y,0.)).xyz);')
  }
  return m
}

/** Plain painted objects, with optional lettering from the sign sheet. */
export function solidMaterial(atlas: THREE.Texture | null, opts: THREE.MeshStandardMaterialParameters = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, map: atlas, ...opts })
  m.onBeforeCompile = (s) => {
    s.uniforms.uNight = U.night
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aGlow; varying float vGlow;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow=aGlow;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uNight; varying float vGlow;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vGlow*uNight;')
  }
  return m
}
export { signAtlas }

export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, '#fff'); g.addColorStop(0.12, 'rgba(255,255,255,.75)'); g.addColorStop(0.4, 'rgba(255,255,255,.2)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}
