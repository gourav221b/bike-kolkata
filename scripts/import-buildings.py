"""Shrinks an Overture Maps building download to what the game needs.

  overturemaps download --bbox=88.3285,22.5385,88.3672,22.5685 -f geojson --type=building -o kolkata-buildings.geojson
  python3 -I scripts/import-buildings.py kolkata-buildings.geojson

Outlines are from OpenStreetMap, Google Open Buildings and Microsoft, combined by Overture. Open Database License 1.0.
"""
import collections, json, sys
out, made = [], collections.Counter()
for f in json.load(open(sys.argv[1]))['features']:
    p, g = f['properties'], f['geometry']
    if p.get('is_underground'): continue
    src = p['sources'][0]['dataset']
    for poly in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
        b = {'p': [[round(x, 6), round(y, 6)] for x, y in poly[0][:-1]], 's': src[0]}
        for a, k in (('height', 'h'), ('num_floors', 'f'), ('class', 'c')):
            if p.get(a): b[k] = p[a]
        if (p.get('names') or {}).get('primary'): b['n'] = p['names']['primary']
        out.append(b); made[src] += 1
with open('data/buildings.json', 'w') as f:
    f.write('{"source":"Overture Maps Foundation: OpenStreetMap contributors, Google Open Buildings, Microsoft. ODbL 1.0","buildings":[\n' + ',\n'.join(json.dumps(b, ensure_ascii=False, separators=(',', ':')) for b in out) + '\n]}\n')
print(len(out), dict(made))
