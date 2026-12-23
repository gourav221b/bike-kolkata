// The whole city, for tests: the game itself loads it a block at a time.
import { readFileSync } from 'node:fs'
import { City } from '../src/core/city'
const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'))
export const city = new City(read('city.json')); for (const k of city.blocks) city.load(read(`blocks/${k}.json`))
