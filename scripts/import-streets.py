"""Cuts the game's area out of a Humanitarian OpenStreetMap export of street lines.

Usage: python3 scripts/import-streets.py <folder with kolkata_line.shp>  (needs: pip install pyshp shapely)
Data © OpenStreetMap contributors, Open Database License 1.0.
"""
import collections, json, os, sys, shapefile
from shapely.geometry import LineString
from area import AREA, CENTRE
KEEP = {'motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','pedestrian','service','footway','path'}
near = AREA.buffer(0.0012)
r = shapefile.Reader(os.path.join(sys.argv[1], 'kolkata_line'), encoding='utf_8', encodingErrors='replace')
out, seen = [], collections.Counter()
for s in r.iterShapeRecords(bbox=near.bounds):
    d = s.record.as_dict(); h = (d['highway'] or '').strip(); rail = d['railway'] if d['railway'] in ('tram', 'subway', 'light_rail') else None
    if not rail and h.replace('_link', '') not in KEEP: continue
    if rail in ('subway', 'light_rail') and not d['bridge']: continue  # underground
    p = [[round(x, 6), round(y, 6)] for x, y in s.shape.points]
    if len(p) < 2 or not near.intersects(LineString(p)): continue
    if h in ('footway', 'path') and not CENTRE.intersects(LineString(p)): continue
    w = {'id': d['osm_id'], 'k': 'metro' if rail in ('subway', 'light_rail') else 'tram' if rail else h, 'p': p}
    for a, b in (('name', 'n'), ('oneway', 'o'), ('bridge', 'b'), ('tunnel', 't'), ('layer', 'l'), ('width', 'w')):
        if d[a] not in ('', None): w[b] = d[a]
    out.append(w); seen[w['k']] += 1
with open('data/osm-streets.json', 'w') as f:
    f.write('{"source":"OpenStreetMap contributors, ODbL 1.0, exported by HOT Raw Data API on 2025-09-21","ways":[\n' + ',\n'.join(json.dumps(w, ensure_ascii=False, separators=(',', ':')) for w in sorted(out, key=lambda w: w['id'])) + '\n]}\n')
print(len(out), dict(seen))
json.dump([[round(x, 6), round(y, 6)] for x, y in list(AREA.exterior.coords)[:-1]], open('data/area.json', 'w'))
