/** All sound is synthesised, so there is nothing to download or license. */
export class Sound {
  private c?: AudioContext; private out!: GainNode; private wind!: GainNode; private tyre!: GainNode; private tf!: BiquadFilterNode; private hum!: GainNode; private click = 0; private caw = 3; on = true
  start() {
    if (this.c) { void this.c.resume(); return } const c = (this.c = new AudioContext()); this.out = c.createGain(); this.out.gain.value = this.on ? 0.7 : 0; this.out.connect(c.destination)
    const n = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = n.getChannelData(0); let b = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; d[i] = w * 0.25 + b * 2.4 }
    const loop = (type: BiquadFilterType, f: number, q: number) => { const s = c.createBufferSource(), k = c.createBiquadFilter(), g = c.createGain(); s.buffer = n; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; g.gain.value = 0; s.connect(k).connect(g).connect(this.out); s.start(0, Math.random() * 2); return { k, g } }
    this.wind = loop('bandpass', 520, 0.5).g; const t = loop('bandpass', 900, 0.8); this.tyre = t.g; this.tf = t.k; this.hum = loop('lowpass', 210, 0.4).g
  }
  toggle() { this.on = !this.on; if (this.c) this.out.gain.setTargetAtTime(this.on ? 0.7 : 0, this.c.currentTime, 0.05); return this.on }
  private tone(f: number, dur: number, vol: number, type: OscillatorType = 'sine', to = f, when = 0) { const c = this.c; if (!c) return; const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + when; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur) }
  bell() { for (let k = 0; k < 7; k++) for (const [f, v] of [[2350, 0.1], [3720, 0.06], [5480, 0.035]]) this.tone(f * (1 + (k % 2) * 0.004), 0.7, v * (1 - k * 0.1), 'sine', f, k * 0.058) }
  tram() { for (let k = 0; k < 2; k++) for (const [f, v] of [[860, 0.12], [1420, 0.07], [2210, 0.04]]) this.tone(f, 0.9, v, 'sine', f, k * 0.28) }
  horn(d: number, big: boolean) { const v = Math.min(0.13, 0.9 / (d + 6)); for (const f of big ? [238, 297, 355] : [412, 518]) this.tone(f, big ? 0.55 : 0.24, v, 'sawtooth', f * 0.99) }
  thud() { this.tone(110, 0.22, 0.5, 'sine', 42); this.tone(620, 0.12, 0.08, 'square', 210) }
  found() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.9, 0.09, 'triangle', f, i * 0.11)) }
  update(dt: number, v: number, coasting: boolean, rough: boolean, busy: number) {
    const c = this.c; if (!c) return; const t = c.currentTime; this.wind.gain.setTargetAtTime(Math.min(0.32, v * v * 0.0036), t, 0.2); this.tyre.gain.setTargetAtTime(Math.min(0.16, v * (rough ? 0.03 : 0.013)), t, 0.1); this.tf.frequency.setTargetAtTime(rough ? 420 : 700 + v * 60, t, 0.1); this.hum.gain.setTargetAtTime(0.1 + busy * 0.3, t, 0.6)
    if (coasting && v > 1) { this.click += dt * v * 3.2; if (this.click > 1) { this.click = 0; this.tone(3900, 0.012, 0.024, 'square') } } this.caw -= dt; if (this.caw < 0) { this.caw = 6 + Math.random() * 13; const p = 620 + Math.random() * 130; for (let i = 0; i < 2 + Math.random() * 2; i++) this.tone(p, 0.24, 0.02, 'sawtooth', p * 0.72, i * 0.36) }
  }
}
