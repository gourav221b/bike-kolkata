// Makes public/share.jpg, the picture shown when someone posts a link. Usage: node scripts/share.mjs, with a preview server running.
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 630 } })
p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); await p.goto((process.env.BASE ?? 'http://localhost:4173') + '/?debug&still'); await p.waitForSelector('.ready, .failed', { timeout: 200000 })
console.log(JSON.stringify(await p.evaluate(async (along) => {
  const K = window.kolkata; await K.bring('jupiter'); K.mountUp('jupiter')
  const s = K.STARTS.find((q) => q.id === 'park'), q = K.city.nearest(s.x, s.z), e = q.edge, a = K.city.at(e, e.len * along), h = Math.atan2(a.dx, -a.dz), o = e.w * 0.2, x = a.x + a.dz * o, z = a.z - a.dx * o; await K.shot({ x, z, h, steps: 60 }); await K.shot({ x, z, h, steps: 420 })
  // Keep the lens clear, then stand behind the rider's left shoulder so that the title has the left of the frame.
  const B = K.bike, S = Math.sin(B.heading), C = Math.cos(B.heading), at = (d, r) => [B.x + S * d + C * r, B.z - C * d + S * r], [cx, cz] = at(-3.9, 0.1), [tx, tz] = at(9, -3.1); K.traffic.cars = K.traffic.cars.filter((c) => Math.hypot(c.x - cx, c.z - cz) > 9)
  // Nothing yellow is parked behind the yellow lettering.
  K.tiles.parked = K.tiles.parked.filter((c) => { const dx = c.x - B.x, dz = c.z - B.z; return !(dx * S - dz * C > -6 && dx * S - dz * C < 19 && dx * C + dz * S < 0) }); K.tiles.version++
  document.querySelector('#hud').style.display = 'none'; const t = document.createElement('h1'); t.innerHTML = document.querySelector('#title h1').innerHTML; t.style.cssText = 'position:fixed;left:44px;bottom:40px;margin:0;font-size:188px;z-index:9'; document.body.append(t)
  return [e.name, e.len, await K.shot({ steps: 0, cam: [cx, 1.75, cz, tx, 2.1, tz] })]
}, Number(process.argv[2] ?? 0.4))))
await p.waitForTimeout(300); await p.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 86, timeout: 120000 }); await b.close()
