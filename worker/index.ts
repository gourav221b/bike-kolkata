// The race scoreboard. Everything else on the site is a static file.
// Each day has its own small database (a Durable Object), which deletes itself a few days later.
interface Sql { exec(q: string, ...v: unknown[]): { toArray(): Record<string, unknown>[] } }
interface State { storage: { sql: Sql; setAlarm(t: number): Promise<void>; getAlarm(): Promise<number | null>; deleteAll(): Promise<void> } }
interface Env { BOARD: { idFromName(n: string): unknown; get(id: unknown): { fetch(r: Request): Promise<Response> } }; ASSETS: { fetch(r: Request): Promise<Response> } }

const HEAD = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'" }
const say = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: HEAD })
const dayAt = (t: number) => new Date(t + 5.5 * 3600e3).toISOString().slice(0, 10)
/** The quickest a course could be ridden flat out, in milliseconds, and the slowest worth keeping. */
const QUICKEST: Record<string, number> = { cycle: 105_000, jupiter: 60_000 }, SLOWEST = 3_600_000
const NAME = /^[\p{L}\p{M}\p{N} ._-]{1,16}$/u, ID = /^[0-9a-f-]{36}$/

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url); if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req); if (url.pathname !== '/api/race') return say({ error: 'Not found' }, 404)
    const now = Date.now()
    if (req.method === 'GET') return env.BOARD.get(env.BOARD.idFromName(dayAt(now))).fetch(new Request('https://board/top'))
    if (req.method !== 'POST') return say({ error: 'Not allowed' }, 405)
    if (req.headers.get('origin') !== url.origin || !req.headers.get('content-type')?.startsWith('application/json')) return say({ error: 'Not allowed' }, 403)
    const text = await req.text(); if (text.length > 400) return say({ error: 'Too long' }, 413)
    let v: Record<string, unknown>; try { v = JSON.parse(text) } catch { return say({ error: 'Not readable' }, 400) } if (!v || typeof v !== 'object') return say({ error: 'Not readable' }, 400)
    const { day, kind, id, ms } = v, name = typeof v.name === 'string' ? v.name.normalize('NFC').replace(/\s+/g, ' ').trim() : ''
    if (day !== dayAt(now) && day !== dayAt(now - 1800e3)) return say({ error: 'That race is over' }, 409) // half an hour's grace after midnight
    if (typeof kind !== 'string' || !Object.hasOwn(QUICKEST, kind) || typeof id !== 'string' || !ID.test(id) || !NAME.test(name) || typeof ms !== 'number' || !Number.isInteger(ms) || ms < QUICKEST[kind] || ms > SLOWEST) return say({ error: 'That time was not accepted' }, 422)
    return env.BOARD.get(env.BOARD.idFromName(day as string)).fetch(new Request('https://board/add', { method: 'POST', body: JSON.stringify({ kind, id, name, ms, from: req.headers.get('cf-connecting-ip') ?? '' }) }))
  },
}

export class Board {
  private sql: Sql; private lately = new Map<string, number[]>() // recent senders, kept in memory only
  constructor(private state: State) { this.sql = state.storage.sql; this.table() }
  private table() { this.sql.exec('CREATE TABLE IF NOT EXISTS scores (id TEXT, kind TEXT, name TEXT, ms INTEGER, at INTEGER, PRIMARY KEY (id, kind))') }
  private top() { return Object.fromEntries(['cycle', 'jupiter'].map((k) => [k, this.sql.exec('SELECT name, ms FROM scores WHERE kind = ? ORDER BY ms, at LIMIT 10', k).toArray()])) }
  async fetch(req: Request): Promise<Response> {
    if (req.method === 'GET') return say(this.top())
    const { kind, id, name, ms, from } = (await req.json()) as { kind: string; id: string; name: string; ms: number; from: string }, now = Date.now()
    const l = (this.lately.get(from) ?? []).filter((t) => now - t < 60_000); if (l.length >= 6) return say({ error: 'Too many tries. Wait a minute.' }, 429); if (this.lately.size > 5000) this.lately.clear(); this.lately.set(from, [...l, now])
    if (Number(this.sql.exec('SELECT COUNT(*) AS n FROM scores').toArray()[0].n) > 20_000) return say({ error: 'The board is full today' }, 507)
    this.sql.exec('INSERT INTO scores VALUES (?, ?, ?, ?, ?) ON CONFLICT (id, kind) DO UPDATE SET name = excluded.name, at = CASE WHEN excluded.ms < ms THEN excluded.at ELSE at END, ms = MIN(ms, excluded.ms)', id, kind, name, ms, now)
    if (!(await this.state.storage.getAlarm())) await this.state.storage.setAlarm(now + 3 * 86400e3)
    const rank = 1 + Number(this.sql.exec('SELECT COUNT(*) AS n FROM scores WHERE kind = ? AND ms < (SELECT ms FROM scores WHERE id = ? AND kind = ?)', kind, id, kind).toArray()[0].n); return say({ rank, ...this.top() })
  }
  async alarm() { await this.state.storage.deleteAll(); this.table() }
}
