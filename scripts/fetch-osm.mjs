// Downloads streets, buildings, parks, water and tramways for central Kolkata
// from OpenStreetMap. © OpenStreetMap contributors, ODbL 1.0.
import { writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'

const bbox = '22.5395,88.3280,22.5675,88.3660'
const query = `[out:json][timeout:180][bbox:${bbox}];
(
  way[highway~"^(trunk|primary|secondary|tertiary|unclassified|residential|living_street|pedestrian|trunk_link|primary_link|secondary_link|tertiary_link)$"];
  way[building]; relation[building];
  way[leisure~"^(park|garden|pitch|sports_centre|stadium|track)$"]; way[landuse~"^(grass|cemetery|recreation_ground|meadow|forest)$"];
  relation[leisure=park];
  way[natural=water]; relation[natural=water]; way[waterway=riverbank];
  way[railway=tram];
);
out body geom;`
// curl honours the machine's proxy settings; Node's fetch does not.
const out = execFileSync('curl', ['-sS', '--fail', '--max-time', '240', '--data-urlencode', `data=${query}`,
  '-A', 'bike-kolkata map builder', 'https://overpass-api.de/api/interpreter'], { maxBuffer: 1 << 29 })
const json = JSON.parse(out)
if (!json.elements?.length) throw new Error('OpenStreetMap returned no elements: ' + (json.remark ?? 'no reason given'))
await writeFile(new URL('../data/osm-raw.json', import.meta.url), out)
console.log(`Saved ${json.elements.length} elements (${(out.length / 1e6).toFixed(1)} MB)`)
