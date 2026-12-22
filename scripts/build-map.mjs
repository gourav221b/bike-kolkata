// Turns map data into public/data/city.json: a road graph, road and footpath
// surfaces with real junction shapes, building footprints and open ground.
// Uses data/osm-raw.json when present, otherwise the hand-laid layout.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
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

const WIDTH = { trunk: 26, primary: 16, secondary: 11, tertiary: 8.5, unclassified: 7, residential: 6.4, living_street: 5, pedestrian: 5 }
const WALK = { trunk: 5, primary: 4, secondary: 2.8, tertiary: 2.2, unclassified: 1.7, residential: 1.5, living_street: 1, pedestrian: 1 }

const useOsm = existsSync(at('data/osm-raw.json'))
const src = useOsm ? fromOsm(read('data/osm-raw.json')) : fromHand(read('data/hand-map.json'))
const { nodes, edges } = keepConnected(src)

// ---------- sources ----------
function fromHand(m) {
  const roads = m.roads.map((r) => ({ ...r, w: WIDTH[r.c], pts: smooth(r.p.map(([a, b]) => proj(a, b))) }))
  // Join road ends to whatever they nearly touch, then split at crossings.
  for (const r of roads) for (const end of [0, r.pts.length - 1]) {
    let best = null
    for (const o of roads) if (o !== r) {
      const h = nearestOn(o.pts, r.pts[end])
      if (h.d < 24 && (!best || h.d < best.d)) best = h
    }
    if (best) r.pts[end] = best.p
  }
  const nodes = [], edges = []
  const nodeAt = (p) => {
    let i = nodes.findIndex((n) => Math.hypot(n[0] - p[0], n[1] - p[1]) < 14)
    if (i < 0) { nodes.push([...p]); i = nodes.length - 1 }
    return i
  }
  for (const r of roads) {
    const cuts = [{ t: 0, p: r.pts[0] }, { t: r.pts.length - 1, p: r.pts.at(-1) }]
    for (const o of roads) if (o !== r) {
      for (let i = 0; i + 1 < r.pts.length; i++) for (let j = 0; j + 1 < o.pts.length; j++) {
        const h = cross(r.pts[i], r.pts[i + 1], o.pts[j], o.pts[j + 1])
        if (h) cuts.push({ t: i + h.t, p: h.p })
      }
      for (const e of [o.pts[0], o.pts.at(-1)]) {
        const h = nearestOn(r.pts, e)
        if (h.d < 2) cuts.push({ t: h.t, p: h.p })
      }
    }
    cuts.sort((a, b) => a.t - b.t)
    let prev = null
    for (const c of cuts) {
      const id = nodeAt(c.p)
      if (prev && prev.id !== id) {
        const mid = []
        for (let k = Math.floor(prev.t) + 1; k < c.t; k++) mid.push(r.pts[k])
        const a = nodes[prev.id], b = nodes[id]
        const keep = mid.filter((q) => dist(q, a) > 8 && dist(q, b) > 8)
        edges.push({ a: prev.id, b: id, pts: [a, ...keep, b], w: r.w, c: r.c, n: r.n, nb: r.nb, o: 0 })
        prev = { id, t: c.t }
      } else if (!prev) prev = { id, t: c.t }
    }
  }
  return {
    nodes, edges, tram: [m.tram.map(([a, b]) => proj(a, b))].map(smooth), buildings: [],
    green: m.green.map((g) => g.map(([a, b]) => proj(a, b))), river: [m.river.map(([a, b]) => proj(a, b))],
  }
}

function fromOsm(json) {
  const nodes = [], edges = [], ids = new Map(), use = new Map()
  const el = json.elements
  const roads = el.filter((e) => e.type === 'way' && e.tags?.highway && e.nodes && e.tags.area !== 'yes' && e.tags.tunnel !== 'yes' && !(Number(e.tags.layer) > 0 && e.tags.bridge))
  for (const r of roads) r.nodes.forEach((n, i) => use.set(n, (use.get(n) ?? 0) + (i === 0 || i === r.nodes.length - 1 ? 2 : 1)))
  const nid = (osm, p) => { if (!ids.has(osm)) { ids.set(osm, nodes.length); nodes.push(p) } return ids.get(osm) }
  for (const r of roads) {
    const c = r.tags.highway.replace('_link', ''), one = r.tags.oneway === 'yes'
    const lanes = Number(r.tags.lanes)
    let w = Number.parseFloat(r.tags.width) || (lanes ? lanes * 3.3 + 0.6 : (WIDTH[c] ?? 6.4) * (one && c !== 'residential' ? 0.62 : 1))
    w = Math.max(4.6, Math.min(28, w))
    let cur = [], start = null
    r.geometry.forEach((g, i) => {
      const p = proj(g.lat, g.lon)
      cur.push(p)
      if (start === null) { start = r.nodes[i]; return }
      if (use.get(r.nodes[i]) > 1) {
        if (cur.length > 1 && r.nodes[i] !== start) edges.push({ a: nid(start, cur[0]), b: nid(r.nodes[i], p), pts: cur, w, c, n: r.tags['name:en'] ?? r.tags.name ?? '', nb: r.tags['name:bn'] ?? '', o: one ? 1 : 0 })
        cur = [p]; start = r.nodes[i]
      }
    })
  }
  const ring = (g) => g.map((q) => proj(q.lat, q.lon))
  // Multipolygons arrive as open pieces: join them end to end.
  const outer = (e) => {
    if (e.type === 'way') return [ring(e.geometry)]
    const parts = (e.members ?? []).filter((m) => m.role !== 'inner' && m.geometry).map((m) => ring(m.geometry))
    const out = []
    while (parts.length) {
      let cur = parts.pop(), grew = true
      while (grew && dist(cur[0], cur.at(-1)) > 1) {
        grew = false
        for (let i = 0; i < parts.length; i++) {
          let p = parts[i]
          if (dist(cur.at(-1), p.at(-1)) < 1) p = [...p].reverse()
          if (dist(cur.at(-1), p[0]) < 1) { cur = [...cur, ...p.slice(1)]; parts.splice(i, 1); grew = true; break }
        }
      }
      out.push(cur)
    }
    return out
  }
  const buildings = [], green = [], river = [], tram = []
  for (const e of el) {
    const t = e.tags ?? {}
    if (t.building) for (const p of outer(e)) {
      const h = Number.parseFloat(t.height) || Number(t['building:levels']) * 3.4 || 0
      buildings.push({ p, h, n: t.name })
    } else if (t.natural === 'water' || t.waterway === 'riverbank') river.push(...outer(e))
    else if (t.leisure || t.landuse) green.push(...outer(e))
    else if (t.railway === 'tram' && e.geometry) tram.push(ring(e.geometry))
  }
  return { nodes, edges, buildings, green, river, tram }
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
function smooth(p) {
  let out = p
  for (let k = 0; k < 2; k++) {
    const n = [out[0]]
    for (let i = 0; i + 1 < out.length; i++) {
      const a = out[i], b = out[i + 1]
      if (i > 0) n.push([a[0] * 0.8 + b[0] * 0.2, a[1] * 0.8 + b[1] * 0.2])
      if (i + 2 < out.length) n.push([a[0] * 0.2 + b[0] * 0.8, a[1] * 0.2 + b[1] * 0.8])
    }
    n.push(out.at(-1)); out = n
  }
  return out
}
function cross(a, b, c, d) {
  const rx = b[0] - a[0], rz = b[1] - a[1], sx = d[0] - c[0], sz = d[1] - c[1], k = rx * sz - rz * sx
  if (Math.abs(k) < 1e-9) return null
  const t = ((c[0] - a[0]) * sz - (c[1] - a[1]) * sx) / k, u = ((c[0] - a[0]) * rz - (c[1] - a[1]) * rx) / k
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, p: [a[0] + rx * t, a[1] + rz * t] } : null
}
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
const S = 100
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

console.log(`${useOsm ? 'OpenStreetMap' : 'Hand-laid layout'}: ${nodes.length} junctions, ${edges.length} street pieces`)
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
const roadGap = (x, z) => { // metres past the back of the nearest footpath
  let best = 99
  for (const i of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) {
    const e = edges[i]; best = Math.min(best, nearestOn(e.pts, [x, z]).d - e.w / 2 - WALK[e.c])
  }
  return best
}
const marks = landmarks.map((l) => ({ ...l, p: proj(l.lat, l.lon) }))
const isOpen = (x, z) => src.green.some((g) => inside(g, x, z)) || src.river.some((g) => inside(g, x, z)) || marks.some((m) => m.clear && dist(m.p, [x, z]) < m.clear)

// ---------- buildings ----------
const area = (p) => { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return a / 2 }
let buildings = []
if (src.buildings.length) {
  const blocked = grow(roadU, 0.6)
  for (const b of src.buildings) {
    let p = b.p; if (dist(p[0], p.at(-1)) < 0.2) p = p.slice(0, -1)
    if (p.length < 3) continue
    const cx = p.reduce((s, q) => s + q[0], 0) / p.length, cz = p.reduce((s, q) => s + q[1], 0) / p.length
    if (marks.some((m) => m.clear && m.id !== 'fort' && m.id !== 'cemetery' && dist(m.p, [cx, cz]) < m.clear)) continue
    for (const cut of boolean([toC(p)], blocked, Clip.ClipType.ctDifference)) {
      const q = fromC(Clip.JS.Lighten(cut, 15)); const A = Math.abs(area(q)); if (q.length < 3 || A < 14) continue
      buildings.push({ p: q, h: b.h || guessHeight(A, cx, cz) })
    }
  }
} else fillBlocks()

function guessHeight(A, x, z) {
  const tall = Math.max(0, 1 - Math.hypot(x - 250, z - 500) / 900) // Camac Street and Chowringhee offices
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
    b.c = corners(b)
    const edge = []
    for (let i = 0; i < 4; i++) { const p = b.c[i], q = b.c[(i + 1) % 4]; for (let t = 0; t < 1; t += 0.25) edge.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]) }
    if (edge.some(([x, z]) => roadGap(x, z) < gap || isOpen(x, z)) || near(b.x, b.z).some((o) => hit(o, b))) return false
    if (Math.abs(b.x) > 1900 || Math.abs(b.z) > 1900) return false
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
  for (let k = 0; k < 15000; k++) {
    const x = -350 + rnd() * 2050, z = -1550 + rnd() * 2950
    let bd = 1e9, dir = [1, 0]
    for (const i of grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL)) ?? []) { const h = nearestOn(edges[i].pts, [x, z]); if (h.d < bd) { bd = h.d; dir = h.dir } }
    const l = Math.hypot(...dir) || 1
    if (!hull(x, z)) continue
    put({ x, z, ux: dir[0] / l, uz: dir[1] / l, w: 8 + rnd() * 9, d: 8 + rnd() * 9 }, 2)
  }
  for (const b of boxes) buildings.push({ p: b.c, h: guessHeight(b.w * b.d, b.x, b.z) })
  function hull(x, z) { return nodes.some((n) => Math.abs(n[0] - x) < 260 && Math.abs(n[1] - z) < 260) }
}
for (const b of buildings) if (area(b.p) < 0) b.p.reverse()

// ---------- open ground, plots and water ----------
const waterU = boolean(src.river.map(toC), [], Clip.ClipType.ctUnion)
const greenU = boolean(boolean(src.green.map(toC), [], Clip.ClipType.ctUnion), [...walkU, ...waterU], Clip.ClipType.ctDifference)

// ---------- write ----------
const TILE = 160, tiles = {}
const xs = nodes.map((n) => n[0]), zs = nodes.map((n) => n[1])
const b = [Math.min(...xs) - 60, Math.min(...zs) - 60, Math.max(...xs) + 60, Math.max(...zs) + 60]
const flat = (rings) => rings.map((r) => r.flatMap((q) => [Math.round(q.X / 10), Math.round(q.Y / 10)])) // decimetres
for (let i = Math.floor(b[0] / TILE); i <= Math.floor(b[2] / TILE); i++) for (let j = Math.floor(b[1] / TILE); j <= Math.floor(b[3] / TILE); j++) {
  const sq = [toC([[i * TILE, j * TILE], [(i + 1) * TILE, j * TILE], [(i + 1) * TILE, (j + 1) * TILE], [i * TILE, (j + 1) * TILE]])]
  const road = tree(roadU, sq, Clip.ClipType.ctIntersection).map(flat), walk = tree(walkOnly, sq, Clip.ClipType.ctIntersection).map(flat)
  const green = tree(greenU, sq, Clip.ClipType.ctIntersection).map(flat)
  const plot = tree(boolean(sq, [...walkU, ...greenU, ...waterU], Clip.ClipType.ctDifference), sq, Clip.ClipType.ctIntersection).map(flat)
  tiles[i + ',' + j] = { r: road, w: walk, g: green, p: plot }
}
const pack = (p) => p.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)])
const city = {
  source: useOsm ? 'osm' : 'hand', tile: TILE, bounds: b.map(Math.round),
  nodes: nodes.map((n) => n.map(r1)),
  edges: edges.map((e) => ({ a: e.a, b: e.b, p: pack(e.pts), w: r1(e.w), k: WALK[e.c], c: e.c, n: e.n, nb: e.nb, o: e.o })),
  tiles, buildings: buildings.map((q) => ({ p: pack(q.p), h: r1(q.h) })),
  green: src.green.map(pack), river: src.river.map(pack), tram: src.tram.map(pack),
  places: marks.map(({ id, name, bn, line, find, p }) => ({ id, name, bn, line, find, x: r1(p[0]), z: r1(p[1]) })),
}
mkdirSync(at('public/data'), { recursive: true })
const text = JSON.stringify(city)
writeFileSync(at('public/data/city.json'), text)
console.log(`${city.buildings.length} buildings, ${Object.keys(tiles).length} tiles, ${(text.length / 1e6).toFixed(2)} MB`)
