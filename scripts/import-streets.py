"""Cuts central Kolkata out of a Humanitarian OpenStreetMap export of street lines.

Usage: python3 -I scripts/import-streets.py <folder with kolkata_line.shp>  (needs: pip install pyshp)
Data © OpenStreetMap contributors, Open Database License 1.0.
"""
import json, os, sys, collections, shapefile
BOX = (88.3285, 22.5385, 88.3672, 22.5685)
KEEP = {'motorway','trunk','primary','secondary','tertiary','unclassified','residential','living_street','pedestrian','service','footway','path'}
r = shapefile.Reader(os.path.join(sys.argv[1], 'kolkata_line'), encoding='utf_8', encodingErrors='replace')
out, seen = [], collections.Counter()
for s in r.iterShapeRecords(bbox=BOX):
    d = s.record.as_dict(); h = (d['highway'] or '').strip(); tram = d['railway'] == 'tram'
    if not tram and h.replace('_link', '') not in KEEP: continue
    p = [[round(x, 6), round(y, 6)] for x, y in s.shape.points]
    w = {'id': d['osm_id'], 'k': 'tram' if tram else h, 'p': p}
    for a, b in (('name', 'n'), ('oneway', 'o'), ('bridge', 'b'), ('tunnel', 't'), ('layer', 'l'), ('width', 'w')):
        if d[a] not in ('', None): w[b] = d[a]
    out.append(w); seen[w['k']] += 1
os.makedirs('data', exist_ok=True)
with open('data/osm-streets.json', 'w') as f:
    f.write('{"source":"OpenStreetMap contributors, ODbL 1.0, exported by HOT Raw Data API on 2025-09-21","ways":[\n' + ',\n'.join(json.dumps(w, ensure_ascii=False, separators=(',', ':')) for w in sorted(out, key=lambda w: w['id'])) + '\n]}\n')
print(len(out), dict(seen))
