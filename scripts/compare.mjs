// Photographs the game from a driver's eye at real places, to hold beside street photos. Usage: node scripts/compare.mjs [name...]
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
/** name: [latitude, longitude, compass heading, height of the eye above the road] */
export const SPOTS = {
  park_gantry: [22.551395, 88.353901, 142], park_allen: [22.55065, 88.354555, 140], park_east: [22.5498, 88.3556, 130], park_flurys: [22.55298, 88.35227, 140], chowringhee: [22.5577, 88.35038, 5], chow_north: [22.5592, 88.35045, 10], lindsay: [22.5597, 88.3522, 95], hogg: [22.5606, 88.35096, 60],
  ajc_deck: [22.541092, 88.357887, 92, 8], ajc_deck2: [22.541044, 88.359126, 92, 8], maa_mid: [22.5399, 88.3804, 75, 8], maa_east: [22.5432, 88.3950, 75, 8], maa_science: [22.546, 88.3993, 20, 8], under_maa: [22.5399, 88.3790, 80], bypass_n: [22.54897, 88.40111, 40], bypass_metro: [22.55128, 88.404, 50], chingrighata: [22.55257, 88.40747, 80],
  sector5_college: [22.5748, 88.4338, 40], sector5_webel: [22.5725, 88.4320, 200], newtown_road: [22.5779, 88.47599, 100], ecopark: [22.6000, 88.4650, 340], saltlake: [22.5760, 88.4150, 60], jcbose: [22.5480, 88.3620, 20], ripon: [22.5535, 88.3580, 90], royd: [22.5528, 88.3560, 100], topsia: [22.5460, 88.3850, 60],
}
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1024, height: 768 } }), only = process.argv.slice(2)
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto((process.env.BASE ?? 'http://localhost:4173') + '/?debug&still'); await p.waitForSelector('.ready, .failed', { timeout: 200000 })
await p.addStyleTag({ content: '#hud { opacity: 0 !important }' })
for (const [n, [lat, lon, deg, up = 0]] of Object.entries(SPOTS)) {
  if (only.length && !only.some((q) => n.startsWith(q))) continue
  const r = await p.evaluate(async ([lat, lon, deg, up]) => {
    const K = window.kolkata, KX = 111320 * Math.cos((22.553 * Math.PI) / 180), x0 = (lon - 88.349) * KX, z0 = (22.553 - lat) * 110750, a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a); await K.shot({ x: x0, z: z0, steps: 90 })
    // Stand in the middle of the nearest street of the right height that runs the right way.
    let pick = null, far = 60; for (const e of K.city.around(x0, z0, 60)) for (let t = 0; t <= e.len; t += 2) { const p = K.city.at(e, t); if ((p.y > 4) !== up > 0 || e.w < 5) continue; const d = Math.hypot(p.x - x0, p.z - z0) + (1 - (e.oneway ? 1 : -1) * 0 - Math.abs(p.dx * s - p.dz * c)) * 40 + (e.oneway && p.dx * s - p.dz * c < 0 ? 30 : 0); if (d < far) { far = d; pick = { ...p, e } } }
    if (pick) { await K.shot({ x: pick.x, z: pick.z, y: pick.y, steps: 60 }); const y = pick.y, dir = Math.sign(pick.dx * s - pick.dz * c) || 1, off = pick.e.oneway ? 0 : -pick.e.w / 4 * dir, x = pick.x - pick.dz * off, z = pick.z + pick.dx * off; const o = await K.shot({ steps: 1, cam: [x, y + 1.6, z, x + pick.dx * dir * 20, y + 2.6, z + pick.dz * dir * 20] }); return [pick.e.name, pick.e.w, y.toFixed(1), o.calls, o.tris] }
    const deck = location.hash; void deck; let h = null, best = 1e9; for (const y of [0, 9]) { const q = K.city.nearest(x0, z0, y); if (q && q.d < best) { best = q.d; h = q } }
    const x = K.bike.x, z = K.bike.z, y = K.city.height(x, z, K.bike.y); const o = await K.shot({ steps: 1, cam: [x, y + 1.6, z, x + s * 20, y + 2.2, z - c * 20] }); return [h?.edge.n, h?.edge.w, h && h.d.toFixed(1), y.toFixed(1), o.calls]
  }, [lat, lon, deg, up]); console.log(n, JSON.stringify(r)); await p.waitForTimeout(150); await p.screenshot({ path: `.shots/c_${n}.jpg`, type: 'jpeg', quality: 85, timeout: 120000 })
}
await b.close()
