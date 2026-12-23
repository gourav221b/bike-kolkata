// Stages crashes and photographs them. Usage: node scripts/stage.mjs (see shoot.mjs for the environment variables)
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: 1000, height: 640 } }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('GPU')) console.log(m.text().slice(0, 600)) })
await p.goto((process.env.BASE ?? 'http://localhost:4173') + '/?debug&still'); await p.waitForSelector('.ready, .failed', { timeout: 200000 })
const snap = async (n) => { await p.waitForTimeout(900); await p.screenshot({ path: `.shots/${n}.jpg`, type: 'jpeg', quality: 88 }) }
const run = (kind, n, keys, place, more = '') => p.evaluate(async ([kind, n, keys, place, more]) => { const k = window.kolkata; k.mountUp(kind); if (place) await k.shot({ place, steps: 30, hour: 0 }); if (more) new Function('k', more)(k); for (const q of keys) dispatchEvent(new KeyboardEvent('keydown', { key: q })); for (let i = 0; i < n; i++) k.sim(1 / 60); for (const q of keys) dispatchEvent(new KeyboardEvent('keyup', { key: q })); k.draw(); const B = k.bike; return { v: +(B.speed * 3.6).toFixed(0), down: +B.down.toFixed(2), said: document.querySelector('#shout').textContent } }, [kind, n, keys, place, more])
// Put someone straight ahead and ride at them.
const ahead = 'const B=k.bike,s=Math.sin(B.heading),c=-Math.cos(B.heading);k.traffic.cars.length=0;let n=0;for(const q of k.walkers.list)if(!q.kid&&n<3){q.x=B.x+s*(13+n*1.4)-c*(n-1)*.8;q.z=B.z+c*(13+n*1.4)+s*(n-1)*.8;q.idle=true;q.h=n*2;n++}B.speed=12;'
console.log('ride', await run('jupiter', 100, ['w'], 'victoria')); await snap('s_ride')
console.log('rider view', await p.evaluate(() => { const k = window.kolkata; k.swapView(); k.draw() })); await snap('s_rider'); await p.evaluate(() => window.kolkata.swapView())
const until = await p.evaluate((ahead) => { const k = window.kolkata; new Function('k', ahead)(k); let at = 0; dispatchEvent(new KeyboardEvent('keydown', { key: 'w' })); for (let i = 0; i < 200 && !at; i++) { k.sim(1 / 60); if (k.walkers.cries.some((c) => c.kind === 'hit')) at = i } for (let i = 0; i < 14; i++) k.sim(1 / 60); dispatchEvent(new KeyboardEvent('keyup', { key: 'w' })); k.draw(); return [at, k.bike.speed, k.walkers.list.filter((q) => q.fell).length] }, `k.shot({place:'newmarket',steps:30});` + ahead); console.log('hit', until); await snap('s_hit')
// Stand back and watch them.
const watch = (n) => p.evaluate((n) => { const k = window.kolkata; k.bike.speed = 0; for (let i = 0; i < n; i++) k.sim(1 / 60); const q = window.who ??= k.walkers.list.find((q) => q.fell); if (!q) return 'nobody'; const s = Math.sin(k.bike.heading), c = -Math.cos(k.bike.heading); k.bike.x = q.x - s * 4.5; k.bike.z = q.z - c * 4.5; k.draw(); return [q.fell, q.tilt, q.cross, document.querySelector('#shout').textContent] }, n)
console.log('lying', await watch(45)); await snap('s_lie'); console.log('up', await watch(150)); await snap('s_up')
const wall = 'const B=k.bike;for(let r=6;r<60;r+=1)for(let a=0;a<6.28;a+=.2){const x=B.x+Math.sin(a)*r,z=B.z-Math.cos(a)*r;if(k.city.blocked(x,z)){B.place(x-Math.sin(a)*9,z+Math.cos(a)*9,a);B.speed=11;return}}'
console.log('wall', await run('jupiter', 75, ['w'], 'parkstreet', wall)); await snap('s_wall')
console.log('cycle fall', await run('cycle', 85, ['w', 'shift'], 'parkstreet', wall)); await snap('s_cycle')
console.log('cycle ride', await run('cycle', 60, ['w'], 'esplanade')); await snap('s_cy2')
await b.close()
