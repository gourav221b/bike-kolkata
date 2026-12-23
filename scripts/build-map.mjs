// Turns map data into public/data/city.json: a road graph, road and footpath
// surfaces with real junction shapes, building footprints and open ground.
// Streets, flyovers, paths and tram tracks are OpenStreetMap's; building outlines
// come from Overture Maps. Most heights are missing there, so they are estimated.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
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
const area = read('data/area.json').map(([lon, lat]) => proj(lat, lon)), nature = read('data/nature.json')
/** The old centre of the map, where greens and river are drawn by hand and streets were checked against photographs. */
const [cx0, cz1] = proj(22.5395, 88.3288), [cx1, cz0] = proj(22.5682, 88.3668), central = (x, z) => x > cx0 && x < cx1 && z > cz0 && z < cz1
/** Sector V and New Town, where the glass is. */
const zone = (a, b, c, d) => { const [x0, z1] = proj(b, a), [x1, z0] = proj(d, c); return (x, z) => x > x0 && x < x1 && z > z0 && z < z1 }, sector5 = zone(88.4255, 22.5655, 88.4405, 22.5845), newTown = zone(88.4440, 22.5650, 88.4900, 22.6150), modern = (x, z) => sector5(x, z) || newTown(x, z)
const landmarkAt = landmarks.map((l) => ({ ...l, p: proj(l.lat, l.lon) }))
const src = fromOsm(read('data/osm-streets.json').ways)
let { nodes, edges } = keepConnected(src)

function fromOsm(ways) {
  const nodes = [], edges = [], ids = new Map(), use = new Map(), metro = [], paths = [], tram = []
  const green = areas.green.map((g) => g.map(([a, b]) => proj(a, b))), river = areas.river.map((g) => g.map(([a, b]) => proj(a, b)))
  const rings = (l) => l.map((g) => g.map(([lon, lat]) => proj(lat, lon))), parks = rings(nature.green), ponds = rings(nature.water)
  const wet = (p) => green.some((g) => inside(g, p[0], p[1])), length = (p) => p.reduce((s, q, i) => s + (i ? dist(q, p[i - 1]) : 0), 0)
  const roads = [], within = ([x, z]) => inside(area, x, z)
  // Keep the longest stretch of each line that lies inside the map.
  const trim = (w) => { let best = [], run = []; for (const q of w.p) { if (within(proj(q[1], q[0]))) { run.push(q); if (run.length > best.length) best = run } else run = [] } return { ...w, p: best } }
  for (const w of ways.map(trim)) {
    if (w.p.length < 2) continue
    const pts = w.p.map(([lon, lat]) => proj(lat, lon)), k = w.k.replace('_link', ''), mid = pts[pts.length >> 1]
    const raised = Number(w.l) > 0 && w.b, first = names.alias[w.n] ?? w.n ?? '', name = first.replace(/ Ln$/, ' Lane').replace(/ St$/, ' Street').replace(/ Rd$/, ' Road').replace(/ Pl$/, ' Place').replace(/ Tce$/, ' Terrace').replace(/ Ave$/, ' Avenue')
    if (w.t || Number(w.l) < 0) continue
    if (w.k === 'tram') { tram.push(pts); continue }
    if (k === 'footway' || k === 'path') { if (wet(mid)) paths.push(pts); continue }
    if (w.k === 'metro') { metro.push(pts); continue }
    if (name.includes('Setu')) continue
    const up = (raised && (k !== 'service' || length(pts) > 40)) || (/Flyover/.test(name) && k !== 'residential' && k !== 'service') || (k === 'motorway' && central(...mid))
    if (k === 'service' && !up) { if (wet(mid)) { paths.push(pts); continue } if (length(pts) < (central(...mid) ? 70 : 90)) continue }
    if (['service', 'residential', 'living_street'].includes(k) && landmarkAt.some((l) => l.clear && l.id !== 'fort' && (central(...l.p) ? pts.some((q) => dist(l.p, q) < l.clear + 6) : nearestOn(pts, l.p).d < l.clear - 6))) continue
    roads.push({ up, sure: raised, layer: up ? Math.max(1, Math.min(3, Number(w.l) || 1)) : 0, ids: w.p.map((q) => q.join()), pts, k, name: name === 'Chowringhee Road' ? 'Jawaharlal Nehru Road' : name, one: w.o === 'yes' || w.o === '-1', back: w.o === '-1', w })
  }
  // A lane drawn as if it met the middle of a long flyover really passes beneath it.
  const deck = new Map(); for (const r of roads) if (r.up && length(r.pts) > 300) r.ids.forEach((n, i) => deck.set(n, (deck.get(n) ?? 0) + (i > 0) + (i < r.ids.length - 1)))
  for (let i = roads.length - 1; i >= 0; i--) if (!roads[i].up && ['residential', 'service', 'living_street', 'unclassified'].includes(roads[i].k) && roads[i].ids.some((n) => deck.get(n) > 1)) roads.splice(i, 1)
  for (const r of roads) r.ids.forEach((n, i) => use.set(n, (use.get(n) ?? 0) + (i === 0 || i === r.ids.length - 1 ? 2 : 1)))
  const nid = (key, p) => { if (!ids.has(key)) { ids.set(key, nodes.length); nodes.push(p) } return ids.get(key) }
  for (const r of roads) {
    if (r.back) { r.pts.reverse(); r.ids.reverse() }
    const w = Math.max(4.4, Math.min(r.up && r.one ? (r.w.k.endsWith('_link') ? 6.8 : 8.8) : 24, Number.parseFloat(r.w.w) || (WIDTH[r.k] ?? 16) * (r.one && ['motorway', 'trunk', 'primary', 'secondary'].includes(r.k) ? 0.62 : 1) * (r.w.k.endsWith('_link') ? 0.8 : 1)))
    let cur = [r.pts[0]], start = r.ids[0]
    for (let i = 1; i < r.pts.length; i++) {
      cur.push(r.pts[i])
      if (use.get(r.ids[i]) > 1) {
        if (r.ids[i] !== start) edges.push({ a: nid(start, cur[0]), b: nid(r.ids[i], r.pts[i]), pts: cur, w, c: r.k === 'motorway' ? 'trunk' : r.k, up: r.up, sure: r.sure, layer: r.layer, n: r.name, nb: names.bn[r.name] ?? '', o: r.one ? 1 : 0 })
        cur = [r.pts[i]]; start = r.ids[i]
      }
    }
  }
  return { nodes, edges, metro: join(metro.map((pts) => ({ pts, w: 0, n: '' }))).map((t) => t.pts), paths, tram: join(tram.map((pts) => ({ pts, w: 0, n: '' }))).map((t) => t.pts), green, river, parks, ponds }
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

// ---------- flyovers ----------
// A raised street climbs from where it meets the ground, no steeper than a real ramp, up to the height of its layer.
{
  // Something named after a flyover, but not mapped as a bridge, is a ramp only if it leads up to one.
  for (let go = true; go;) { go = false; const low = new Set(edges.filter((e) => !e.up).flatMap((e) => [e.a, e.b])); for (const e of edges) if (e.up && !e.sure && low.has(e.a) && low.has(e.b)) { e.up = false; go = true } }
  // Where a flyover runs straight on over a junction, the street mapped as meeting it there stops short instead.
  { const by = new Map(); for (const e of edges) for (const n of [e.a, e.b]) { if (!by.has(n)) by.set(n, []); by.get(n).push(e) }
    const away = (e, n) => { const p = e.a === n ? e.pts : [...e.pts].reverse(), d = Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) || 1; return [(p[1][0] - p[0][0]) / d, (p[1][1] - p[0][1]) / d] }
    for (const [n, l] of by) { const up = l.filter((e) => e.up), flat = l.filter((e) => !e.up); if (!flat.length || flat.length > 1 || !up.some((e, i) => up.some((o, j) => j > i && (() => { const a = away(e, n), b = away(o, n); return a[0] * b[0] + a[1] * b[1] < -0.8 })()) && up.reduce((s, q) => s + dist(q.pts[0], q.pts.at(-1)), 0) > 150)) continue
      const e = flat[0]; if (e.pts.length < 2 || dist(e.pts[0], e.pts.at(-1)) < 40) continue; const p = [...(e.a === n ? e.pts[0] : e.pts.at(-1))], q = away(e, n), end = [p[0] + q[0] * 14, p[1] + q[1] * 14], id = nodes.length; if (dist(e.a === n ? e.pts[1] : e.pts.at(-2), p) < 16) continue
      nodes.push(end); if (e.a === n) { e.a = id; e.pts = [end, ...e.pts.slice(1)] } else { e.b = id; e.pts = [...e.pts.slice(0, -1), end] } console.log(`  ${e.n || 'a street'} stops short beneath ${up[0].n}`) } }
  const DECK = [0, 8.2, 15, 21], raised = edges.filter((e) => e.up), ground = edges.filter((e) => !e.up), low = new Set(ground.flatMap((e) => [e.a, e.b])), STEP = 5
  for (const e of raised) { const p = [e.pts[0]]; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], n = Math.max(1, Math.ceil(dist(a, b) / STEP)); for (let k = 1; k <= n; k++) p.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) } e.pts = p }
  const links = new Map(); for (const e of raised) for (const n of [e.a, e.b]) { if (!links.has(n)) links.set(n, []); links.get(n).push(e) }
  const seen = new Set(), bbox = (p) => [Math.min(...p.map((q) => q[0])), Math.min(...p.map((q) => q[1])), Math.max(...p.map((q) => q[0])), Math.max(...p.map((q) => q[1]))], boxes = new Map(edges.map((e) => [e, bbox(e.pts)]))
  const cross = (a, b, c, d) => { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], k = r[0] * s[1] - r[1] * s[0]; if (Math.abs(k) < 1e-9) return null; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / k, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / k; return t > 0 && t < 1 && u > 0 && u < 1 ? [t, u] : null }
  let tight = 0, parts = 0
  for (const s of raised) {
    if (seen.has(s)) continue; const part = [s]; seen.add(s); for (let i = 0; i < part.length; i++) for (const n of [part[i].a, part[i].b]) for (const o of links.get(n)) if (!seen.has(o)) { seen.add(o); part.push(o) } parts++
    // Every sample point, joined to its neighbours; ends shared between streets are one point.
    const P = [], at = new Map(), join2 = [], top = [], fixed = []
    for (const e of part) { e.ix = e.pts.map((p, i) => { const n = i === 0 ? e.a : i === e.pts.length - 1 ? e.b : null; if (n !== null && at.has(n)) { const k = at.get(n); top[k] = Math.max(top[k], DECK[e.layer]); return k } const k = P.length; P.push(p); top.push(DECK[e.layer]); fixed.push(n !== null && low.has(n)); if (n !== null) at.set(n, k); return k }); for (let i = 1; i < e.ix.length; i++) join2.push([e.ix[i - 1], e.ix[i], Math.max(0.1, dist(e.pts[i - 1], e.pts[i]))]) }
    const over = []; for (const e of part) for (const o of edges) { if (o === e || [o.a, o.b].some((n) => n === e.a || n === e.b)) continue; const A = boxes.get(e), B = boxes.get(o); if (A[0] > B[2] || A[2] < B[0] || A[1] > B[3] || A[3] < B[1]) continue; for (let i = 1; i < e.pts.length; i++) for (let j = 1; j < o.pts.length; j++) { const x = cross(e.pts[i - 1], e.pts[i], o.pts[j - 1], o.pts[j]); if (x) over.push({ k: e.ix[i], o, j }) } }
    // Where one ramp of this flyover crosses another, or a different flyover, without joining it, it arches over.
    for (const c of over) if (c.o.up && (part.includes(c.o) ? part.indexOf(c.o) < part.indexOf(part.find((e) => e.ix.includes(c.k))) : c.o.y)) {
      const want = (part.includes(c.o) ? top[c.o.ix[c.j]] : c.o.y[c.j]) + 5.3, far = new Map([[c.k, 0]]), q = [c.k]; while (q.length) { const u = q.shift(); if (far.get(u) > 120) continue; for (const [a, b, l] of join2) { const v = a === u ? b : b === u ? a : -1; if (v < 0) continue; const d = far.get(u) + l; if (d < (far.get(v) ?? 1e9)) { far.set(v, d); q.push(v) } } }
      for (const [v, d] of far) if (!(part.includes(c.o) && c.o.ix.includes(v))) top[v] = Math.max(top[v], want - 0.07 * Math.max(0, d - 14))
    }
    let bad = 0, Y
    for (const slope of [0.045, 0.06, 0.08, 0.1]) {
      Y = top.map((h, i) => (fixed[i] ? 0 : h)); for (let moved = true, n = 0; moved && n < 4000; n++) { moved = false; for (const [a, b, l] of join2) { if (Y[a] > Y[b] + l * slope + 1e-6) { Y[a] = Y[b] + l * slope; moved = true } if (Y[b] > Y[a] + l * slope + 1e-6) { Y[b] = Y[a] + l * slope; moved = true } } }
      for (let n = 0; n < 7; n++) { const S2 = Y.map(() => [0, 0]); for (const [a, b] of join2) { S2[a][0] += Y[b]; S2[a][1]++; S2[b][0] += Y[a]; S2[b][1]++ } Y = Y.map((y, i) => (fixed[i] || !S2[i][1] ? y : y * 0.5 + (S2[i][0] / S2[i][1]) * 0.5)) }
      bad = over.filter((c) => { const other = c.o.y ? c.o.y[c.j] : c.o.ix ? Y[c.o.ix[c.j]] : c.o.up ? null : 0; return other !== null && Math.abs(Y[c.k] - other) < 4.6 }).length; if (!bad) break
    }
    tight += bad; if (bad) console.log(`  low clearance: ${part.map((e) => e.n).find(Boolean) ?? 'unnamed'} (${bad} places) near`, P[over[0].k].map(Math.round)); for (const e of part) { e.y = e.ix.map((i) => Math.round(Y[i] * 100) / 100); delete e.ix }
  }
  // Two ramps that still meet in mid-air without joining: the shorter one goes.
  const clash = new Set(); for (let i = 0; i < raised.length; i++) for (let j = i + 1; j < raised.length; j++) { const e = raised[i], o = raised[j], A = boxes.get(e), B = boxes.get(o); if ([o.a, o.b].some((n) => n === e.a || n === e.b) || A[0] > B[2] || A[2] < B[0] || A[1] > B[3] || A[3] < B[1]) continue; for (let a = 1; a < e.pts.length; a++) for (let b = 1; b < o.pts.length; b++) if (Math.abs(e.y[a] - o.y[b]) < 3 && Math.max(e.y[a], o.y[b]) > 0.5 && cross(e.pts[a - 1], e.pts[a], o.pts[b - 1], o.pts[b])) clash.add(e.pts.length < o.pts.length ? e : o) }
  ;({ nodes, edges } = keepConnected({ nodes, edges: edges.filter((e) => !clash.has(e)) })); if (clash.size) console.log(`  ${clash.size} ramps left out: ${[...clash].map((e) => (e.n || 'unnamed') + ' ' + e.pts[0].map(Math.round)).join(', ')}`)
  console.log(`  ${raised.length} raised pieces in ${parts} flyovers and bridges, highest ${Math.max(...raised.flatMap((e) => e.y)).toFixed(1)} m, ${tight} low crossings`)
}
// Ramps stand on solid ground until there is room to ride beneath them. Streets beside one are moved out of its way, and lanes that would cut through one are left out.
{
  const banks = []; for (const e of edges) if (e.y) for (let i = 1; i < e.pts.length; i++) { const l = Math.min(e.y[i - 1], e.y[i]), h = Math.max(e.y[i - 1], e.y[i]); if (h > 0.3 && l < 3.4) banks.push({ a: e.pts[i - 1], b: e.pts[i], hw: e.w / 2, l, h }) }
  const cell = new Map(); for (const b of banks) for (let i = Math.floor((Math.min(b.a[0], b.b[0]) - 26) / 40); i <= Math.floor((Math.max(b.a[0], b.b[0]) + 26) / 40); i++) for (let j = Math.floor((Math.min(b.a[1], b.b[1]) - 26) / 40); j <= Math.floor((Math.max(b.a[1], b.b[1]) + 26) / 40); j++) { const k = i + ',' + j; if (!cell.has(k)) cell.set(k, []); cell.get(k).push(b) }
  const near = (p) => cell.get(Math.floor(p[0] / 40) + ',' + Math.floor(p[1] / 40)) ?? [], hit = (p, m) => near(p).filter((b) => nearestOn([b.a, b.b], p).d < b.hw + m), ends = new Set(edges.filter((e) => e.y).flatMap((e) => [e.a, e.b]))
  let moved = 0, cut = 0; const gone = new Set()
  for (const e of edges) {
    if (e.y || !e.pts.some((p, i) => i && near(p).length + near(e.pts[i - 1]).length + near([(p[0] + e.pts[i - 1][0]) / 2, (p[1] + e.pts[i - 1][1]) / 2]).length)) continue
    const fine = [e.pts[0]]; for (let i = 1; i < e.pts.length; i++) { const a = e.pts[i - 1], b = e.pts[i], n = Math.max(1, Math.ceil(dist(a, b) / 4)); for (let k = 1; k <= n; k++) fine.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]) }
    let any = false; const q = fine.map((p) => [...p])
    for (let round = 0; round < 8; round++) for (let i = 1; i + 1 < q.length; i++) for (const b of near(q[i])) {
      const o = nearestOn([b.a, b.b], q[i]), need = b.hw + e.w / 2 + 0.4; if (o.d >= need) continue; const dx = b.b[0] - b.a[0], dz = b.b[1] - b.a[1], l = Math.hypot(dx, dz) || 1, side = Math.sign(dx * (fine[i][1] - b.a[1]) - dz * (fine[i][0] - b.a[0])) || 1, far = Math.hypot(q[i][0] - fine[i][0], q[i][1] - fine[i][1]); if (far > 13) continue
      const now = side * (dx * (q[i][1] - b.a[1]) - dz * (q[i][0] - b.a[0])) / l, push = Math.min(4, need - now); if (push > 0) { q[i] = [q[i][0] - side * dz / l * push, q[i][1] + side * dx / l * push]; any = true }
    }
    if (any) { for (let n = 0; n < 6; n++) for (let i = 1; i + 1 < q.length; i++) q[i] = [(q[i - 1][0] + q[i][0] * 2 + q[i + 1][0]) / 4, (q[i - 1][1] + q[i][1] * 2 + q[i + 1][1]) / 4]; e.pts = q; moved++ }
    const inside = (p, i, l) => !(i < 3 && ends.has(e.a)) && !(i > l.length - 4 && ends.has(e.b)) && hit(p, 0.5).some((b) => b.l > 0.35 && b.l < 3.3)
    if (e.pts.some(inside)) { if (['residential', 'service', 'living_street', 'unclassified', 'tertiary'].includes(e.c) || dist(e.pts[0], e.pts.at(-1)) < 260) { gone.add(e); cut++; console.log(`  left out: ${e.n || 'unnamed'} ${e.c}`, e.pts[0].map(Math.round)) } else console.log(`  still under a ramp: ${e.n || 'unnamed'} ${e.c} at`, e.pts.find(inside).map(Math.round)) }
  }
  ;({ nodes, edges } = keepConnected({ nodes, edges: edges.filter((e) => !gone.has(e)) })); console.log(`  ${moved} streets moved out from under ramps, ${cut} left out`)
}
/** The stretches of a street that are on, or nearly on, the ground. */
const onGround = (e) => { if (!e.y) return [e.pts]; const out = []; let run = []; e.pts.forEach((p, i) => { if (e.y[i] < 0.45) run.push(p); else { if (run.length > 1) out.push(run); run = [] } }); if (run.length > 1) out.push(run); return out }
if (process.argv.includes('--look')) process.exit(0)
console.log(`OpenStreetMap: ${nodes.length} junctions, ${edges.length} street pieces`)
// ---------- fit streets between the real walls ----------
const outlines = JSON.parse(gunzipSync(readFileSync(at('data/buildings.json.gz')))).buildings.map((b) => ({ ...b, p: b.p.map(([lon, lat]) => proj(lat, lon)) }))
{
  const W = 20, walls = new Map()
  for (const b of outlines) b.p.forEach((a, i) => { const c = b.p[(i + 1) % b.p.length], n = Math.ceil(dist(a, c) / 1.5); for (let k = 0; k < n; k++) { const x = a[0] + (c[0] - a[0]) * k / n, z = a[1] + (c[1] - a[1]) * k / n, key = Math.floor(x / W) + ',' + Math.floor(z / W); if (!walls.has(key)) walls.set(key, []); walls.get(key).push([x, z]) } })
  const gap = (x, z) => { let d = 20; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (const q of walls.get(Math.floor(x / W) + i + ',' + (Math.floor(z / W) + j)) ?? []) d = Math.min(d, dist(q, [x, z])); return d }
  let slim = 0
  for (const e of edges) {
    e.k = WALK[e.c]; if (e.y) { e.k = 0.4; continue } const room = []
    for (let i = 0; i + 1 < e.pts.length; i++) { const a = e.pts[i], b = e.pts[i + 1], n = Math.max(1, Math.ceil(dist(a, b) / 4)); for (let k = 0; k < n; k++) room.push(gap(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n)) }
    const g = room.sort((a, b) => a - b)[Math.floor(room.length * 0.15)] - 0.15; if (g >= e.w / 2 + e.k) continue
    const main = ['trunk', 'primary', 'secondary'].includes(e.c), least = main ? 7 : 3.2; e.k = Math.max(main ? 1.4 : 0.5, g - e.w / 2); if (g < e.w / 2 + e.k) e.w = Math.max(least, 2 * (g - e.k)); slim++
  }
  console.log(`  ${slim} streets narrowed to fit between real walls`)
}
// Rounding the inside corners of junctions: grow, then shrink.
const grow = (paths, d) => { const co = new Clip.ClipperOffset(2, 0.06 * S), o = new Clip.Paths(); co.AddPaths(paths, Clip.JoinType.jtRound, Clip.EndType.etClosedPolygon); co.Execute(o, d * S); return o }
const flatParts = edges.flatMap((e) => onGround(e).map((pts) => ({ pts, w: e.w, k: e.k })))
let roadU = buffer(flatParts.map((e) => ({ pts: e.pts, hw: e.w / 2 })))
roadU = grow(grow(roadU, 3.5), -3.5)
const walkU = boolean(buffer(flatParts.map((e) => ({ pts: e.pts, hw: e.w / 2 + e.k }))), grow(roadU, 1.2), Clip.ClipType.ctUnion)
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
const wetBox = src.ponds.map((g) => ({ g, x0: Math.min(...g.map((p) => p[0])), x1: Math.max(...g.map((p) => p[0])), z0: Math.min(...g.map((p) => p[1])), z1: Math.max(...g.map((p) => p[1])) })), inPond = (x, z) => wetBox.some((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1 && inside(b.g, x, z))
const buildings = []
for (const b of outlines) {
  const [cx, cz] = middle(b.p); if (!inBox(cx, cz, 40) || marks.some((m) => m.clear && dist(m.p, [cx, cz]) < m.clear) || src.river.some((g) => inside(g, cx, cz)) || (!central(cx, cz) && inPond(cx, cz))) continue
  // Satellite guesses out on open lawns are mostly tents, sightscreens and shadows.
  if (b.s !== 'O' && cx > -700 && central(cx, cz) && src.green.some((g) => inside(g, cx, cz))) continue
  const whole = Math.abs(areaOf(b.p)), known = KNOWN[b.n], seen = UNNAMED.find(([x, z]) => inside(b.p, x, z))
  for (const piece of boolean([toC(b.p)], near(cx, cz, b.p), Clip.ClipType.ctDifference)) {
    const q = fromC(Clip.JS.Lighten(piece, 12)), A = Math.abs(areaOf(q)); if (q.length < 3 || A < 11 || A < whole * 0.12) continue
    const guess = known?.[0] ?? b.f ?? (b.h ? Math.max(1, Math.round((b.h - 0.7) / 3.5)) : storeys(A, cx, cz, b)), f = seen?.[2] ?? (forecourt(cx, cz) ? 1 : guess); buildings.push({ p: q, h: f * 3.5 + 0.7, s: seen?.[3] ?? known?.[1] ?? (b.c === 'stadium' ? 'office' : modern(cx, cz) && f > 4 && A > 250 && b.c !== 'apartments' && rnd() < 0.6 ? 'glass' : undefined) })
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
function storeys(A, x, z, b) {
  if (!central(x, z)) {
    const s = rnd(), towers = ['apartments', 'residential'].includes(b.c), office = ['office', 'commercial', 'university', 'hospital', 'hotel', 'retail', 'industrial'].includes(b.c)
    if (A < 45) return 1 + Math.floor(s * 1.5)
    if (sector5(x, z)) return A < 160 ? 2 + Math.floor(s * 3) : A < 420 ? 4 + Math.floor(s * 5) : 6 + Math.floor(s * s * 13)
    if (newTown(x, z)) return A < 150 ? 1 + Math.floor(s * 3) : towers || (A > 260 && A < 1100 && s > 0.35) ? 8 + Math.floor(rnd() * 13) : office ? 5 + Math.floor(s * 8) : A < 260 ? 3 + Math.floor(s * 3) : 3 + Math.floor(s * 6)
    return A < 110 ? 1 + Math.floor(s * 2.8) : A < 260 ? 2 + Math.floor(s * 3) : A < 900 ? 3 + Math.floor(s * 5) + (s > 0.9 ? 8 : 0) : 2 + Math.floor(s * 4)
  }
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
const waterU = boolean([...src.river, ...src.ponds].map(toC).map((p) => (Clip.Clipper.Orientation(p) ? p : [...p].reverse())), [], Clip.ClipType.ctUnion)
const pathU = boolean(buffer(src.paths.map((pts) => ({ pts, hw: 1.3 }))), [...walkU, ...waterU], Clip.ClipType.ctDifference)
const greenU = boolean(boolean([...src.green, ...src.parks].map(toC).map((p) => (Clip.Clipper.Orientation(p) ? p : [...p].reverse())), [], Clip.ClipType.ctUnion), [...walkU, ...waterU, ...pathU], Clip.ClipType.ctDifference)

// ---------- write ----------
const TILE = 160, tiles = {}
const xs = nodes.map((n) => n[0]), zs = nodes.map((n) => n[1])
const b = [Math.min(...xs) - 60, Math.min(...zs) - 60, Math.max(...xs) + 60, Math.max(...zs) + 60]
const flat = (rings) => rings.map((r) => r.flatMap((q) => [Math.round(q.X / 10), Math.round(q.Y / 10)])) // decimetres
const square = (i, j, s) => [toC([[i * s, j * s], [(i + 1) * s, j * s], [(i + 1) * s, (j + 1) * s], [i * s, (j + 1) * s]])]
const cut = (set, sq) => boolean(set, sq, Clip.ClipType.ctIntersection), layers = [roadU, walkOnly, greenU, [...walkU, ...greenU, ...waterU]]
// Clip to big blocks first, then to tiles: far quicker than cutting tiles from the whole city.
const ringed = [...area, area[0]]
const walkDown = (sets, i, j, s) => {
  if ((i + 1) * s < b[0] || i * s > b[2] || (j + 1) * s < b[1] || j * s > b[3]) return
  const cx = (i + 0.5) * s, cz = (j + 0.5) * s, reach = s * 0.72 + 70; if (!inside(area, cx, cz) && nearestOn(ringed, [cx, cz]).d > reach) return
  const sq = square(i, j, s)
  if (s > TILE) { const next = sets.map((q) => (q.length ? cut(q, sq) : q)); for (const [x, y] of [[0, 0], [1, 0], [0, 1], [1, 1]]) walkDown(next, i * 2 + x, j * 2 + y, s / 2); return }
  const [r, w, g] = sets.slice(0, 3).map((q) => (q.length ? tree(q, sq, Clip.ClipType.ctIntersection).map(flat) : []))
  tiles[i + ',' + j] = { r, w, g, p: tree(sq, sets[3], Clip.ClipType.ctDifference).map(flat) }
}
for (let i = -1; i < 4; i++) for (let j = -3; j < 2; j++) walkDown(layers, i, j, TILE * 32)
lap('tiles')
const pack = (p) => p.flatMap(([x, z]) => [Math.round(x * 10), Math.round(z * 10)])
// Streets, water and parks come in one file. Ground and buildings are split into blocks that load as the rider gets near.
const BLOCK = 4, blocks = {}, blockOf = (i, j) => { const k = Math.floor(i / BLOCK) + '_' + Math.floor(j / BLOCK); return (blocks[k] ??= { tiles: {}, buildings: [] }) }
for (const [k, t] of Object.entries(tiles)) { const [i, j] = k.split(',').map(Number); blockOf(i, j).tiles[k] = t }
buildings.forEach((q, n) => { const [x, z] = middle(q.p); blockOf(Math.floor(x / TILE), Math.floor(z / TILE)).buildings.push({ n, p: pack(q.p), h: r1(q.h), s: q.s }) })
const city = {
  source: 'osm', tile: TILE, block: BLOCK, bounds: b.map(Math.round), blocks: Object.keys(blocks),
  nodes: nodes.map((n) => n.map(r1)),
  edges: edges.map((e) => ({ a: e.a, b: e.b, p: pack(e.pts), w: r1(e.w), k: r1(e.k), c: e.c, n: e.n || undefined, nb: e.nb || undefined, o: e.o ? 1 : undefined, y: e.y?.map((v) => Math.round(v * 10)) })),
  green: [...src.green, ...src.parks].map(pack), river: src.river.map(pack), ponds: src.ponds.map(pack), tram: src.tram.map(pack), metro: src.metro.map(pack),
  places: marks.map(({ id, name, bn, line, find, p }) => ({ id, name, bn, line, find, x: r1(p[0]), z: r1(p[1]) })),
}
rmSync(at('public/data'), { recursive: true, force: true }); mkdirSync(at('public/data/blocks'), { recursive: true })
let total = 0; const save = (f, o) => { const t = JSON.stringify(o); total += t.length; writeFileSync(at('public/data/' + f), t) }
save('city.json', city); for (const [k, v] of Object.entries(blocks)) save(`blocks/${k}.json`, v)
console.log(`${buildings.length} buildings, ${Object.keys(tiles).length} tiles in ${Object.keys(blocks).length} blocks, ${(total / 1e6).toFixed(2)} MB`)
