import type { City } from './core/city'

/** Somewhere to begin: a spot, what to face, and how high up it is. */
export interface Start { id: string; name: string; bn: string; line: string; x: number; z: number; y: number; to: { x: number; z: number } }
const LIST: [id: string, name: string, bn: string, line: string, place: string, from: [number, number], to: [number, number], y: number][] = [
  ['park', 'Park Street', 'পার্ক স্ট্রিট', 'Cake shops, trams and taxis', 'parkstreet', [26, 16], [200, 130], 0],
  ['victoria', 'Victoria', 'ভিক্টোরিয়া', 'Lawns, trees and wide roads', 'victoria', [-135, -257], [0, 0], 0],
  ['maa', 'Maa Flyover', 'মা উড়ালপুল', 'Four km over the rooftops', 'sciencecity', [-2274.7, 162.9], [0, 0], 8.2],
  ['sector5', 'Sector V', 'সেক্টর ফাইভ', 'Glass offices and lunch carts', 'collegemore', [-221, -99], [0, 0], 0],
  ['newtown', 'New Town', 'নিউ টাউন', 'Eight lanes and the big gate', 'gate', [-116, -38], [0, 0], 0],
  ['ecopark', 'Eco Park', 'ইকো পার্ক', 'Lawns, a lake and an iron tower', 'ecopark', [160, 278], [0, 0], 0],
]
export const starts = (c: City): Start[] => LIST.map(([id, name, bn, line, place, a, b, y]) => { const p = c.places.find((o) => o.id === place)!; return { id, name, bn, line, x: p.x + a[0], z: p.z + a[1], y, to: { x: p.x + b[0], z: p.z + b[1] } } })
