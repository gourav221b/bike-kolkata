import * as THREE from 'three'
import { facades, grounds, signAtlas } from './paint'

/** Values every shader shares. night runs 0 to 1. */
export const U = { night: { value: 0 }, time: { value: 0 }, wind: { value: 1 } }

const NOISE = /* glsl */`
float h21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y); }
`

export function facadeMaterial(aniso: number) {
  const [col, data] = facades(aniso)
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, envMapIntensity: 0.9 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tCol: { value: col }, tDat: { value: data }, uNight: U.night })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aFace; varying vec3 vFace; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFace=aFace; vWp=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tCol,tDat; uniform float uNight; varying vec3 vFace; varying vec3 vWp;\n${NOISE}`)
      .replace('#include <map_fragment>', `
        vec3 fuv=vec3(vFace.xy,floor(vFace.z+.5)); vec4 dat=texture(tDat,fuv); vec3 tc=texture(tCol,fuv).rgb;
        float big=vn(vWp.xz*.11+vWp.y*.13)*.6+vn(vWp.xz*.6+vec2(vWp.y*.5,0.))*.4;
        tc*=mix(.74,1.12,big); tc*=mix(.62,1.,smoothstep(0.,1.6,vWp.y));
        diffuseColor.rgb*=tc; float glassK=dat.b;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(roughness,.13,glassK);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=glassK*.35;')
      .replace('#include <normal_fragment_maps>', `
        vec3 upV=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz);
        if(abs(dot(normal,upV))<.9){ vec3 tv=normalize(cross(upV,normal)); vec2 nn=dat.rg*2.-1.; float nz=sqrt(max(.05,1.-dot(nn,nn))); normal=normalize(tv*nn.x-upV*nn.y+normal*nz); }`)
      .replace('#include <emissivemap_fragment>', `
        vec2 room=floor(vec2(fuv.x*4.,-fuv.y*3.)); float rh=h21(room+floor(vWp.xz*.04)*7.3);
        float shop=step(7.5,fuv.z)*step(fuv.z,11.5); float on=max(shop,step(.52,rh));
        vec3 warm=mix(vec3(1.,.62,.27),vec3(.75,.92,1.),step(.86,fract(rh*7.7)));
        totalEmissiveRadiance+=dat.a*on*uNight*mix(warm*(.35+rh*.9),tc*2.2,shop);`)
  }
  return m
}

export const KIND = { road: 0, walk: 1, grass: 2, plot: 3, kerb: 4, paint: 5, bank: 6 }
export function groundMaterial(aniso: number) {
  const [col, data] = grounds(aniso)
  const m = new THREE.MeshStandardMaterial({ roughness: 0.96, envMapIntensity: 0.55 })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tCol: { value: col }, tDat: { value: data }, uNight: U.night })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aKind; varying vec2 vKind; varying vec3 vWp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvKind=aKind; vWp=(modelMatrix*vec4(position,1.)).xyz;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tCol,tDat; varying vec2 vKind; varying vec3 vWp;\n${NOISE}`)
      .replace('#include <map_fragment>', `
        float kd=floor(vKind.x+.5); float lay=kd>3.5?(kd>5.5?3.:kd>4.5?0.:1.):kd; float sc=lay<.5?7.:lay<1.5?4.4:lay<2.5?6.5:8.;
        vec2 q=vWp.xz/sc; vec3 a=texture(tCol,vec3(q,lay)).rgb; vec3 b=texture(tCol,vec3(q.yx*.23+.37,lay)).rgb;
        float far=smoothstep(12.,90.,length(vViewPosition)); vec3 tc=mix(a,b,.28+.4*far);
        float big=vn(vWp.xz*.045)*.6+vn(vWp.xz*.21)*.4; tc*=mix(.8,1.16,big); float rgh=.96;
        if(kd<.5){ float oil=vn(vWp.xz*.33+9.); tc*=mix(1.,.72,smoothstep(.62,.8,oil)); rgh=mix(.9,.55,smoothstep(.66,.84,oil)); }
        if(kd>1.5&&kd<2.5){ float dry=vn(vWp.xz*.03+31.)*.65+vn(vWp.xz*.16+7.)*.35; tc=mix(tc,texture(tCol,vec3(vWp.xz/8.,3.)).rgb*vec3(1.06,.98,.86),smoothstep(.56,.72,dry)*.85); tc*=mix(vec3(.86,1.02,.74),vec3(1.1,1.,.8),vn(vWp.xz*.012)); }
        if(kd>2.5&&kd<3.5){ float gr=vKind.y, wild=smoothstep(.78-gr*.62,.9-gr*.5,vn(vWp.xz*.031+3.)*.65+vn(vWp.xz*.17)*.35); tc*=vec3(1.04,.99,.9); tc=mix(tc,texture(tCol,vec3(vWp.xz/6.5,2.)).rgb*mix(vec3(.74,.96,.62),vec3(1.02,.98,.72),vn(vWp.xz*.05)),wild*.9); }
        if(kd>3.5&&kd<4.5){ float st=step(.5,fract(vKind.y*.5)); float worn=smoothstep(.3,.62,vn(vec2(vKind.y*3.,vWp.y*22.))*.6+vn(vWp.xz*1.3)*.5); tc=mix(tc*.8,mix(vec3(.82,.84,.82),vec3(.07,.22,.55),st),worn*.86); }
        if(kd>4.5&&kd<5.5){ float worn=vn(vWp.xz*5.)*.5+vn(vWp.xz*.8+3.)*.5; tc=mix(tc,vKind.y>.5?vec3(.86,.62,.12):vec3(.83,.82,.77),smoothstep(.26,.5,worn)*.85); }
        diffuseColor.rgb=tc; vec3 gd=texture(tDat,vec3(q,lay)).rgb;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=rgh;')
      .replace('#include <normal_fragment_maps>', 'if(kd<3.5){ vec2 nn=(gd.rg*2.-1.)*(1.-far)*(kd<.5?.22:.7); normal=normalize(normal+(viewMatrix*vec4(nn.x,0.,nn.y,0.)).xyz); }')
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
