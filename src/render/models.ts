import * as THREE from 'three'

// Files made by scripts/models/bake.mjs and textures.py.
export const PEOPLE = ['male_adult_02', 'male_adult_08', 'female_adult_06', 'male_adult_15', 'female_adult_05', 'male_adult_14', 'female_adult_03', 'male_adult_13', 'female_adult_09', 'male_adult_20', 'female_adult_14', 'male_adult_03', 'female_adult_10', 'male_adult_10'] as const
/** The crowd above, then the two dressed for Kolkata. */
export const FOLK = [...PEOPLE, 'saree', 'dhoti'] as const
export const SAREE_WOMAN = PEOPLE.length, DHOTI_MAN = PEOPLE.length + 1, CYCLIST = PEOPLE.indexOf('male_adult_13')
export interface Clip { at: number; n: number; time: number; stride: number; name?: 'run' | 'ride' | 'pedal' | 'direct' | 'halt' | 'scold' }
export interface Model { lods: THREE.BufferGeometry[]; map?: THREE.Texture; clips?: Clip[]; bones?: number; pose?: THREE.DataTexture; size?: number[]; /** Which bone is the head. */ head?: number }
const ARR = { Int16Array, Int8Array, Uint16Array, Uint8Array, Uint32Array } as Record<string, new (b: ArrayBuffer, o: number, n: number) => THREE.TypedArray>
/** Stored positions are 1/2000 m in 16 bits; this turns the normalised value back into metres. */
export const UNPACK = 32767 / 2000

export class Models {
  m: Record<string, Model> = {}; tex: Record<string, THREE.Texture> = {}
  async load(base: string, aniso: number, tick: (done: number) => void) {
    const street = ['ambassador', 'swift', 'nano', 'lorry', 'bicycle', 'cart'], names = [...FOLK, 'goat', 'dog', 'auto', 'bus', 'motorbike', 'cyclerick', ...street], pics = [...FOLK, ...street, 'goat', 'goat2', 'dog', 'auto', 'bus', 'leaf-ash', 'leaf-aspen', 'leaf-pine', 'bark'], total = names.length + pics.length, tl = new THREE.TextureLoader(); let n = 0
    await Promise.all([
      ...names.map(async (k) => { this.m[k] = unpack(await unzip(await get(`${base}models/${k}.binz?v=${__PRINTS__.models}`))); tick(++n / total) }),
      ...pics.map(async (k) => { const t = await tl.loadAsync(`${base}models/${k}.webp?v=${__PRINTS__.models}`); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso; if (k === 'bark' || k.startsWith('leaf')) t.wrapS = t.wrapT = THREE.RepeatWrapping; this.tex[k] = t; tick(++n / total) }),
    ])
    for (const k of names) this.m[k].map = this.tex[k]
  }
  private rides: Record<string, Promise<void>> = {}
  /** Fetches a scooter the first time somebody wants to ride it. Phones get its textures at half size. */
  ride(k: string, base: string, aniso: number, small: boolean) {
    const tex = async (f: string, colour: boolean) => { const r = await fetch(`${base}models/${f}.webp?v=${__PRINTS__.models}`); if (!r.ok) throw new Error(`${f}: ${r.status}`); const b = await r.blob(), full = await createImageBitmap(b), im = small ? await createImageBitmap(full, { resizeWidth: full.width / 2, resizeHeight: full.height / 2, resizeQuality: 'high' }) : full; const t = new THREE.Texture(im); if (colour) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = aniso; t.needsUpdate = true; this.tex[f] = t }
    return (this.rides[k] ??= Promise.all([get(`${base}models/${k}.binz?v=${__PRINTS__.models}`).then(unzip).then((b) => { this.m[k] = unpack(b) }), tex(k, true), ...(FLAT.includes(k) ? [] : [tex(k + '-n', false), tex(k + '-m', false)])]).then(() => {}).catch((e) => { delete this.rides[k]; throw e }))
  }
}
/** Scanned from photographs, so there is only a picture and no separate polish or dents. */
export const FLAT = ['jupiter', 'vespa']
const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`${u}: ${r.status}`); return r.arrayBuffer() }
/** The files are gzipped by hand, because hosts do not compress binary files in transit. */
const unzip = (b: ArrayBuffer) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
function unpack(buf: ArrayBuffer): Model {
  const len = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len))), start = (4 + len + 3) & ~3, a: Record<string, THREE.TypedArray> = {}
  for (const [k, [type, at, n]] of Object.entries(h.arrays as Record<string, [string, number, number]>)) a[k] = new ARR[type](buf, start + at, n)
  const at: Record<string, THREE.BufferAttribute> = { position: new THREE.BufferAttribute(a.pos, 4, true), normal: new THREE.BufferAttribute(a.nor, 4, true), uv: new THREE.BufferAttribute(a.uv, 2, true) }
  if (a.col) at.color = new THREE.BufferAttribute(a.col, 4, true); if (a.si) { at.aBone = new THREE.BufferAttribute(a.si, 4); at.aWeight = new THREE.BufferAttribute(a.sw, 4, true) }
  const lods = (h.lods as [number, number][]).map(([s, n]) => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute((a.index as Uint16Array).slice(s, s + n), 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12); return g })
  let pose: THREE.DataTexture | undefined; if (a.pose) { pose = new THREE.DataTexture(a.pose as Uint16Array, h.bones * 3, h.frames, THREE.RGBAFormat, THREE.HalfFloatType); pose.needsUpdate = true }
  return { lods, clips: h.clips, bones: h.bones, pose, size: h.size, head: h.head }
}
/** Car paint has a hard clear coat: sharp reflections, strongest where the body curves away. Tyres and trim, which are nearly black and near the ground, are left dull. */
export const LACQUER = '#include <lights_physical_fragment>\nfloat coat=smoothstep(.02,.09,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))); material.roughness=mix(.55,material.roughness,coat); material.specularColor=vec3(.04+.02*coat); material.specularColorBlended=mix(material.specularColor,diffuseColor.rgb,metalnessFactor);'
/** Material for a packed, unposed model. */
export function packedMaterial(map: THREE.Texture | null, opts: THREE.MeshStandardMaterialParameters = {}, lacquer = false) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.5, ...opts }), patch = (s: THREE.WebGLProgramParametersWithUniforms) => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed=position*${UNPACK.toFixed(5)};`) }
  m.onBeforeCompile = lacquer ? (s) => { patch(s); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', LACQUER) } : patch; const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); depth.onBeforeCompile = patch; return { m, depth }
}
