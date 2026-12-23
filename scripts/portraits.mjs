// Takes the little pictures of everything you can ride. Needs `npx vite --port 4175` running.
// Usage: node scripts/portraits.mjs   (PW and CHROME as in shoot.mjs)
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
import sharp from 'sharp'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 800 } })
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto((process.env.BASE ?? 'http://localhost:4175') + '/credits/')
for (const id of ['cycle', 'jupiter', 'vino', 'vespa', 'ola']) {
  const url = await p.evaluate(async (id) => {
    const THREE = await import('/node_modules/.vite/deps/three.js').catch(() => import('/node_modules/three/build/three.module.js')), { Models, FLAT } = await import('/src/render/models.ts'), { scooterLook, roadster } = await import('/src/render/vehicles.ts'), { Mesher } = await import('/src/render/mesher.ts')
    const a = new Models(), file = id === 'cycle' ? 'bicycle' : id; if (id === 'cycle') FLAT.push('bicycle'); await a.ride(file, '/', 8, false); const look = id === 'cycle' ? roadster(a) : scooterLook(a, id, false)
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(960, 640); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15
    const s = new THREE.Scene(), room = new THREE.Scene(), box = (w, h, d, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); room.add(m) }
    box(20, 12, 20, 0, 4, 0, '#8f9aa5', 0.55); box(8, 0.2, 8, 0, 9.5, 0, '#ffffff', 7); box(0.2, 4, 8, -9.6, 4, 2, '#fff1da', 4); box(8, 3, 0.2, 0, 3, 9.6, '#ffffff', 3); box(20, 0.2, 20, 0, -1.8, 0, '#6b6357', 0.5); s.environment = new THREE.PMREMGenerator(r).fromScene(room, 0.03).texture
    const sun = new THREE.DirectionalLight('#fff3df', 2.4); sun.position.set(-4, 6, 3); s.add(sun); s.add(new THREE.Mesh(look.lods[0], look.mat))
    const cam = new THREE.PerspectiveCamera(18, 1.5, 0.1, 50), k = 0.42, d = 4.95; cam.position.set(-Math.cos(k) * d, 1.15, Math.sin(k) * d); cam.lookAt(0, id === 'cycle' ? 0.55 : 0.62, 0); r.render(s, cam); void Mesher; return r.domElement.toDataURL('image/png')
  }, id)
  const im = await sharp(Buffer.from(url.split(',')[1], 'base64')).resize(480, 320).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toBuffer(); writeFileSync(`public/models/ride-${id}.webp`, im); console.log(id, (im.length / 1024).toFixed(), 'KB')
}
await b.close()
