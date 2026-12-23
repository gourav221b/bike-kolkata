// Rides across the bigger city and photographs it: start points, flyover, map and how long loading takes. Usage: node scripts/far.mjs [names] (see shoot.mjs for the environment variables)
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const only = process.argv[2]?.split(','), phone = process.env.PHONE, p = await (await b.newContext(phone ? { viewport: { width: 390, height: 800 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 680 } })).newPage(); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/GPU|404|Failed to load/.test(m.text())) console.log(m.text().slice(0, 500)) })
await p.goto((process.env.BASE ?? 'http://localhost:4173') + '/?debug&still'); await p.waitForSelector('.ready, .failed', { timeout: 200000 })
const shot = async (n) => { await p.waitForTimeout(900); await p.screenshot({ path: `.shots/${phone ? 'k' : 'f'}_${n}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 }) }
const step = async (n, f) => { if (only && !only.includes(n)) return; console.log(n, JSON.stringify(await p.evaluate(f))); await shot(n) }
await p.evaluate(() => { window.K = window.kolkata; K.run = (n) => { for (let i = 0; i < n; i++) K.sim(1 / 60); K.draw(); K.slip() } })
for (const id of ['maa', 'sector5', 'newtown']) if (!only || only.includes('title')) { await p.click(`#starts input[value=${id}]`, { force: true }); await p.waitForSelector('.ready', { timeout: 100000 }); await p.evaluate(() => { K.sim(1 / 60); K.draw() }); await shot('title_' + id) }
await p.evaluate(() => K.shot({ steps: 1 }))
await step('ramp', async () => { K.mountUp('jupiter'); K.errands.litres = 5; await K.shot({ x: 2475, z: 1508, y: 8.2, steps: 30 }); K.choose(8721, -2422, 'College More'); document.querySelector('#choice-way').click(); K.run(80) })
await step('ride', async () => { // a sat nav rider, timing every bit of building work on the way
  const T = { up: [], load: [] }, up = K.tiles.update.bind(K.tiles), add = K.blocks.add.bind(K.blocks); K.tiles.update = (...a) => { const t = performance.now(), r = up(...a); T.up.push(performance.now() - t); return r }; K.blocks.add = (...a) => { const t = performance.now(), r = add(...a); T.load.push(performance.now() - t); return r }
  const B = K.bike; const path = []; let bare = 0, falls = 0, high = 0; const x0 = B.x, z0 = B.z
  for (let i = 0; i < 60 * 150; i++) { if (i % 6 === 0) { const r = K.way(); let j = 2, far = 0; while (r && j + 3 < r.length && far < 8 + B.speed * 0.6) { far += Math.hypot(r[j] - r[j - 2], r[j + 1] - r[j - 1]); j += 2 } if (r) { let a = Math.atan2(r[j] - B.x, -(r[j + 1] - B.z)) - B.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); K.steer = Math.max(-1, Math.min(1, a * 2)) } } K.drive(K.steer ?? 0, 1); K.sim(1 / 60); if (i % 2 === 0) { K.blocks.update(B.x, B.z); K.tiles.update(B.x, B.z, 1500) } if (B.down) falls++; high = Math.max(high, B.y); if (i % 480 === 0) path.push([B.x, B.y, B.z, B.speed].map(Math.round).join(' ')); if (i % 60 === 0) { if (!K.tiles.shown(B.x, B.z)) bare++; await new Promise((r) => setTimeout(r)) } }
  K.drive(null); const s = (l) => { if (!l.length) return 0; l.sort((a, b) => a - b); return { n: l.length, mid: +l[l.length >> 1].toFixed(1), p99: +l[Math.floor(l.length * 0.99)].toFixed(1), max: +l.at(-1).toFixed(1) } }; K.run(3); return { went: Math.round(Math.hypot(B.x - x0, B.z - z0)), high: +high.toFixed(1), falls, bare, tiles: s(T.up), blocks: s(T.load), mem: K.info.memory, path, state: K.patrol.state } })
await step('night', async () => { K.mountUp('jupiter'); await K.shot({ hour: 2, x: 3500, z: 1258, y: 8.2, steps: 60 }); K.run(10) })
await step('gatenight', async () => { await K.shot({ hour: 2, x: 12430, z: -2870, steps: 60 }) })
await step('gateday', async () => { await K.shot({ hour: 0, x: 12430, z: -2870, steps: 60 }) })
await step('under', async () => { await K.shot({ hour: 0, x: 3600, z: 1290, steps: 90 }) })
await step('chart', async () => { document.querySelector('#open-map').click(); for (let i = 0; i < 6; i++) document.querySelector('#zoom-out').click() })
await step('jump', async () => { document.querySelectorAll('#places button')[17].click(); document.querySelector('#choice-jump').click(); await new Promise((r) => setTimeout(r, 300)); while (K.waiting) await new Promise((r) => setTimeout(r, 200)); K.run(60) })
await b.close()
