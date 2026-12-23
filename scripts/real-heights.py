"""Reads how tall each building really is from Google's Open Buildings 2.5D Temporal heights (CC BY 4.0), and finds the ones our outlines miss.
Usage: python scripts/real-heights.py path/to/kolkata-real   ->  data/heights.json"""
import gzip, json, sys
import numpy as np, rasterio
from rasterio import features
from rasterio.warp import transform
from rasterio.transform import xy
from pathlib import Path
import cv2

src, root = Path(sys.argv[1]), Path(__file__).resolve().parent.parent
AREA = np.array(json.loads((root / 'data/area.json').read_text()), np.float32)
#: Only ground within about 250 metres of the map.
near = lambda lo, la: cv2.pointPolygonTest((AREA * 1000).reshape(-1, 1, 2), (lo * 1000, la * 1000), True) > -2.4
r = rasterio.open(src / 'heights.tif'); high, there = r.read(2), r.read(3)
outlines = json.load(gzip.open(root / 'data/buildings.json.gz'))['buildings']
lon = [p[0] for b in outlines for p in b['p']]; lat = [p[1] for b in outlines for p in b['p']]
X, Y = transform('EPSG:4326', r.crs, lon, lat); shapes, k = [], 0
for n, b in enumerate(outlines):
    m = len(b['p']); ring = list(zip(X[k:k + m], Y[k:k + m])); k += m; shapes.append(({'type': 'Polygon', 'coordinates': [ring + ring[:1]]}, n + 1))
ids = features.rasterize(shapes, out_shape=high.shape, transform=r.transform, dtype='int32', all_touched=False)
edge = features.rasterize(shapes, out_shape=high.shape, transform=r.transform, dtype='int32', all_touched=True); ids = np.where(ids == 0, edge, ids)
flat = ids.ravel(); at = np.flatnonzero(flat); order = np.argsort(flat[at], kind='stable'); at = at[order]; who = flat[at]
cuts = np.flatnonzero(np.diff(who)) + 1; H, P = high.ravel(), there.ravel(); out, sure = [0] * len(outlines), [0] * len(outlines)
for part in np.split(at, cuts):
    n = flat[part[0]] - 1; p = P[part]; h = H[part]; good = p >= 0.35 * p.max()
    out[n] = round(float(np.percentile(h[good], 75)), 1); sure[n] = round(float(np.percentile(p, 80)), 2)
# Built ground that no outline covers: blobs big enough to be a building.
bare = ((there > 0.55) & (cv2.dilate((ids > 0).astype(np.uint8), np.ones((3, 3), np.uint8)) == 0)).astype(np.uint8); bare = cv2.morphologyEx(bare, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8)); extra = []
for c in cv2.findContours(bare, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0]:
    if cv2.contourArea(c) * 4 < 45: continue
    box = cv2.minAreaRect(c); fill = cv2.contourArea(c) / max(1, box[1][0] * box[1][1]); q = cv2.boxPoints(box) if fill > 0.62 else cv2.approxPolyDP(c, 1.6, True)[:, 0]
    if len(q) < 3: continue
    x, y, w, h = cv2.boundingRect(c); v = high[y:y + h, x:x + w][bare[y:y + h, x:x + w] > 0]
    E, N = xy(r.transform, q[:, 1], q[:, 0]); lo, la = transform(r.crs, 'EPSG:4326', list(np.atleast_1d(E)), list(np.atleast_1d(N))); lo, la = list(lo), list(la)
    if near(lo[0], la[0]): extra.append({'p': [[round(a, 6), round(b, 6)] for a, b in zip(lo, la)], 'h': round(float(np.percentile(v, 75)), 1)})
(root / 'data/heights.json').write_text(json.dumps({'about': 'Metres above ground for each outline in buildings.json.gz, in the same order, and how sure the satellites are that it is there; then buildings that file does not have. From Open Buildings 2.5D Temporal, Google, CC BY 4.0, 2023.', 'h': out, 'sure': sure, 'extra': extra}, separators=(',', ':')))
o = np.array(out); s = np.array(sure); print(len(o), 'outlines; heights', np.percentile(o, [5, 25, 50, 75, 90, 99]), 'max', o.max(), '; doubtful', int((s < 0.2).sum()), 'of which zero', int((o == 0).sum())); print(len(extra), 'more buildings found')
