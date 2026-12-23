// The list of what you can ride, with what each one is good at.
import { type KindId, KINDS } from '../core/bike'
import { CHARGE, PRICE, RANGE, TANK, THIRST } from '../sim/errands'

export const ORDER: KindId[] = ['cycle', 'jupiter', 'vino', 'vespa', 'ola']
const ABOUT: Record<KindId, { bn: string; line: string }> = {
  cycle: { bn: 'সাইকেল', line: 'Needs no petrol, and it is the only one you can eat phuchka from. Sprinting tires you out.' },
  jupiter: { bn: 'জুপিটার', line: 'A big boot. Parcels pay a quarter more, and the first knock does not spoil them.' },
  vino: { bn: 'ভিনো', line: 'Light and quick to turn. It sips petrol, and the police lose you much sooner.' },
  vespa: { bn: 'ভেসপা', line: 'The soft ride. Passengers pay half as much again and are hard to frighten.' },
  ola: { bn: 'ওলা', line: 'The fastest, and it outruns the police. Nobody hears it coming, so use the horn. Charges at petrol pumps.' },
}
const facts = (id: KindId): [string, string][] => {
  const k = KINDS[id], top: [string, string] = [`${Math.round(k.fast * 3.6)} km/h`, 'flat out']; if (k.power === 'legs') return [top, ['No limit', 'how far it goes'], ['Free', 'to run']]
  const far = k.power === 'battery' ? RANGE : TANK / THIRST / k.thirst, fill = k.power === 'battery' ? CHARGE : Math.round(TANK * PRICE); return [top, [`${Math.round(far)} km`, k.power === 'battery' ? 'on a full charge' : 'on a full tank'], [`₹${fill}`, k.power === 'battery' ? 'to charge it' : 'to fill it']]
}
export const portrait = (id: KindId) => `${import.meta.env.BASE_URL}models/ride-${id}.webp?v=${__PRINTS__.models}`
/** Fills the list. `pick` returns when the chosen one is ready to ride. */
export function garage(list: HTMLElement, pick: (id: KindId) => Promise<boolean>) {
  const all = new Map<KindId, HTMLButtonElement>()
  for (const id of ORDER) {
    const b = document.createElement('button'), im = document.createElement('img'), h = document.createElement('strong'), n = document.createElement('span'), p = document.createElement('p'), dl = document.createElement('dl'), s = document.createElement('em'); b.type = 'button'; im.src = portrait(id); im.width = 480; im.height = 320; im.alt = ''; im.loading = 'lazy'; h.textContent = KINDS[id].name; n.textContent = ABOUT[id].bn; n.lang = 'bn'; h.append(n); p.textContent = ABOUT[id].line
    for (const [v, k] of facts(id)) { const d = document.createElement('div'), t = document.createElement('dt'), w = document.createElement('dd'); t.textContent = k; w.textContent = v; d.append(t, w); dl.append(d) }
    b.append(im, h, p, dl, s); b.onclick = async () => { if ([...all.values()].some((q) => q.getAttribute('aria-busy'))) return; b.setAttribute('aria-busy', 'true'); s.textContent = 'Fetching it'; const ok = await pick(id); b.removeAttribute('aria-busy'); if (!ok) s.textContent = 'It did not arrive. Try again.' }; all.set(id, b); list.append(b)
  }
  return { show(now: KindId) { for (const [id, b] of all) { b.setAttribute('aria-pressed', String(id === now)); b.querySelector('em')!.textContent = id === now ? 'Riding this' : 'Ride this' } }, focus(now: KindId) { all.get(now)!.focus() } }
}
