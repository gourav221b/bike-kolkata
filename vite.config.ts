import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// Set SITE_URL when building so that share previews get a full address.
const site = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.URL ?? '')).replace(/\/$/, '')
const pages: Plugin = {
  name: 'pages',
  transformIndexHtml(html, { path }) {
    const credit = 'Streets, flyovers, footpaths and tram tracks are © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a>, under the Open Database License, from a Humanitarian OpenStreetMap Team export of September 2025. Building outlines are from the <a href="https://overturemaps.org/" rel="noopener">Overture Maps Foundation</a>, which combines OpenStreetMap, Google Open Buildings and Microsoft building footprints, also under the Open Database License. Most heights are estimated. Ponds, canals and parks east of the old centre are also from Overture Maps. The river bank and the parks of the old centre are traced by hand. Landmarks are simplified designs, not surveys.'
    const assets = readFileSync('credits/assets.html', 'utf8')
    return html.replace('</head>', site ? `  <link rel="canonical" href="${site}${path.replace('index.html', '')}">\n</head>` : '</head>').replaceAll('%SITE_URL%', site).replace('%MAP_CREDIT%', credit).replace('%ASSETS%</p>', '</p>' + assets)
  },
}
export default defineConfig({ plugins: [pages], build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { main: 'index.html', credits: 'credits/index.html' } } } })
