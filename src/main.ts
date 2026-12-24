import '@fontsource/galada/bengali-400.css'
import '@fontsource/galada/latin-400.css'
import '@fontsource-variable/anek-bangla/wght.css'
import './style.css'
import * as THREE from 'three'
import { City, type Place } from './core/city'
import { Blocks, SEEN } from './core/blocks'
import { type Start, starts } from './starts'
import { Bike, KINDS, type KindId } from './core/bike'
import { type Line, Sound } from './audio'
import { Things } from './sim/things'
import { StreetMap } from './ui/map'
import { facadeMaterial, glowTexture, groundMaterial, signAtlas, solidMaterial, U } from './render/materials'
import { AIR, goEasy, Lamps, still } from './render/light'
import { bake } from './render/bake'
import { Film } from './render/film'
import { view } from './render/view'
import { Between, ease, Governor } from './core/smooth'
import { Tiles } from './render/tiles'
import { HOURS, Sky } from './render/sky'
import { Trees } from './render/trees'
import { Grass } from './render/grass'
import { horizon, landmarks, Skyline } from './render/landmarks'
import { decks } from './render/decks'
import { RiderView } from './render/rider'
import { type Act, Crowd, dressed, SADDLE, voiceOf } from './render/people'
import { CYCLIST, DHOTI_MAN, Models, packedMaterial } from './render/models'
import { Beams, BULK, type Look, Fleet, paintOf, roadster, scooterLook, vehicleModels, type VType } from './render/vehicles'
import { Beacon, Mirror, policeKit, whiteBike } from './render/police'
import { signal, Traffic, Walkers } from './sim/traffic'
import { Errands, type News, onForecourt, PRICE, PUMPS, RING } from './sim/errands'
import { Notes, Rings, stations, Trail } from './render/pumps'
import { CHEATS, Loot } from './sim/loot'
import { DAYS, type DayId, Floods, PANDALS } from './sim/days'
import { Caps, Monsoon, pandals } from './render/festive'
import { AWAY, Patrol } from './sim/patrol'
import { clock as laps, course, Race, today } from './sim/race'
import { nextStep, Router, type Step, type Turn, turnAhead } from './core/router'
import { rows, Scores } from './ui/today'
import { garage, ORDER, portrait } from './ui/garage'

const RICK = [0.38, 0.06] // where the man pedalling a rickshaw sits: metres ahead of its middle, and up
const RIDER_SEED = 0.63 // whoever is shouting from a driving seat
const ATTENDANT = [0.11, 0.27, 0.44, 0.52, 0.71, 0.86].find((s) => voiceOf(s) === 'm' && dressed(s) === 'other')! // whoever works the pump
const CONSTABLE = 3, COP_SEED = 0.44 // the man all in white
const RIDERS = [0, 1, 5, 7, 9, 13] // the men in shirts and trousers
const PERCH: Record<Exclude<KindId, 'cycle'>, number> = { jupiter: 0.775, vino: 0.735, vespa: 0.85, ola: 0.785 } // how high each saddle is
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!
const touch = matchMedia('(pointer: coarse)').matches, calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const query = new URLSearchParams(location.search), debug = import.meta.env.DEV || query.has('debug')
const saved = (() => { try { return new Set<string>(JSON.parse(localStorage.getItem('kolkata-found') ?? '[]')) } catch { return new Set<string>() } })()

async function main() {
  const bar = $('#progress'), say = (p: number) => { bar.style.transform = `scaleX(${p})` }
  const canvas = $<HTMLCanvasElement>('#view')
  let gl: THREE.WebGLRenderer
  try { gl = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }) } catch { return fail('This ride needs WebGL 2. Turn on hardware acceleration in your browser settings, or try another browser.') }
  const res = await fetch(`${import.meta.env.BASE_URL}data/city.json?v=${__PRINTS__.data}`); if (!res.ok) return fail('The street map did not load. Check your connection and reload the page.')
  const city = new City(await res.json()); say(0.12)
  await Promise.all([document.fonts.load("400 40px Galada", 'কলকাতা Kolkata'), document.fonts.load("700 40px 'Anek Bangla Variable'", 'কলকাতা Kolkata')])

  if (touch) goEasy(); gl.toneMapping = THREE.NoToneMapping; gl.info.autoReset = false; gl.shadowMap.enabled = true; gl.shadowMap.type = THREE.PCFShadowMap
  const ratio = Math.min(devicePixelRatio, touch ? 1.3 : 2), film = new Film(gl, touch), governor = new Governor(touch ? 0.55 : 0.62); gl.setPixelRatio(ratio)
  if (ratio > 1.6) governor.scale = 0.85 // start a little below the sharpest and climb if there is time to spare
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(68, 1, 0.06, 6500), aniso = Math.min(8, gl.capabilities.getMaxAnisotropy())
  const sky = new Sky(gl, scene, touch ? 1024 : 2048, touch); sky.set(HOURS[0]); film.set(HOURS[0].grade)
  const assets = new Models(); await assets.load(import.meta.env.BASE_URL, aniso, (d) => say(0.12 + d * 0.3)); await breathe(); const baked = bake(gl, touch ? 512 : 1024, aniso), ground = groundMaterial(baked); say(0.46); await breathe(); const wall = facadeMaterial(aniso, baked); say(0.56); await breathe()

  const plain = solidMaterial(null), glow = glowTexture()
  const bulb = new THREE.PointsMaterial({ map: glow, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, size: 1, fog: false })
  bulb.onBeforeCompile = (s) => { s.uniforms.uNight = U.night; s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSize; uniform float uNight,uTime; varying float vB;').replace('gl_PointSize = size;', 'gl_PointSize=aSize*(.25+uNight); vB=mix(.06,1.,uNight)*(aSize<1.?.75+.25*sin(uTime*2.+position.x*3.+position.y*9.):1.);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vB;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb*=vB*1.6;') }
  city.apron = (x, z) => (onForecourt(x, z) ? 0.13 : 0)
  // The sign sheet needs the longest street names, which Tiles works out from the map.
  const signs = solidMaterial(null, { side: THREE.FrontSide }), tiles = new Tiles(city, ground, wall, signs, bulb); signs.map = signAtlas(tiles.plates)
  const marks = landmarks(city, signs), skyline = new Skyline(city); scene.add(still(marks), still(decks(city, plain, ground)), horizon(city, plain), skyline.mesh, tiles.group, still(stations(city, PRICE))); say(0.6); await breathe()
  const trees = new Trees(city, assets, touch ? 600 : 1100, touch); const grass = new Grass(city, touch ? 11 : 19, touch ? 12 : 24); scene.add(trees.group, grass.mesh); await breathe()

  const models: Record<VType, Look> = vehicleModels(assets), moving = {} as Record<VType, Fleet>, parked = {} as Record<VType, Fleet>
  for (const t of Object.keys(models) as VType[]) { moving[t] = new Fleet(models[t], 70, plain, BULK[t]); parked[t] = new Fleet(models[t], 70, plain, BULK[t]); scene.add(moving[t].group, parked[t].group) }
  const crowd = new Crowd(assets, 40); scene.add(crowd.group); const traffic = new Traffic(city, touch ? 34 : 70), walkers = new Walkers(city, touch ? 80 : 230)
  const errands = new Errands(city), rings = new Rings(); scene.add(rings.group); try { errands.load(localStorage.getItem('kolkata-purse')) } catch { /* private window */ }
  tiles.avoid = (x, z) => errands.shops.some((s) => Math.hypot(s.x - x, s.z - z) < 6.5) || (!!errands.job && Math.hypot(errands.job.to.x - x, errands.job.to.z - z) < 5) // leave room at the rings
  // The city arrives a block at a time. Each one is dressed once the blocks around it are known.
  const seen = touch ? 1050 : SEEN, blocks = new Blocks(city, import.meta.env.BASE_URL, seen); blocks.onReady = function* (k, b) { const d = yield* tiles.dress(k, b); things.fill(d, yield* trees.grow(k)) }
  const bike = new Bike(city), rider = new RiderView(), mounts: Partial<Record<KindId, Fleet>> = { cycle: new Fleet(roadster(assets), 1, plain) }, things = new Things(); scene.add(rider.group, mounts.cycle!.group); mounts.cycle!.group.visible = false; const lamps = signalLamps(); scene.add(lamps.mesh); const games = cricket(city), birds = flock(); scene.add(birds.mesh); const goats = herd(city, assets); scene.add(goats.group); const sound = new Sound(), map = new StreetMap(city)
  const floods = new Floods(city), monsoon = new Monsoon(floods, touch), pujo = pandals(city, plain), caps = new Caps(plain), patrol = new Patrol(city, []), race = new Race(), scores = new Scores(), eden = city.places.find((p) => p.id === 'eden')!; let day = DAYS[0]; const busy = traffic.max, folk = walkers.max; scene.add(monsoon.group, pujo, caps.mesh)
  const beams = new Beams(touch ? 50 : 90), trail = new Trail(), loot = new Loot(), notes = new Notes(), head = new THREE.SpotLight('#ffe6b8', 0, 60, 0.46, 0.65, 1.25); scene.add(beams.mesh, trail.mesh, notes.mesh, head, head.target); rider.lamp.visible = false
  const kit = new Fleet(policeKit(), 24, plain), white = new Fleet(whiteBike(models.motorbike), 24, plain), beacon = new Beacon(glow), mirror = touch ? null : new Mirror(); scene.add(kit.group, white.group, beacon.group)
  /** Brings in a scooter's model the first time it is wanted. */
  const coming: Partial<Record<KindId, Promise<void>>> = {}, bring = (id: KindId) => id === 'cycle' ? Promise.resolve() : (coming[id] ??= assets.ride(id, import.meta.env.BASE_URL, aniso, touch).then(async () => { for (const k of [id, id + '-n', id + '-m']) if (assets.tex[k]) gl.initTexture(assets.tex[k]); const f = new Fleet(scooterLook(assets, id, touch), 1, plain); await film.within(() => gl.compileAsync(f.group, cam, scene)).catch(() => {}); f.group.visible = false; scene.add(f.group); mounts[id] = f }).catch((e) => { delete coming[id]; throw e }))
  const store = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window */ } }, stored = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }
  errands.room = (x, z) => things.clear(x, z, 2.6)
  say(0.95)

  // The police beacon. The street lamps are not real lights: they are painted into a picture of the ground that every material reads.
  const siren = new THREE.PointLight('#ff2418', 0, 30, 1.7); scene.add(siren); const lampField = new Lamps()

  // ---------- where the ride begins ----------
  const spot = (x: number, z: number, toward?: { x: number; z: number }, y = 0) => { const h = city.nearest(x, z, y); if (!h) return { x, z, heading: 0, y }; let s = 1; if (toward && !h.edge.oneway) s = Math.sign(h.dx * (toward.x - h.x) + h.dz * (toward.z - h.z)) || 1; const o = Math.max(0.9, h.edge.w * 0.2); return { x: h.x + h.dz * s * o, z: h.z - h.dx * s * o, heading: Math.atan2(h.dx * s, -h.dz * s), y } }
  const STARTS = starts(city); let origin: Start = STARTS.find((s) => s.id === (query.get('start') ?? stored('kolkata-start'))) ?? STARTS[0], first = spot(origin.x, origin.z, origin.to, origin.y)
  /** Fetches and builds the streets around a spot before anyone rides there. */
  let waiting = 0; const wait = $('#wait'), road = $('#wait-road'), STAGES: [number, string][] = [[0.5, 'Fetching the streets'], [0.8, 'Putting up the buildings'], [0.97, 'Opening the shops'], [2, 'Letting the traffic in']]
  const loading = (p: number) => { road.style.setProperty('--p', p.toFixed(3)); road.setAttribute('aria-valuenow', String(Math.round(p * 100))); const w = STAGES.find(([q]) => p < q)![1], d = $('#wait-what'); if (d.textContent !== w) d.textContent = w; $('#wait-far').textContent = `${Math.round(p * 100)}%` }
  async function settle(x: number, z: number, r: number, on: (p: number) => void = () => {}) {
    waiting++; try { const t = setInterval(() => on(blocks.part(x, z, r) * 0.5), 120); await blocks.need(x, z, r); clearInterval(t); let n = 0; for (const p of tiles.build(x, z, r)) if (++n % 8 === 0) { on(0.5 + p * 0.5); await breathe() } for (let i = 0; i < 90; i++) tiles.update(x, z, seen); skyline.update(x, z, tiles.shown, true) } finally { waiting-- }
  }
  /** Moves the ride to another part of the city. */
  async function travel(x: number, z: number, name: string, land: () => void) {
    keys.clear(); if (patrol.state !== 'watch') patrol.clear(); patrol.stays = 0; $('#wait-to').textContent = name; $<HTMLImageElement>('#wait-pic').src = portrait(bike.kind.id); loading(0); let shown = 0; const show = () => { if (!shown) { shown = performance.now(); wait.hidden = false } }, t = setTimeout(show, blocks.has(x, z, 500) ? 160 : 0)
    await settle(x, z, 500, (p) => loading(Math.min(0.99, p))); clearTimeout(t); land(); film.settle(); swing.yaw = bike.heading; wayT = 0; carAt.set(1e9, 0); if (shown) { loading(1); await new Promise((r) => setTimeout(r, Math.max(220, 700 - (performance.now() - shown)))) } wait.hidden = true; last = performance.now()
  }
  const go = (p: Place) => { let best = spot(p.x, p.z), bd = 1e9; for (let r = 20; r < 420; r += 20) for (let a = 0; a < 12; a++) { const x = p.x + Math.cos(a / 12 * 6.283) * r, z = p.z + Math.sin(a / 12 * 6.283) * r, h = city.nearest(x, z); if (h && h.d < 25) { const d = Math.hypot(h.x - p.x, h.z - p.z); if (d < bd && !city.blocked(h.x, h.z)) { bd = d; best = spot(h.x, h.z, p) } } } bike.place(best.x, best.z, best.heading); let a = Math.atan2(p.x - best.x, best.z - p.z) - best.heading; a = Math.atan2(Math.sin(a), Math.cos(a)); if (Math.abs(a) > 1.7) { bike.heading += Math.PI; a = Math.atan2(-Math.sin(a), -Math.cos(a)); const l = city.nearest(best.x, best.z)!, o = Math.max(0.9, l.edge.w * 0.2); bike.x = l.x + Math.cos(bike.heading) * -o; bike.z = l.z - Math.sin(bike.heading) * o } look.x = -a * 0.85; look.y = 0.12 }
  bike.place(first.x, first.z, first.heading, first.y)

  // ---------- input ----------
  const keys = new Set<string>(), look = { x: 0, y: 0 }, pad = { on: false, x: 0, y: 0, brake: false }; let todayOpen = false, optionsOpen = false, dead = false, headlight = stored('kolkata-beam') !== 'off'; let mode: 'intro' | 'dive' | 'ride' = 'intro', dive = 0, mapOpen = false, belled = 0, hour = 0, garageOpen = false, leaning = false
  /** The bell rings once. A horn sounds for as long as you lean on it. */
  const ring = () => { belled = 0.6; if (bike.kind === KINDS.cycle) { rider.ring(); sound.bell() } else { leaning = true; sound.press(bike.kind.id) } hint('bell') }, unring = () => { leaning = false; sound.release() }
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return; const k = e.key.toLowerCase(), onButton = e.target instanceof HTMLButtonElement
    if (mode === 'intro') { if (k === 'enter' && !onButton) begin(); return }
    if (todayOpen || optionsOpen || garageOpen || dead) return; if (k === 'escape' && mapOpen) return openMap(false); if (k === 'm') return openMap(!mapOpen); if (mapOpen) return
    if (k === ' ') { if (onButton) (e.target as HTMLElement).blur(); e.preventDefault(); if (!e.repeat) ring(); return } if (k.startsWith('arrow')) e.preventDefault()
    if (k === 't' && !e.repeat) nextHour(); if (k === 'n' && !e.repeat) mute(); if (k === 'v' && !e.repeat) { e.preventDefault(); return openGarage(true) } if (k === 'g' && !e.repeat) return openToday(true); if (k === 'o' && !e.repeat) { e.preventDefault(); return openOptions(true) } if (k === 'l' && !e.repeat) { switchBeam(); tell(headlight ? 'Headlight on.' : 'Headlight off.', 2) } if (k === 'e' && !e.repeat) act(); if (k === 'c' && !e.repeat) swapView(); if (k === 'r' && !e.repeat) { const s = spot(bike.x, bike.z, undefined, bike.y); bike.place(s.x, s.z, s.heading, bike.y) } keys.add(k)
  })
  addEventListener('keyup', (e) => { keys.delete(e.key.toLowerCase()); if (e.key === ' ') unring() }); addEventListener('blur', () => { keys.clear(); unring() })
  let drag: { id: number; x: number; y: number } | null = null
  canvas.addEventListener('pointerdown', (e) => { if (mode !== 'ride') return; canvas.setPointerCapture(e.pointerId); drag = { id: e.pointerId, x: e.clientX, y: e.clientY } })
  canvas.addEventListener('pointermove', (e) => { if (drag?.id !== e.pointerId) return; look.x = Math.max(-2.7, Math.min(2.7, look.x - (e.clientX - drag.x) * 0.0042)); look.y = Math.max(-0.9, Math.min(1.0, look.y - (e.clientY - drag.y) * 0.0034)); drag.x = e.clientX; drag.y = e.clientY })
  for (const t of ['pointerup', 'pointercancel']) canvas.addEventListener(t, () => { drag = null })
  const stick = $('#stick'), knob = $('#knob'), setStick = (e: PointerEvent) => { const r = stick.getBoundingClientRect(); pad.x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width) * 2 - 1)); pad.y = Math.max(-1, Math.min(1, 1 - ((e.clientY - r.top) / r.height) * 2)); knob.style.transform = `translate(${pad.x * 34}px,${-pad.y * 34}px)` }
  stick.addEventListener('pointerdown', (e) => { stick.setPointerCapture(e.pointerId); pad.on = true; setStick(e) }); stick.addEventListener('pointermove', (e) => { if (pad.on) setStick(e) }); for (const t of ['pointerup', 'pointercancel']) stick.addEventListener(t, () => { pad.on = false; pad.x = pad.y = 0; knob.style.transform = '' })

  // ---------- interface ----------
  const hud = $('#hud'), plateB = $('#plate-bn'), plateE = $('#plate-en'), speed = $('#speed'), km = $('#km'), count = $('#count'), card = $('#card'), mini = $<HTMLCanvasElement>('#mini'), mg = mini.getContext('2d')!, chart = $<HTMLDialogElement>('#map'), bigC = $<HTMLCanvasElement>('#big'), list = $('#places'); let hot: string | null = null, cardT = 0
  document.body.classList.toggle('touch', touch); mini.width = 200 * Math.min(2, devicePixelRatio); mini.height = 150 * Math.min(2, devicePixelRatio)
  const tally = () => { count.textContent = `${saved.size} of ${city.places.length}`; for (const b of list.querySelectorAll('button')) b.classList.toggle('found', saved.has(b.dataset.id!)) }
  for (const p of city.places) { const li = document.createElement('li'), b = document.createElement('button'), a = document.createElement('span'), c = document.createElement('span'); b.dataset.id = p.id; a.textContent = p.name; c.textContent = p.bn; c.lang = 'bn'; b.append(a, c); b.onclick = () => { choose(p.x, p.z, p.name, p); map.view.x = p.x; map.view.z = p.z; map.view.s = Math.max(map.view.s, 0.3); drawBig() }; b.onpointerenter = b.onfocus = () => { hot = p.id; drawBig() }; li.append(b); list.append(li) } tally()
  const drawBig = () => { const r = bigC.getBoundingClientRect(), d = devicePixelRatio; if (!r.width) return; const W = Math.round(r.width * d), H = Math.round(r.height * d); if (bigC.width !== W || bigC.height !== H) { bigC.width = W; bigC.height = H } map.big(bigC.getContext('2d')!, bike.x, bike.z, bike.heading, saved, hot, marksNow()) }
  function openMap(v: boolean) { if (mode !== 'ride') return; mapOpen = v; keys.clear(); if (v) { chart.showModal(); map.centre(bike.x, bike.z, bigC.getBoundingClientRect().width); choice = null; $('#choice').hidden = true; drawBig() } else { chart.close(); canvas.focus() } }
  chart.addEventListener('close', () => { mapOpen = false }); 
  // Pick somewhere on the map, then be shown the way or start from there.
  let choice: { x: number; z: number; name: string; place?: Place } | null = null, pin: { x: number; z: number; name: string } | null = null
  function choose(x: number, z: number, name: string, place?: Place) { const h = city.closest(x, z); if (!h) return; choice = { x: h.x, z: h.z, name, place }; $('#choice').hidden = false; $('#choice-name').textContent = name; $('#choice-far').textContent = `${metres(Math.hypot(h.x - bike.x, h.z - bike.z))} away`; drawBig() }
  { const hands = new Map<number, { x: number; y: number }>(); let moved = 0, span = 0
    const size = () => bigC.getBoundingClientRect(), pinch = () => { const [a, b] = [...hands.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
    bigC.addEventListener('pointerdown', (e) => { bigC.setPointerCapture(e.pointerId); hands.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (hands.size === 1) moved = 0; else { moved = 99; span = pinch().d } })
    bigC.addEventListener('pointermove', (e) => { const p = hands.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; if (hands.size === 1) { moved += Math.hypot(dx, dy); if (moved > 6) map.pan(dx, dy) } else if (hands.size === 2) { const q = pinch(), r = size(); map.zoom(q.d / (span || 1), q.x - r.left, q.y - r.top, r.width, r.height); span = q.d } drawBig() })
    const up = (e: PointerEvent) => { if (!hands.delete(e.pointerId) || moved > 6 || e.type === 'pointercancel') return; const r = size(), [x, z] = map.pick(r.width, r.height, e.clientX - r.left, e.clientY - r.top), h = city.nearest(x, z); if (h && h.d < Math.max(40, 14 / map.view.s)) choose(h.x, h.z, h.edge.name || 'Unnamed lane') }
    bigC.addEventListener('pointerup', up); bigC.addEventListener('pointercancel', up); bigC.addEventListener('wheel', (e) => { e.preventDefault(); const r = size(); map.zoom(Math.exp(-e.deltaY * 0.0016), e.clientX - r.left, e.clientY - r.top, r.width, r.height); drawBig() }, { passive: false })
    for (const [id, f] of [['#zoom-in', 1.5], ['#zoom-out', 1 / 1.5]] as const) $(id).onclick = () => { const r = size(); map.zoom(f, r.width / 2, r.height / 2, r.width, r.height); drawBig() } }
  $('#choice-way').onclick = () => { if (!choice) return; pin = { x: choice.x, z: choice.z, name: choice.name }; pinWay.aim(pin.x, pin.z); wayT = 0; openMap(false); tell(`Directions to ${pin.name}. Follow the blue arrows.`) }
  $('#choice-jump').onclick = () => { if (!choice) return; if (race.state !== 'off' || errands.job?.kind === 'ride' || patrol.state !== 'watch') { openMap(false); return tell(race.state !== 'off' ? 'Not during a race.' : errands.job ? 'Drop your passenger first.' : 'Not with the police behind you.') } const c = choice; openMap(false); void travel(c.x, c.z, c.name, () => { if (c.place) go(c.place); else { const s = spot(c.x, c.z); bike.place(s.x, s.z, s.heading) } }) }
  const hourB = $('#hour'), soundB = $('#sound'), beamB = $('#beam'), safeB = $('#safe'); const switchBeam = () => { headlight = !headlight; store('kolkata-beam', headlight ? 'on' : 'off'); beamB.setAttribute('aria-checked', String(headlight)) }; function nextHour() { hour = (hour + 1) % HOURS.length; setHour() } const weather = (h: typeof HOURS[number]) => day.id !== 'rain' ? h : h.night > 0.5 ? { ...h, dense: 0.0034 } : { ...h, grade: { ...h.grade, rays: 0, contrast: 1.12, colour: 1.02, warm: [0.98, 1, 1.03] as [number, number, number] }, haze: 0.0011, sun: '#c9d2d6', power: h.power * 0.16, sky: '#9aa7ae', fill: h.fill * 1.6, top: '#59646c', low: '#9aa5a9', fog: '#9aa5a9', glare: 1, dense: 0.0028 }; function setHour() { const h = weather(HOURS[hour]); U.wet.value = day.id === 'rain' ? 1 : 0; sky.set(h); film.set(h.grade); hourB.textContent = day.id === 'rain' && !hour ? 'Rainy afternoon' : HOURS[hour].label}
  function mute() { const v = sound.toggle(); soundB.setAttribute('aria-checked', String(v)); if (!optionsOpen) tell(v ? 'Sound on.' : 'Sound off.', 2) }
  hourB.onclick = nextHour; soundB.onclick = mute; $('#open-map').onclick = () => openMap(true); $('#close-map').onclick = () => openMap(false); setHour(); { const b = $('#bell'); b.addEventListener('pointerdown', (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); ring() }); for (const t of ['pointerup', 'pointercancel']) b.addEventListener(t, unring); b.addEventListener('contextmenu', (e) => e.preventDefault()); b.onclick = (e) => { if (!e.detail) { ring(); setTimeout(unring, 250) } } }
  const vehicleB = $('#vehicle'), cameraB = $('#camera'); const follow: Record<KindId, boolean> = { cycle: false, jupiter: true, vino: true, vespa: true, ola: true }; const showView = () => { cameraB.textContent = follow[bike.kind.id] ? 'Follow view' : 'Rider view'; swing.yaw = bike.heading }
  function mountUp(id: KindId) {
    const K = KINDS[id], two = K.power !== 'legs'; void bring(id).catch(() => {}); unring(); $('#tank-what').textContent = two ? K.power === 'battery' ? 'battery' : 'petrol' : 'energy'; bike.kind = K; bike.speed = Math.min(bike.speed, K.fast); errands.mount(K); sound.motor = K.power; vehicleB.textContent = $('#mount-name').textContent = K.name; $<HTMLImageElement>('#mount-pic').src = portrait(id); showView()
    $('#hint-go').textContent = two ? 'throttle' : 'pedal'; $('#hint-fast').textContent = two ? 'full throttle' : 'stand on the pedals'; $('#hint-bell').textContent = two ? 'sound the horn' : 'ring the bell'; $('#bell span').textContent = two ? 'পিপ' : 'ক্রিং'; $('#bell').setAttribute('aria-label', two ? 'Sound the horn' : 'Ring the bell'); store('kolkata-ride', id)
  }
  function swapView() { follow[bike.kind.id] = !follow[bike.kind.id]; showView() }
  // ---------- choosing what to ride ----------
  const garageD = $<HTMLDialogElement>('#garage'), stable = garage($('#rides'), async (id) => {
    try { await bring(id) } catch { $('#garage-word').textContent = 'That one did not arrive. Check your connection and pick it again.'; return false }
    if (id !== bike.kind.id) { mountUp(id); if (mode === 'ride') { sound.found(); tell(`You are on the ${KINDS[id].name}.`, 2.5) } } openGarage(false); return true
  })
  const barred = () => race.state !== 'off' ? 'Finish the race first, or give it up.' : errands.job?.kind === 'ride' ? 'Drop your passenger first.' : patrol.state !== 'watch' ? 'Not with the police behind you.' : ''
  function openGarage(v: boolean) { if (mode === 'dive') return; const no = v && mode === 'ride' ? barred() : ''; if (no) return tell(no); garageOpen = v; keys.clear(); if (v) { $('#garage-word').textContent = ''; stable.show(bike.kind.id); garageD.showModal(); stable.focus(bike.kind.id) } else if (garageD.open) { garageD.close(); (mode === 'intro' ? $('#start') : canvas).focus() } }
  garageD.addEventListener('close', () => { garageOpen = false }); $('#close-garage').onclick = () => openGarage(false); $('#mount').onclick = () => openGarage(true)
  vehicleB.onclick = () => { vehicleB.blur(); openGarage(true) }; cameraB.onclick = () => { swapView(); cameraB.blur() }
  /** Who said what, and how loudly, from where you are. */
  const shout = $('#shout'); let shoutT = 0; const speak = (kind: Line, seed: number, x: number, z: number, when = 0, aside = false) => { const dx = x - bike.x, dz = z - bike.z, d = Math.hypot(dx, dz), pan = d < 0.6 ? 0 : (dx * Math.cos(bike.heading) + dz * Math.sin(bike.heading)) / d, words = sound.say(kind, voiceOf(seed), d, pan * 0.7, (seed * 13.7 + clock * 0.37) % 1, when); if (words && d < 22 && kind !== 'scream' && !aside) { shout.textContent = words; shout.classList.add('up'); shoutT = 1.9 } }
  const hints = $('#hints'); let used = new Set<string>(); function hint(k: string) { if (used.has(k)) return; used.add(k); if (used.size >= 3) hints.classList.add('gone') }
  const show = (p: Place) => { $('#card-bn').textContent = p.bn; $('#card-en').textContent = p.name; $('#card-line').textContent = p.line; card.classList.add('up'); cardT = 8 }
  // ---------- parcels, petrol and money ----------
  const ticket = $('#ticket'), note = $('#note'), moneyD = $('#money'), tank = $('#tank'), gauge = $('#gauge i'), litresD = $('#litres'); let noteT = 0, way: { pts: number[]; len: number } = { pts: [], len: 0 }, wayT = 0, ticks = 0, hawk = 4
  const tell = (s: string, t = 4) => { note.textContent = s; note.classList.add('up'); noteT = t }, metres = (d: number) => d < 950 ? `${Math.max(0, Math.round(d / 10) * 10)} m` : `${(d / 1000).toFixed(1)} km`
  // ---------- options, cheats and directions ----------
  const optionsD = $<HTMLDialogElement>('#options'), openOptions = (v: boolean) => { if (mode !== 'ride' || patrol.state === 'caught' || dead) return; optionsOpen = v; keys.clear(); if (v) { $('#cheat-word').textContent = ''; optionsD.showModal() } else { optionsD.close(); canvas.focus() } }
  optionsD.addEventListener('close', () => { optionsOpen = false }); $('#open-options').onclick = () => openOptions(true); $('#close-options').onclick = () => openOptions(false); beamB.onclick = switchBeam; beamB.setAttribute('aria-checked', String(headlight))
  sound.safe = stored('kolkata-safe') === 'on'; safeB.setAttribute('aria-checked', String(sound.safe)); safeB.onclick = () => { sound.safe = !sound.safe; store('kolkata-safe', sound.safe ? 'on' : 'off'); safeB.setAttribute('aria-checked', String(sound.safe)) }
  let gust = 0; for (const c of CHEATS) { const a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = c.word; b.textContent = c.does; $('#cheat-list').append(a, b) }
  function cheat() {
    const box = $<HTMLInputElement>('#cheat'), w = box.value.trim().toLowerCase(), c = CHEATS.find((q) => q.word === w), out = $('#cheat-word'); if (!c) { out.textContent = w ? 'That is not one of the words.' : 'Type a word first.'; return } if (race.state !== 'off') { out.textContent = 'Not during a race.'; return }
    if (w === 'taka') errands.rupees += 1000; else if (w === 'lokkhi') errands.rupees += 10000; else if (w === 'tel') errands.fill(); else if (w === 'phuchka') { errands.energy = 1; errands.tired = false } else if (w === 'chhuti') { patrol.off = 300; if (patrol.state === 'chase') patrol.clear() } else if (w === 'jhor') { gust = 60; bike.boost = 1.7 }
    sound.cash(); box.value = ''; out.textContent = `Done: ${c.does}.`; store('kolkata-purse', errands.save()); slip()
  }
  $('#cheat-go').onclick = cheat; $('#cheat').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') cheat() })
  const pinWay = new Router(city), turnBox = $('#turn'), ARROWS = { left: 'M34 42V20H12M20 11l-9 9 9 9', right: 'M14 42V20h22M28 11l9 9-9 9', back: 'M34 42V20a10 10 0 0 0-20 0v14M6 26l8 9 8-9', on: 'M24 42V8M14 18L24 8l10 10' }; let trip: { pts: number[]; len: number } | null = null, step: Step | null = null
  /** The banner that says where to turn. */
  function directions() {
    const to = gate() ?? pin ?? errands.job?.to ?? null; if (pin && !gate() && Math.hypot(pin.x - bike.x, pin.z - bike.z) < 14) { tell(`You have arrived: ${pin.name}.`); sound.found(); pin = null; trip = null; turnBox.hidden = true; return }
    if (!to || !trip || dead) { trip = to ? trip : null; turnBox.hidden = true; return } step = nextStep(trip.pts, bike.heading); const soon = step && step.far < trip.len - 12 ? step : null, name = soon ? city.nearest(soon.x, soon.z)?.edge.name : ''
    turnBox.hidden = false; $('#turn-arrow').setAttribute('d', ARROWS[soon ? soon.turn : 'on']); $('#turn-far').textContent = soon ? (soon.turn === 'back' ? 'Turn round' : soon.far < 16 ? 'Now' : metres(soon.far)) : metres(trip.len); $('#turn-what').textContent = !soon ? `Straight on to ${to.name}` : soon.turn === 'back' ? 'You are going the wrong way' : `${soon.turn === 'left' ? 'Left' : 'Right'}${name ? ` onto ${name}` : ''}`
    const mins = Math.max(1, Math.round(trip.len / (riding() ? 9 : 5) / 60)); $('#turn-rest').textContent = `${metres(trip.len)} in all, about ${mins} ${mins === 1 ? 'minute' : 'minutes'}`; $('#turn-stop').hidden = !pin || !!gate()
  }
  $('#turn-stop').onclick = () => { pin = null; trip = null; wayT = 0; directions(); canvas.focus() }
  /** No money left and nobody to talk round. */
  let most = errands.rupees; const startKm = { v: 0 }
  function gameOver(why: string) { dead = true; keys.clear(); copBox.hidden = true; $('#over-why').textContent = why; $('#over-km').textContent = ((bike.travelled - startKm.v) / 1000).toFixed(1); $('#over-jobs').textContent = String(errands.done); $('#over-most').textContent = `₹${Math.floor(most)}`; $('#over').hidden = false; sound.lose(); $('#over-again').focus() }
  $('#over-again').onclick = () => { errands.reset(); patrol.clear(); loot.drops = []; pin = null; trip = null; gust = 0; bike.boost = 1; most = errands.rupees; startKm.v = bike.travelled; $('#over').hidden = true; canvas.focus(); void travel(first.x, first.z, origin.name, () => { bike.place(first.x, first.z, first.heading, first.y); look.x = look.y = 0; store('kolkata-purse', errands.save()); dead = false; tell('A new start: ₹200 and two litres of petrol.'); slip() }) }
  const gate = () => (race.state === 'off' ? null : race.course!.points[race.next])
  const marksNow = () => gate() ? { shops: [], to: gate(), way: trip?.pts ?? [], pumps: [], fares: [], pin: null, police: null } : ({ pin, police: patrol.state === 'watch' ? null : patrol.chaser, fares: riding() && !errands.job ? errands.fares : [], shops: errands.job ? [] : [...errands.shops].sort((a, b) => Math.hypot(a.x - bike.x, a.z - bike.z) - Math.hypot(b.x - bike.x, b.z - bike.z)), to: errands.job?.to ?? null, way: trip?.pts ?? [], pumps: PUMPS })
  function slip() {
    most = Math.max(most, errands.rupees); directions(); $('#compass').style.transform = `rotate(${-bike.heading}rad)`; moneyD.textContent = `₹${Math.floor(errands.rupees)}`; const fuel = riding(), plug = bike.kind.power === 'battery'; litresD.textContent = fuel && !plug ? `${errands.litres.toFixed(1)} L` : `${Math.round((fuel ? errands.charge : errands.energy) * 100)}%`; gauge.style.transform = `scaleX(${fuel ? errands.level : errands.energy})`; tank.classList.toggle('low', fuel ? errands.level < 0.12 : errands.energy < 0.15)
    if (race.state !== 'off') { const p = race.course!.points[race.next]; ticket.classList.add('job'); ticket.classList.remove('late'); $('#tk-what').textContent = `Race: ring ${race.next} of ${race.course!.points.length - 1}`; $('#tk-where').textContent = `Ride through ${p.name}`; $('#tk-far').textContent = metres(way.len); $('#tk-late').textContent = 'time'; $('#tk-time').textContent = laps(race.time * 1000); $('#tk-pay').parentElement!.hidden = true; $('#give-up').textContent = 'Give up the race'; return } $('#tk-pay').parentElement!.hidden = false; $('#give-up').textContent = errands.job?.kind === 'ride' ? 'Drop them here, unpaid' : 'Give up this parcel'
    const j = errands.job; ticket.classList.toggle('job', !!j); ticket.classList.toggle('late', !!j && j.left < 0)
    if (j) { const t = Math.abs(Math.ceil(j.left)); $('#tk-what').textContent = j.shop.item; $('#tk-where').textContent = `${j.kind === 'ride' ? 'Going' : 'Take it'} to ${j.to.name}`; $('#tk-far').textContent = metres(way.len); $('#tk-late').textContent = j.left < 0 ? 'late by' : 'time left'; $('#tk-time').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`; $('#tk-pay').textContent = `₹${j.pay}` }
    else if (riding() && errands.level < 0.12) { const p = errands.nearPump(bike.x, bike.z); $('#tk-what').textContent = errands.dry ? (plug ? 'The battery is flat' : 'Out of petrol') : plug ? 'The battery is low' : 'Petrol is low'; $('#tk-where').textContent = `${plug ? 'Charge at' : 'Nearest pump:'} ${p.street}`; $('#tk-far').textContent = metres(Math.hypot(p.x - bike.x, p.z - bike.z)) }
    else { const s = errands.nearShop(bike.x, bike.z); $('#tk-what').textContent = 'Parcel waiting'; $('#tk-where').textContent = `${s.item}, ${s.at}`; $('#tk-far').textContent = metres(Math.hypot(s.x - bike.x, s.z - bike.z)) }
  }
  function heard(n: News) {
    const keep = () => { try { localStorage.setItem('kolkata-purse', errands.save()) } catch { /* private window */ } }
    if (n.k === 'took' && n.ride) { tell(`Taking a passenger to ${errands.job!.to.name}. Ride gently for a good tip.`, 5); wayT = 0; said = null; sound.found() }
    else if (n.k === 'took') { speak('take', shopSeed(n.x), n.x, n.z); tell(`${errands.job!.shop.item} for ${errands.job!.to.name}. Follow the blue line, and don't fall off.`, 5); wayT = 0; sound.found() }
    else if (n.k === 'happy' || n.k === 'late' || n.k === 'spilt') { speak(n.ride && n.k === 'spilt' ? 'scared' : n.k === 'spilt' || n.k === 'late' || !n.ride ? n.k : 'filled', n.ride && n.k === 'happy' ? RIDER_SEED : grown(n.seed), n.x, n.z, 0.25); if (n.k === 'happy') sound.cash(); else sound.lose(); tell(n.k === 'happy' ? `₹${n.pay}, and a ₹${n.tip} tip.${errands.streak > 1 ? ` ${errands.streak} good deliveries in a row.` : ''}` : n.k === 'late' ? `₹${n.pay}. It was late, so they paid less.` : n.ride ? `₹${n.pay}. They did not enjoy the ride.` : `₹${n.pay}. It arrived in a state, so they paid less.`, 5); keep() }
    else if (n.k === 'fill') { speak('pump', ATTENDANT, n.x, n.z); tell(bike.kind.power === 'battery' ? 'Charging. Ride off when you have enough.' : 'Filling up. Ride off when you have enough.') } else if (n.k === 'filled') { speak('filled', ATTENDANT, n.x, n.z); keep() } else if (n.k === 'credit') { speak('credit', ATTENDANT, n.x, n.z, 0.9); tell('You have no money, so the first litre is on him.', 5) }
    else if (n.k === 'scared') speak('scared', grown(errands.job?.seed ?? 0.3), bike.x, bike.z); else if (n.k === 'tired') tell('You are out of breath. Tea or phuchka will fix that.')
    else if (n.k === 'low') tell(bike.kind.power === 'battery' ? 'The battery is low. Charge it at any petrol pump, the blue squares on the map.' : 'Petrol is low. Pumps are the blue squares on the map.', 5); else if (n.k === 'empty') { sound.sputter(); speak('empty', RIDER_SEED, bike.x, bike.z, 0.6); tell(`${bike.kind.power === 'battery' ? 'The battery is flat.' : 'Out of petrol.'} Push it to a pump, or press V and take the cycle.`, 7); keep() }
    else if (n.k === 'spill') tell('The parcel took a knock. They will pay less for it.'); else if (n.k === 'padded') tell('The parcel is safe in the boot. It will not survive another knock.'); else if (n.k === 'fine') { sound.lose(); tell(`You paid ₹${n.pay} for the doctor.`); keep() }
  }
  /** Tea sellers, snack sellers and bus conductors, calling out as you pass. */
  function calls(dt: number) {
    if ((hawk -= dt) > 0) return; hawk = 1.2; const near = (x: number, z: number, r: number) => Math.hypot(x - bike.x, z - bike.z) < r, call = (k: Line, x: number, z: number) => { speak(k, RIDER_SEED, x, z, 0, true); hawk = 6 + Math.random() * 8 }
    const fare = riding() && !errands.job && errands.fares.find((f) => near(f.x, f.z, 26)); if (fare) { speak('hail', grown(fare.seed), fare.x, fare.z); hawk = 7; return }
    const bus = traffic.cars.find((c) => (c.t === 'bus' || c.t === 'bluebus') && near(c.x, c.z, 13)); if (bus && Math.random() < 0.5) return call('bus', bus.x, bus.z)
    const cart = tiles.parked.find((p) => p.t === 'cart' && near(p.x, p.z, 11)); if (cart) return call('snack', cart.x, cart.z); const tea = tiles.fixed.find((p) => p.t === 'tea' && near(p.x, p.z, 11)); if (tea) call('tea', tea.x, tea.z)
  }
  $('#give-up').onclick = () => { if (race.state !== 'off') { race.stop(); $('#count-in').textContent = ''; tell('Race given up. You can start again any time today.'); slip(); return } errands.giveUp(); tell('Given up. There is always another job.'); slip() }
  // ---------- directions, food, police, special days and the race ----------
  let said: Turn | 'here' = null, stall: { what: string; cost: number; gain: number } | null = null, stallT = 0, splashT = 0, drumT = 0, roarT = 3, cheerT = 4; const actB = $('#act'), copBox = $('#cop'), wordB = $('#count-in')
  /** The passenger points the way. */
  function guide() { const j = errands.job; if (j?.kind !== 'ride') return; const t = way.len < 32 ? 'here' : turnAhead(way.pts, bike.heading, 30 + Math.abs(bike.speed) * 1.6); if (t && t !== said) speak(t, grown(j.seed), bike.x, bike.z); said = t }
  function food() {
    stall = null; if (riding() || bike.y > 1.2 || race.state !== 'off' || Math.abs(bike.speed) > 0.8 || bike.down) { actB.hidden = true; return }
    const near = (p: { x: number; z: number }) => Math.hypot(p.x - bike.x, p.z - bike.z) < 4.6, cart = tiles.parked.find((p) => p.t === 'cart' && near(p)), tea = cart ? undefined : tiles.fixed.find((p) => p.t === 'tea' && near(p))
    if (cart) stall = cart.s * 97 % 1 < 0.6 ? { what: 'phuchka', cost: 20, gain: 0.7 } : { what: 'jhalmuri', cost: 15, gain: 0.5 }; else if (tea) stall = { what: 'tea', cost: 10, gain: 0.35 }
    actB.hidden = !stall || errands.energy > 0.97; if (stall) actB.textContent = `${stall.what === 'tea' ? 'Drink' : 'Eat'} ${stall.what}, ₹${stall.cost}${touch ? '' : ' (E)'}`
  }
  function act() { if (!stall || actB.hidden) return; if (!errands.eat(stall)) return tell('You cannot afford that. Deliver a parcel first.'); speak('eat', RIDER_SEED, bike.x, bike.z, 0.3); sound.cash(); tell(`That ${stall.what} was worth it.`); food(); slip() }
  actB.onclick = () => { act(); actB.blur() }
  const broke = () => errands.rupees < patrol.fine, charge = () => { $('#cop-pay').textContent = broke() ? 'I cannot pay' : `Pay ₹${patrol.fine}`; $('#cop-plead').hidden = patrol.pleas >= 3 }, DID = { red: 'You rode through a red light.', wrong: 'You rode the wrong way down a one-way street.', hit: 'You knocked someone down.' }
  function police() {
    for (const w of [...patrol.words]) {
      if (w.k === 'start') continue; if (w.k === 'whistle') { sound.whistle(); tell(patrol.offence === 'red' ? 'You jumped a red light. The police are after you.' : patrol.offence === 'hit' ? 'A constable saw that. The police are after you.' : 'Wrong way! The police are after you.', 5) } else if (w.k === 'halt') { speak('halt', COP_SEED, w.x, w.z); sound.whistle() } else if (w.k === 'lost') { sound.found(); tell('You lost the police.') }
      else if (w.k === 'caught') { speak('papers', COP_SEED, w.x, w.z, 0.5); keys.clear(); $('#cop-line').textContent = `${DID[patrol.offence]} The fine is ₹${patrol.fine}${broke() ? `, and you have ₹${Math.floor(errands.rupees)}. Say sorry, or it is off to the station` : ''}.`; charge(); copBox.hidden = false; $('#cop-pay').focus() }
    }
  }
  const letGo = () => { copBox.hidden = true; patrol.clear(); canvas.focus(); slip() }
  $('#cop-pay').onclick = () => { if (broke()) return gameOver(`The fine was ₹${patrol.fine} and you had ₹${Math.floor(errands.rupees)}, so the police took you to the station.`); const pay = patrol.fine; errands.rupees -= pay; sound.lose(); tell(`You paid ₹${pay}.`); try { localStorage.setItem('kolkata-purse', errands.save()) } catch { /* private window */ } letGo() }
  $('#cop-plead').onclick = () => { speak('plead', RIDER_SEED, bike.x, bike.z); const r = patrol.plead(), at = patrol.chaser; speak(r === 'nomercy' ? 'nomercy' : 'mercy', COP_SEED, at.x, at.z, 1.1); if (r === 'free') { tell('He let you off with a warning.'); return letGo() } $('#cop-line').textContent = r === 'mercy' ? `He softened. The fine is now ₹${patrol.fine}.` : `That annoyed him. The fine is now ₹${patrol.fine}.`; charge(); if (patrol.pleas >= 3) $('#cop-pay').focus() }

  function setDay(id: DayId) {
    day = DAYS.find((d) => d.id === id)!; errands.surge = day.surge; traffic.max = Math.round(busy * day.cars); walkers.max = Math.round(folk * day.folk); pujo.visible = things.puja = id === 'puja'; monsoon.group.visible = id === 'rain'; bike.grip = id === 'rain' ? 0.6 : 1; if (id === 'puja' && HOURS[hour].night < 0.5) hour = 2; setHour()
    for (const b of $('#days').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.id === id))
  }
  for (const d of DAYS) { const b = document.createElement('button'), s = document.createElement('strong'), n = document.createElement('span'), p = document.createElement('span'); b.type = 'button'; b.dataset.id = d.id; s.textContent = d.name; n.textContent = d.bn; n.lang = 'bn'; p.textContent = d.line; s.append(n); b.append(s, p); b.onclick = () => { setDay(d.id); const to = d.id === 'puja' ? { ...PANDALS[0], id: 'pandal', name: 'the pandal', bn: '', line: '', find: 0 } : d.id === 'match' ? eden : null; if (to) void travel(to.x, to.z, to.name, () => go(to)); openToday(false); tell(`${d.name}. ${d.line}`, 6) }; $('#days').append(b) } setDay('plain')
  /** What a special day sounds like, and what the water does. */
  function ambience(dt: number) {
    bike.water = day.id === 'rain' && race.state === 'off' ? floods.depth(bike.x, bike.z) : 0
    if (bike.water > 0.1 && Math.abs(bike.speed) > 1 && (splashT -= dt) < 0) { splashT = 0.16 + Math.random() * 0.12; sound.splash(bike.water * Math.min(1, Math.abs(bike.speed) / 7)) }
    if (day.id === 'puja') { const p = PANDALS.reduce((a, b) => (Math.hypot(a.x - bike.x, a.z - bike.z) < Math.hypot(b.x - bike.x, b.z - bike.z) ? a : b)), d = Math.hypot(p.x - bike.x, p.z - bike.z); if (d < 130 && (drumT -= dt) < 0) { drumT = 16 * 0.158; sound.dhak(Math.min(1, 26 / (d + 14)) * 0.55) } if (d < 38 && (cheerT -= dt) < 0) { cheerT = 11 + Math.random() * 9; speak('puja', Math.random(), p.x, p.z) } }
    if (day.id === 'match') { const d = Math.hypot(eden.x - bike.x, eden.z - bike.z); if (d < 1100 && (roarT -= dt) < 0) { roarT = 7 + Math.random() * 12; sound.roar(Math.min(1, 170 / (d + 60)) * 0.6) } if (d < 190 && (cheerT -= dt) < 0) { cheerT = 8 + Math.random() * 8; const f = fans.find((q) => Math.hypot(q.x - bike.x, q.z - bike.z) < 30); if (f) speak('match', RIDER_SEED, f.x, f.z) } }
  }
  /** Extra people who only turn up on the day. */
  const gather = (n: number, f: (i: number) => { x: number; z: number; at: { x: number; z: number } }) => Array.from({ length: n }, (_, i) => ({ ...f(i), s: grown((i * 0.618) % 1) })).filter((p) => { const h = city.nearest(p.x, p.z); return !city.blocked(p.x, p.z) && !city.isWater(p.x, p.z) && (!h || h.d > h.edge.w / 2 + 0.4) }).map((p) => ({ ...p, h: Math.atan2(p.at.x - p.x, p.at.z - p.z) }))
  const fans = gather(520, (i) => { const a = (i % 9) * 0.698 + (((i * 0.618) % 1) - 0.5) * 0.26, r = 124 + ((i * 7) % 29) * 1.1; return { x: eden.x + Math.cos(a) * r, z: eden.z + Math.sin(a) * r, at: eden } })
  const devotees = PANDALS.flatMap((p) => gather(44, (i) => { const s = Math.sin(p.ry), c = Math.cos(p.ry), x = ((i * 5.7) % 19) - 9.5, z = 4.6 + ((i * 3.1) % 8); return { x: p.x + x * c + z * s, z: p.z - x * s + z * c, at: { x: p.x - s * 3, z: p.z - c * 3 } } }))

  // The race
  const sheet = $<HTMLDialogElement>('#today'), goB = $('#race-go'), result = $('#race-result'), nameI = $<HTMLInputElement>('#race-name'); let run: { day: string; kind: KindId; ms: number } | null = null, plan = course(city, today())
  const boardK = $<HTMLSelectElement>('#board-kind'); let shownFor = ''; for (const id of ORDER) { const o = document.createElement('option'); o.value = id; o.textContent = KINDS[id].name; boardK.append(o) } const list10 = () => { const l = scores.top?.[boardK.value as KindId] ?? []; rows($('#top'), l); $('#board-word').textContent = scores.state === 'none' ? 'The shared scoreboard cannot be reached, so only your own best is kept.' : !scores.top ? 'Fetching the scoreboard.' : l.length ? '' : `Nobody has raced the ${KINDS[boardK.value as KindId].name} yet today.` }; boardK.onchange = list10
  function board() {
    if (plan.day !== today()) plan = course(city, today()); const kind = bike.kind.id, best = scores.best(plan.day, kind)
    $('#race-about').textContent = `${(plan.len / 1000).toFixed(1)} km through five rings, the same for everyone until midnight in Kolkata. No police, no petrol.${best ? ` Your best on the ${bike.kind.name}: ${laps(best)}.` : ''}`; $('#race-stops').replaceChildren(...plan.points.map((p) => { const li = document.createElement('li'); li.textContent = p.name; return li })); goB.textContent = `Race on the ${bike.kind.name}`
    if (kind !== shownFor) boardK.value = shownFor = kind; list10(); $('#race-send').hidden = scores.state === 'none'
  }
  function openToday(v: boolean) { if (mode !== 'ride' || patrol.state === 'caught' || (v && race.state !== 'off')) return; todayOpen = v; keys.clear(); if (v) { board(); sheet.showModal(); void scores.load().then(board) } else { sheet.close(); run = null; result.hidden = true; canvas.focus() } }
  sheet.addEventListener('close', () => { todayOpen = false; run = null; result.hidden = true }); $('#open-today').onclick = () => openToday(true); $('#close-today').onclick = () => openToday(false)
  goB.onclick = () => { openToday(false); if (errands.job) errands.giveUp(); patrol.clear(); errands.energy = 1; errands.tired = false; gust = 0; bike.boost = 1; loot.drops = []; const p = plan.points[0]; void travel(p.x, p.z, p.name, () => { race.begin(plan, bike); look.x = look.y = 0; seek(); wordB.textContent = '3'; sound.beep(false) }) }
  const aimer = new Router(city); function seek() { const p = gate(); if (p) { aimer.aim(p.x, p.z); wayT = 0 } }
  function racing(dt: number) {
    const e = race.step(dt, bike); if (!e) return
    if (e === 'tick') { wordB.textContent = String(Math.floor(race.wait)); sound.beep(false) } else if (e === 'go') { wordB.textContent = 'চলো!'; sound.beep(true); setTimeout(() => { wordB.textContent = '' }, 900) } else if (e === 'gate') { sound.found(); seek() }
    else { const ms = Math.round(race.time * 1000); run = { day: race.course!.day, kind: race.kind, ms }; const first = scores.record(run.day, run.kind, ms); sound.cash(); sound.found(); openToday(true); result.hidden = false; $('#race-time').textContent = `You finished in ${laps(ms)}.${first ? ' That is your best today.' : ''}`; $('#race-word').textContent = ''; nameI.value = scores.name; if (scores.state !== 'none') nameI.focus() }
  }
  const save = async () => { const name = nameI.value.replace(/\s+/g, ' ').trim(), word = $('#race-word'); if (!run) return; if (!name) { word.textContent = 'Type a name first.'; nameI.focus(); return } const b = $<HTMLButtonElement>('#race-save'); b.disabled = true; word.textContent = 'Saving.'; const r = await scores.send(run.day, run.kind, run.ms, name); b.disabled = false; word.textContent = r.error ? `${r.error}.`.replace('..', '.') : `Saved. You are number ${r.rank} today.`; board() }
  $('#race-save').onclick = () => void save(); nameI.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') void save() })
  let picking: Promise<void> | null = null; const statusP = $('#status'), choices = $('#starts')
  /** Chooses where to begin, and looks down on it from the air while it loads. */
  function begins(s: Start) {
    if (mode !== 'intro') return; origin = s; first = spot(s.x, s.z, s.to, s.y); bike.place(first.x, first.z, first.heading, first.y); store('kolkata-start', s.id); traffic.cars = []; carAt.set(1e9, 0); statusP.textContent = `Getting the streets around ${s.name}`; document.body.classList.remove('ready')
    const mine = settle(first.x, first.z, seen * 0.8, say).then(() => { if (picking === mine) { picking = null; say(1); document.body.classList.add('ready') } }); picking = mine
  }
  STARTS.forEach((s) => { const l = document.createElement('label'), i = document.createElement('input'), b = document.createElement('b'), n = document.createElement('span'), t = document.createElement('small'); i.type = 'radio'; i.name = 'start'; i.value = s.id; i.checked = s === origin; b.textContent = s.name; n.textContent = s.bn; n.lang = 'bn'; t.textContent = s.line; l.append(i, n, b, t); i.onchange = () => begins(s); choices.append(l) })
  function begin() { if (mode !== 'intro' || picking) return; sound.start(); mode = 'dive'; dive = calm ? 0.999 : 0; from.copy(cam.position); fromQ.copy(cam.quaternion); document.body.classList.add('riding'); canvas.focus() }
  $('#start').onclick = begin

  // ---------- the loop ----------
  const from = new THREE.Vector3(), fromQ = new THREE.Quaternion(), eye = new THREE.Vector3(), eyeQ = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), tmp = new THREE.Vector3(), M = new THREE.Matrix4(), carAt = new THREE.Vector2(1e9, 0); let clock = 0, acc = 0, last = performance.now(), frames = 0, street = '', hitCool = 0, wasDown = false, version = -1; const camD = { d: 4.4, rush: 0 }, swing = { yaw: bike.heading }; let posed: number[] | null = null
  const rideMoves = new Between<Bike>(['x', 'z', 'y', 'speed', 'steer', 'lean', 'pitch', 'tumble', 'wobble', 'bump', 'crank', 'wheel'], ['heading']), camMoves = new Between<typeof swing>([], ['yaw']), carMoves = new Between<Traffic['cars'][number]>(['x', 'z', 'y', 'ox', 'oz', 'tilt', 'rise'], ['h', 'oh']), tramMoves = new Between<Traffic['trams'][number]>(['x', 'z'], ['h']), folkMoves = new Between<Walkers['list'][number]>(['x', 'z', 'y', 'hop', 'tilt'], ['h', 'ph']), copMoves = new Between<Patrol['chaser']>(['x', 'z', 'y', 'lean'], ['h'])
  const mark = () => { rideMoves.mark([bike]); camMoves.mark([swing]); carMoves.mark(traffic.cars); tramMoves.mark(traffic.trams); folkMoves.mark(walkers.list); copMoves.mark([patrol.chaser]) }
  const resize = () => { gl.setSize(innerWidth, innerHeight, false); film.setSize(innerWidth * ratio, innerHeight * ratio); cam.aspect = innerWidth / innerHeight; cam.fov = cam.aspect < 0.8 ? 82 : 68; cam.updateProjectionMatrix(); if (mapOpen) drawBig() }; addEventListener('resize', resize); resize()
  const riding = () => bike.kind.power !== 'legs'
  /** Behind and above the scooter, pulled in when a wall is in the way. */
  function chase(dt: number) {
    const a = swing.yaw - look.x, s = Math.sin(a), c = Math.cos(a), shake = calm ? 0 : bike.bump * 0.12 * Math.sin(clock * 60); let far = 4.6 + Math.min(1.6, Math.abs(bike.speed) * 0.08); for (let d = 0.8; d < far; d += 0.4) if (city.blocked(bike.x - s * d, bike.z + c * d, bike.y + 1)) { far = Math.max(1.6, d - 0.5); break }
    camD.d += (far - camD.d) * ease(far < camD.d ? 24 : 2.4, dt); eye.set(bike.x - s * camD.d, bike.y + 1.95 - look.y * 1.6 + shake, bike.z + c * camD.d); eye.y = Math.max(bike.y + 0.5, eye.y); M.lookAt(eye, tmp.set(bike.x + s * 1.6, bike.y + 1.05 - bike.tumble * 0.4, bike.z - c * 1.6), cam.up); eyeQ.setFromRotationMatrix(M)
  }
  function eyes(dt: number) { if (follow[bike.kind.id]) return chase(dt); const T = bike.tumble, roll = bike.side * T * (calm ? 0.2 : 1.05); tmp.set(0, (bike.kind.id === 'cycle' ? 1.62 : PERCH[bike.kind.id] + 0.695) * (1 - T * 0.72), riding() ? 0.34 : 0.12).applyAxisAngle(new THREE.Vector3(0, 0, 1), -bike.lean * 0.8 - bike.side * T * 0.5).applyAxisAngle(new THREE.Vector3(0, 1, 0), -bike.heading); const v = Math.abs(bike.speed); eye.set(bike.x + tmp.x, bike.y + tmp.y + (calm ? 0 : Math.sin(bike.crank * 2) * 0.008 * Math.min(1, v / 3)), bike.z + tmp.z); E.set(-0.13 + look.y + bike.pitch * 0.6 - bike.bump * 0.09, -bike.heading + look.x - bike.steer * 0.12, (calm ? 0 : -bike.lean * 0.5 + Math.sin(clock * 17) * bike.wobble * 0.03) - roll); eyeQ.setFromEuler(E) }
  /** Everything the bike touched in this step: walls, street furniture, then traffic. */
  function impacts() {
    let hard = bike.wall, what: Parameters<Sound['smash']>[1] = 'wall'; const t = things.hit(bike); if (t && t.dv > hard) { hard = t.dv; what = t.s }
    const c = traffic.hit(bike); if (c && c.dv > hard) { hard = c.dv; what = 'car' } if (hard > 0.7 && hitCool < 0) { sound.smash(Math.min(1, hard / 7), what); hitCool = 0.3; if (c && what === 'car' && c.t !== 'tram') speak('angry', RIDER_SEED, c.x, c.z, 0.7); if (what === 'stall') speak('angry', RIDER_SEED, t!.x, t!.z, 0.6) }
    if (bike.down && !wasDown) { sound.scrape(Math.min(1, Math.hypot(bike.kx, bike.kz) / 7), bike.surface !== 'grass'); keys.clear() } wasDown = bike.down > 0
  }
  function sim(dt: number) {
    clock += dt; U.time.value = clock; if (leaning) belled = 0.3; belled = Math.max(0, belled - dt); hitCool -= dt; const horn = belled > 0 ? (riding() ? 24 : 12) : 0
    const k = (...a: string[]) => a.some((q) => keys.has(q)) ? 1 : 0, riding2 = mode === 'ride' && !mapOpen && !todayOpen && !optionsOpen && !garageOpen && !dead, pedal = riding2 ? Math.max(k('w', 'arrowup'), pad.y > 0.12 ? pad.y : 0) : 0, brake = riding2 ? Math.max(k('s', 'arrowdown'), pad.y < -0.25 ? 1 : 0) : mapOpen || garageOpen ? 1 : 0, steer = riding2 ? Math.max(-1, Math.min(1, k('d', 'arrowright') - k('a', 'arrowleft') + pad.x * Math.abs(pad.x))) : 0
    if (pedal) hint('pedal'); if (steer) hint('steer')
    const racer = race.state !== 'off', held = dead || patrol.state === 'caught' || race.state === 'ready' || todayOpen, sprint = (!!k('shift') || pad.y > 0.92) && !(bike.kind === KINDS.cycle && errands.tired), dry = riding() && errands.dry && !racer
    if (gust > 0 && (gust -= dt) <= 0) { bike.boost = 1; tell('The storm has passed. Back to normal speed.') }
    if (!mapOpen && !todayOpen && !optionsOpen && !garageOpen) { if (mode === 'ride') ambience(dt); bike.step(dt, held ? { pedal: 0, brake: bike.speed > 0.1 ? 1 : 0, steer: 0, sprint: false } : { pedal: dry ? (bike.speed < 1.5 ? pedal * 0.6 : 0) : pedal, brake, steer, sprint: sprint && !dry }); impacts(); if (mode === 'ride') { const fuel = errands.litres; if (racer) { racing(dt); if (!riding()) errands.step(dt, bike, pedal, sprint, true) } else { patrol.step(dt, clock, bike); police(); if (!held) errands.step(dt, bike, pedal, sprint) } if (racer) errands.litres = fuel; if ((stallT -= dt) < 0) { stallT = 0.25; food() } for (const n of [...errands.news]) heard(n); if (errands.filling && (ticks += dt * 9) > 1) { ticks = 0; sound.tick() } calls(dt); { const got = loot.step(dt, bike); if (got) { errands.rupees += got; sound.cash(); tell(`You picked up ₹${got}.`, 2.5) } } if ((errands.job || gate() || pin) && (wayT -= dt) < 0) { wayT = 0.5; if (errands.job || gate()) { way = gate() ? aimer.route(bike.x, bike.z, bike.y) : errands.route(bike.x, bike.z, bike.y); guide() } trip = pin && !gate() ? pinWay.route(bike.x, bike.z, bike.y) : way } else if (!errands.job && !gate() && !pin) trip = null } if (noteT > 0 && (noteT -= dt) <= 0) note.classList.remove('up') }
    const f = mode === 'intro' ? { x: first.x, y: first.y, z: first.z } : bike; traffic.step(dt, clock, { x: f.x, y: f.y, z: f.z, vx: Math.sin(bike.heading) * bike.speed, vz: -Math.cos(bike.heading) * bike.speed }, horn, bike.heading); walkers.step(dt, clock, f, horn, riding2 && bike.y < 1.5 ? bike : undefined); for (const o of walkers.cries) { if (o.kind === 'hit') { sound.smash(Math.min(1, o.dv / 5), 'body'); speak('scream', o.seed, o.x, o.z); if (!racer) { if (Math.random() < 0.5) { const drop = 30 + Math.floor(Math.random() * 13) * 10; loot.spill(o.x, o.z, drop); tell('They dropped some money. Ride over it.') } else { const pay = errands.fine(); if (pay) heard({ k: 'fine', pay }) } patrol.report() } } else speak(o.kind, o.seed, o.x, o.z) } { const g = riding2 && bike.y < 1.5 ? goats.meet(bike, dt, horn) : 0; if (g === 1) sound.bleat(); if (g === 2) sound.yelp() } if (shoutT > 0 && (shoutT -= dt) <= 0) shout.classList.remove('up'); swing.yaw += Math.atan2(Math.sin(bike.heading - swing.yaw), Math.cos(bike.heading - swing.yaw)) * Math.min(1, dt * 3.6); for (const h of traffic.honks) sound.horn(Math.hypot(h.x - bike.x, h.z - bike.z), h.big)
    if (!drag && Math.abs(bike.speed) > 1.5) { look.x *= 1 - Math.min(1, dt * 1.1); look.y *= 1 - Math.min(1, dt * 1.1) }
    sound.update(dt, Math.abs(bike.speed), !pedal, bike.surface !== 'road', Math.min(1, traffic.cars.filter((c) => Math.hypot(c.x - bike.x, c.z - bike.z) < 60).length / 14), riding() && riding2 && !bike.down && !dry ? pedal : -1)
    { const o = patrol.chaser, dx = o.x - bike.x, dz = o.z - bike.z, d = Math.hypot(dx, dz); sound.siren(patrol.state === 'chase' && patrol.riding && !dead ? d : null, -patrol.rate, d < 2 ? 0 : ((dx * Math.cos(bike.heading) + dz * Math.sin(bike.heading)) / d) * 0.7) }
  }
  /** Someone sitting astride, tipping over with their machine. */
  const seat = (seed: number, x: number, y: number, z: number, ry: number, back: number, up: number, roll: number, who: number) => { const s = Math.sin(ry), c = Math.cos(ry); crowd.add(seed, x - s * back - c * up * Math.sin(roll), y + up * Math.cos(roll) + Math.abs(Math.sin(roll)) * 0.1, z - c * back + s * up * Math.sin(roll), ry, 0, 'sit', who, roll ? { x: s, z: c, a: roll } : undefined) }
  /** k is how far this picture lies between the last step of the ride and the next, dt how long since the last picture. */
  function draw(k = 1, dt = 1 / 60) {
    gl.info.reset(); const lists = [bike], sw = [swing], cop = [patrol.chaser], now = clock, between = k < 1; if (between) { rideMoves.blend(lists, k); camMoves.blend(sw, k); carMoves.blend(traffic.cars, k); tramMoves.blend(traffic.trams, k); folkMoves.blend(walkers.list, k); copMoves.blend(cop, k); clock -= (1 - k) / 60 } U.time.value = clock
    try { compose(dt) } finally { if (between) { rideMoves.restore(); camMoves.restore(); carMoves.restore(); tramMoves.restore(); folkMoves.restore(); copMoves.restore(); clock = now } }
  }
  /** Puts the camera where it belongs. */
  function place(dt: number) {
    if (posed) { cam.position.set(posed[0], posed[1], posed[2]); cam.lookAt(posed[3], posed[4], posed[5]) }
    else if (mode === 'intro') { const a = calm ? 0.4 : clock * 0.014 + 0.1; if (origin.id === 'park') { cam.position.set(-760 + Math.cos(a) * 480, 235, 560 - a * 330); cam.lookAt(290, 10, -90 - a * 120) } else { const q = Math.atan2(origin.x - origin.to.x, origin.z - origin.to.z) + 0.5 + a; cam.position.set(first.x + Math.sin(q) * 250, 105, first.z + Math.cos(q) * 250); cam.lookAt(first.x + (origin.to.x - origin.x) * 0.25, 12, first.z + (origin.to.z - origin.z) * 0.25) } }
    else { eyes(dt); if (mode === 'dive') { const u = dive * dive * (3 - 2 * dive); cam.position.lerpVectors(from, eye, u); cam.position.y = from.y + (eye.y - from.y) * u + Math.sin(u * Math.PI) * 26; M.lookAt(cam.position, tmp.set(eye.x + Math.sin(bike.heading) * 18, eye.y, eye.z - Math.cos(bike.heading) * 18), cam.up); const q = new THREE.Quaternion().setFromRotationMatrix(M); cam.quaternion.slerpQuaternions(fromQ, q, Math.min(1, u * 2.2)); if (u > 0.82) cam.quaternion.slerp(eyeQ, (u - 0.82) / 0.18) } else { cam.position.copy(eye); cam.quaternion.copy(eyeQ) } }
    // The view widens a little with speed.
    camD.rush += ((calm || mode !== 'ride' ? 0 : Math.min(7, Math.max(0, Math.abs(bike.speed) - 5) * 0.55)) - camD.rush) * ease(2.2, dt); cam.fov = (cam.aspect < 0.8 ? 82 : 68) + camD.rush; if (monsoon.group.visible) monsoon.follow(cam.position); cam.near = cam.position.y - (mode === 'ride' && !posed ? bike.y : 0) > 12 ? 2 : 0.08; cam.updateProjectionMatrix()
  }
  function compose(dt: number) {
    place(dt); const free = mode === 'intro' || !!posed, x = free ? cam.position.x : bike.x, z = free ? cam.position.z : bike.z, watched = mode === 'ride' && !!mirror && patrol.state === 'chase' && !!pane && governor.thrift < 2
    { if (watched) mirror.aim(bike.x, bike.y, bike.z, bike.heading); view.set(cam, watched ? mirror.cam : null); const s = Math.sin(view.yaw), c = Math.cos(view.yaw); if (mode === 'intro') sky.follow(first.x, first.y, first.z); else sky.follow((posed ? x : bike.x) + s * 17, posed ? Math.max(0, cam.position.y - 1.6) : bike.y, (posed ? z : bike.z) - c * 17) }
    (scene.fog as THREE.FogExp2).density = sky.hour.dense * (mode === 'intro' || (posed && posed[1] > 60) ? 0.55 : mode === 'dive' ? 0.55 + dive * 0.45 : 1); AIR.uHaze.value.x = sky.hour.haze * (mode === 'intro' ? 0.2 : mode === 'dive' ? 0.2 + dive * 0.8 : 1); blocks.update(bike.x, bike.z); if (mode !== 'intro' || !waiting) blocks.work(slice); tiles.update(bike.x, bike.z, seen, slice); if (tiles.news) { tiles.news = false; sky.stale() } lampField.update(bike.x, bike.z, () => tiles.lit(bike.x, bike.z), tiles.lampVersion); if (tiles.version !== version) { version = tiles.version; patrol.station(tiles.signals); carAt.set(1e9, 0) } skyline.update(bike.x, bike.z, tiles.shown); trees.update(x, z); if (mode !== 'intro') grass.update(cam.position.x, posed ? cam.position.y - 1.6 : bike.y, cam.position.z); AIR.uHaze.value.z = U.night.value > 0.05 || siren.intensity ? 1 : 0
    const dark = U.night.value; beams.begin(); if (dark > 0.05) for (const c of traffic.cars) if (!c.fall && Math.hypot(c.x - bike.x, c.z - bike.z) < 150) beams.add(c.t, c.x + c.ox, c.y, c.z + c.oz, c.h + c.oh); { const on = headlight && mode !== 'intro' && !bike.down, s = Math.sin(bike.heading), c = Math.cos(bike.heading); head.intensity = on ? dark * (riding() ? 95 : 40) : 0; head.position.set(bike.x + s * 0.85, bike.y + 1.0, bike.z - c * 0.85); head.target.position.set(bike.x + s * 14, bike.y - 0.6, bike.z - c * 14); if (on && dark > 0.05) beams.add(bike.kind.id, bike.x, bike.y, bike.z, Math.PI - bike.heading) } beams.end()
    { let y = bike.y; trail.lay(mode === 'ride' && trip ? trip.pts : null, (x, z) => (y = city.height(x, z, y))) } notes.draw(loot.drops, clock)
    for (const t in moving) moving[t as VType].begin(bike.x, bike.z); for (const c of traffic.cars) moving[c.t].add(c.x + c.ox, c.y, c.z + c.oz, c.h + c.oh, paintOf(c.t, c.seed), c.tilt, -Math.atan(c.rise)); kit.begin(bike.x, bike.z); white.begin(bike.x, bike.z); { const o = patrol.chaser, bikeAt = (x: number, y: number, z: number, h: number, roll = 0) => { white.add(x, y, z, h, '#ffffff', roll); kit.add(x, y, z, h, '#ffffff', roll) }; if (patrol.riding || patrol.stays) bikeAt(o.x, o.y, o.z, o.h, o.lean); for (const p of patrol.posts) if (p.bike && (p !== patrol.from || !patrol.riding) && Math.hypot(p.bx - bike.x, p.bz - bike.z) < 150) bikeAt(p.bx, 0.14, p.bz, p.bh, -0.07) } kit.end(); white.end(); for (const t of traffic.trams) moving.tram.add(t.x, 0.15, t.z, t.h); for (const t in moving) moving[t as VType].end()
    if (Math.hypot(carAt.x - bike.x, carAt.y - bike.z) > 20) { carAt.set(bike.x, bike.z); beside = tiles.parked.map((p) => ({ p, d: Math.hypot(p.x - bike.x, p.z - bike.z) })).filter((o) => o.d < 240).sort((a, b) => a.d - b.d).map((o) => o.p) }
    for (const t in parked) parked[t as VType].begin(bike.x, bike.z); for (const p of beside) parked[p.t].add(p.x, 0, p.z, p.ry, paintOf(p.t, p.s)); for (const t in parked) parked[t as VType].end()
    crowd.begin(cam.position.x, cam.position.z); for (const p of walkers.list) crowd.add(p.seed, p.x, city.height(p.x, p.z) + p.y + Math.sin(p.tilt) * 0.13 + Math.sin((p.hop / 0.26) * Math.PI) * 0.16, p.z, p.h, !p.flee && ((p.idle && !p.to) || p.cross || p.fell || p.stare) ? clock + p.ph * 3 : p.ph, p.flee ? 'run' : (p.idle && !p.to) || p.cross || p.fell || p.stare ? (p.seed < 0.5 ? 'stand' : 'wait') : 'walk', -1, p.fell ? { x: p.tx, z: p.tz, a: p.tilt } : undefined); for (const c of traffic.cars) if (c.t === 'rickshaw') crowd.add(c.seed, c.x + c.ox + Math.sin(c.h) * 1.75, c.y, c.z + c.oz + Math.cos(c.h) * 1.75, c.h, clock * 6.6, c.v > 0.2 ? 'walk' : 'stand', 3); else if (c.t === 'cyclerick') crowd.add(c.seed, c.x + c.ox + Math.sin(c.h) * RICK[0], c.y + RICK[1], c.z + c.oz + Math.cos(c.h) * RICK[0], c.h + c.oh, -clock * c.v * 1.5 - c.seed * 6, 'pedal', DHOTI_MAN); else if (c.t === 'scooter' || c.t === 'motorbike') { const h = c.h + c.oh; crowd.add(c.seed, c.x + c.ox, c.y, c.z + c.oz, h, SADDLE[c.t], 'ride', RIDERS[Math.floor(c.seed * RIDERS.length)], c.tilt ? { x: Math.sin(h), z: Math.cos(h), a: c.tilt } : undefined) } else if (c.t === 'auto' && Math.hypot(c.x - bike.x, c.z - bike.z) < 60) crowd.add(c.seed, c.x + c.ox + Math.sin(c.h) * 0.25, c.y + 0.12, c.z + c.oz + Math.cos(c.h) * 0.25, c.h, 0, 'sit', 1); { const id = bike.kind.id, out = follow[id], on = mode !== 'intro' && (out || riding()), mount = mounts[id]; for (const k in mounts) mounts[k as KindId]!.group.visible = on && k === id
      if (on && mount) { const roll = bike.lean + bike.side * bike.tumble * 1.36, ry = Math.PI - bike.heading, lift = Math.sin(Math.abs(bike.tumble) * 1.36) * (riding() ? 0.2 : 0.1), sway = Math.sin(clock * 17) * bike.wobble * 0.05; mount.begin(bike.x, bike.z); mount.add(bike.x, bike.y + lift, bike.z, ry, '#ffffff', roll + sway, -bike.pitch); mount.end()
        const tip = { x: Math.sin(ry), z: Math.cos(ry), a: roll + sway }; if (errands.job?.kind === 'ride' && id !== 'cycle') seat(grown(errands.job.seed), bike.x, bike.y, bike.z, ry, 0.6, 0.42 + PERCH[id] - 0.775, roll, -1); if (out && id !== 'cycle') crowd.add(0.31, bike.x, bike.y + lift, bike.z, ry, SADDLE[id], 'ride', CYCLIST, tip); else if (out) crowd.add(0.31, bike.x, bike.y + lift, bike.z, ry, -bike.crank, 'pedal', CYCLIST, tip) } } games.draw(crowd, bike.x, bike.z, clock); people(); crowd.end(); lamps.draw(city, tiles, bike.x, bike.z, clock); birds.draw(bike.x, bike.z, clock); goats.draw(bike.x, bike.z, clock)
    rider.update(bike, dt, clock, look.x); rider.group.visible = mode !== 'intro' && !posed && !riding() && !follow.cycle
    film.scale = governor.scale; film.shading = governor.thrift < 3; film.rays = governor.thrift < 1
    if (watched) mirror.look(gl, scene); film.render(scene, cam, sky.hour.night < 0.9 ? sky.dir : null, dt); if (watched) mirror.show(gl, film, pane!)
  }
  const M2 = new THREE.Matrix4(); let flashed = false, pane: DOMRect | null = null, beside: Tiles['parked'] = []
  /** Milliseconds each frame may spend on building the city ahead. */
  let slice = 2.5
  /** The police, the pump attendants, and whoever is waiting for you at the ring. */
  function people() {
    const live = mode === 'ride', by = (x: number, z: number, face: number, seed: number) => { const X = x - Math.sin(face) * 2.6, Z = z - Math.cos(face) * 2.6; crowd.add(seed, X, city.height(X, Z), Z, Math.atan2(bike.x - X, bike.z - Z), clock, 'wait') }; rings.begin(); caps.begin()
    const cop = (x: number, y: number, z: number, h: number, phase: number, act: Act, tip?: { x: number; z: number; a: number }) => { crowd.add(COP_SEED, x, y, z, h, phase, act, CONSTABLE, tip); caps.add(crowd.head(M2, COP_SEED, x, y, z, h, phase, act, CONSTABLE, tip)) }, o = patrol.chaser
    for (const p of patrol.posts) { const d = Math.hypot(p.x - bike.x, p.z - bike.z), mine = p === patrol.from; if (d > 130 || (mine && (patrol.riding || patrol.state === 'caught'))) continue; if (mine && patrol.state === 'chase') cop(p.x, 0.14, p.z, Math.atan2(bike.x - p.x, bike.z - p.z), clock, 'halt'); else cop(p.x, 0.14, p.z, p.ry, clock + (p.x % 9), 'direct') }
    if (patrol.talking) { const s = Math.sin(bike.heading), c = Math.cos(bike.heading), side = [-1, 1].find((k) => !city.blocked(bike.x + s * 1.5 + c * k, bike.z - c * 1.5 + s * k)) ?? -1, x = bike.x + s * 1.5 + c * side * 0.95, z = bike.z - c * 1.5 + s * side * 0.95; cop(x, city.height(x, z, bike.y), z, Math.atan2(bike.x - x, bike.z - z), clock, 'scold') }
    else if (patrol.riding || patrol.stays) cop(o.x, o.y, o.z, o.h, SADDLE.motorbike, 'ride', o.lean ? { x: Math.sin(o.h), z: Math.cos(o.h), a: o.lean } : undefined)
    { const on = patrol.state === 'chase' && patrol.riding, far = Math.hypot(o.x - cam.position.x, o.z - cam.position.z), lit = beacon.draw(on, o.x, o.y, o.z, o.h, clock, far, calm), l = siren; if (on) { l.color.set(lit ? '#2a6bff' : '#ff2418'); l.position.set(o.x, o.y + 1.9, o.z); l.intensity = calm ? 6 : 7 + U.night.value * 55; flashed = true } else if (flashed) { flashed = false; l.intensity = 0 } }
    const extra = day.id === 'puja' ? devotees : day.id === 'match' ? fans : []; for (const p of extra) if (Math.hypot(p.x - bike.x, p.z - bike.z) < 110) crowd.add(p.s, p.x, city.height(p.x, p.z), p.z, p.h, clock + p.s * 20, p.s < 0.5 ? 'stand' : 'wait')
    for (const p of PUMPS) if (Math.hypot(p.x - bike.x, p.z - bike.z) < 160) { const s = Math.sin(p.ry), c = Math.cos(p.ry), X = p.x - 1.1 * s + 0.6 * c, Z = p.z - 1.1 * c - 0.6 * s; crowd.add(ATTENDANT, X, 0.13, Z, errands.filling ? Math.atan2(bike.x - X, bike.z - Z) : p.ry, clock, 'stand', 1) }
    if (live) { const j = errands.job, r = gate(), tall = (x: number, z: number) => 6 + Math.min(40, Math.hypot(x - bike.x, z - bike.z) * 0.07); if (r) rings.add(r.x, r.z, '#3df08a', 60, 6.5 / RING); else if (j) { rings.add(j.to.x, j.to.z, '#ffc21a', tall(j.to.x, j.to.z)); by(j.to.x, j.to.z, j.to.face, grown(j.seed)) } else for (const s of errands.shops) if (Math.hypot(s.x - bike.x, s.z - bike.z) < 900) { rings.add(s.x, s.z, '#ff3b26', tall(s.x, s.z)); by(s.x, s.z, s.face, shopSeed(s.x)) } if (!r && !j && riding()) for (const f of errands.fares) { rings.add(f.x, f.z, '#4aa3ff', tall(f.x, f.z)); by(f.x, f.z, f.face, grown(f.seed)) } } rings.end(); caps.end();
  }
  const chaseD = $('#chase'), chaseR = $('#chase-road'), howD = $('#chase-how'); let trend = ''
  /** How far back the police are, whether they are gaining, and what would shake them off. */
  function pursuit() {
    const on = patrol.state !== 'watch' && !dead && !patrol.talking; if (chaseD.hidden === on) { chaseD.hidden = !on; document.body.classList.toggle('chased', on); trend = '' } if (!on) { pane = null; return }
    const reach = AWAY * bike.kind.trail, g = Math.max(0, patrol.gap - 2), held = patrol.state === 'caught', waits = !patrol.riding, near = Math.max(0, Math.min(1, 1 - g / reach)); pane = touch ? null : $('#mirror').getBoundingClientRect()
    const now = held ? 'caught' : waits ? 'waits' : patrol.grab > 0 ? 'on' : patrol.rate < -0.8 ? 'gains' : patrol.rate > 0.8 ? 'falls' : 'level'; $('#chase-far').textContent = held ? 'Pull over' : waits ? 'Police whistle' : `Police ${Math.round(g)} m behind`
    if (now !== trend) { trend = now; howD.textContent = { caught: 'He has you', waits: 'He is getting on his motorbike', on: 'Right on you', gains: 'Catching up', falls: 'Falling back', level: 'Keeping pace' }[now]; chaseD.dataset.how = now }
    chaseR.style.setProperty('--near', near.toFixed(3)); chaseR.style.setProperty('--grab', patrol.grab.toFixed(2)); chaseR.style.setProperty('--zone', `${Math.round((5 / reach) * 100)}%`); document.body.style.setProperty('--siren', calm ? '0' : (held || waits ? 0 : Math.max(0, Math.min(1, (26 - g) / 20))).toFixed(2))
    $('#chase-tip').textContent = held ? 'Brake and stop at the side.' : patrol.grab > 0 ? 'Speed up or swerve, or he will stop you.' : `Get ${Math.round(reach)} m ahead, or keep going for ${Math.ceil(patrol.left)} seconds, and he gives up.`
  }
  function interfaceTick(dt: number) {
    if (mode === 'intro') return; pursuit(); speed.textContent = String(Math.round(Math.abs(bike.speed) * 3.6)).padStart(2, '0'); km.textContent = (bike.travelled / 1000).toFixed(2); const h = city.nearest(bike.x, bike.z, bike.y), away = !h || h.d > h.edge.w / 2 + h.edge.walk + 6, [name, bn] = away ? (!city.isGreen(bike.x, bike.z) ? ['Back lanes', 'গলি'] : bike.x < 800 ? ['The Maidan', 'ময়দান'] : ['Parkland', 'পার্ক']) : h.edge.name ? [h.edge.name, h.edge.bn] : h.edge.y && bike.y > 1 ? ['Flyover', 'উড়ালপুল'] : ['Unnamed lane', '']
    if (name !== street) { street = name; plateE.textContent = name; plateB.textContent = bn } map.mini(mg, bike.x, bike.z, bike.heading, saved, marksNow()); slip()
    if (mode === 'ride') for (const p of city.places) if (!saved.has(p.id) && Math.hypot(p.x - bike.x, p.z - bike.z) < p.find + 22) { saved.add(p.id); try { localStorage.setItem('kolkata-found', JSON.stringify([...saved])) } catch { /* private window */ } tally(); show(p); sound.found(); break } if (cardT > 0 && (cardT -= dt) <= 0) card.classList.remove('up')
  }
  function frame(now: number) {
    if (waiting && mode !== 'intro') { if (wait.hidden) draw(); last = now; return } // nothing to see behind the loader, so let it load
    const dt = Math.min(0.1, (now - last) / 1000); last = now; acc += dt; let k = 0; while (acc >= 1 / 60 && k++ < 6) { mark(); sim(1 / 60); acc -= 1 / 60 } if (k > 5) acc = 0
    if (mode === 'dive') { dive = Math.min(1, dive + dt / 4.2); if (dive >= 1) { mode = 'ride'; hud.classList.add('live') } } draw(acc * 60, dt); if (++frames % 6 === 0) interfaceTick(dt * 6)
    if (mode === 'ride' && document.visibilityState === 'visible') governor.frame(dt)
  }
  /** Draws one of everything once, too small to see, so that nothing is prepared for the first time in the middle of a ride. */
  async function rehearse() {
    for (const t of Object.values(assets.tex)) { gl.initTexture(t); await breathe() }
    const all: { o: THREE.InstancedMesh; n: number; v: boolean; m: number[] }[] = [], groups = [crowd.group, trees.group, beams.mesh, notes.mesh, caps.mesh, goats.group, lamps.mesh, grass.mesh, kit.group, white.group, ...Object.values(moving).map((f) => f.group), ...Object.values(parked).map((f) => f.group)]; for (const g of groups) g.traverse((o) => { if (o instanceof THREE.InstancedMesh && (!o.count || !o.visible)) all.push({ o, n: o.count, v: o.visible, m: [...o.instanceMatrix.array.slice(0, 16)] }) })
    const none = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < all.length; i += 6) { const now = all.slice(i, i + 6); for (const q of now) { q.o.count = Math.max(1, q.n); q.o.visible = true; q.o.setMatrixAt(0, none); q.o.instanceMatrix.needsUpdate = true } film.render(scene, cam, sky.dir, 0); for (const q of now) { q.o.count = q.n; q.o.visible = q.v; q.o.instanceMatrix.array.set(q.m); q.o.instanceMatrix.needsUpdate = true } await breathe() }
  }
  { const id = stored('kolkata-ride') as KindId, k = id && Object.hasOwn(KINDS, id) ? id : 'cycle'; await bring(k).catch(() => {}); mountUp(k) }
  await settle(first.x, first.z, seen * 0.8, (p) => say(0.62 + p * 0.36)); for (let i = 0; i < 30; i++) sim(1 / 30); draw(); { /* so that nothing has to be prepared when the first chase starts */ beacon.draw(true, first.x, first.y, first.z, 0, 0, 10, true); if (mirror) { mirror.aim(first.x, first.y, first.z, first.heading); mirror.look(gl, scene); mirror.show(gl, film, new DOMRect(0, 0, 8, 8)) } beacon.draw(false, 0, 0, 0, 0, 0, 0, true); draw() } await rehearse(); say(1); document.body.classList.add('ready')
  if (!query.has('still')) gl.setAnimationLoop(frame)
  if (debug) Object.assign(window, { kolkata: { bike, city, cam, gl, scene, traffic, walkers, things, dressed, patrol, race, loot, openOptions, openGarage, bring, ring, unring, travel, gameOver, choose, map, setDay, tiles, blocks, trees, STARTS, film, governor, sky, AIR, view, way: () => trip?.pts, drive(x: number | null, y = 0) { pad.x = x === null ? 0 : Math.sign(x) * Math.sqrt(Math.abs(x)); pad.y = x === null ? 0 : y }, begins, get carts() { return tiles.parked.filter((p) => p.t === 'cart') }, get waiting() { return waiting }, floods, fans, errands, slip: () => interfaceTick(0.1), mountUp, swapView, sim, draw, sound, programs: () => gl.info.programs!.length, hours: HOURS, info: gl.info, async shot(o: { y?: number; x?: number; z?: number; h?: number; hour?: number; place?: string; look?: [number, number]; cam?: number[]; steps?: number; see?: VType | 'person'; side?: number; hud?: boolean; keys?: string[] }) {
    if (o.hour !== undefined) { hour = o.hour; setHour() } mode = o.cam ? 'intro' : 'ride'; document.body.classList.add('riding'); hud.classList.add('live'); if (o.place) { const p = city.places.find((q) => q.id === o.place)!; await travel(p.x, p.z, p.name, () => go(p)) } if (o.x !== undefined) await travel(o.x, o.z!, 'the spot', () => { const s = spot(o.x!, o.z!, undefined, o.y); bike.place(s.x, s.z, o.h ?? s.heading, o.y) }); tiles.update(bike.x, bike.z, seen); for (const q of o.keys ?? []) keys.add(q); for (let i = 0; i < (o.steps ?? 20); i++) sim(1 / 30); keys.clear(); if (o.look) { look.x = o.look[0]; look.y = o.look[1] } for (let i = 0; i < 90; i++) tiles.update(bike.x, bike.z, seen); film.settle(); if (o.see) { const all = o.see === 'person' ? walkers.list : o.see === 'tram' ? traffic.trams : [...tiles.parked.filter((q) => q.t === o.see).map((q) => ({ x: q.x, z: q.z, h: q.ry })), ...traffic.cars.filter((q) => q.t === o.see)], c = all.map((q) => ({ q, d: Math.hypot(q.x - bike.x, q.z - bike.z) })).sort((a, b) => a.d - b.d)[0].q, r = o.see === 'tram' ? 15 : o.see === 'bus' || o.see === 'bluebus' ? 10 : o.see === 'person' ? 2.6 : 5.2, a = c.h + (o.side ?? 0.7); o.cam = [c.x + Math.sin(a) * r, o.see === 'person' ? 1.5 : 1.9, c.z + Math.cos(a) * r, c.x, o.see === 'bus' || o.see === 'bluebus' || o.see === 'tram' ? 1.6 : 0.95, c.z] } if (o.cam) { mode = 'ride'; posed = o.cam; draw(); posed = null } else draw(); interfaceTick(0.1); return { calls: gl.info.render.calls, tris: gl.info.render.triangles } } } })
}
const shopSeed = (x: number) => grown(((x * 0.0137) % 1 + 1) % 1)
const grown = (s: number) => { while (dressed(s) === 'kid') s = (s + 0.137) % 1; return s }
function fail(text: string) { document.body.classList.add('failed'); $('#status').textContent = text }
const breathe = () => new Promise<void>((r) => setTimeout(r))

/** Red, amber and green on the nearest signal posts. */
function signalLamps() {
  const mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.095, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 180), o = new THREE.Object3D(), c = new THREE.Color(); mesh.frustumCulled = false; mesh.setColorAt(0, c)
  return { mesh, draw(city: City, tiles: Tiles, x: number, z: number, t: number) { let k = 0; for (const p of tiles.signals) { if (k > 175 || Math.hypot(p.x - x, p.z - z) > 170) continue; const s = signal(city, p.n, city.edges[p.e], t); [['stop', '#ff2a1a'], ['slow', '#ffb000'], ['go', '#22e07a']].forEach(([id, col], i) => { o.position.set(p.x + Math.sin(p.ry) * 0.12, 4.32 - i * 0.29, p.z + Math.cos(p.ry) * 0.12); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix); mesh.setColorAt(k++, c.set(s === id ? col : '#1c1d1c')) }) } mesh.count = k; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true } }
}
/** Afternoon cricket on the Maidan. Several games at once, as is traditional. */
function cricket(city: City) {
  const out: { x: number; z: number; s: number; r: number }[] = [], far = (x: number, z: number) => { const h = city.nearest(x, z); return !h || h.d > 45 }; for (const [x, z] of [[-10, -420], [-40, -230], [-70, 80], [-120, 260], [-60, 420], [20, -640], [-700, 500], [-600, -650]]) if (city.isGreen(x, z) && far(x, z)) for (let i = 0; i < 13; i++) { const a = i * 2.4, r = i < 2 ? 9 * (i ? 1 : -1) : 14 + (i % 4) * 7; out.push(i < 2 ? { x, z: z + r, s: 0.1 + i * 0.1, r: i ? Math.PI : 0 } : { x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, s: (i * 0.037) % 0.43, r: Math.atan2(-Math.cos(a), -Math.sin(a)) }) }
  return { draw(c: Crowd, x: number, z: number, t: number) { for (const p of out) if (Math.hypot(p.x - x, p.z - z) < 260) { const run = Math.max(0, Math.sin(t * 0.5 + p.s * 40) - 0.75) * 4; c.add(p.s, p.x + Math.sin(t * 0.6 + p.s * 30) * 1.2, 0.08, p.z, p.r, run > 0.4 ? t * 9 : t + p.s * 20, (run > 0.4 ? 'walk' : 'wait') as Act, [0, 1, 5, 7, 9, 13][Math.floor(p.s * 97) % 6]) } } }
}
/** The Maidan's goats, who shuffle off if you ride at them, and the street dogs, who do not. */
function herd(city: City, assets: Models) {
  const group = new THREE.Group(), o = new THREE.Object3D(), c = new THREE.Color(), at: { x: number; z: number; r: number; s: number; k: number; vx?: number; vz?: number; y?: number; vy?: number }[] = []
  for (const [cx, cz, n] of [[-640, 330, 14], [-520, 200, 10], [-120, 40, 12], [-380, -300, 10], [-90, 560, 10], [-300, 420, 12], [-820, 560, 12]]) for (let i = 0; i < n; i++) { const a = i * 2.4, r = 2 + Math.sqrt(i) * 3.4, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, h = city.nearest(x, z); if (city.isGreen(x, z) && !city.blocked(x, z) && (!h || h.d > h.edge.w / 2 + h.edge.walk + 1)) at.push({ x, z, r: i * 1.9, s: 0.72 + (i % 4) * 0.1, k: i % 3 ? 0 : 1 }) }
  city.edges.forEach((e, i) => { if (i % 5 || e.len < 40 || e.walk < 1.3) return; const p = city.at(e, e.len * 0.5), off = e.w / 2 + e.walk * 0.6; at.push({ x: p.x - p.dz * off, z: p.z + p.dx * off, r: i, s: 0.78, k: 2 }) })
  const sets = (['goat', 'goat', 'dog'] as const).map((k, i) => { const { m, depth } = packedMaterial(assets.tex[i === 1 ? 'goat2' : k], { roughness: 0.9 }); return assets.m[k].lods.map((g, l) => { const mesh = new THREE.InstancedMesh(g, m, 60); mesh.customDepthMaterial = depth; mesh.castShadow = !l; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.setColorAt(0, c); group.add(mesh); return { mesh, n: 0 } }) })
  return { group,
    /** Nudges any animal you ride into out of the way. Returns 1 for a goat, 2 for a dog. */
    meet(b: Bike, dt: number, horn = 0) {
      let heard = 0; const hs = Math.sin(b.heading), hc = -Math.cos(b.heading)
      for (const g of at) {
        if (g.vy !== undefined) { g.vy -= 9.8 * dt; g.y = Math.max(0, g.y! + g.vy * dt); g.x += g.vx! * dt; g.z += g.vz! * dt; if (!g.y) { const k = Math.exp(-dt * 5); g.vx! *= k; g.vz! *= k; if (Math.hypot(g.vx!, g.vz!) < 0.1) g.vy = undefined } continue }
        if (horn) { const dx = g.x - b.x, dz = g.z - b.z, f = dx * hs + dz * hc, a = dx * hc - dz * hs; if (f > -1 && f < horn * 0.8 && Math.abs(a) < 3.2) { const k = Math.sign(a) || 1, x = g.x + hc * k * 1.5, z = g.z - hs * k * 1.5; if (!city.blocked(x, z)) { g.vx = hc * k * 3.4 + hs; g.vz = -hs * k * 3.4 + hc; g.y = 0.01; g.vy = 1.1; g.r = Math.atan2(g.vx, g.vz); if (!heard && Math.random() < 0.3) heard = g.k < 2 ? 1 : 2; continue } } }
        if (Math.abs(g.x - b.x) > 2 || Math.abs(g.z - b.z) > 2) continue
        for (const p of b.body()) { const dx = p.x - g.x, dz = p.z - g.z, d = Math.hypot(dx, dz) || 1; if (d > p.r + 0.3 || Math.abs(b.speed) < 1.2) continue; const m = g.k < 2 ? 32 : 24, v = b.knock(p.a, dx / d, dz / d, m, 0, 0, 0.1) / m; if (v < 0.5) break; g.vx = (-dx / d) * Math.min(5, v); g.vz = (-dz / d) * Math.min(5, v); g.y = 0.01; g.vy = 1.6; g.r = Math.atan2(-dx, -dz); heard = g.k < 2 ? 1 : 2; break }
      } return heard
    },
    draw(x: number, z: number, t: number) { for (const s of sets.flat()) s.n = 0; at.forEach((g, i) => { const dx = g.x - x, dz = g.z - z, d = Math.hypot(dx, dz); if (d > 190) return; if (d < 3.5 && g.k < 2) { g.x += (dx / d) * 0.06; g.z += (dz / d) * 0.06; g.r = Math.atan2(dx, dz) } const s = sets[g.k][d > 28 ? 1 : 0]; if (s.n >= 60) return; o.position.set(g.x, (g.k < 2 ? 0.08 : 0.14) + (g.y ?? 0), g.z); o.rotation.y = g.r + (g.k < 2 ? Math.sin(t * 0.2 + i) * 0.3 : 0); o.scale.setScalar(g.s); o.updateMatrix(); s.mesh.setMatrixAt(s.n, o.matrix); s.mesh.setColorAt(s.n++, c.set(['#ffffff', '#d8c0a8', '#a89080', '#ffe9d0'][i % 4])) }); for (const s of sets.flat()) { s.mesh.count = s.n; s.mesh.visible = s.n > 0; s.mesh.instanceMatrix.needsUpdate = true; s.mesh.instanceColor!.needsUpdate = true } } }
}
/** Crows, wheeling over wherever you happen to be. */
function flock() {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.24, 0.05, 0, -0.2, -0.05, 0, -0.2, 0.03, 0.01, 0.1, 0.44, 0.02, -0.06, 0.03, 0.01, -0.1, -0.03, 0.01, 0.1, -0.03, 0.01, -0.1, -0.44, 0.02, -0.06], 3)); const m = new THREE.MeshBasicMaterial({ color: '#191a1d', side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { s.uniforms.uTime = U.time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.y+=abs(position.x)*sin(uTime*11.+instanceMatrix[3].y*9.)*.8;') }
  const mesh = new THREE.InstancedMesh(g, m, 34), o = new THREE.Object3D(); mesh.frustumCulled = false
  return { mesh, draw(x: number, z: number, t: number) { for (let i = 0; i < 34; i++) { const a = t * (0.16 + (i % 5) * 0.02) + i * 1.7, r = 24 + (i % 7) * 9; o.position.set(x + Math.cos(a) * r + Math.sin(i) * 26, 13 + (i % 6) * 4 + Math.sin(t * 0.7 + i) * 1.6, z + Math.sin(a) * r + Math.cos(i * 2) * 26); o.rotation.y = -a; o.updateMatrix(); mesh.setMatrixAt(i, o.matrix) } mesh.instanceMatrix.needsUpdate = true } }
}
main().catch((e) => { console.error(e); fail('The city could not start. Reload the page to try again.') })
