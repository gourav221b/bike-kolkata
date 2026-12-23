import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// Set SITE_URL when building so that share previews get a full address.
const site = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.URL ?? '')).replace(/\/$/, '')
/** A short fingerprint of everything in a folder. It goes on the end of file addresses, so that a browser never mixes a new game with an old map from its cache. */
const print = (dir: string) => { const h = createHash('sha256'), walk = (d: string) => { for (const f of readdirSync(d).sort()) { const p = `${d}/${f}`; if (statSync(p).isDirectory()) walk(p); else h.update(f).update(readFileSync(p)) } }; walk(dir); return h.digest('hex').slice(0, 10) }
const prints = { data: print('public/data'), models: print('public/models'), audio: print('public/audio') }
/** Security headers travel with the page, and a browser keeps the old ones for as long as the page itself is unchanged. This mark changes the page whenever they change. */
const headers = createHash('sha256').update(readFileSync('public/_headers')).digest('hex').slice(0, 10)
const pages: Plugin = {
  name: 'pages',
  transformIndexHtml(html, { path }) {
    const credit = 'Streets, flyovers, footpaths and tram tracks are © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a>, under the Open Database License, from a Humanitarian OpenStreetMap Team export of September 2025. Building outlines are from the <a href="https://overturemaps.org/" rel="noopener">Overture Maps Foundation</a>, which combines OpenStreetMap, Google Open Buildings and Microsoft building footprints, also under the Open Database License. Building heights are measured from space: <a href="https://sites.research.google/gr/open-buildings/temporal/" rel="noopener">Open Buildings 2.5D Temporal</a> by Google, 2023, under CC BY 4.0. Lane counts, trees and bus stops are from OpenStreetMap, December 2026. The look of Park Street, Chowringhee, the flyovers, the Bypass and New Town was drawn after open street photographs by contributors to <a href="https://www.mapillary.com/" rel="noopener">Mapillary</a>, among them tasauf1980, teresapeteti and me_biswajit; no photograph is copied into the game. Ponds, canals and parks east of the old centre are also from Overture Maps. The river bank and the parks of the old centre are traced by hand. Landmarks are simplified designs, not surveys.'
    const assets = readFileSync('credits/assets.html', 'utf8')
    return html.replace('</head>', `  <meta name="headers" content="${headers}">\n</head>`).replace('</head>', site ? `  <link rel="canonical" href="${site}${path.replace('index.html', '')}">\n</head>` : '</head>').replaceAll('%SITE_URL%', site).replace('%MAP_PRINT%', prints.data).replace('%MAP_CREDIT%', credit).replace('%ASSETS%</p>', '</p>' + assets)
  },
}
export default defineConfig({ define: { __PRINTS__: JSON.stringify(prints) }, plugins: [pages], build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { main: 'index.html', credits: 'credits/index.html' } } } })
