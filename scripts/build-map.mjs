// Turns map data into public/data/city.json: a road graph, road and footpath
// surfaces with real junction shapes, building footprints and open ground.
// Streets, flyovers, paths and tram tracks are OpenStreetMap's. It has no outlines
// in this export, so buildings are generated along those streets.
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
// Rounding the inside corners of junctions: grow, then shrink.
const grow = (paths, d) => { const co = new Clip.ClipperOffset(2, 0.06 * S), o = new Clip.Paths(); co.AddPaths(paths, Clip.JoinType.jtRound, Clip.EndType.etClosedPolygon); co.Execute(o, d * S); return o }
let roadU = buffer(edges.map((e) => ({ pts: e.pts, hw: e.w / 2 })))
roadU = grow(grow(roadU, 3.5), -3.5)
const walkU = boolean(buffer(edges.map((e) => ({ pts: e.pts, hw: e.w / 2 + WALK[e.c] }))), grow(roadU, 1.2), Clip.ClipType.ctUnion)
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
const roadGap = (x, z) => { // metres past the back of the nearest footpath
  let best = 99
  for (const i of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) {
    const e = edges[i]; best = Math.min(best, nearestOn(e.pts, [x, z]).d - e.w / 2 - WALK[e.c])
  }
  return best
}
const overCells = new Set(); for (const o of src.over) for (let i = 0; i + 1 < o.pts.length; i++) { const a = o.pts[i], b = o.pts[i + 1], n = Math.ceil(dist(a, b) / 4); for (let k = 0; k <= n; k++) for (let dx = -3; dx <= 3; dx++) for (let dz = -3; dz <= 3; dz++) overCells.add(Math.floor((a[0] + (b[0] - a[0]) * k / n) / 4) + dx + ',' + (Math.floor((a[1] + (b[1] - a[1]) * k / n) / 4) + dz)) }
const marks = landmarkAt
const xs0 = Math.min(...nodes.map((n) => n[0])), xs1 = Math.max(...nodes.map((n) => n[0])), zs0 = Math.min(...nodes.map((n) => n[1])), zs1 = Math.max(...nodes.map((n) => n[1]))
const inBox = (x, z, m) => x > xs0 - m && x < xs1 + m && z > zs0 - m && z < zs1 + m
const isOpen = (x, z) => src.green.some((g) => inside(g, x, z)) || src.river.some((g) => inside(g, x, z)) || marks.some((m) => m.clear && dist(m.p, [x, z]) < m.clear)

// ---------- buildings ----------
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2 }
let buildings = []
fillBlocks()

function guessHeight(A, x, z) {
  const tall = Math.max(0, 1 - Math.hypot(x - 330, z - 150) / 800) // Camac Street and Chowringhee offices
  let f = 2 + Math.floor(rnd() * 3.2)
  if (A > 260 && rnd() < 0.15 + tall * 0.35) f = 6 + Math.floor(rnd() * 9)
  if (A < 60) f = 1 + Math.floor(rnd() * 2)
  return f * 3.5 + 0.7
}
function fillBlocks() {
  const boxes = [], cells = new Map(), C = 40
  const near = (x, z) => { const o = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) o.push(...(cells.get(Math.floor(x / C) + i + ',' + (Math.floor(z / C) + j)) ?? [])); return o }
  const corners = (b, g = 0) => { const o = []; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) o.push([b.x + b.ux * i * (b.w / 2 + g) - b.uz * j * (b.d / 2 + g), b.z + b.uz * i * (b.w / 2 + g) + b.ux * j * (b.d / 2 + g)]); return o }
  const hit = (a, b) => {
    for (const [ux, uz] of [[a.ux, a.uz], [-a.uz, a.ux], [b.ux, b.uz], [-b.uz, b.ux]]) {
      const pa = a.c.map((p) => p[0] * ux + p[1] * uz), pb = b.c.map((p) => p[0] * ux + p[1] * uz)
      if (Math.max(...pa) <= Math.min(...pb) + 0.05 || Math.max(...pb) <= Math.min(...pa) + 0.05) return false
    }
    return true
  }
  const put = (b, gap) => {
    b.c = corners(b); b.r = Math.hypot(b.w, b.d) / 2
    const edge = []
    for (let i = 0; i < 4; i++) { const p = b.c[i], q = b.c[(i + 1) % 4]; const n = Math.ceil(dist(p, q) / 2.4); for (let k = 0; k < n; k++) { const t = k / n; edge.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) } }
    for (let i = -0.35; i < 0.4; i += 0.175) for (let j = -0.35; j < 0.4; j += 0.175) edge.push([b.x + b.ux * b.w * i - b.uz * b.d * j, b.z + b.uz * b.w * i + b.ux * b.d * j])
    if (near(b.x, b.z).some((o) => Math.hypot(o.x - b.x, o.z - b.z) < (o.r + b.r) && hit(o, b))) return false
    if (edge.some(([x, z]) => overCells.has(Math.floor(x / 4) + ',' + Math.floor(z / 4)) || roadGap(x, z) < gap) || b.c.some(([x, z]) => isOpen(x, z))) return false
    if (!inBox(b.x, b.z, 60)) return false
    boxes.push(b); const k = Math.floor(b.x / C) + ',' + Math.floor(b.z / C); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(b); return true
  }
  // Street fronts first, shoulder to shoulder, then the yards behind.
  for (const row of [0, 1, 2]) for (const e of edges) for (const side of [-1, 1]) {
    let run = 2, L = 0; const cum = [0]
    for (let i = 1; i < e.pts.length; i++) cum.push((L += dist(e.pts[i - 1], e.pts[i])))
    while (run < L) {
      const w = row ? 9 + rnd() * 10 : e.c === 'trunk' || e.c === 'primary' ? 14 + rnd() * 20 : 8 + rnd() * 13
      const d = row ? 9 + rnd() * 8 : 12 + rnd() * 9, m = run + w / 2
      let i = 1; while (i < cum.length - 1 && cum[i] < m) i++
      const a = e.pts[i - 1], b = e.pts[i], l = dist(a, b) || 1, t = (m - cum[i - 1]) / l
      const ux = (b[0] - a[0]) / l, uz = (b[1] - a[1]) / l
      const off = e.w / 2 + WALK[e.c] + 0.4 + d / 2 + row * 19
      const box = { x: a[0] + (b[0] - a[0]) * t - uz * side * off, z: a[1] + (b[1] - a[1]) * t + ux * side * off, ux, uz, w, d }
      if (put(box, 0.25)) run += w + (rnd() < 0.14 ? 1.6 + rnd() * 2.5 : 0.12); else run += 2.5
    }
  }
  for (let k = 0; k < 24000; k++) {
    const x = xs0 + rnd() * (xs1 - xs0), z = zs0 + rnd() * (zs1 - zs0)
    let bd = 1e9, dir = [1, 0]
    for (const i of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) { const h = nearestOn(edges[i].pts, [x, z]); if (h.d < bd) { bd = h.d; dir = h.dir } }
    const l = Math.hypot(...dir) || 1
    if (!hull(x, z)) continue
    put({ x, z, ux: dir[0] / l, uz: dir[1] / l, w: 8 + rnd() * 9, d: 8 + rnd() * 9 }, 2)
  }
  for (const b of boxes) buildings.push({ p: b.c, h: guessHeight(b.w * b.d, b.x, b.z) })
  function hull(x, z) { return nodes.some((n) => Math.abs(n[0] - x) < 260 && Math.abs(n[1] - z) < 260) }
}
lap('buildings')
for (const b of buildings) if (area(b.p) < 0) b.p.reverse()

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
  edges: edges.map((e) => ({ a: e.a, b: e.b, p: pack(e.pts), w: r1(e.w), k: WALK[e.c], c: e.c, n: e.n, nb: e.nb, o: e.o })),
  tiles, buildings: buildings.map((q) => ({ p: pack(q.p), h: r1(q.h) })),
  green: src.green.map(pack), river: src.river.map(pack), tram: src.tram.map(pack), over: src.over.map((o) => ({ p: pack(o.pts), w: o.w, n: o.n })),
  places: marks.map(({ id, name, bn, line, find, p }) => ({ id, name, bn, line, find, x: r1(p[0]), z: r1(p[1]) })),
}
mkdirSync(at('public/data'), { recursive: true })
const text = JSON.stringify(city)
writeFileSync(at('public/data/city.json'), text)
console.log(`${city.buildings.length} buildings, ${Object.keys(tiles).length} tiles, ${(text.length / 1e6).toFixed(2)} MB`)
