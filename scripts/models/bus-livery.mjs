// Repaints the bus. Usage: node scripts/models/bus-livery.mjs <bus texture png> (needs Playwright)
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const { chromium } = createRequire(process.env.PW ?? import.meta.url)('playwright'), b64 = (p) => readFileSync(p).toString('base64'), f = 'node_modules/@fontsource'
const b = await chromium.launch({ executablePath: process.env.CHROME }), p = await b.newPage()
await p.setContent(`<style>@font-face{font-family:G;src:url(data:font/woff2;base64,${b64(f + '/galada/files/galada-bengali-400-normal.woff2')})}@font-face{font-family:A;font-weight:100 900;src:url(data:font/woff2;base64,${b64(f + '-variable/anek-bangla/files/anek-bangla-bengali-wght-normal.woff2')})}</style><p style="font-family:G">ক</p><p style="font-family:A;font-weight:700">ক</p><img src="data:image/png;base64,${b64(process.argv[2])}">`)
const url = await p.evaluate(async () => {
  await document.fonts.ready; const i = document.querySelector('img'), k = document.createElement('canvas'); await i.decode(); k.width = 2048; k.height = 1024; const c = k.getContext('2d'); c.drawImage(i, 0, 0, 2048, 1024); c.textAlign = 'center'; c.textBaseline = 'middle'
  const pale = '#d1d8e2', word = (s, x, y, size, col, font) => { c.save(); c.translate(x, y); c.scale(1, -1); c.font = `${font === 'A' ? 700 : 400} ${size}px ${font}`; c.fillStyle = col; c.fillText(s, 0, 0); c.restore() }, wipe = (x, y, w, h, col = pale) => { c.fillStyle = col; c.fillRect(x, y, w, h) }
  wipe(612, 74, 376, 86); word('চলো কলকাতা', 800, 118, 74, '#1b4f9c', 'G'); wipe(735, 286, 436, 94); word('চলো কলকাতা', 950, 334, 80, '#1b4f9c', 'G'); wipe(138, 503, 162, 40); word('চলো কলকাতা', 216, 523, 36, '#1b4f9c', 'G'); wipe(588, 500, 160, 42); word('চলো কলকাতা', 668, 521, 36, '#1b4f9c', 'G'); wipe(40, 484, 50, 14); wipe(510, 455, 46, 14)
  wipe(1222, 441, 456, 64, '#16181a'); word('পার্ক স্ট্রিট – হাওড়া', 1450, 472, 58, '#ffb524', 'A'); return k.toDataURL('image/webp', 0.86)
})
writeFileSync('public/models/bus.webp', Buffer.from(url.split(',')[1], 'base64')); await b.close()
