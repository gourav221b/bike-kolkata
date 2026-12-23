// Fetching the city a square at a time.
import { readFileSync } from 'node:fs'
import { expect, test, vi } from 'vitest'
import { Blocks } from '../src/core/blocks'
import { City } from '../src/core/city'

test('somewhere far away still arrives while the ride is drawn where it was', async () => {
  vi.stubGlobal('fetch', async (u: string) => { await new Promise((r) => setTimeout(r, 1)); return { ok: true, json: async () => JSON.parse(readFileSync('public/' + u.split('?')[0], 'utf8')) } })
  const city = new City(JSON.parse(readFileSync('public/data/city.json', 'utf8'))), b = new Blocks(city, ''); await b.need(196, 100, 500); let there = false
  void b.need(8721, -2422, 500).then(() => { there = true }); for (let i = 0; i < 400 && !there; i++) { b.update(196, 100); await new Promise((r) => setTimeout(r, 5)) } // the game does this every frame
  expect(there).toBe(true); expect(b.has(8721, -2422, 500)).toBe(true); vi.unstubAllGlobals()
}, 60_000)
