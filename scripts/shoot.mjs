// Takes pictures of the running game. Usage: node scripts/shoot.mjs name '{"place":"victoria"}' ...
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright')
const b = await chromium.launch({ executablePath: process.env.CHROME, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const p = await b.newPage({ viewport: { width: Number(process.env.W ?? 1280), height: Number(process.env.H ?? 720) } })
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !m.text().includes('GPU stall')) console.log(m.type(), m.text().slice(0, 900)) }); p.on('pageerror', (e) => console.log('PAGE ERROR', e.message))
const t = Date.now(); await p.goto((process.env.BASE ?? 'http://localhost:4173') + '/?debug&still'); await p.waitForSelector('.ready, .failed', { timeout: 200000 }); console.log('ready after', Date.now() - t, 'ms')
const a = process.argv.slice(2); for (let i = 0; i < a.length; i += 2) { if (a[i + 1] !== 'title') console.log(a[i], JSON.stringify(await p.evaluate((o) => window.kolkata.shot(o), JSON.parse(a[i + 1])))); if (process.env.CLEAN) await p.addStyleTag({ content: '#hud{display:none!important}' }); await p.waitForTimeout(150); await p.screenshot({ path: `.shots/${a[i]}.jpg`, type: 'jpeg', quality: 88, timeout: 120000 }) } await b.close()
