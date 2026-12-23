"""Pulls real lane counts, widths, trees, crossings, stops and shops out of the OpenStreetMap files that fetch-real.py saves (ODbL).
Usage: python scripts/real-streets.py path/to/kolkata-real   ->  data/street-facts.json"""
import gzip, json, sys
from pathlib import Path
src, root = Path(sys.argv[1]), Path(__file__).resolve().parent.parent
load = lambda n: json.load(gzip.open(src / n))['elements'] if (src / n).exists() else []
A = json.loads((root / 'data/area.json').read_text()); r6 = lambda v: round(v, 6)
def inside(x, y):
    c, j = False, len(A) - 1
    for i in range(len(A)):
        if (A[i][1] > y) != (A[j][1] > y) and x < (A[j][0] - A[i][0]) * (y - A[i][1]) / (A[j][1] - A[i][1]) + A[i][0]: c = not c
        j = i
    return c
mine = {str(w['id']) for w in json.loads((root / 'data/osm-streets.json').read_text())['ways']}
ways = {str(w['id']): {k: w['tags'][k] for k in ('lanes', 'width') if k in w['tags']} for w in load('streets.json.gz') if str(w['id']) in mine and ({'lanes', 'width'} & set(w['tags']))}
def point(e):
    if 'lat' in e: return e['lon'], e['lat']
    if 'center' in e: return e['center']['lon'], e['center']['lat']
    g = e.get('geometry') or []; return (sum(p['lon'] for p in g) / len(g), sum(p['lat'] for p in g) / len(g)) if g else None
# How many storeys mappers counted, by a point inside each building, with its colour and use where known.
floors = []
for e in load('buildings.json.gz'):
    t, p = e.get('tags', {}), point(e)
    if not p or not inside(*p) or 'building:part' in t: continue
    try: n = int(float(t.get('building:levels', 0)))
    except ValueError: n = 0
    try: h = float(str(t.get('height', 0)).split()[0])
    except ValueError: h = 0
    if n or h or t.get('building') in ('construction',): floors.append([r6(p[0]), r6(p[1]), n, h, t.get('building', 'yes')])
trees, rows, spots, shops = [], [], [], []
for e in load('places.json.gz'):
    t, p = e.get('tags', {}), point(e)
    if t.get('natural') == 'tree_row' and e.get('geometry'):
        if any(inside(q['lon'], q['lat']) for q in e['geometry']): rows.append([[r6(q['lon']), r6(q['lat'])] for q in e['geometry']])
        continue
    if not p or not inside(*p): continue
    if t.get('natural') == 'tree': trees.append([r6(p[0]), r6(p[1])])
    elif t.get('highway') in ('traffic_signals', 'crossing', 'bus_stop'): spots.append([r6(p[0]), r6(p[1]), t['highway'], t.get('name', '')])
    elif 'shop' in t or t.get('amenity') in ('restaurant', 'fast_food', 'cafe', 'bank', 'pharmacy', 'fuel', 'bar', 'marketplace') : shops.append([r6(p[0]), r6(p[1]), t.get('shop') or t['amenity']])
out = {'about': 'From OpenStreetMap, ODbL. ways: lanes and widths by way; floors: lon, lat, storeys, metres, use; trees and tree rows; signals, crossings and bus stops; shops.', 'ways': ways, 'floors': floors, 'trees': trees, 'rows': rows, 'spots': spots, 'shops': shops}
(root / 'data/street-facts.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')))
print({k: len(v) for k, v in out.items() if k != 'about'})
