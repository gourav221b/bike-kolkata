// How light behaves in every material: two ranges of sun shadow, air that thickens with distance and glows
// towards the sun, and street lamps that light whatever stands near them.
// It rewrites the pieces that three.js builds its shaders from, so it has to be imported before anything is drawn.
import * as THREE from 'three'
import { U } from './materials'

/** Fewer looks at each shadow, for phones. Call it before anything is drawn. */
export const goEasy = () => { chunk.common = `#define LITE\n${chunk.common}` }

/** Lamps are kept in a small picture of the ground around the rider: 128 squares each way, 2 m to a square. */
const N = 128, STEP = 2, WIDE = N * STEP
const lampData = new Uint16Array(N * N * 4), lampMap = new THREE.DataTexture(lampData, N, N, THREE.RGBAFormat, THREE.HalfFloatType)
lampMap.minFilter = lampMap.magFilter = THREE.LinearFilter; lampMap.needsUpdate = true

/** Values every built-in material shares. */
export const AIR = {
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunAir: { value: new THREE.Color() },
  /** Haze per metre, how high it reaches in metres, and whether anything but the sun is shining (1) or not (0). */
  uHaze: { value: new THREE.Vector3(0.0004, 260, 0) },
  uLampMap: { value: lampMap }, /** Corner of the lamp picture, 1 / its width, and how bright the lamps are. */ uLampAt: { value: new THREE.Vector4(0, 0, 1 / WIDE, 0) },
}
{
  const plain = THREE.UniformsUtils.clone
  THREE.UniformsUtils.clone = ((u: Record<string, THREE.IUniform>) => 'fogColor' in u ? Object.assign(plain(u), AIR) : plain(u)) as typeof plain
}

const chunk = THREE.ShaderChunk as Record<string, string>, swap = (name: string, a: string | RegExp, b: string) => { const s = chunk[name], t = s.replace(a, () => b); if (s === t) throw new Error(`three.js changed: ${name}`); chunk[name] = t }

/** Bright values are squeezed below 1 while the picture is being drawn, so that smoothed edges against a bright sky stay smooth. film.ts opens them out again. */
export const SQUEEZE = 'vec3 squeeze(vec3 c){ c=max(c,0.); return c/(1.+max(c.r,max(c.g,c.b))); }', OPEN = 'vec3 open(vec3 c){ c=clamp(c,0.,1.); return c/max(.05,1.-max(c.r,max(c.g,c.b))); }'
chunk.common += `\n${SQUEEZE}\n`
chunk.premultiplied_alpha_fragment = `gl_FragColor.rgb=squeeze(gl_FragColor.rgb);\n${chunk.premultiplied_alpha_fragment}`

{ const sp = THREE.ShaderLib.sprite, was = sp.fragmentShader; sp.fragmentShader = was.replace('#include <fog_fragment>', '#include <fog_fragment>\ngl_FragColor.rgb=squeeze(gl_FragColor.rgb);'); if (sp.fragmentShader === was) throw new Error('three.js changed: sprite') }
chunk.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vFogAt;\n#endif'
chunk.fog_vertex = '#ifdef USE_FOG\n vFogAt=mvPosition.xyz;\n#endif'
/** The glow of the sun in the air. The sky uses the same one, so the two meet without a seam. */
export const GLOW = 'float sunGlow(float s){ return pow(s,5.)*.15+pow(s,28.)*.2; }'
chunk.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogAt;
 #ifndef HAZE
 #define HAZE
 uniform vec3 uSunDir,uSunAir,uHaze;
 #endif
 ${GLOW}
#endif`
chunk.fog_fragment = `#ifdef USE_FOG
 { float fd=length(vFogAt); vec3 fv=vFogAt/fd; float fup=dot(fv,viewMatrix[1].xyz), fs=max(dot(fv,(viewMatrix*vec4(uSunDir,0.)).xyz),0.);
   float fk=fup*fd/uHaze.y, thin=exp(-max(cameraPosition.y,0.)/uHaze.y)*(abs(fk)<.01?1.-fk*.5:(1.-exp(-clamp(fk,-20.,20.)))/fk);
   float fa=1.-exp(-(uHaze.x*fd+fogDensity*fogDensity*fd*fd)*thin);
   gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor+uSunAir*sunGlow(fs),fa); }
#endif`

// ---------- the sun: a sharp shadow close by, and a wide one that is refreshed now and then ----------
chunk.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
 float shade(sampler2DShadow m, vec2 size, float bias, float r, vec3 c, float phi){
   c.z+=bias; if(c.z>1.) return 1.; vec2 t=r/size; float s=0.;
   #ifdef LITE
   for(int i=0;i<4;i++) s+=texture(m,vec3(c.xy+vogelDiskSample(i,4,phi)*t,c.z)); return s*.25;
   #else
   for(int i=0;i<8;i++) s+=texture(m,vec3(c.xy+vogelDiskSample(i,8,phi)*t,c.z)); return s*.125;
   #endif
 }
 float sunShade(){
   float phi=interleavedGradientNoise(gl_FragCoord.xy)*PI2; vec3 a=vDirectionalShadowCoord[0].xyz; vec2 e=abs(a.xy-.5); float k=smoothstep(.42,.49,max(e.x,e.y)), s=1.;
   if(k<1.) s=shade(directionalShadowMap[0],directionalLightShadows[0].shadowMapSize,directionalLightShadows[0].shadowBias,directionalLightShadows[0].shadowRadius,a,phi);
   #if NUM_DIR_LIGHT_SHADOWS > 1
   if(k>0.){ vec3 b=vDirectionalShadowCoord[1].xyz; vec2 g=abs(b.xy-.5); float o=smoothstep(.40,.495,max(g.x,g.y)), w=1.;
     if(o<1.) w=mix(shade(directionalShadowMap[1],directionalLightShadows[1].shadowMapSize,directionalLightShadows[1].shadowBias,directionalLightShadows[1].shadowRadius,b,phi),1.,o); s=mix(s,w,k); }
   #else
   s=mix(s,1.,k);
   #endif
   return s;
 }
#endif`
{
  const s = chunk.lights_fragment_begin, from = s.indexOf('#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )'), to = s.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )'); if (from < 0 || to < 0) throw new Error('three.js changed: sun')
  chunk.lights_fragment_begin = `${s.slice(0, from)}
  float sunSeen=1.;
  #if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
    getDirectionalLightInfo( directionalLights[ 0 ], directLight );
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && defined( SHADOWMAP_TYPE_PCF )
    if( receiveShadow ) sunSeen=sunShade();
    #endif
    directLight.color*=sunSeen;
    RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
  #endif
  ${s.slice(to)}`
  // By day the headlight and the blue lamp are off, so skip the sums.
  for (const kind of ['POINT', 'SPOT']) {
    const low = kind.toLowerCase(), re = new RegExp(`(#pragma unroll_loop_start\\s*for \\( int i = 0; i < NUM_${kind}_LIGHTS; i \\+\\+ \\) \\{[\\s\\S]*?#pragma unroll_loop_end)`), src = chunk.lights_fragment_begin
    chunk.lights_fragment_begin = src.replace(re, (m) => `if(uHaze.z>0.){\n${m}\n}`); if (chunk.lights_fragment_begin === src) throw new Error(`three.js changed: ${low}`)
  }
}
chunk.lights_pars_begin += `
#ifndef HAZE
#define HAZE
uniform vec3 uSunDir,uSunAir,uHaze;
#endif
uniform sampler2D uLampMap; uniform vec4 uLampAt;
/** Light from the street lamps and shops near a point. Sides that face a lamp get more, because they look the picture up a little way out. */
vec3 lampLight(vec3 p, vec3 n){
  vec4 f=texture2D(uLampMap,(p.xz+n.xz*2.4-uLampAt.xy)*uLampAt.z); float up=n.y*.5+.5;
  float low=smoothstep(10.,4.,p.y), high=smoothstep(3.5,5.5,p.y)*smoothstep(18.,11.,p.y);
  return (vec3(1.,.72,.43)*(f.r*low+f.g*high)+vec3(1.,.84,.62)*f.b*smoothstep(5.,1.6,p.y))*mix(.42,1.,up*up)*uLampAt.w;
}`
swap('lights_fragment_begin', 'vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );', `vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	if(uLampAt.w>0.) irradiance+=lampLight(cameraPosition+geometryPosition*mat3(viewMatrix),geometryNormal*mat3(viewMatrix));`)

/** [x, z, radius, 0 for a street lamp or 1 for a shop, height] */
export type Lamp = [number, number, number, number, number]
/** Paints the lamps near the rider into the picture the materials read. */
export class Lamps {
  private at = { x: 1e9, z: 1e9, n: -1 }; private f = new Float32Array(N * N * 4)
  update(x: number, z: number, lamps: () => Lamp[], version: number) {
    AIR.uLampAt.value.w = U.night.value * 1.7; if (U.night.value < 0.05) return
    if (Math.hypot(x - this.at.x, z - this.at.z) < 16 && version === this.at.n) return; this.at = { x, z, n: version }
    const f = this.f.fill(0), x0 = Math.round(x / STEP - N / 2) * STEP, z0 = Math.round(z / STEP - N / 2) * STEP
    for (const [lx, lz, r, shop, y] of lamps()) {
      const u = (lx - x0) / STEP - 0.5, v = (lz - z0) / STEP - 0.5, R = (r * 1.7) / STEP; if (u < -R || v < -R || u > N + R || v > N + R) continue
      const ch = shop ? 2 : y > 3 ? 1 : 0, h2 = (r * 0.5) ** 2, amp = shop ? 0.55 : 1.35
      for (let j = Math.max(1, Math.ceil(v - R)); j <= Math.min(N - 2, v + R); j++) for (let i = Math.max(1, Math.ceil(u - R)); i <= Math.min(N - 2, u + R); i++) {
        const d2 = ((i - u) ** 2 + (j - v) ** 2) * STEP * STEP, edge = Math.max(0, 1 - d2 / (R * STEP) ** 2); f[(j * N + i) * 4 + ch] += amp * (h2 / (h2 + d2)) ** 1.5 * edge
      }
    }
    for (let i = 0; i < f.length; i++) lampData[i] = f[i] ? THREE.DataUtils.toHalfFloat(Math.min(4, f[i])) : 0
    lampMap.needsUpdate = true; AIR.uLampAt.value.set(x0, z0, 1 / WIDE, AIR.uLampAt.value.w)
  }
}
/** What is drawn into which shadow. Things that never move go in both; the wide one leaves out everything else. */
export const FAR_SHADOW = 1, NEAR_SHADOW = 2
/** Marks something that never moves, so that it throws a shadow in the distance too. */
export const still = <T extends THREE.Object3D>(o: T) => { o.traverse((c) => { if (c.castShadow) c.layers.enable(FAR_SHADOW) }); return o }
