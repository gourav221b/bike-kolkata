import VOICES from './voices.json'

export type Line = 'scream' | 'curse' | 'angry' | 'hurt' | 'warn' | 'pump' | 'filled' | 'credit' | 'take' | 'happy' | 'late' | 'spilt' | 'empty' | 'tea' | 'snack' | 'bus' | 'papers' | 'plead' | 'mercy' | 'nomercy' | 'left' | 'right' | 'back' | 'here' | 'hail' | 'eat' | 'halt' | 'scared' | 'puja' | 'match'
/** Each scooter's horn: its notes in hertz, and where it rings hardest. */
export const HORNS: Record<string, { notes: number[]; bright: number; soft?: boolean }> = { jupiter: { notes: [418], bright: 2500 }, vino: { notes: [532], bright: 3000 }, vespa: { notes: [349, 415], bright: 2100 }, ola: { notes: [587, 740], bright: 2600, soft: true } }
/** What people say instead when safe mode is on. */
const CLEAN: Partial<Record<Line, Line>> = { curse: 'hurt', angry: 'warn' }
/** Every sound is synthesised here except the voices, which scripts/audio/voices.py made. */
export class Sound {
  private c?: AudioContext; private out!: GainNode; private wind!: GainNode; private tyre!: GainNode; private tf!: BiquadFilterNode; private hum!: GainNode; private click = 0; private voices?: AudioBuffer; private hush: Record<string, number> = {}; private engine?: { a: OscillatorNode; b: OscillatorNode; g: GainNode; f: BiquadFilterNode }; private revs = 0; private noise!: AudioBuffer; private caw = 3; on = true; safe = false
  start() {
    if (this.c) { void this.c.resume(); return } const c = (this.c = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.on ? 0.7 : 0; this.out.connect(c.destination)
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = w * 0.25 + b * 2.4 }
    this.noise = n; void fetch(`${import.meta.env.BASE_URL}audio/voices.mp3?v=${__PRINTS__.audio}`).then((r) => r.arrayBuffer()).then((b) => c.decodeAudioData(b)).then((b) => { this.voices = b }).catch(() => { /* the captions still show */ })
    { const a = c.createOscillator(), b = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); a.type = 'sawtooth'; b.type = 'square'; g.gain.value = 0; f.type = 'lowpass'; f.Q.value = 1.2; a.connect(f); b.connect(f); f.connect(g).connect(this.out); a.start(); b.start(); this.engine = { a, b, g, f } }
    const loop = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(this.out); s.start(0, Math.random() * 2); return { k, g } }
    this.wind = loop('bandpass', 520, 0.5).g; const t = loop('bandpass', 900, 0.8); this.tyre = t.g; this.tf = t.k; this.hum = loop('lowpass', 210, 0.4).g
  }
  toggle() { this.on = !this.on; if (this.c) this.out.gain.setTargetAtTime(this.on ? 0.7 : 0, this.c.currentTime, 0.05); return this.on }
  private tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', to = f, when = 0) { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur) }
  bell() { for (let k = 0; k < 7; k++) for (const [f, v] of [[2350, 0.1], [3720, 0.06], [5480, 0.035]]) this.tone(f * (1 + (k % 2) * 0.004), 0.7, v * (1 - k * 0.1), 'sine', f, k * 0.058) }
  tram() { for (let k = 0; k < 2; k++) for (const [f, v] of [[860, 0.12], [1420, 0.07], [2210, 0.04]]) this.tone(f, 0.9, v, 'sine', f, k * 0.28) }
  /**
   * An electric horn: a diaphragm buzzing against a disc. A harsh wave is squashed and then rings hardest around 2 to 3 kHz,
   * which is what makes a horn cut through traffic. Returns the way to stop it.
   */
  private hoot(notes: number[], vol: number, bright: number, soft = false) {
    const c = this.c!, t = c.currentTime, g = c.createGain(), sq = c.createWaveShaper(), low = c.createBiquadFilter(), ring = c.createBiquadFilter(), high = c.createBiquadFilter(), echo = c.createDelay(0.3), eg = c.createGain(), all: OscillatorNode[] = []
    const curve = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(x * (soft ? 1.4 : 3.2)) } sq.curve = curve; low.type = 'highpass'; low.frequency.value = 260; ring.type = 'peaking'; ring.frequency.value = bright; ring.Q.value = 1.1; ring.gain.value = soft ? 5 : 13; high.type = 'lowpass'; high.frequency.value = bright * 2; high.Q.value = 0.6; echo.delayTime.value = 0.11; eg.gain.value = 0.16
    for (const f of notes) for (const [k, type, v] of [[1, 'sawtooth', 0.55], [1.0045, soft ? 'triangle' : 'square', 0.3]] as const) { const o = c.createOscillator(), q = c.createGain(); o.type = type; o.frequency.setValueAtTime(f * k * 0.93, t); o.frequency.exponentialRampToValueAtTime(f * k, t + 0.035); q.gain.value = v / Math.sqrt(notes.length); o.connect(q).connect(sq); o.start(t); all.push(o) }
    sq.connect(low).connect(ring).connect(high).connect(g); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.connect(this.out); g.connect(echo).connect(eg).connect(this.out)
    return (when = 0) => { const e = c.currentTime + when; g.gain.setValueAtTime(vol, e); g.gain.exponentialRampToValueAtTime(0.0001, e + 0.07); for (const o of all) o.stop(e + 0.1) }
  }
  horn(d: number, big: boolean) { if (!this.c) return; this.hoot(big ? [233, 294, 349] : [405, 495], Math.min(0.1, 0.8 / (d + 6)), big ? 1500 : 2300)(big ? 0.6 : 0.22) }
  private held?: { stop: (when?: number) => void; at: number }
  /** Your own horn, for as long as you lean on it. */
  press(id: string) { const H = HORNS[id]; if (!this.c || !H || this.held) return; this.held = { stop: this.hoot(H.notes, H.soft ? 0.34 : 0.155, H.bright, H.soft), at: this.c.currentTime } }
  release() { if (!this.held) return; this.held.stop(Math.max(0, 0.2 - (this.c!.currentTime - this.held.at))); this.held = undefined }
  private wail?: { o: OscillatorNode; l: OscillatorNode; d: GainNode; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode }
  /** The police siren. d is how far off it is, or null for none, and closing is how fast it gains on you. */
  siren(d: number | null, closing = 0, pan = 0) {
    const c = this.c; if (!c || (d === null && !this.wail)) return; const t = c.currentTime
    if (!this.wail) { const o = c.createOscillator(), l = c.createOscillator(), dep = c.createGain(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner(); o.type = 'sawtooth'; l.type = 'sine'; f.type = 'lowpass'; f.Q.value = 0.8; g.gain.value = 0; dep.gain.value = 380; l.frequency.value = 0.3; l.connect(dep).connect(o.frequency); o.connect(f).connect(g).connect(p).connect(this.out); o.start(); l.start(); this.wail = { o, l, d: dep, f, g, p } }
    const W = this.wail; if (d === null) return void W.g.gain.setTargetAtTime(0, t, 0.12)
    W.g.gain.setTargetAtTime(Math.min(0.36, 6.2 / (d + 9)), t, 0.15); W.o.frequency.setTargetAtTime(980 * (1 + closing / 340), t, 0.2); W.l.frequency.setTargetAtTime(d < 16 ? 2.6 : 0.3, t, 0.05); W.f.frequency.setTargetAtTime(900 + 3600 / (1 + d / 22), t, 0.2); W.p.pan.setTargetAtTime(pan, t, 0.2)
  }
  private burst(type: BiquadFilterType, f: number, q: number, vol: number, dur: number, when = 0, to = f) { const c = this.c; if (!c) return; const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + when; s.buffer = this.noise; k.type = type; k.Q.value = q; k.frequency.setValueAtTime(f, t); k.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(k).connect(g).connect(this.out); s.start(t, Math.random() * 2, dur + 0.02) }
  /** What you hear when you hit something. k runs 0 to 1. */
  smash(k: number, what: 'wall' | 'metal' | 'wood' | 'car' | 'stall' | 'bin' | 'body') {
    const v = 0.15 + k * 0.6; this.tone(what === 'body' ? 130 : 105, 0.2, v * 0.8, 'sine', 40); this.burst('lowpass', 900, 0.7, v * 1.6, 0.14)
    if (what === 'metal' || what === 'car' || what === 'bin') for (const [f, d] of what === 'car' ? [[310, 0.16], [517, 0.12], [1240, 0.08]] : [[740, 0.4], [1370, 0.3], [2130, 0.2]]) this.tone(f * (0.95 + Math.random() * 0.1), d, v * 0.16, 'triangle', f * 0.97)
    if (what === 'car' && k > 0.35 || what === 'stall') for (let i = 0; i < 7; i++) this.tone(1900 + Math.random() * 2900, 0.09 + Math.random() * 0.12, v * 0.07, 'triangle', 1500, 0.03 + Math.random() * 0.4)
  }
  scrape(k: number, slidey: boolean) { this.burst('bandpass', slidey ? 2600 : 700, 1.1, 0.22 * k, 0.5 + k * 0.5, 0.18, slidey ? 1100 : 380) }
  bleat() { for (let i = 0; i < 7; i++) this.tone(420 + (i % 2) * 46, 0.075, 0.09, 'sawtooth', 400 + (i % 2) * 40, i * 0.062) }
  yelp() { for (const w of [0, 0.17, 0.31]) this.tone(980, 0.12, 0.12, 'triangle', 520, w) }
  /** Speaks a line. pan runs -1 to 1. Returns the words, for the caption, or nothing if someone else is already shouting that. */
  say(kind: Line, sex: 'm' | 'f', d: number, pan: number, pick = Math.random(), when = 0) {
    if (this.safe) kind = CLEAN[kind] ?? kind
    const all = VOICES as [string, string, string, number, number][], set = all.filter((v) => v[0] === kind && v[1] === sex), v = set[Math.floor(pick * set.length) % set.length], now = performance.now() / 1000
    if (!v || d > 45 || now + when < (this.hush[kind] ?? 0)) return; this.hush[kind] = now + when + v[4] * 0.8
    const c = this.c; if (c && this.voices) { const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner(); s.buffer = this.voices; s.playbackRate.value = 0.96 + ((pick * 7.7) % 1) * 0.1; g.gain.value = Math.min(1.5, 7 / (d + 3.5)); p.pan.value = Math.max(-0.85, Math.min(0.85, pan)); s.connect(g).connect(p).connect(this.out); s.start(c.currentTime + when, v[3], v[4]) }
    return v[2]
  }
  cash() { for (const [f, w] of [[1180, 0], [1760, 0.07], [2350, 0.14]]) this.tone(f, 0.22, 0.09, 'triangle', f, w) }
  lose() { for (const [f, w] of [[330, 0], [247, 0.14]]) this.tone(f, 0.24, 0.1, 'triangle', f * 0.94, w) }
  /** The pump's counter, ticking over. */
  tick() { this.tone(1500, 0.02, 0.05, 'square') }
  whistle() { for (const [w, l] of [[0, 0.16], [0.24, 0.62]]) for (let t = 0; t < l; t += 0.03) this.tone(2350 + (Math.round(t / 0.03) % 2) * 260, 0.045, 0.1, 'sine', 2420, w + t) }
  beep(high: boolean) { this.tone(high ? 1046 : 523, high ? 0.5 : 0.18, 0.14, 'triangle') }
  splash(k: number) { this.burst('bandpass', 1500, 0.6, 0.05 + 0.32 * k, 0.32, 0, 500) }
  /** One bar of the dhak, the Puja drum. */
  dhak(v: number) { const B = 0.158; 'X.xxX.xxX.xXxXxx'.split('').forEach((c, i) => { if (c === '.') return; const big = c === 'X'; this.tone(big ? 118 : 205, big ? 0.17 : 0.07, v * (big ? 0.5 : 0.2), 'sine', big ? 58 : 150, i * B); this.burst('bandpass', big ? 700 : 2100, 1.2, v * (big ? 0.3 : 0.22), 0.045, i * B) }); for (let i = 0; i < 16; i += 2) this.tone(2900, 0.12, v * 0.05, 'triangle', 2850, i * B) }
  /** Eden, when something happens. */
  roar(v: number) { this.burst('bandpass', 620, 0.5, v * 1.1, 3.4, 0, 480); this.burst('bandpass', 1250, 0.7, v * 0.6, 2.6, 0.12, 900) }
  sputter() { for (let i = 0; i < 5; i++) this.burst('lowpass', 260, 1, 0.5 - i * 0.08, 0.09, i * (0.11 + i * 0.035), 90) }
  found() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.9, 0.09, 'triangle', f, i * 0.11)) }
  /** What the engine sounds like: 'petrol', or the thin whine of an electric motor. */
  motor: 'petrol' | 'battery' | 'legs' = 'petrol'
  update(dt: number, v: number, coasting: boolean, rough: boolean, busy: number, throttle = -1) {
    const c = this.c; if (!c) return; const t = c.currentTime; this.wind.gain.setTargetAtTime(Math.min(0.32, v * v * 0.0036), t, 0.2); this.tyre.gain.setTargetAtTime(Math.min(0.16, v * (rough ? 0.03 : 0.013)), t, 0.1); this.tf.frequency.setTargetAtTime(rough ? 420 : 700 + v * 60, t, 0.1); this.hum.gain.setTargetAtTime(0.1 + busy * 0.3, t, 0.6)
    const E = this.engine; if (E) { const on = throttle >= 0; this.revs += ((on ? 0.12 + throttle * 0.5 + Math.min(1, v / 19) * 0.55 : 0) - this.revs) * Math.min(1, dt * 5); const plug = this.motor === 'battery', f = plug ? 60 + v * 46 : 34 + this.revs * 92; E.a.frequency.setTargetAtTime(f, t, 0.04); E.b.frequency.setTargetAtTime(plug ? f * 2.02 : f * 0.5, t, 0.04); E.f.frequency.setTargetAtTime(plug ? 500 + v * 40 : 240 + this.revs * 1500, t, 0.05); E.g.gain.setTargetAtTime(!on ? 0 : plug ? Math.min(0.022, v * 0.0022) : 0.05 + this.revs * 0.07, t, 0.1) }
    if (this.motor === 'legs' && coasting && v > 1 && throttle < 0) { this.click += dt * v * 3.2; if (this.click > 1) { this.click = 0; this.tone(3900, 0.012, 0.024, 'square') } } this.caw -= dt; if (this.caw < 0) { this.caw = 6 + Math.random() * 13; const p = 620 + Math.random() * 130; for (let i = 0; i < 2 + Math.random() * 2; i++) this.tone(p, 0.24, 0.02, 'sawtooth', p * 0.72, i * 0.36) }
  }
}
