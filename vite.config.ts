import { readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// Set SITE_URL when building so that share previews get a full address.
const site = (process.env.SITE_URL ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : process.env.URL ?? '')).replace(/\/$/, '')
const pages: Plugin = {
  name: 'pages',
  transformIndexHtml(html, { path }) {
    const osm = readFileSync('public/data/city.json', 'utf8').slice(0, 40).includes('"osm"')
    const credit = osm ? 'Streets, buildings, parks and water are © <a href="https://www.openstreetmap.org/copyright" rel="noopener">OpenStreetMap contributors</a>, under the Open Database License. Building heights are partly estimated.' : 'Streets were laid out by hand and are approximate. Building outlines are generated.'
    return html.replace('</head>', site ? `  <link rel="canonical" href="${site}${path.replace('index.html', '')}">\n</head>` : '</head>').replaceAll('%SITE_URL%', site).replace('%MAP_CREDIT%', credit)
  },
}
export default defineConfig({ plugins: [pages], build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 900, rollupOptions: { input: { main: 'index.html', credits: 'credits/index.html' } } } })
