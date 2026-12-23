// Every surface in the city is painted here at start-up, so there are no
// image downloads. Each sheet has a colour, a height and a glass layer.
import * as THREE from 'three'

export const BN = "'Anek Bangla Variable', sans-serif", HAND = "Galada, 'Anek Bangla Variable', cursive"
let seed = 1
export const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
export const reseed = (n: number) => { seed = n }
const pick = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)]

function ctx(w: number, h: number) {
  const c = document.createElement('canvas'); c.width = w; c.height = h
  return c.getContext('2d', { willReadFrequently: true })!
}
/** Tileable cloudy noise, 0 to 1. */
export function noise(n: number, cells: number, oct = 4) {
  const out = new Float32Array(n * n); let amp = 0.5, sum = 0
  for (let o = 0; o < oct; o++, amp *= 0.5, cells *= 2) {
    const g = Float32Array.from({ length: cells * cells }, rnd); sum += amp
    for (let y = 0; y < n; y++) {
      const fy = (y / n) * cells, iy = Math.floor(fy), ty = fy - iy, sy = ty * ty * (3 - 2 * ty), r0 = (iy % cells) * cells, r1 = ((iy + 1) % cells) * cells
      for (let x = 0; x < n; x++) {
        const fx = (x / n) * cells, ix = Math.floor(fx), tx = fx - ix, sx = tx * tx * (3 - 2 * tx), a = ix % cells, b = (ix + 1) % cells
        out[y * n + x] += amp * ((g[r0 + a] * (1 - sx) + g[r0 + b] * sx) * (1 - sy) + (g[r1 + a] * (1 - sx) + g[r1 + b] * sx) * sy)
      }
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= sum
  return out
}
function noiseCanvas(n: number, cells: number, map: (v: number) => [number, number, number, number]) {
  const c = ctx(n, n), im = c.createImageData(n, n), f = noise(n, cells)
  f.forEach((v, i) => im.data.set(map(v), i * 4)); c.putImageData(im, 0, 0); return c.canvas
}

const S = 1024, BAY = S / 4, FLOOR = S / 3 // a sheet is 4 windows wide and 3 storeys tall
class Sheet {
  c = ctx(S, S); h = ctx(S, S); m = ctx(S, S) // m: red = glass, green = lights up at night
  constructor(base: string) { this.c.fillStyle = base; this.c.fillRect(0, 0, S, S); this.h.fillStyle = '#808080'; this.h.fillRect(0, 0, S, S); this.m.fillStyle = '#000'; this.m.fillRect(0, 0, S, S) }
  rect(x: number, y: number, w: number, h: number, col: string | null, height?: number, glass = 0, light = 0) {
    if (col) { this.c.fillStyle = col; this.c.fillRect(x, y, w, h) }
    if (height !== undefined) { const v = Math.round(height * 255); this.h.fillStyle = `rgb(${v},${v},${v})`; this.h.fillRect(x, y, w, h) }
    this.m.fillStyle = `rgb(${glass * 255},${light * 255},0)`; this.m.fillRect(x, y, w, h)
  }
  arch(x: number, y: number, w: number, col: string, height: number) {
    for (const [c, f] of [[this.c, col], [this.h, `rgb(${height * 255},${height * 255},${height * 255})`]] as const) { c.fillStyle = f; c.beginPath(); c.ellipse(x + w / 2, y, w / 2, w * 0.42, 0, Math.PI, 0); c.fill() }
  }
  text(s: string, x: number, y: number, size: number, col: string, font = BN, weight = 700, max?: number) {
    this.c.font = `${weight} ${size}px ${font}`; this.c.textAlign = 'center'; this.c.textBaseline = 'middle'; this.c.fillStyle = col; this.c.fillText(s, x, y, max)
  }
  grime(stain: HTMLCanvasElement, k: number) { this.c.globalAlpha = k; this.c.globalCompositeOperation = 'multiply'; this.c.drawImage(stain, 0, 0, S, S); this.c.globalAlpha = 1; this.c.globalCompositeOperation = 'source-over' }
  drip(x: number, y: number, w: number, len: number, k: number) {
    for (let i = 0; i < w / 5; i++) { const px = x + rnd() * w, l = len * (0.3 + rnd() * 0.7), g = this.c.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, `rgba(38,34,28,${k * (0.4 + rnd() * 0.6)})`); g.addColorStop(1, 'rgba(38,34,28,0)'); this.c.fillStyle = g; this.c.fillRect(px, y, 2 + rnd() * 7, l) }
  }
}

function shutters(s: Sheet, x: number, y: number, w: number, h: number, col: string, open: boolean) {
  s.rect(x - 9, y - 9, w + 18, h + 18, '#e9e2d0', 0.62)
  if (open) {
    s.rect(x, y, w, h, '#1d2226', 0.18, 1, 1)
    for (let i = 1; i < 4; i++) s.rect(x, y + (h * i) / 4, w, 3, '#3a3328', 0.3)
    s.rect(x + w / 2 - 2, y, 4, h, '#3a3328', 0.3)
    leaf(x - w * 0.42, w * 0.4); leaf(x + w * 1.02, w * 0.4)
  } else { leaf(x, w / 2 - 2); leaf(x + w / 2 + 2, w / 2 - 2) }
  function leaf(lx: number, lw: number) {
    s.rect(lx, y, lw, h, col, 0.55)
    for (let k = 0; k < 2; k++) { const y0 = y + 7 + k * (h / 2), hh = h / 2 - 13; s.rect(lx + 5, y0, lw - 10, hh, '#0003', 0.4); for (let q = 0; q < hh - 4; q += 7) { s.rect(lx + 5, y0 + q, lw - 10, 4, null, 0.6); s.c.fillStyle = 'rgba(255,255,255,.13)'; s.c.fillRect(lx + 5, y0 + q, lw - 10, 2); s.c.fillStyle = 'rgba(0,0,0,.28)'; s.c.fillRect(lx + 5, y0 + q + 4, lw - 10, 2) } }
  }
}
function acUnit(s: Sheet, x: number, y: number) {
  s.rect(x, y, 62, 44, '#d9d8d0', 0.92); s.c.fillStyle = '#8b8c88'; s.c.beginPath(); s.c.arc(x + 25, y + 22, 17, 0, 7); s.c.fill(); s.c.fillStyle = '#55585a'; s.c.beginPath(); s.c.arc(x + 25, y + 22, 5, 0, 7); s.c.fill(); s.drip(x + 5, y + 44, 40, 90, 0.35)
}
const eachBay = (f: (x: number, y: number, i: number, j: number) => void) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) f(i * BAY, j * FLOOR, i, j) }

const colonial = (wall: string, trim: string, green: string, arched: boolean) => {
  const s = new Sheet(wall)
  eachBay((x, y) => {
    const w = 92, h = 196, wx = x + BAY / 2 - w / 2, wy = y + 88
    if (arched) { s.arch(wx - 14, wy, w + 28, trim, 0.68); s.arch(wx, wy, w, '#20303a', 0.25) } else { s.rect(wx - 24, wy - 40, w + 48, 16, trim, 0.85); s.rect(wx - 14, wy - 24, w + 28, 16, trim, 0.66) }
    shutters(s, wx, wy, w, h, green, rnd() < 0.38); s.rect(wx - 20, wy + h + 9, w + 40, 13, trim, 0.82); s.drip(wx - 14, wy + h + 22, w + 28, 60, 0.3)
    if (rnd() < 0.2) acUnit(s, wx + 14, wy + h - 40)
  })
  for (let i = 0; i < 4; i++) { s.rect(i * BAY - 13, 0, 26, S, trim, 0.7); if (!i) s.rect(S - 13, 0, 13, S, trim, 0.7) }
  for (let j = 0; j < 3; j++) { s.rect(0, j * FLOOR, S, 20, trim, 0.88); s.rect(0, j * FLOOR + 20, S, 8, trim, 0.7); s.drip(0, j * FLOOR + 28, S, 80, 0.3) }
  return s
}
function deco() {
  const s = new Sheet('#d8cfae')
  eachBay((x, y, i) => {
    s.rect(x, y + 60, BAY, 16, '#efe9d6', 0.95); s.rect(x, y + 76, BAY, 9, '#6d6654', 0.4)
    if (i % 2) { s.rect(x + 34, y + 96, 188, 142, '#5a5446', 0.4); for (let k = 0; k < 4; k++) for (let q = 0; q < 3; q++) s.rect(x + 40 + k * 45, y + 102 + q * 45, 40, 40, pick(['#27343a', '#2e3d40', '#1f2a30']), 0.2, 1, 1) } else {
      s.rect(x + 20, y + 92, 216, 226, '#35332e', 0.12); s.rect(x + 92, y + 100, 74, 214, '#3f6a56', 0.24); s.rect(x + 8, y + 214, 240, 112, '#cfc49c', 0.78)
      for (let k = 0; k < 9; k++) s.rect(x + 22 + k * 25, y + 228, 12, 82, '#5b5443', 0.5)
      if (rnd() < 0.7) for (let k = 0; k < 6; k++) s.rect(x + 30 + k * 33, y + 170 + rnd() * 6, 26, 52 + rnd() * 26, pick(['#b8432f', '#e8e4d8', '#2f5f96', '#d99a2b', '#6c8f4e', '#a7547c']), 0.84)
    }
  }); s.drip(0, 85, S, 120, 0.4); s.drip(0, FLOOR + 85, S, 120, 0.4); s.drip(0, FLOOR * 2 + 85, S, 120, 0.4)
  return s
}
function flats() {
  const s = new Sheet('#c9b8a2')
  eachBay((x, y, i) => {
    s.rect(x, y, BAY, 10, '#a89a86', 0.6)
    if (i % 2 === 0) {
      s.rect(x + 14, y + 70, 228, 246, '#2f2b27', 0.1); s.rect(x + 40, y + 96, 70, 220, '#6b4a33', 0.2); s.rect(x + 140, y + 110, 80, 90, '#222d33', 0.18, 1, 1)
      s.rect(x + 6, y + 306, 244, 22, '#b9a78f', 0.92)
      for (let k = 0; k <= 13; k++) s.rect(x + 14 + k * 17, y + 196, 4, 112, '#2f4a7c', 0.7); for (const q of [196, 250, 302]) s.rect(x + 12, y + q, 232, 5, '#2f4a7c', 0.74)
      for (let k = 0; k < 5; k++) if (rnd() < 0.7) s.rect(x + 22 + k * 42, y + 150, 34, 50 + rnd() * 34, pick(['#c94f3a', '#f1ece0', '#3b6ea8', '#e0b23c', '#7a9a5c', '#8b4a78', '#2b2f3a']), 0.8)
    } else {
      s.rect(x + 62, y + 72, 132, 14, '#b9a78f', 0.92); s.rect(x + 70, y + 94, 116, 132, '#e6dfd0', 0.5); s.rect(x + 78, y + 102, 100, 116, '#26323a', 0.22, 1, 1)
      for (let k = 0; k < 7; k++) s.rect(x + 80 + k * 16, y + 98, 3, 124, '#cfd2d0', 0.58); if (rnd() < 0.5) acUnit(s, x + 100, y + 240)
    }
  }); for (const x of [250, 770]) s.rect(x, 0, 11, S, '#5f6a60', 0.85); s.drip(0, 0, S, 230, 0.4); s.drip(0, FLOOR, S, 200, 0.4); s.drip(0, FLOOR * 2, S, 200, 0.4)
  return s
}
function office() {
  const s = new Sheet('#c3beb0')
  eachBay((x, y) => {
    s.rect(x, y + 70, BAY, 18, '#dad6c9', 0.95); s.rect(x, y + 92, BAY, 150, '#3b4043', 0.12)
    for (let k = 0; k < 3; k++) s.rect(x + 5 + k * 84, y + 97, 78, 140, pick(['#2a3a42', '#31444b', '#223038', '#4a5a5c']), 0.14, 1, 1)
    s.rect(x + BAY - 12, y, 24, FLOOR, '#b6b2a4', 0.9); if (rnd() < 0.55) acUnit(s, x + 30 + rnd() * 120, y + 250)
  }); for (let j = 0; j < 3; j++) s.drip(0, j * FLOOR + 242, S, 100, 0.35)
  return s
}
function glass() {
  const s = new Sheet('#39545e')
  for (let j = 0; j < 9; j++) for (let i = 0; i < 12; i++) s.rect(i * (S / 12) + 3, j * (S / 9) + 3, S / 12 - 6, S / 9 - 6, `hsl(${196 + rnd() * 12} ${24 + rnd() * 10}% ${j % 3 === 2 ? 20 : 27 + rnd() * 9}%)`, 0.5, 1, j % 3 === 2 ? 0 : 1)
  for (let i = 0; i < 12; i++) s.rect(i * (S / 12) - 3, 0, 6, S, '#a9b4b6', 0.75)
  return s
}
/** A tall block of flats: painted bands, balconies stacked up one side of each bay. */
function tower() {
  const s = new Sheet('#efe9df')
  for (let i = 0; i < 4; i += 2) { s.rect(i * BAY + 18, 0, BAY - 36, S, '#c9765a', 0.4); s.rect((i + 1) * BAY + BAY - 26, 0, 26, S, '#d9d2c4', 0.72) }
  eachBay((x, y, i) => {
    if (i % 2 === 0) {
      s.rect(x + 26, y + 40, BAY - 52, 250, '#4a4038', 0.12); s.rect(x + 60, y + 72, 78, 214, '#26333b', 0.16, 1, 1); s.rect(x + 146, y + 72, 58, 214, '#d8cdbd', 0.2)
      s.rect(x + 12, y + 284, BAY - 24, 30, '#f5f0e6', 0.95); s.rect(x + 12, y + 196, BAY - 24, 9, '#8d959b', 0.9); for (let k = 0; k < 15; k++) s.rect(x + 18 + k * 15.4, y + 204, 4, 82, '#9aa2a8', 0.78)
      if (rnd() < 0.55) for (let k = 0; k < 4; k++) s.rect(x + 40 + k * 44, y + 146 + rnd() * 6, 32, 44 + rnd() * 24, pick(['#c94f3a', '#f4efe4', '#3f6fa8', '#e2b647', '#7d5a86']), 0.7)
    } else {
      s.rect(x + 34, y + 84, 150, 12, '#f5f0e6', 0.92); s.rect(x + 40, y + 100, 138, 140, '#f7f3ea', 0.6); for (let k = 0; k < 3; k++) s.rect(x + 46 + k * 44, y + 106, 40, 128, pick(['#2b3b45', '#34464f', '#22303a']), 0.2, 1, 1)
      if (rnd() < 0.45) acUnit(s, x + 80, y + 256)
    }
    s.rect(x, y + FLOOR - 9, BAY, 9, '#d8d0c2', 0.66)
  }); s.drip(0, 0, S, 180, 0.14); return s
}
/** Bare brick between grey concrete posts and beams, the way half the city is left. */
function rawBrick() {
  const s = new Sheet('#a4644a')
  for (let y = 0; y < S; y += 10) { s.rect(0, y, S, 2, 'rgba(210,190,170,.35)', 0.44); for (let x = (y / 10) % 2 ? 0 : 13; x < S; x += 26) { s.rect(x, y, 2, 10, 'rgba(210,190,170,.3)', 0.44); if (rnd() < 0.4) s.rect(x + 2, y + 2, 24, 8, pick(['#b5745644', '#8a4d3644', '#c0866a44', '#7d463266']), 0.52) } }
  eachBay((x, y, i) => {
    s.rect(x + 70, y + 84, 116, 146, '#8f8a80', 0.62); s.rect(x + 78, y + 92, 100, 130, rnd() < 0.3 ? '#15130f' : '#2a3338', 0.14, 1, 1)
    for (let k = 0; k < 6; k++) s.rect(x + 84 + k * 17, y + 92, 3, 130, '#5d6a72', 0.4); for (const q of [124, 168]) s.rect(x + 78, y + q, 100, 3, '#5d6a72', 0.4)
    s.rect(x + 56, y + 66, 144, 13, '#99958b', 0.92)
    if (i === 1) for (let k = 0; k < 5; k++) if (rnd() < 0.7) s.rect(x + 40 + k * 36, y + 236, 30, 46 + rnd() * 26, pick(['#c94f3a', '#f1ece0', '#3b6ea8', '#e0b23c', '#7a9a5c', '#8b4a78']), 0.8)
    if (i === 2 && rnd() < 0.5) s.rect(x + 60, y + 90, 136, 140, '#2f6fb0', 0.7)
  })
  for (let i = 0; i <= 4; i++) s.rect(i * BAY - 15, 0, 30, S, '#a29e94', 0.8); for (let j = 0; j < 3; j++) { s.rect(0, j * FLOOR, S, 30, '#a8a49a', 0.84); s.drip(0, j * FLOOR + 30, S, 70, 0.35) } return s
}
/** A two or three storey family house: smooth plaster, wide grilled windows, a balcony with a painted rail. */
function villa() {
  const s = new Sheet('#f1eadc')
  eachBay((x, y, i) => {
    if (i === 1 || i === 2) {
      const l = i === 1; s.rect(x + (l ? 16 : 0), y + 74, BAY - 16, 236, '#5a5047', 0.12); s.rect(x + (l ? 60 : 24), y + 96, 92, 210, '#7a5436', 0.2); s.rect(x + (l ? 160 : 124), y + 112, 74, 96, '#26333b', 0.18, 1, 1)
      s.rect(x + (l ? 6 : 0), y + 300, BAY - 6, 26, '#fbf6ec', 0.95); s.rect(x + (l ? 8 : 0), y + 212, BAY - 8, 9, '#8f5a3c', 0.86); for (let k = 0; k < 10; k++) { s.rect(x + 14 + k * 25, y + 220, 6, 82, '#fbf6ec', 0.76); s.rect(x + 8 + k * 25, y + 250, 18, 8, '#fbf6ec', 0.76) }
    } else {
      s.rect(x + 26, y + 70, 204, 16, '#fbf6ec', 0.96); s.rect(x + 40, y + 92, 176, 132, '#fbf6ec', 0.6); for (let k = 0; k < 3; k++) s.rect(x + 48 + k * 56, y + 100, 50, 116, pick(['#2a3a44', '#33454f', '#5b6b6c']), 0.2, 1, 1)
      for (let k = 0; k < 11; k++) s.rect(x + 50 + k * 15.4, y + 98, 2, 120, '#e4ddd0', 0.5); s.rect(x + 40, y + 228, 176, 11, '#fbf6ec', 0.86); if (rnd() < 0.5) acUnit(s, x + 96, y + 252)
    }
    s.rect(x, y, BAY, 14, '#fbf6ec', 0.8)
  }); s.drip(0, 14, S, 110, 0.16); s.drip(0, FLOOR + 14, S, 110, 0.16); return s
}
/** An office in an IT park: pale metal panels and long ribbons of blue-green glass. */
function itPark() {
  const s = new Sheet('#cfd5d8')
  eachBay((x, y, i) => {
    s.rect(x, y + 76, BAY, 176, '#20323a', 0.2); for (let k = 0; k < 2; k++) for (const [q, h, c] of [[80, 118, [`#3d6470`, `#457180`, `#355762`]], [202, 46, ['#2c4751', '#31505b']]] as [number, number, string[]][]) s.rect(x + 3 + k * 128, y + q, 122, h, pick(c), 0.24, 1, 1)
    for (const q of [0, 128]) s.rect(x + q - 1, y, 3, 76, '#a3adb2', 0.4); s.rect(x, y + 36, BAY, 3, '#a3adb2', 0.4); s.rect(x, y + 252, BAY, 10, '#eef1f2', 0.95); s.rect(x, y + 298, BAY, 3, '#a3adb2', 0.4); void i
  }); for (const x of [0, S / 2]) { s.rect(x - 16, 0, 32, S, '#eef1f2', 0.9); if (!x) s.rect(S - 16, 0, 16, S, '#eef1f2', 0.9) } s.drip(0, 262, S, 60, 0.1); return s
}
function blank() {
  const s = new Sheet('#b7a78f')
  for (let i = 0; i < 9; i++) { const x = rnd() * S, y = rnd() * S, w = 40 + rnd() * 120; s.c.fillStyle = pick(['#a3593f3a', '#c8bba555', '#8d827044', '#a3593f2c']); s.c.beginPath(); s.c.ellipse(x, y, w / 2, w * 0.34, rnd() * 3, 0, 7); s.c.fill() }
  eachBay((x, y, i, j) => { if ((i + j) % 3 === 0) { s.rect(x + 92, y + 110, 74, 92, '#d2c8b4', 0.56); s.rect(x + 98, y + 116, 62, 80, '#232b2f', 0.2, 1, 1); for (let k = 0; k < 4; k++) s.rect(x + 104 + k * 15, y + 116, 3, 80, '#59574f', 0.4) } })
  s.rect(690, 0, 12, S, '#4d5550', 0.86); s.rect(200, 0, 9, S, '#6c6e66', 0.8); s.drip(0, 0, S, 340, 0.6); s.drip(0, FLOOR * 1.5, S, 300, 0.4)
  return s
}

// Invented shops. Any likeness to a real one is a coincidence.
const SHOPS: [string, string, string, string][] = [
  ['মা তারা মিষ্টান্ন', 'Ma Tara Sweets', '#b3202a', '#ffe28a'], ['বসন্ত কেবিন', 'Boshonto Cabin', '#14532d', '#f8f4dc'], ['ঘোষ চশমাঘর', 'Ghosh Opticians', '#0d3b7a', '#ffffff'], ['নিউ বেঙ্গল টেলার্স', 'New Bengal Tailors', '#f0b400', '#7a1010'],
  ['লক্ষ্মী ভাণ্ডার স্টোর্স', 'Lokkhi Stores', '#c8362b', '#ffffff'], ['দত্ত বই ঘর', 'Dutta Book House', '#f4ead2', '#1d2f63'], ['রোল কর্নার', 'Kati Roll Corner', '#e2451c', '#fff3c2'], ['সেন ফার্মেসি', 'Sen Pharmacy', '#0f7a4c', '#ffffff'],
  ['আনন্দ ইলেকট্রিক', 'Anondo Electric', '#1a2a6c', '#ffd23f'], ['শান্তি জুয়েলার্স', 'Shanti Jewellers', '#5b0f2e', '#f3cf73'], ['চৌরঙ্গী বেকারি', 'Chowringhee Bakery', '#f6efe0', '#a3232b'], ['বিশ্বাস সাইকেল', 'Biswas Cycle Works', '#ffd400', '#10316b'],
  ['রয়্যাল বিরিয়ানি ঘর', 'Royal-e-Biryani', '#0a5c45', '#ffd977'], ['পাল স্টুডিও', 'Paul Photo Studio', '#22252b', '#f7f7f2'], ['কমলা শাড়ি', 'Kamala Sarees', '#a8145a', '#fff0d0'], ['চা ঘর', 'Cha Ghor', '#7b3f14', '#ffe9b8'],
]
/** A lit, crowded little shop: shelves at the back, keeper in the middle, counter in front. */
function interior(s: Sheet, x: number, y: number, w: number, h: number, kind: number) {
  s.rect(x, y, w, h, '#2a221b', 0.06, 0, 0.9); const c = s.c, g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#b98f52'); g.addColorStop(0.3, '#7a5836'); g.addColorStop(1, '#241a14'); c.fillStyle = g; c.fillRect(x, y, w, h)
  const books = kind === 5, cloth = [3, 14].includes(kind), jars = !books && !cloth, sets = [['#8c3b2a', '#c9a25a', '#d9cdb0', '#5a4632', '#a8763c'], ['#7d2f2a', '#2f4a66', '#c7b793', '#3f5a44', '#6a4a33'], ['#a8324a', '#c98a2e', '#2f5f7a', '#d8cdb8', '#6b3a66']][books ? 1 : cloth ? 2 : 0]
  for (let q = 0; q < 6; q++) {
    const sy = y + 62 + q * 62; let px = x + 5; c.fillStyle = 'rgba(20,12,6,.45)'; c.fillRect(x, sy - 58, w, 16)
    while (px < x + w - 12) { const iw = books ? 5 + rnd() * 6 : cloth ? 22 + rnd() * 14 : 9 + rnd() * 11, ih = (cloth ? 30 : 24) + rnd() * 20; c.fillStyle = pick(sets); if (jars && rnd() < 0.5) { c.beginPath(); c.roundRect(px, sy - ih, iw, ih, 4); c.fill(); c.fillStyle = '#e9e0c866'; c.fillRect(px + 2, sy - ih - 3, iw - 4, 5) } else { c.fillRect(px, sy - ih, iw, ih); if (cloth) { c.fillStyle = '#0003'; for (let k = 1; k < 5; k++) c.fillRect(px, sy - (ih * k) / 5, iw, 2) } } c.fillStyle = '#fff3'; c.fillRect(px + 1, sy - ih, 2, ih); c.fillStyle = '#0004'; c.fillRect(px + iw - 2, sy - ih, 2, ih); px += iw + 1.5 }
    c.fillStyle = '#4a3322'; c.fillRect(x, sy, w, 6); c.fillStyle = '#0006'; c.fillRect(x, sy + 6, w, 5)
  }
  if (rnd() < 0.75) { const kx = x + w * (0.3 + rnd() * 0.4), ky = y + h - 330; c.fillStyle = pick(['#d9d2c0', '#5f7f9c', '#8f4a3c', '#6c7d5a']); c.beginPath(); c.roundRect(kx - 38, ky + 44, 76, 150, 22); c.fill(); c.fillStyle = '#6e452e'; c.fillRect(kx - 9, ky + 26, 18, 26); c.beginPath(); c.ellipse(kx, ky + 12, 20, 25, 0, 0, 7); c.fill(); c.fillStyle = '#17110e'; c.beginPath(); c.ellipse(kx, ky + 1, 21, 17, 0, Math.PI, 0); c.fill() }
  const cy = y + h - 215, v = c.createLinearGradient(0, cy - 80, 0, cy); s.rect(x + 2, cy, w - 4, 215, pick(['#6a452b', '#7d8689', '#54361f']), 0.5); c.fillStyle = '#c9b48a'; c.fillRect(x, cy - 6, w, 10); s.rect(x + 12, cy + 16, w - 24, 104, '#8fa3a3', 0.42, 0.6, 0.9); void v
  for (let r = 0; r < 2; r++) for (let px = x + 18; px < x + w - 26; px += 19) { c.fillStyle = jars ? pick(['#e8c98a', '#d98e45', '#f1e6cc', '#b5652e', '#caa05a']) : pick(sets); c.beginPath(); c.ellipse(px + 8, cy + 56 + r * 48, 8, 7 + rnd() * 3, 0, 0, 7); c.fill() } c.fillStyle = '#ffffff22'; c.fillRect(x + 12, cy + 16, w - 24, 12)
  const sh = c.createLinearGradient(0, y, 0, y + 70); sh.addColorStop(0, 'rgba(10,6,3,.7)'); sh.addColorStop(1, 'rgba(10,6,3,0)'); c.fillStyle = sh; c.fillRect(x, y, w, 70)
}
function shops(n: number) {
  const s = new Sheet('#8f8370'), top = 250
  for (let i = 0; i < 4; i++) {
    const x = i * BAY, [bn, en, bg, fg] = SHOPS[(n * 4 + i) % SHOPS.length], shut = rnd() < 0.24
    s.rect(x, 0, BAY, 34, '#b5a88f', 0.9); s.rect(x + 6, 40, BAY - 12, top - 58, bg, 0.9, 0, 0.8)
    s.c.strokeStyle = fg; s.c.lineWidth = 4; s.c.strokeRect(x + 14, 48, BAY - 28, top - 74); s.text(bn, x + BAY / 2, 118, 54, fg, HAND, 400, BAY - 44); s.text(en, x + BAY / 2, 186, 30, fg, BN, 700, BAY - 44)
    if (shut) { for (let q = top; q < S; q += 22) { s.rect(x + 12, q, BAY - 24, 15, '#6f7f8a', 0.45); s.rect(x + 12, q + 15, BAY - 24, 7, '#4b5963', 0.3) } s.rect(x + 100, S - 70, 56, 22, '#39434a', 0.5) } else {
      interior(s, x + 12, top, BAY - 24, S - top, (n * 4 + i) % SHOPS.length)
    }
    s.rect(x - 9, 34, 18, S, '#a3967f', 0.86)
  } s.rect(S - 9, 34, 9, S, '#a3967f', 0.86); s.drip(0, 0, S, 70, 0.4)
  return s
}
function gates() {
  const s = new Sheet('#c4b190'); s.rect(0, 0, S, 40, '#ddd1b5', 0.9); s.rect(0, S - 170, S, 170, '#8a4a3a', 0.6)
  for (let i = 0; i < 4; i++) { const x = i * BAY; if (i === 1) { s.rect(x + 34, 250, 188, S, '#e3d8bd', 0.75); s.rect(x + 50, 300, 156, S, '#2f5b45', 0.3); for (let k = 0; k < 2; k++) for (let q = 0; q < 3; q++) s.rect(x + 62 + k * 72, 330 + q * 220, 60, 190, '#234936', 0.2); s.arch(x + 34, 252, 188, '#e3d8bd', 0.75) } else { shutters(s, x + 78, 330, 100, 330, '#2f5b45', rnd() < 0.4); if (i === 3) { s.rect(x + 40, 720, 92, 120, '#f4efe2', 0.52); s.rect(x + 144, 736, 80, 104, '#e2b93b', 0.52); s.text('চলো', x + 86, 780, 40, '#c1272d', HAND, 400) } } }
  s.drip(0, 40, S, 260, 0.4); return s
}
function arcade() {
  const s = new Sheet('#efe9da')
  for (let i = 0; i < 4; i++) { const x = i * BAY; s.arch(x + 26, 330, BAY - 52, '#fffaf0', 0.8); s.arch(x + 40, 334, BAY - 80, '#3a3027', 0.05); s.rect(x + 40, 330, BAY - 80, S, '#3a3027', 0.05, 0, 0.7); const g = s.c.createLinearGradient(0, 230, 0, S); g.addColorStop(0, '#5f4a33'); g.addColorStop(1, '#2a221c'); s.c.fillStyle = g; s.c.fillRect(x + 40, 330, BAY - 80, S); s.rect(x + 84, 460, 88, 380, '#b98b4a', 0.1, 0.5, 1); s.rect(x - 18, 300, 36, S, '#f7f2e6', 0.9); s.rect(x - 26, 300, 52, 24, '#fffaf0', 0.98); s.rect(x - 26, S - 60, 52, 60, '#d8d0bd', 0.98) }
  s.rect(S - 18, 300, 18, S, '#f7f2e6', 0.9); s.rect(0, 0, S, 46, '#fffaf0', 0.95); s.rect(0, 60, S, 10, '#d5ccb8', 0.7); s.drip(0, 46, S, 110, 0.25); return s
}
function roof() { const s = new Sheet('#8d857a'); s.grime(noiseCanvas(256, 6, (v) => { const g = 120 + v * 135; return [g, g * 0.97, g * 0.92, 255] }), 0.9); return s }

// ---------- buildings drawn after photographs ----------
// Rows run from the top: 0 is the third storey up, 1 the second, 2 the first. Taller buildings repeat them.
const OWN_GRIME = [0.35, 0.25, 0.8, 0.8, 0.95, 0.45, 0.7, 0.3, 0.4, 0.4, 0.3, 0.65, 0.35, 0.18], ROW = (j: number) => j * FLOOR
function opening(s: Sheet, x: number, y: number, w: number, h: number, frame: string, leaf: string, arched = false, dark = '#1f262b') {
  if (arched) { s.arch(x - 9, y, w + 18, frame, 0.72); s.arch(x, y, w, leaf, 0.3) }
  s.rect(x - 9, y - (arched ? 0 : 9), w + 18, h + (arched ? 9 : 18), frame, 0.7); s.rect(x, y, w, h, leaf, 0.34); s.rect(x + 7, y + 7, w - 14, h - 14, dark, 0.16, 1, 1)
  s.rect(x + w / 2 - 3, y, 6, h, leaf, 0.36); for (const k of [0.36, 0.7]) s.rect(x, y + h * k, w, 6, leaf, 0.36)
}
function balusters(s: Sheet, x: number, y: number, w: number, h: number, col: string, gap = '#6b6252') {
  s.rect(x, y, w, h, gap, 0.35); for (let k = 0; k < w / 13; k++) s.rect(x + 3 + k * 13, y + 5, 7, h - 8, col, 0.72); s.rect(x - 4, y - 7, w + 8, 10, col, 0.92); s.rect(x - 4, y + h - 3, w + 8, 9, col, 0.9)
}
function band(s: Sheet, y: number, h: number, col: string, up = 0.92) { s.rect(0, y, S, h, col, up); s.rect(0, y + h, S, 5, '#0003', 0.45); s.drip(0, y + h, S, 60, 0.18) }
/** Coursed stone: thin shadow lines all the way up. */
function courses(s: Sheet, step: number) { for (let y = 0; y < S; y += step) s.rect(0, y, S, 3, 'rgba(90,76,52,.28)', 0.42) }
function park() {
  const s = new Sheet('#ece3cf'), cream = '#f7f1e2', red = '#6f1d22', gold = '#c39a45'; courses(s, 38)
  for (const g of [0, S / 2]) {
    for (let k = 0; k < 3; k++) {
      const x = g + 112 + k * 124, w = 74
      opening(s, x, ROW(2) + 118, w, 168, cream, red, true); s.rect(x + w / 2 - 8, ROW(2) + 74, 16, 30, cream, 0.85)
      opening(s, x, ROW(1) + 96, w, 142, cream, red); balusters(s, x - 8, ROW(1) + 246, w + 16, 52, cream)
      opening(s, x, ROW(0) + 142, w, 122, cream, red, true); s.c.fillStyle = '#b9ab8c'; s.c.beginPath(); s.c.arc(x + w / 2, 62, 13, 0, 7); s.c.fill()
    }
    s.rect(g - 40, 0, 80, S, cream, 0.8); if (!g) s.rect(S - 40, 0, 40, S, cream, 0.8)
    for (const x of [g + 52, g + S / 2 - 82]) { s.rect(x, ROW(1) + 52, 30, FLOOR * 2 - 96, cream, 0.88); s.rect(x - 7, ROW(1) + 36, 44, 34, gold, 0.95); s.rect(x - 7, S - 52, 44, 26, cream, 0.95) }
  }
  band(s, 0, 24, cream); band(s, ROW(1) - 34, 30, cream); band(s, ROW(1) + 2, 16, cream, 0.8); band(s, ROW(2) + 8, 14, cream, 0.8); band(s, S - 24, 24, cream); return s
}
function metropolitan() {
  const s = new Sheet('#efe9da'), cream = '#fbf7ec', gold = '#c99f3f', wood = '#4f3423'; courses(s, 46)
  for (let i = 0; i < 4; i++) {
    const x = i * BAY, m = x + BAY / 2
    opening(s, m - 50, ROW(2) + 122, 100, 176, cream, '#33594c', true); s.rect(m - 10, ROW(2) + 62, 20, 34, gold, 0.92)
    for (const k of [-1, 1]) opening(s, m + k * 42 - 27, ROW(1) + 92, 54, 150, cream, wood); s.rect(m - 88, ROW(1) + 62, 176, 14, cream, 0.92); balusters(s, m - 84, ROW(1) + 256, 168, 46, cream)
    s.arch(m - 84, 156, 168, cream, 0.84); s.arch(m - 70, 158, 140, '#3b3128', 0.06); s.rect(m - 84, 156, 168, 160, cream, 0.84); s.rect(m - 70, 156, 140, 160, '#3b3128', 0.06, 0, 0.35); s.rect(m - 34, 178, 68, 90, '#5b4330', 0.12, 0.6, 1); balusters(s, m - 74, 260, 148, 50, cream)
    s.rect(x - 24, 0, 48, S, cream, 0.86); if (!i) s.rect(S - 24, 0, 24, S, cream, 0.86)
    for (const j of [0, 1, 2]) for (const q of i ? [x] : [x, S]) { s.rect(q - 30, ROW(j) + 48, 60, 26, gold, 0.96); s.rect(q - 32, ROW(j) + 74, 64, 8, cream, 0.98) }
  }
  band(s, 0, 30, cream); band(s, ROW(1) - 14, 28, cream); band(s, ROW(2) - 14, 30, cream); band(s, S - 16, 16, cream); return s
}
function queens() {
  const s = new Sheet('#d3cfc2'), trim = '#e3dfd2'; courses(s, 57)
  for (let j = 0; j < 3; j++) for (let i = 0; i < 4; i++) {
    const m = i * BAY + BAY / 2, y = ROW(j)
    for (const k of [-1, 1]) opening(s, m + k * 46 - 34, y + 92, 68, 170, trim, rnd() < 0.7 ? '#566159' : '#8f8d80', false, rnd() < 0.2 ? '#59605c' : '#23292c')
    s.rect(m - 98, y + 66, 196, 14, trim, 0.9); s.rect(m - 92, y + 276, 184, 13, trim, 0.86); if (rnd() < 0.3) acUnit(s, m + 14, y + 236)
    if (j === 1) { s.c.fillStyle = '#b5b0a1'; s.c.beginPath(); s.c.ellipse(i * BAY + (i ? 0 : 6), y + 150, 15, 26, 0, 0, 7); s.c.fill() }
  }
  for (let i = 0; i <= 4; i++) s.rect(i * BAY - 15, 0, 30, S, null, 0.7); band(s, 0, 36, trim, 0.98); band(s, ROW(1) - 6, 13, trim, 0.8); band(s, ROW(2) - 6, 13, trim, 0.8); s.drip(0, 40, S, 260, 0.45); return s
}
function stephen() {
  const s = new Sheet('#d6b566'), trim = '#c9bb96', dark = '#6d6a60'
  for (let i = 0; i < 4; i++) {
    const x = i * BAY, m = x + BAY / 2
    for (const y of [ROW(0) + 104, ROW(1) + 70]) { s.rect(m - 88, y, 176, 156, '#35332c', 0.12); for (let k = 0; k < 3; k++) s.rect(m - 82 + k * 56, y + 6, 50, 144, pick(['#2a3a42', '#3c4a4a', '#6f7c7a', '#23292c']), 0.18, 1, 1); if (rnd() < 0.5) acUnit(s, m - 30, y + 116); s.rect(m - 96, y + 158, 192, 12, trim, 0.85) }
    s.rect(x - 22, ROW(0) + 66, 44, FLOOR * 2 - 110, '#dcc284', 0.94); if (!i) s.rect(S - 22, ROW(0) + 66, 22, FLOOR * 2 - 110, '#dcc284', 0.94); for (const q of i ? [x] : [x, S]) { s.rect(q - 31, ROW(0) + 52, 62, 30, trim, 0.98); s.rect(q - 31, ROW(1) + 280, 62, 34, trim, 0.98) }
    opening(s, m - 40, ROW(2) + 84, 80, 170, trim, dark); s.rect(m - 60, ROW(2) + 60, 120, 14, trim, 0.9)
  }
  band(s, 0, 42, '#9d937c', 0.99); band(s, ROW(2) - 6, 20, trim); balusters(s, 0, S - 50, S, 44, '#b5aa8c'); s.drip(0, 40, S, 420, 0.7); s.drip(0, ROW(2), S, 260, 0.5); return s
}
function stephenTop() {
  const s = new Sheet('#a59b87')
  eachBay((x, y, i, j) => { const w = j === 2 ? 128 : 88; s.rect(x + 128 - w / 2 - 8, y + 104, w + 16, 122, '#8b8271', 0.42); s.rect(x + 128 - w / 2, y + 112, w, 106, rnd() < 0.35 ? '#14130f' : '#2a3134', 0.12, 1, 1); if (rnd() < 0.7) { s.rect(x + 128 - 3, y + 112, 6, 106, '#6a675d', 0.3); s.rect(x + 128 - w / 2, y + 160, w, 5, '#6a675d', 0.3) } if (rnd() < 0.18) acUnit(s, x + 104, y + 226); void i })
  s.rect(498, 0, 11, S, '#5a5a50', 0.85); band(s, 0, 16, '#8c8471'); band(s, ROW(2) - 4, 18, '#8c8471'); s.drip(0, 14, S, 380, 0.8); s.drip(0, ROW(2) + 14, S, 260, 0.7); return s
}
function asiatic() {
  const s = new Sheet('#e8cf98'), red = '#a5402c', green = '#2d5f4b'
  for (let i = 0; i < 4; i++) {
    const m = i * BAY + BAY / 2, y = ROW(1) + 150; s.arch(m - 62, y, 124, '#f0deb2', 0.72); s.arch(m - 46, y, 92, '#24342e', 0.24); s.rect(m - 62, y, 124, 300, '#f0deb2', 0.66)
    for (const k of [-1, 1]) { const x = m + (k < 0 ? -46 : 2); s.rect(x, y, 44, 300, green, 0.42); for (let q = 6; q < 294; q += 9) s.rect(x + 5, y + q, 34, 4, '#1c4033', 0.3) }
    s.rect(m - 34, ROW(1) + 46, 68, 34, red, 0.42); s.rect(i * BAY - 8, ROW(1) + 24, 16, FLOOR * 2, '#efdcae', 0.6)
  }
  band(s, ROW(1), 20, red, 0.99); band(s, ROW(1) + 24, 9, '#f1e2bb', 0.8); band(s, S - 34, 20, red, 0.95); return s
}
function society() {
  const s = new Sheet('#dcd8cc'), red = '#9b4a37'
  for (let i = 0; i < 4; i++) {
    const x = i * BAY; for (const j of [1, 2]) { s.rect(x + 46, ROW(j) + 92, 164, 168, '#b9b4a6', 0.4); for (let k = 0; k < 2; k++) s.rect(x + 54 + k * 78, ROW(j) + 100, 70, 152, pick(['#263238', '#36444a']), 0.16, 1, 1) }
    s.rect(x - 15, ROW(0) + 96, 30, S, red, 0.92); if (!i) s.rect(S - 15, ROW(0) + 96, 15, S, red, 0.92)
    s.rect(x + 15, 112, BAY - 30, 212, '#4b4841', 0.12, 0.3, 0.6); for (let k = 0; k < 9; k++) s.rect(x + 22 + k * 25, 112, 11, 212, '#d6d1c3', 0.85)
  }
  band(s, 0, 88, '#8a4d35', 0.99); for (let k = 0; k < 40; k++) s.rect(rnd() * S, rnd() * 80, 20 + rnd() * 70, 5 + rnd() * 9, pick(['#6b3826', '#a86a48', '#5c3427']), 0.97); band(s, ROW(1) - 20, 22, red, 0.94); band(s, ROW(2) - 8, 14, red, 0.9); s.drip(0, 88, S, 240, 0.7); return s
}
function tata() {
  const s = new Sheet('#2b2b2a'); eachBay((x, y) => { for (let k = 0; k < 2; k++) s.rect(x + 4 + k * 128, y + 70, 120, 190, pick(['#26343c', '#2c3c43', '#1f2b31']), 0.12, 1, 1); s.rect(x, y + 262, BAY, 78, '#4d4a43', 0.25) })
  for (let k = 0; k < 16; k++) s.rect(k * 64 - 6, 0, 13, S, '#c9c3b3', 0.98); return s
}
/** Row 0 is the open arcade at street level; rows 1 and 2 make one tall storey above it. */
function museum() {
  const s = new Sheet('#e4e1d7'), white = '#f3f1ea', shade = '#cfcbbf'
  for (let i = 0; i < 4; i++) {
    const x = i * BAY, m = x + BAY / 2, y = ROW(1) + 190
    s.arch(m - 92, 128, 184, white, 0.8); s.arch(m - 76, 130, 152, '#2f2c27', 0.05); s.rect(m - 76, 128, 152, FLOOR - 128, '#2f2c27', 0.05, 0, 0.4)
    const g = s.c.createLinearGradient(0, 90, 0, FLOOR); g.addColorStop(0, '#514b41'); g.addColorStop(1, '#24211d'); s.c.fillStyle = g; s.c.fillRect(m - 76, 128, 152, FLOOR - 128)
    s.rect(m - 34, 178, 68, FLOOR - 178, '#6d6456', 0.1); s.rect(m - 76, FLOOR - 62, 152, 5, '#23272a', 0.3); for (let k = 0; k < 12; k++) s.rect(m - 73 + k * 13, FLOOR - 70, 4, 70, '#23272a', 0.3)
    s.rect(m - 98, 122, 26, 12, white, 0.95); s.rect(m + 72, 122, 26, 12, white, 0.95)
    s.arch(m - 72, y, 144, white, 0.78); s.arch(m - 54, y, 108, '#4c5558', 0.26); for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; s.c.strokeStyle = '#eceae2'; s.c.lineWidth = 5; s.c.beginPath(); s.c.moveTo(m, y); s.c.lineTo(m - Math.cos(a) * 54, y - Math.sin(a) * 45); s.c.stroke() }
    s.rect(m - 72, y, 144, 330, white, 0.74); s.rect(m - 54, y + 4, 108, 318, '#dcdace', 0.4); s.rect(m - 2, y, 4, 322, shade, 0.2); for (let q = 14; q < 312; q += 10) { s.rect(m - 47, y + q, 41, 4, '#b5b1a4', 0.3); s.rect(m + 6, y + q, 41, 4, '#b5b1a4', 0.3) }
    if (rnd() < 0.3) s.rect(m + 4, y + 90, 48, 130, '#2b3032', 0.15, 1, 1)
    for (const q of i ? [x] : [x, S]) { s.rect(q - 24, ROW(1) + 100, 48, 470, white, 0.9); for (const d of [-13, 0, 13]) s.rect(q + d - 2, ROW(1) + 130, 4, 420, shade, 0.7); s.rect(q - 34, ROW(1) + 84, 68, 32, white, 0.98); s.rect(q - 32, ROW(1) + 560, 64, 26, white, 0.98) }
    balusters(s, x + 30, S - 96, BAY - 60, 62, white, '#8a867a')
  }
  band(s, ROW(1), 26, white, 0.99); band(s, ROW(1) + 34, 12, white, 0.85); for (let k = 0; k < 48; k++) s.rect(k * (S / 48), ROW(1) + 48, 11, 16, white, 0.92); band(s, S - 24, 24, white, 0.96); band(s, 0, 26, white, 0.96); return s
}
/** Red brick Gothic. Only row 2 is used: one tall storey over the shops. */
function market() {
  const s = new Sheet('#a83c28'), white = '#f0eadb'
  for (let y = 0; y < S; y += 9) { s.rect(0, y, S, 2, 'rgba(70,22,14,.35)', 0.44); for (let x = (y / 9) % 2 ? 0 : 11; x < S; x += 22) if (rnd() < 0.5) s.rect(x, y + 2, 20, 7, pick(['#b5452e22', '#7d291b33', '#c4583c22']), 0.52) }
  for (const j of [0, 1, 2]) for (let i = 0; i < 2; i++) {
    const m = i * BAY * 2 + BAY, y = ROW(j) + 250
    s.arch(m - 172, y + 34, 344, white, 0.86); s.arch(m - 128, y + 34, 256, '#27483a', 0.3); s.rect(m - 172, y + 30, 44, 30, white, 0.86); s.rect(m + 128, y + 30, 44, 30, white, 0.86); for (let k = -3; k < 4; k++) s.rect(m + k * 34 - 3, y - 56 + Math.abs(k) * 13, 6, 88 - Math.abs(k) * 13, '#173026', 0.36)
    s.rect(i * BAY * 2 - 22, ROW(j), 44, FLOOR, '#9a3323', 0.86); if (!i) s.rect(S - 22, ROW(j), 22, FLOOR, '#9a3323', 0.86); for (let k = 0; k < 8; k++) s.rect(m - 210 + k * 56, ROW(j) + 78, 26, 9, white, 0.7)
    band(s, ROW(j), 16, '#8f2f20', 0.95); band(s, ROW(j) + 52, 8, white, 0.8); band(s, ROW(j) + FLOOR - 16, 16, white, 0.9)
  }
  return s
}

export const LAYER = { ochre: 0, white: 1, brick: 2, deco: 3, flats: 4, office: 5, glass: 6, blank: 7, shops: 8, gates: 12, arcade: 13, roof: 14, park: 15, metropolitan: 16, queens: 17, stephen: 18, stephenTop: 19, asiatic: 20, society: 21, tata: 22, museum: 23, market: 24, tower: 25, raw: 26, villa: 27, itpark: 28 }

function normals(h: CanvasRenderingContext2D, n: number, strength: number) {
  const t = ctx(n, n); t.drawImage(h.canvas, 0, 0, n, n); const d = t.getImageData(0, 0, n, n).data, out = new Uint8Array(n * n * 2)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const at = (a: number, b: number) => d[(((b + n) % n) * n + ((a + n) % n)) * 4] / 255, dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 2
    out[i] = (dx / l) * 127 + 128; out[i + 1] = (-dy / l) * 127 + 128
  }
  return out
}
function arrays(sheets: Sheet[], strength: number, aniso: number) {
  const n = 512, col = new Uint8Array(S * S * 4 * sheets.length), nm = new Uint8Array(n * n * 4 * sheets.length)
  sheets.forEach((s, k) => {
    col.set(s.c.getImageData(0, 0, S, S).data, k * S * S * 4)
    const m = ctx(n, n); m.drawImage(s.m.canvas, 0, 0, n, n); const md = m.getImageData(0, 0, n, n).data, no = normals(s.h, n, strength), o = k * n * n * 4
    for (let i = 0; i < n * n; i++) { nm[o + i * 4] = no[i * 2]; nm[o + i * 4 + 1] = no[i * 2 + 1]; nm[o + i * 4 + 2] = md[i * 4]; nm[o + i * 4 + 3] = md[i * 4 + 1] }
  })
  return [col, nm].map((d, i) => {
    const t = new THREE.DataArrayTexture(d, i ? n : S, i ? n : S, sheets.length)
    t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso
    if (!i) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t
  })
}

export function facades(aniso: number) {
  reseed(11)
  const stain = noiseCanvas(512, 5, (v) => { const g = 90 + Math.min(1, v * 1.5) * 165; return [g, g * 0.985, g * 0.95, 255] })
  const list = [colonial('#dcb877', '#efe3c4', '#2f6b4c', true), colonial('#e6dfcd', '#f6f1e4', '#2c6a55', false), colonial('#a84f3a', '#eadfc8', '#35614f', true), deco(), flats(), office(), glass(), blank(), shops(0), shops(1), shops(2), shops(3), gates(), arcade(), roof(), park(), metropolitan(), queens(), stephen(), stephenTop(), asiatic(), society(), tata(), museum(), market(), tower(), rawBrick(), villa(), itPark()]
  list.forEach((s, i) => { if (i !== 6) s.grime(stain, i >= 8 && i < 12 ? 0.35 : i > 14 ? OWN_GRIME[i - 15] : i === 5 ? 0.45 : i === 4 ? 0.55 : i === 7 ? 0.6 : 0.66) })
  return arrays(list, 3.2, aniso)
}

export function grounds(aniso: number) {
  reseed(23)
  const speck = (s: Sheet, n: number, cols: string[], r: number) => { for (let i = 0; i < n; i++) { s.c.fillStyle = pick(cols); s.c.fillRect(rnd() * S, rnd() * S, r * (0.5 + rnd()), r * (0.5 + rnd())) } }
  const relief = (s: Sheet, cells: number) => { s.h.globalCompositeOperation = 'overlay'; s.h.drawImage(noiseCanvas(S / 2, cells, (v) => { const g = v * 255; return [g, g, g, 255] }), 0, 0, S, S); s.h.globalCompositeOperation = 'source-over' }
  const tar = new Sheet('#77736b'); speck(tar, 60000, ['#827e76', '#69665f', '#8d8a82', '#605d57'], 2)
  for (let i = 0; i < 7; i++) { const x = rnd() * 800, y = rnd() * 800; tar.c.fillStyle = pick(['#55534f66', '#7f7b7244', '#4a494666']); tar.c.fillRect(x, y, 90 + rnd() * 200, 60 + rnd() * 160) }
  for (let i = 0; i < 16; i++) { let x = rnd() * S, y = rnd() * S; for (const c of [tar.c, tar.h]) { c.strokeStyle = c === tar.c ? '#3a3936aa' : '#404040'; c.lineWidth = 2 } tar.c.beginPath(); tar.h.beginPath(); tar.c.moveTo(x, y); tar.h.moveTo(x, y); let a = rnd() * 7; for (let k = 0; k < 14; k++) { a += rnd() - 0.5; x += Math.cos(a) * 18; y += Math.sin(a) * 18; tar.c.lineTo(x, y); tar.h.lineTo(x, y) } tar.c.stroke(); tar.h.stroke() }
  relief(tar, 128); tar.grime(noiseCanvas(256, 4, (v) => { const g = 170 + v * 85; return [g, g, g * 0.98, 255] }), 0.8)
  const pave = new Sheet('#9d9486'); const q = S / 8
  for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const l = 48 + rnd() * 12, tone = (i + j) % 2 ? `hsl(12 ${22 + rnd() * 8}% ${l - 6}%)` : `hsl(42 10% ${l + 4}%)`; pave.rect(i * q + 2, j * q + 2, q - 4, q - 4, tone, 0.55 + rnd() * 0.06); for (let k = 1; k < 3; k++) { pave.rect(i * q + (q * k) / 3, j * q + 2, 3, q - 4, '#0002', 0.45); pave.rect(i * q + 2, j * q + (q * k) / 3, q - 4, 3, '#0002', 0.45) } }
  speck(pave, 9000, ['#7d756899', '#b7ae9c88', '#5f584e88'], 4); pave.grime(noiseCanvas(256, 5, (v) => { const g = 110 + Math.min(1, v * 1.4) * 145; return [g, g * 0.98, g * 0.93, 255] }), 0.8)
  const grass = new Sheet('#77793f'); grass.c.drawImage(noiseCanvas(512, 7, (v) => [150 + v * 40, 134 + v * 30, 84, Math.max(0, Math.min(255, (v - 0.46) * 1500))]), 0, 0, S, S)
  for (let i = 0; i < 26000; i++) { const x = rnd() * S, y = rnd() * S, l = 5 + rnd() * 11, a = rnd() * 7; grass.c.strokeStyle = `hsla(${62 + rnd() * 34} ${26 + rnd() * 24}% ${24 + rnd() * 24}% / .75)`; grass.c.lineWidth = 1.6; grass.c.beginPath(); grass.c.moveTo(x, y); grass.c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); grass.c.stroke() } relief(grass, 90)
  const dirt = new Sheet('#93836b'); speck(dirt, 24000, ['#a3937a', '#7f705b', '#b5a68c', '#6d604e'], 5); relief(dirt, 40); dirt.grime(noiseCanvas(256, 6, (v) => { const g = 140 + v * 115; return [g, g * 0.98, g * 0.93, 255] }), 0.9)
  return arrays([tar, pave, grass, dirt], 1.6, aniso)
}

export const SIGNS = SHOPS
/** Hanging boards and nameplates in a 4 by 8 grid, first cell left plain white. Below them, six big hoardings and eight road signs. */
export function signAtlas(streets: [string, string][]) {
  const c = ctx(2048, 4096); reseed(5); c.fillStyle = '#fff'; c.fillRect(0, 0, 2048, 4096); c.textAlign = 'center'; c.textBaseline = 'middle'
  const cell = (i: number, f: (w: number, h: number) => void) => { c.save(); c.translate((i % 4) * 512, Math.floor(i / 4) * 256); c.beginPath(); c.rect(0, 0, 512, 256); c.clip(); f(512, 256); c.restore() }
  for (let i = 0; i < 16; i++) cell(i + 1, (w, h) => {
    const [bn, en, bg, fg] = SHOPS[i]; c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 7; c.strokeRect(12, 12, w - 24, h - 24)
    c.font = `400 86px ${HAND}`; c.fillStyle = '#0006'; c.fillText(bn, w / 2 + 5, 105, w - 60); c.fillStyle = fg; c.fillText(bn, w / 2, 100, w - 60); c.font = `700 44px ${BN}`; c.fillText(en, w / 2, 192, w - 60)
  })
  streets.slice(0, 12).forEach(([en, bn], i) => cell(i + 17, (w, h) => {
    c.fillStyle = '#123f8c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 8; c.strokeRect(14, 14, w - 28, h - 28); c.fillStyle = '#fff'
    c.font = `600 78px ${BN}`; c.fillText(bn, w / 2, 96, w - 60); c.font = `700 50px ${BN}`; c.fillText(en, w / 2, 182, w - 60)
  }))
  cell(29, (w, h) => { c.fillStyle = '#f3efe2'; c.fillRect(0, 0, w, h); c.fillStyle = '#c1272d'; c.font = `400 104px ${HAND}`; c.fillText('শুভ বড়দিন', w / 2, 100, w - 40); c.fillStyle = '#14532d'; c.font = `700 46px ${BN}`; c.fillText('Merry Christmas, Park Street', w / 2, 194, w - 50) })
  cell(30, (w, h) => { c.fillStyle = '#1b4f9c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = `800 100px ${BN}`; c.fillText('মেট্রো', w / 2, 90, w - 60); c.font = `800 72px ${BN}`; c.fillText('METRO', w / 2, 182, w - 60) })
  cell(31, (w, h) => { c.fillStyle = '#7b2d1c'; c.fillRect(0, 0, w, h); c.fillStyle = '#ffe9b8'; c.font = `400 120px ${HAND}`; c.fillText('চা  ₹১০', w / 2, 128, w - 60) })
  // Hoardings, all for things that do not exist.
  const board = (i: number, f: (w: number, h: number) => void) => { c.save(); c.translate((i % 2) * 1024, 2048 + Math.floor(i / 2) * 512); c.beginPath(); c.rect(0, 0, 1024, 512); c.clip(); f(1024, 512); c.restore() }
  const write = (s: string, x: number, y: number, size: number, col: string, font = BN, weight = 800, max = 900) => { c.font = `${weight} ${size}px ${font}`; c.fillStyle = col; c.fillText(s, x, y, max) }
  board(0, (w, h) => { // sarees
    const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#8e1150'); g.addColorStop(1, '#d4326b'); c.fillStyle = g; c.fillRect(0, 0, w, h)
    for (let k = 0; k < 9; k++) { c.beginPath(); c.moveTo(620 + k * 46, -10); c.bezierCurveTo(560 + k * 40, 180, 760 + k * 30, 300, 640 + k * 52, 530); c.lineTo(700 + k * 52, 530); c.bezierCurveTo(820 + k * 30, 300, 610 + k * 40, 180, 668 + k * 46, -10); c.fillStyle = ['#f6c343', '#b3202a', '#0f7a6c', '#f4ead2', '#5b1a6b'][k % 5]; c.globalAlpha = 0.9; c.fill(); c.globalAlpha = 1; c.strokeStyle = '#f9dc8c'; c.lineWidth = 5; c.stroke() }
    c.textAlign = 'left'; write('কমলা শাড়ি', 56, 190, 138, '#fff4dc', HAND, 400, 560); write('পুজোর সাজ, মায়ের আঁচল', 60, 310, 52, '#ffd98a', BN, 600, 540); write('Kamala Sarees', 60, 420, 58, '#fff', BN, 700, 540); c.textAlign = 'center' })
  board(1, (w, h) => { // tea
    c.fillStyle = '#f3e3bd'; c.fillRect(0, 0, w, h); c.fillStyle = '#2f6b45'; for (let k = 0; k < 7; k++) { c.beginPath(); c.moveTo(0, 330 + k * 30); for (let x = 0; x <= w; x += 32) c.lineTo(x, 330 + k * 30 + Math.sin(x * 0.012 + k) * 26); c.lineTo(w, h); c.lineTo(0, h); c.globalAlpha = 0.45; c.fill() } c.globalAlpha = 1
    c.fillStyle = '#b5623a'; c.beginPath(); c.moveTo(730, 190); c.lineTo(940, 190); c.lineTo(900, 420); c.lineTo(770, 420); c.fill(); c.fillStyle = '#8a4526'; c.beginPath(); c.ellipse(835, 190, 105, 26, 0, 0, 7); c.fill(); c.fillStyle = '#c98945'; c.beginPath(); c.ellipse(835, 194, 88, 18, 0, 0, 7); c.fill(); c.strokeStyle = '#ffffffb0'; c.lineWidth = 12; c.lineCap = 'round'; for (const x of [795, 840, 885]) { c.beginPath(); c.moveTo(x, 150); c.bezierCurveTo(x - 34, 110, x + 34, 80, x, 30); c.stroke() }
    c.textAlign = 'left'; write('এক চুমুকে সকাল', 56, 170, 116, '#7b2d1c', HAND, 400, 640); write('চা ঘর', 60, 300, 92, '#1f4d33', BN, 800, 600); write('Cha Ghor leaf tea', 60, 410, 54, '#1f4d33', BN, 600, 600); c.textAlign = 'center' })
  board(2, (w, h) => { // jewellers
    c.fillStyle = '#3d0a20'; c.fillRect(0, 0, w, h); for (let r = 0; r < 4; r++) for (let k = 0; k <= 26 - r * 4; k++) { const a = Math.PI * (0.12 + (0.76 * k) / (26 - r * 4)), q = 250 - r * 44; c.fillStyle = k % 3 ? '#e9bd55' : '#f6e2a4'; c.beginPath(); c.arc(270 + Math.cos(a) * q, 90 + Math.sin(a) * q * 1.2, 13 - r * 2, 0, 7); c.fill() } c.fillStyle = '#c1272d'; c.beginPath(); c.arc(270, 402, 24, 0, 7); c.fill()
    write('শান্তি জুয়েলার্স', 720, 180, 96, '#f6d886', HAND, 400, 540); write('মজুরিতে ২০% ছাড়', 720, 300, 60, '#fff', BN, 700, 520); write('Shanti Jewellers, Bowbazar', 720, 400, 40, '#e9bd55', BN, 600, 520) })
  board(3, (w, h) => { // flats
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#4f9ccf'); g.addColorStop(1, '#d9eef7'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let k = 0; k < 5; k++) { const x = 560 + k * 92, top = [150, 70, 110, 40, 130][k]; c.fillStyle = ['#f4efe4', '#e9d8c4', '#f7f3ea'][k % 3]; c.fillRect(x, top, 76, h); c.fillStyle = '#3f6f8f'; for (let y = top + 16; y < h - 40; y += 24) for (let q = 0; q < 3; q++) c.fillRect(x + 9 + q * 22, y, 14, 13) } c.fillStyle = '#3f8a4f'; c.fillRect(0, h - 46, w, 46)
    c.textAlign = 'left'; write('গঙ্গাতীর আবাসন', 44, 150, 92, '#0d3558', BN, 800, 500); write('২ ও ৩ বেডরুমের ফ্ল্যাট', 48, 250, 50, '#0d3558', BN, 600, 490); write('Gangateer Residency', 48, 340, 46, '#a3232b', BN, 700, 490); c.textAlign = 'center' })
  board(4, (w, h) => { // helmets
    c.fillStyle = '#1b4f9c'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.fillRect(0, h - 90, w, 90); c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(190, 240, 130, Math.PI, 0); c.lineTo(320, 300); c.lineTo(250, 300); c.lineTo(236, 250); c.lineTo(60, 250); c.fill(); c.fillStyle = '#123'; c.fillRect(200, 214, 112, 44); write('হেলমেট পরুন,', 660, 130, 104, '#fff', BN, 800, 640); write('বাড়ি ফিরুন', 660, 260, 104, '#ffd23f', BN, 800, 640); write('Wear a helmet. Get home.', w / 2, h - 44, 54, '#1b4f9c', BN, 800) })
  board(5, (w, h) => { // winter fair
    c.fillStyle = '#e8b52c'; c.fillRect(0, 0, w, h); for (let k = 0; k < 24; k++) { c.fillStyle = ['#c1272d', '#1f6f8b', '#fff', '#2f7d55'][k % 4]; c.beginPath(); c.moveTo(k * 44, 0); c.lineTo(k * 44 + 44, 0); c.lineTo(k * 44 + 22, 58); c.fill() } write('শীতের মেলা', w / 2, 190, 170, '#9e1b22', HAND, 400); write('বই, গান আর নলেন গুড়', w / 2, 330, 70, '#2a1a10', BN, 700); write('Winter fair, all of January', w / 2, 430, 54, '#1f4d6b', BN, 700) })
  const guide = (i: number, bn: string, en: string) => cell(56 + i, (w, h) => { c.fillStyle = '#0b6b3a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 6; c.strokeRect(12, 12, w - 24, h - 24); c.lineWidth = 16; c.beginPath(); c.moveTo(72, 196); c.lineTo(72, 72); c.moveTo(40, 106); c.lineTo(72, 66); c.lineTo(104, 106); c.stroke(); write(bn, 306, 92, 76, '#fff', BN, 700, 370); write(en, 306, 178, 60, '#fff', BN, 700, 370) })
  ;[['পার্ক সার্কাস', 'Park Circus'], ['এসপ্ল্যানেড', 'Esplanade'], ['সায়েন্স সিটি', 'Science City'], ['বিমানবন্দর', 'Airport'], ['সল্টলেক', 'Salt Lake'], ['নিউ টাউন', 'New Town']].forEach(([a, b], i) => guide(i, a, b))
  cell(62, (w, h) => { c.fillStyle = '#1d6fb8'; c.fillRect(0, 0, w, h); write('মা', w / 2, h / 2 + 8, 210, '#fff', BN, 800) })
  cell(63, (w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.strokeStyle = '#c1272d'; c.lineWidth = 26; c.beginPath(); c.arc(128, 128, 96, 0, 7); c.stroke(); write('40', 128, 134, 104, '#111', BN, 800, 150); write('ধীরে চলুন', 380, 128, 62, '#1b3f86', BN, 800, 230) })
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.flipY = false; return t
}
export const signUV = (i: number) => { const x = (i % 4) / 4, y = Math.floor(i / 4) / 16, e = 0.003; return [x + e, y + 0.0625 - e / 2, x + 0.25 - e, y + e / 2] }
/** The six big hoardings, two across, on the lower half of the sheet. */
export const boardUV = (i: number) => { const x = (i % 2) / 2, y = 0.5 + Math.floor((i % 6) / 2) / 8, e = 0.002; return [x + e, y + 0.125 - e, x + 0.5 - e, y + e] }
/** Green direction boards and small road signs, below them. */
export const guideUV = (i: number) => signUV(56 + i)

export function leafCard(kind: 'broad' | 'needle' | 'palm') {
  reseed(kind.length * 7); const n = 256, c = ctx(n, n)
  for (let i = 0; i < (kind === 'broad' ? 210 : 150); i++) {
    const a = rnd() * 7, r = Math.sqrt(rnd()) * n * 0.4, x = n / 2 + Math.cos(a) * r, y = n / 2 + Math.sin(a) * r; c.save(); c.translate(x, y); c.rotate(rnd() * 7)
    const l = 34 + rnd() * 36; c.fillStyle = `hsl(${78 + rnd() * 30} ${28 + rnd() * 22}% ${l}%)`
    if (kind === 'broad') { c.beginPath(); c.ellipse(0, 0, 12 + rnd() * 6, 5 + rnd() * 3, 0, 0, 7); c.fill() } else c.fillRect(-26, -1.2, 52, 2.4)
    c.restore()
  }
  const t = new THREE.CanvasTexture(c.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t
}
