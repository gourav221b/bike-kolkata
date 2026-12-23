// Turns map data into public/data/city.json: a road graph, road and footpath
// surfaces with real junction shapes, building footprints and open ground.
// Streets, flyovers, paths and tram tracks are OpenStreetMap's; building outlines
// come from Overture Maps. Most heights are missing there, so they are estimated.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import Clip from 'clipper-lib'

const at = (p) => new URL('../' + p, import.meta.url)
const read = (p) => JSON.parse(readFileSync(at(p), 'utf8'))
const landmarks = read('data/landmarks.json')
const LAT0 = 22.553, LON0 = 88.349
const KX = 111320 * Math.cos((LAT0 * Math.PI) / 180), KZ = 110750
// x runs east, z runs south, both in metres.
const proj = (lat, lon) => [(lon - LON0) * KX, (LAT0 - lat) * KZ]
const r1 = (v) => Math.round(v * 10) / 10
let seed = 7
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }

const WIDTH = { trunk: 22, primary: 16, secondary: 13, tertiary: 9, unclassified: 7, residential: 6.4, living_street: 5, pedestrian: 5, service: 4.6 }
const WALK = { trunk: 3.5, primary: 3.6, secondary: 3.2, tertiary: 2.3, unclassified: 1.7, residential: 1.4, living_street: 0.9, pedestrian: 0.9, service: 0.7 }

const names = read('data/street-names.json'), areas = read('data/areas.json')
const landmarkAt = landmarks.map((l) => ({ ...l, p: proj(l.lat, l.lon) }))
const src = fromOsm(read('data/osm-streets.json').ways)
const { nodes, edges } = keepConnected(src)

function fromOsm(ways) {
  const nodes = [], edges = [], ids = new Map(), use = new Map(), over = [], paths = [], tram = []
  const green = areas.green.map((g) => g.map(([a, b]) => proj(a, b))), river = areas.river.map((g) => g.map(([a, b]) => proj(a, b)))
  const wet = (p) => green.some((g) => inside(g, p[0], p[1])), length = (p) => p.reduce((s, q, i) => s + (i ? dist(q, p[i - 1]) : 0), 0)
  const roads = [], [bx0, bz1] = proj(22.5395, 88.3288), [bx1, bz0] = proj(22.5682, 88.3668), within = ([x, z]) => x > bx0 && x < bx1 && z > bz0 && z < bz1
  // Keep the longest stretch of each line that lies inside the map.
  const trim = (w) => { let best = [], run = []; for (const q of w.p) { if (within(proj(q[1], q[0]))) { run.push(q); if (run.length > best.length) best = run } else run = [] } return { ...w, p: best } }
  for (const w of ways.map(trim)) {
    if (w.p.length < 2) continue
    const pts = w.p.map(([lon, lat]) => proj(lat, lon)), k = w.k.replace('_link', ''), mid = pts[pts.length >> 1]
    const raised = Number(w.l) > 0 && w.b, name = (names.alias[w.n] ?? w.n ?? '').replace(/ Ln$/, ' Lane').replace(/ St$/, ' Street').replace(/ Rd$/, ' Road').replace(/ Pl$/, ' Place').replace(/ Tce$/, ' Terrace').replace(/ Ave$/, ' Avenue')
    if (w.t || Number(w.l) < 0) continue
    if (w.k === 'tram') { tram.push(pts); continue }
    if (k === 'footway' || k === 'path') { if (wet(mid)) paths.push(pts); continue }
    if (raised || k === 'motorway') { if (k !== 'service' && !name.includes('Setu')) over.push({ pts, w: w.o ? 8 : 12, n: name }); continue }
    if (k === 'service') { if (wet(mid)) { paths.push(pts); continue } if (length(pts) < 70 || length(pts) < 70) continue }
    if (['service', 'residential', 'living_street'].includes(k) && landmarkAt.some((l) => l.clear && l.id !== 'fort' && pts.some((q) => dist(l.p, q) < l.clear + 6))) continue
    roads.push({ ids: w.p.map((q) => q.join()), pts, k, name: name === 'Chowringhee Road' ? 'Jawaharlal Nehru Road' : name, one: w.o === 'yes' || w.o === '-1', back: w.o === '-1', w })
  }
  for (const r of roads) r.ids.forEach((n, i) => use.set(n, (use.get(n) ?? 0) + (i === 0 || i === r.ids.length - 1 ? 2 : 1)))
  const nid = (key, p) => { if (!ids.has(key)) { ids.set(key, nodes.length); nodes.push(p) } return ids.get(key) }
  for (const r of roads) {
    if (r.back) { r.pts.reverse(); r.ids.reverse() }
    const w = Math.max(4.4, Math.min(24, Number.parseFloat(r.w.w) || WIDTH[r.k] * (r.one && ['trunk', 'primary', 'secondary'].includes(r.k) ? 0.62 : 1) * (r.w.k.endsWith('_link') ? 0.8 : 1)))
    let cur = [r.pts[0]], start = r.ids[0]
    for (let i = 1; i < r.pts.length; i++) {
      cur.push(r.pts[i])
      if (use.get(r.ids[i]) > 1) {
        if (r.ids[i] !== start) edges.push({ a: nid(start, cur[0]), b: nid(r.ids[i], r.pts[i]), pts: cur, w, c: r.k, n: r.name, nb: names.bn[r.name] ?? '', o: r.one ? 1 : 0 })
        cur = [r.pts[i]]; start = r.ids[i]
      }
    }
  }
  return { nodes, edges, over: join(over), paths, tram: join(tram.map((pts) => ({ pts, w: 0, n: '' }))).map((t) => t.pts), green, river, buildings: [] }
}
/** Lines that meet end to end become one. */
function join(list) {
  const left = [...list], out = []
  while (left.length) {
    let cur = left.pop(), grew = true
    while (grew) {
      grew = false
      for (let i = 0; i < left.length; i++) {
        const o = left[i]; let p = null
        if (o.w !== cur.w) continue
        if (dist(cur.pts.at(-1), o.pts[0]) < 0.5) p = [...cur.pts, ...o.pts.slice(1)]; else if (dist(cur.pts.at(-1), o.pts.at(-1)) < 0.5) p = [...cur.pts, ...[...o.pts].reverse().slice(1)]
        else if (dist(cur.pts[0], o.pts.at(-1)) < 0.5) p = [...o.pts, ...cur.pts.slice(1)]; else if (dist(cur.pts[0], o.pts[0]) < 0.5) p = [...[...o.pts].reverse(), ...cur.pts.slice(1)]
        if (p) { cur = { ...cur, pts: p }; left.splice(i, 1); grew = true; break }
      }
    }
    out.push(cur)
  }
  return out
}

function keepConnected({ nodes, edges }) {
  const adj = nodes.map(() => [])
  edges.forEach((e) => { adj[e.a].push(e.b); adj[e.b].push(e.a) })
  const comp = new Int32Array(nodes.length).fill(-1); const size = []
  nodes.forEach((_, s) => {
    if (comp[s] >= 0) return
    const q = [s]; comp[s] = size.length; let n = 0
    while (q.length) { const c = q.pop(); n++; for (const o of adj[c]) if (comp[o] < 0) { comp[o] = comp[s]; q.push(o) } }
    size.push(n)
  })
  const main = size.indexOf(Math.max(...size)), map = new Map(), outN = []
  nodes.forEach((n, i) => { if (comp[i] === main) { map.set(i, outN.length); outN.push(n) } })
  return { nodes: outN, edges: edges.filter((e) => comp[e.a] === main).map((e) => ({ ...e, a: map.get(e.a), b: map.get(e.b) })) }
}

// ---------- geometry ----------
function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]) }
function nearestOn(pts, q) {
  let best = { d: 1e9 }
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b[0] - a[0], dz = b[1] - a[1]
    const t = Math.max(0, Math.min(1, ((q[0] - a[0]) * dx + (q[1] - a[1]) * dz) / (dx * dx + dz * dz || 1)))
    const p = [a[0] + dx * t, a[1] + dz * t], d = dist(p, q)
    if (d < best.d) best = { d, p, t: i + t, dir: [dx, dz] }
  }
  return best
}
function inside(poly, x, z) {
  let c = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, az] = poly[i], [bx, bz] = poly[j]
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) c = !c
  }
  return c
}
const S = 100, t0 = Date.now(), lap = (s) => console.log(`  ${((Date.now() - t0) / 1000).toFixed(1)}s ${s}`)
const toC = (p) =>  p.map(([x, z]) => ({ X: Math.round(x * S), Y: Math.round(z * S) }))
const fromC = (p) => p.map((q) => [q.X / S, q.Y / S])
function buffer(lines) {
  const byW = new Map()
  for (const l of lines) { const k = Math.round(l.hw * S); if (!byW.has(k)) byW.set(k, []); byW.get(k).push(toC(l.pts)) }
  const all = []
  for (const [k, paths] of byW) {
    const co = new Clip.ClipperOffset(2, 0.06 * S), out = new Clip.Paths()
    co.AddPaths(paths, Clip.JoinType.jtRound, Clip.EndType.etOpenRound); co.Execute(out, k); all.push(...out)
  }
  return boolean(all, [], Clip.ClipType.ctUnion)
}
function boolean(a, b, type) {
  const c = new Clip.Clipper(), out = new Clip.Paths(), nz = Clip.PolyFillType.pftNonZero
  c.AddPaths(a, Clip.PolyType.ptSubject, true)
  if (b.length) c.AddPaths(b, Clip.PolyType.ptClip, true)
  c.Execute(type, out, nz, nz); return out
}
function tree(a, b, type) { // outer rings with their holes
  const c = new Clip.Clipper(), t = new Clip.PolyTree(), nz = Clip.PolyFillType.pftNonZero
  c.AddPaths(a, Clip.PolyType.ptSubject, true); c.AddPaths(b, Clip.PolyType.ptClip, true)
  c.Execute(type, t, nz, nz)
  return Clip.JS.PolyTreeToExPolygons(t).map((e) => [e.outer, ...e.holes])
}

console.log(`OpenStreetMap: ${nodes.length} junctions, ${edges.length} street pieces`)
// ---------- fit streets between the real walls ----------
const outlines = read('data/buildings.json').buildings.map((b) => ({ ...b, p: b.p.map(([lon, lat]) => proj(lat, lon)) }))
{
  const W = 20, walls = new Map()
  for (const b of outlines) b.p.forEach((a, i) => { const c = b.p[(i + 1) % b.p.length], n = Math.ceil(dist(a, c) / 1.5); for (let k = 0; k < n; k++) { const x = a[0] + (c[0] - a[0]) * k / n, z = a[1] + (c[1] - a[1]) * k / n, key = Math.floor(x / W) + ',' + Math.floor(z / W); if (!walls.has(key)) walls.set(key, []); walls.get(key).push([x, z]) } })
  const gap = (x, z) => { let d = 20; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of walls.get(Math.floor(x / W) + i + ',' + (Math.floor(z / W) + j)) ?? []) d = Math.min(d, dist(q, [x, z])); return d }
  let slim = 0
  for (const e of edges) {
    e.k = WALK[e.c]; const room = []
    for (let i = 0; i + 1 < e.pts.length; i++) { const a = e.pts[i], b = e.pts[i + 1], n = Math.max(1, Math.ceil(dist(a, b) / 4)); for (let k = 0; k < n; k++) room.push(gap(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) }
    const g = room.sort((a, b) => a - b)[Math.floor(room.length * 0.15)] - 0.15; if (g >= e.w / 2 + e.k) continue
    const main = ['trunk', 'primary', 'secondary'].includes(e.c), least = main ? 7 : 3.2; e.k = Math.max(main ? 1.4 : 0.5, g - e.w / 2); if (g < e.w / 2 + e.k) e.w = Math.max(least, 2 * (g - e.k)); slim++
  }
  console.log(`  ${slim} streets narrowed to fit between real walls`)
}
// Rounding the inside corners of junctions: grow, then shrink.
const grow = (paths, d) => { const co = new Clip.ClipperOffset(2, 0.06 * S), o = new Clip.Paths(); co.AddPaths(paths, Clip.JoinType.jtRound, Clip.EndType.etClosedPolygon); co.Execute(o, d * S); return o }
let roadU = buffer(edges.map((e) => ({ pts: e.pts, hw: e.w / 2 })))
roadU = grow(grow(roadU, 3.5), -3.5)
const walkU = boolean(buffer(edges.map((e) => ({ pts: e.pts, hw: e.w / 2 + e.k }))), grow(roadU, 1.2), Clip.ClipType.ctUnion)
const walkOnly = boolean(walkU, roadU, Clip.ClipType.ctDifference)

// ---------- lookup ----------
const CELL = 60, grid = new Map()
edges.forEach((e, i) => {
  for (let k = 0; k + 1 < e.pts.length; k++) {
    const a = e.pts[k], b = e.pts[k + 1], m = 30
    for (let gx = Math.floor((Math.min(a[0], b[0]) - m) / CELL); gx <= Math.floor((Math.max(a[0], b[0]) + m) / CELL); gx++)
      for (let gz = Math.floor((Math.min(a[1], b[1]) - m) / CELL); gz <= Math.floor((Math.max(a[1], b[1]) + m) / CELL); gz++) {
        const key = gx + ',' + gz; if (!grid.has(key)) grid.set(key, new Set()); grid.get(key).add(i)
      }
  }
})
lap('street surfaces')
const marks = landmarkAt
const xs0 = Math.min(...nodes.map((n) => n[0])), xs1 = Math.max(...nodes.map((n) => n[0])), zs0 = Math.min(...nodes.map((n) => n[1])), zs1 = Math.max(...nodes.map((n) => n[1]))
const inBox = (x, z, m) => x > xs0 - m && x < xs1 + m && z > zs0 - m && z < zs1 + m
const middle = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length]

// ---------- buildings ----------
// What we know of well-known buildings: storeys, and how they are finished.
const KNOWN = {
  'The Oberoi Grand': [4, 'white'], 'New Market': [2, 'market'], 'Lok Bhavan': [4, 'white'], 'Indian Museum': [3, 'museum'], 'Park Mansion': [4, 'park'], 'Queens Mansions': [7, 'queens'], 'Chowringhee Mansions': [5, 'white'], 'Esplanade Mansions': [6, 'ochre'], 'Old Building of the Asiatic Society': [3, 'asiatic'],
  'Calcutta Town Hall': [3, 'white'], 'Vidhan Sabha Bhawan': [3, 'white'], 'Tata Centre': [18, 'tata'], 'Apeejay House': [9, 'office'], 'Park Center': [11, 'office'], 'Quest Mall': [6, 'glass'], 'The Park': [7, 'office'], "Saint Xavier's Collegiate School": [4, 'white'], 'Jubilee Building': [4, 'ochre'], 'Rabindra Sadan': [4, 'white'], 'Nandan West Bengal Film Centre': [4, 'white'], 'Forum Courtyard Mall': [6, 'glass'],
}
// Buildings the map has no name for, found by a point inside them (metres) and told apart from photographs.
const UNNAMED = [[300, -1180, 4, 'metropolitan'], [367, 60, 7, 'stephen'], [185, -225, 4, 'society']]
/** The open square in front of New Market holds only low kiosks. */
const forecourt = (x, z) => x > 335 && x < 486 && z > -737 && z < -704
function areaOf(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2 }
const buildings = []
for (const b of outlines) {
  const [cx, cz] = middle(b.p); if (!inBox(cx, cz, 40) || marks.some((m) => m.clear && dist(m.p, [cx, cz]) < m.clear) || src.river.some((g) => inside(g, cx, cz))) continue
  // Satellite guesses out on open lawns are mostly tents, sightscreens and shadows.
  if (b.s !== 'O' && cx > -700 && src.green.some((g) => inside(g, cx, cz))) continue
  const whole = Math.abs(areaOf(b.p)), known = KNOWN[b.n], seen = UNNAMED.find(([x, z]) => inside(b.p, x, z))
  for (const piece of boolean([toC(b.p)], near(cx, cz, b.p), Clip.ClipType.ctDifference)) {
    const q = fromC(Clip.JS.Lighten(piece, 12)), A = Math.abs(areaOf(q)); if (q.length < 3 || A < 11 || A < whole * 0.12) continue
    const guess = known?.[0] ?? b.f ?? (b.h ? Math.max(1, Math.round((b.h - 0.7) / 3.5)) : storeys(A, cx, cz)), f = seen?.[2] ?? (forecourt(cx, cz) ? 1 : guess); buildings.push({ p: q, h: f * 3.5 + 0.7, s: seen?.[3] ?? known?.[1] ?? (b.c === 'stadium' ? 'office' : undefined) })
  }
}
/** Street surfaces that could overlap this building: whole-city polygons would be far too slow. */
function near(x, z, p) {
  const R = Math.max(...p.map((q) => dist(q, [x, z]))) + 1, hits = new Set()
  for (let i = Math.floor((x - R) / CELL); i <= Math.floor((x + R) / CELL); i++) for (let j = Math.floor((z - R) / CELL); j <= Math.floor((z + R) / CELL); j++) for (const e of grid.get(i + ',' + j) ?? []) hits.add(e)
  const lines = [...hits].map((i) => edges[i]).filter((e) => nearestOn(e.pts, [x, z]).d < R + e.w / 2 + 1).map((e) => ({ pts: e.pts, hw: e.w / 2 + (e.w < 4 ? 1.05 : 0.35) }))
  return lines.length ? buffer(lines) : []
}
/** A likely number of storeys, from the size of the plot and the part of town. */
function storeys(A, x, z) {
  const s = rnd(), office = x > -40 && x < 950 && z > -260 && z < 1250, inPark = src.green.some((g) => inside(g, x, z))
  if (inPark) return A > 400 ? 2 + Math.floor(s * 2) : 1 + Math.floor(s * 1.3)
  if (A < 38) return 1 + Math.floor(s * 1.7)
  if (A < 100) return 2 + Math.floor(s * 2.4)
  if (A < 260) return 3 + Math.floor(s * (office ? 4 : 2.8))
  if (office && s > 0.62) return 7 + Math.floor(rnd() * 8)
  return 3 + Math.floor(s * 4)
}
lap('buildings')
for (const b of buildings) if (areaOf(b.p) < 0) b.p.reverse()

// ---------- open ground, plots and water ----------
const waterU = boolean(src.river.map(toC), [], Clip.ClipType.ctUnion)
const pathU = boolean(buffer(src.paths.map((pts) => ({ pts, hw: 1.3 }))), [...walkU, ...waterU], Clip.ClipType.ctDifference)
const greenU = boolean(boolean(src.green.map(toC), [], Clip.ClipType.ctUnion), [...walkU, ...waterU, ...pathU], Clip.ClipType.ctDifference)

// ---------- write ----------
const TILE = 160, tiles = {}
const xs = nodes.map((n) => n[0]), zs = nodes.map((n) => n[1])
const b = [Math.min(...xs) - 60, Math.min(...zs) - 60, Math.max(...xs) + 60, Math.max(...zs) + 60]
const flat = (rings) => rings.map((r) => r.flatMap((q) => [Math.round(q.X / 10), Math.round(q.Y / 10)])) // decimetres
const square = (i, j, s) => [toC([[i * s, j * s], [(i + 1) * s, j * s], [(i + 1) * s, (j + 1) * s], [i * s, (j + 1) * s]])]
const cut = (set, sq) => boolean(set, sq, Clip.ClipType.ctIntersection), layers = [roadU, walkOnly, greenU, [...walkU, ...greenU, ...waterU]]
// Clip to big blocks first, then to tiles: far quicker than cutting tiles from the whole city.
const walkDown = (sets, i, j, s) => {
  if ((i + 1) * s < b[0] || i * s > b[2] || (j + 1) * s < b[1] || j * s > b[3]) return
  const sq = square(i, j, s)
  if (s > TILE) { const next = sets.map((q) => (q.length ? cut(q, sq) : q)); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) walkDown(next, i * 2 + x, j * 2 + y, s / 2); return }
  const [r, w, g] = sets.slice(0, 3).map((q) => (q.length ? tree(q, sq, Clip.ClipType.ctIntersection).map(flat) : []))
  tiles[i + ',' + j] = { r, w, g, p: tree(sq, sets[3], Clip.ClipType.ctDifference).map(flat) }
}
for (let i = -1; i < 1; i++) for (let j = -1; j < 1; j++) walkDown(layers, i, j, TILE * 32)
lap('tiles')
const pack = (p) => p.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)])
const city = {
  source: 'osm', tile: TILE, bounds: b.map(Math.round),
  nodes: nodes.map((n) => n.map(r1)),
  edges: edges.map((e) => ({ a: e.a, b: e.b, p: pack(e.pts), w: r1(e.w), k: r1(e.k), c: e.c, n: e.n, nb: e.nb, o: e.o })),
  tiles, buildings: buildings.map((q) => ({ p: pack(q.p), h: r1(q.h), s: q.s })),
  green: src.green.map(pack), river: src.river.map(pack), tram: src.tram.map(pack), over: src.over.map((o) => ({ p: pack(o.pts), w: o.w, n: o.n })),
  places: marks.map(({ id, name, bn, line, find, p }) => ({ id, name, bn, line, find, x: r1(p[0]), z: r1(p[1]) })),
}
mkdirSync(at('public/data'), { recursive: true })
const text = JSON.stringify(city)
writeFileSync(at('public/data/city.json'), text)
console.log(`${city.buildings.length} buildings, ${Object.keys(tiles).length} tiles, ${(text.length / 1e6).toFixed(2)} MB`)
