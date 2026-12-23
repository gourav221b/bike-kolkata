"""Shrinks Overture Maps downloads of the whole city to the part the game needs.

  for t in building water land_use; do overturemaps download --bbox=88.24,22.44,88.52,22.68 -f geoparquet --type=$t -o kolkata-$t.parquet; done
  python3 scripts/import-buildings.py <folder with the three files>  (needs: pip install pyarrow shapely)

Outlines are from OpenStreetMap, Google Open Buildings and Microsoft, combined by Overture. Open Database License 1.0.
"""
import collections, gzip, json, os, sys
import pyarrow.compute as pc, pyarrow.parquet as pq
from shapely import from_wkb, prepare
from area import AREA, CENTRE
x0, y0, x1, y1 = AREA.bounds; near = AREA.buffer(0.0004); prepare(near); prepare(CENTRE)
def rows(kind, cols):
    t = pq.read_table(os.path.join(sys.argv[1], f'kolkata-{kind}.parquet'), columns=[*cols, 'geometry', 'bbox']); b = t['bbox'].combine_chunks()
    f = lambda k: pc.struct_field(b, k)
    keep = pc.and_(pc.and_(pc.less(f('xmin'), x1), pc.greater(f('xmax'), x0)), pc.and_(pc.less(f('ymin'), y1), pc.greater(f('ymax'), y0)))
    return t.filter(keep).drop(['bbox']).to_pylist()
ring = lambda r: [[round(x, 6), round(y, 6)] for x, y in list(r.coords)[:-1]]
polys = lambda g: [g] if g.geom_type == 'Polygon' else [p for p in getattr(g, 'geoms', []) if p.geom_type == 'Polygon']
out, made = [], collections.Counter()
for p in rows('building', ['names', 'sources', 'height', 'num_floors', 'class', 'is_underground']):
    if p['is_underground']: continue
    g = from_wkb(p['geometry'])
    if not near.contains(g.representative_point()): continue
    src = p['sources'][0]['dataset']
    for q in polys(g):
        b = {'p': ring(q.exterior), 's': src[0]}
        for a, k in (('height', 'h'), ('num_floors', 'f'), ('class', 'c')):
            if p[a]: b[k] = p[a]
        if (p['names'] or {}).get('primary'): b['n'] = p['names']['primary']
        out.append(b); made[src] += 1
with gzip.GzipFile('data/buildings.json.gz', 'wb', 9, mtime=0) as f:
    f.write(json.dumps({'source': 'Overture Maps Foundation: OpenStreetMap contributors, Google Open Buildings, Microsoft. ODbL 1.0', 'buildings': out}, ensure_ascii=False, separators=(',', ':')).encode())
print(len(out), dict(made))
# Ponds, lakes, canals and parks outside the centre, where areas.json has them drawn by hand.
GREEN = {'park', 'garden', 'pitch', 'grass', 'playground', 'recreation_ground', 'meadow', 'village_green', 'cemetery', 'golf_course', 'forest', 'zoo'}
def ground(kind, ok, least):
    got = []
    for p in rows(kind, ['class']):
        if not ok(p['class']): continue
        g = from_wkb(p['geometry']).intersection(near).difference(CENTRE.buffer(0.0002)).simplify(0.00001)
        for q in polys(g):
            if q.area * 1.14e10 > least: got.append(ring(q.exterior))
    return got
nature = {'source': 'Overture Maps Foundation, from OpenStreetMap contributors. ODbL 1.0', 'green': ground('land_use', lambda c: c in GREEN, 250), 'water': ground('water', lambda c: c not in ('swimming_pool',), 160)}
json.dump(nature, open('data/nature.json', 'w'), separators=(',', ':')); print({k: len(v) for k, v in nature.items() if k != 'source'})
