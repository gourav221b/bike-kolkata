// Takes the same few pictures of the game each time, to hold a change against what was there before.
// Usage: PW=... CHROME=... node scripts/looks.mjs <tag> [name...]   ->   .shots/<tag>_<name>.jpg
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
/** name: [latitude, longitude, hour, compass heading, how long to ride before looking, special day] */
const LOOKS = {
  park: [22.55065, 88.354555, 0, 140], hogg: [22.5606, 88.35096, 0, 60], chow: [22.5577, 88.35038, 0, 5], maidan: [22.5545, 88.3475, 0, 200], maa: [22.5399, 88.3804, 0, 75, 8], sector5: [22.5725, 88.4320, 0, 200], royd: [22.5528, 88.3560, 0, 100],
  dusk: [22.55065, 88.354555, 1, 320], dusk2: [22.5577, 88.35038, 1, 185], night: [22.55298, 88.35227, 2, 140], night2: [22.5779, 88.47599, 2, 100], mist: [22.5545, 88.3475, 3, 20], mist2: [22.5597, 88.3522, 3, 95],
}
const [tag, ...only] = process.argv.slice(2), size = (process.env.SIZE ?? '1120x700').split('x').map(Number)
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: size[0], height: size[1] } })
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error' || /THREE|shader/i.test(m.text())) console.log('CONSOLE', m.text().slice(0, 1500)) })
await p.addInitScript(() => { localStorage.setItem('kolkata-ride', 'jupiter') })
await p.goto((process.env.BASE ?? 'http://localhost:4173') + '/?debug&still' + (process.env.Q ?? '')); await p.waitForSelector('.ready, .failed', { timeout: 300000 }); await p.addStyleTag({ content: '#hud, #intro { opacity: 0 !important }' })
for (const [n, [lat, lon, hour, deg, y = 0]] of Object.entries(LOOKS)) {
  if (only.length && !only.includes(n)) continue; const t = Date.now()
  const r = await p.evaluate(async ([lat, lon, hour, deg, y]) => {
    const K = window.kolkata, KX = 111320 * Math.cos((22.553 * Math.PI) / 180), x = (lon - 88.349) * KX, z = (22.553 - lat) * 110750, a = (deg * Math.PI) / 180, s = Math.sin(a), c = Math.cos(a)
    await K.shot({ x, z, hour, steps: 30 }); let pick = null, far = 80
    for (const e of K.city.around(x, z, 80)) for (let t = 0; t <= e.len; t += 2) { const p = K.city.at(e, t); if (p.y > 4 !== y > 0 || e.w < 5) continue; const d = Math.hypot(p.x - x, p.z - z) + (1 - Math.abs(p.dx * s - p.dz * c)) * 40; if (d < far) { far = d; pick = { ...p, e } } }
    if (pick) { const dir = Math.sign(pick.dx * s - pick.dz * c) || 1, off = pick.e.oneway ? 0 : -pick.e.w / 4 * dir; await K.shot({ x: pick.x - pick.dz * off, z: pick.z + pick.dx * off, y: pick.y, h: Math.atan2(pick.dx * dir, -pick.dz * dir), hour, steps: 240 }) }
    const o = await K.shot({ steps: 2 }); return [pick?.e.name, o.calls, o.tris]
  }, [lat, lon, hour, deg, y]); await p.waitForTimeout(150); await p.screenshot({ path: `.shots/${tag}_${n}.jpg`, type: 'jpeg', quality: 88, timeout: 180000 }); console.log(n, JSON.stringify(r), ((Date.now() - t) / 1000).toFixed(0) + 's')
}
await b.close()
