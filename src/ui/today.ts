import type { KindId } from '../core/bike'
import { clock } from '../sim/race'

type Row = { name: string; ms: number }
export type Top = Record<KindId, Row[]>
const keep = (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window */ } }, kept = (k: string) => { try { return localStorage.getItem(k) } catch { return null } }

/** The shared scoreboard. Where there is no server for it, races still work and only your own best is kept. */
export class Scores {
  top: Top | null = null; state: 'waiting' | 'ready' | 'none' = 'waiting'
  private url = `${import.meta.env.BASE_URL}api/race`
  get name() { return kept('kolkata-name') ?? '' }
  private get id() { let v = kept('kolkata-id'); if (!v) { v = crypto.randomUUID(); keep('kolkata-id', v) } return v }
  best(day: string, kind: KindId) { try { const o = JSON.parse(kept('kolkata-best') ?? '{}'); return o.day === day && Number.isFinite(o[kind]) ? (o[kind] as number) : null } catch { return null } }
  record(day: string, kind: KindId, ms: number) { const was = this.best(day, kind); if (was !== null && was <= ms) return false; keep('kolkata-best', JSON.stringify({ day, cycle: this.best(day, 'cycle'), jupiter: this.best(day, 'jupiter'), [kind]: ms })); return true }
  private read(v: unknown) { const o = v as Partial<Top>; if (!Array.isArray(o?.cycle) || !Array.isArray(o?.jupiter)) throw new Error('unexpected'); this.top = { cycle: o.cycle, jupiter: o.jupiter }; this.state = 'ready' }
  async load() { try { const r = await fetch(this.url); if (!r.ok) throw new Error(); this.read(await r.json()) } catch { this.state = 'none' } }
  /** Sends a time. Returns your place, or what went wrong. */
  async send(day: string, kind: KindId, ms: number, name: string): Promise<{ rank?: number; error?: string }> {
    keep('kolkata-name', name)
    try { const r = await fetch(this.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day, kind, ms, name, id: this.id }) }), v = await r.json(); if (!r.ok) return { error: String(v.error ?? 'The scoreboard did not answer') }; this.read(v); return { rank: Number(v.rank) } } catch { return { error: 'The scoreboard did not answer. Try again in a moment.' } }
  }
}
export function rows(ol: HTMLElement, list: Row[]) { ol.replaceChildren(...list.map((r) => { const li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span'); a.textContent = r.name; b.textContent = clock(r.ms); li.append(a, b); return li })) }
