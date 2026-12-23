"""Downloads what the map needs to match the real city, for the area the game covers. Run it on your own computer:

  python3 -m venv ~/.kolkata && ~/.kolkata/bin/pip install -q rasterio && ~/.kolkata/bin/python scripts/fetch-real.py

It writes four files to ~/Downloads/kolkata-real (or the folder you name):
  heights.tif        how tall everything is, at 2 m. Google Open Buildings 2.5D Temporal, 2023, CC BY 4.0.
  streets.json.gz    lanes, widths, bridges and pavements. This and the rest: (c) OpenStreetMap contributors, ODbL 1.0.
  buildings.json.gz  every building with a name, a height or a number of floors.
  places.json.gz     shops, trees, crossings, bus stops and other things on the street.
"""
import gzip, json, math, os, ssl, sys, time, urllib.parse, urllib.request
import certifi
WEST, SOUTH, EAST, NORTH = 88.325, 22.530, 88.492, 22.617
BUCKET, YEAR, CELLS = 'open-buildings-temporal-data', 2023, ('39', '3b')
API = os.environ.get('GCS', 'https://storage.googleapis.com')
out = os.path.expanduser(sys.argv[1] if len(sys.argv) > 1 else '~/Downloads/kolkata-real'); os.makedirs(out, exist_ok=True)
AGENT = {'User-Agent': 'bike-kolkata map builder (github.com/gourav221b/bike-kolkata)'}
SAFE = ssl.create_default_context(cafile=certifi.where())
def get(url, data=None, wait=240):
    with urllib.request.urlopen(urllib.request.Request(url, data, AGENT), timeout=wait, context=SAFE if url.startswith('https') else None) as r: return r.read()

def heights():
    import numpy as np, rasterio
    from rasterio.enums import Resampling
    from rasterio.transform import from_origin
    from rasterio.warp import transform_bounds
    from rasterio.windows import from_bounds
    names = []
    for c in CELLS:
        token = ''
        while True:
            r = json.loads(get(f'{API}/storage/v1/b/{BUCKET}/o?fields=items(name),nextPageToken&prefix=v1/manifests/{c}_{token and "&pageToken=" + token}')); names += [o['name'] for o in r.get('items', []) if f'_{YEAR}_' in o['name']]; token = r.get('nextPageToken')
            if not token: break
    print(f'{len(names)} lists of tiles for {YEAR}'); parts, crs, bands = [], None, None
    for n in names:
        m = json.loads(get(f'{API}/{BUCKET}/{n}'))
        for ts in m['tilesets']:
            here = ts['crs']
            try: box = transform_bounds('EPSG:4326', here, WEST, SOUTH, EAST, NORTH)
            except Exception: continue
            for s in ts['sources']:
                a, d = s['affineTransform'], s['dimensions']; x0, y1 = a['translateX'], a['translateY']; x1, y0 = x0 + a['scaleX'] * d['width'], y1 + a['scaleY'] * d['height']
                l, b, r, t = max(min(x0, x1), box[0]), max(min(y0, y1), box[1]), min(max(x0, x1), box[2]), min(max(y0, y1), box[3])
                if l >= r or b >= t: continue
                # The neighbouring map zone covers the same ground twice, so only the one Kolkata lies in is used.
                if '32645' not in here: continue
                l, b, r, t = math.ceil(l / 2) * 2, math.ceil(b / 2) * 2, math.floor(r / 2) * 2, math.floor(t / 2) * 2; url = (m['uriPrefix'] + s['uris'][0]).replace('gs://', API + '/')
                print('  reading part of', url.rsplit('/', 1)[-1])
                with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif', GDAL_HTTP_MAX_RETRY=5, GDAL_HTTP_RETRY_DELAY=2), rasterio.open('/vsicurl/' + url) as f:
                    w, h = int((r - l) / 2), int((t - b) / 2); a2 = f.read(window=from_bounds(l, b, r, t, f.transform), out_shape=(f.count, h, w), resampling=Resampling.average); crs = f.crs; bands = [f.descriptions, f.scales, f.offsets]; parts.append((l, t, a2))
    if not parts: raise SystemExit('No height tiles found for this area.')
    L, T = min(p[0] for p in parts), max(p[1] for p in parts); R = max(p[0] + p[2].shape[2] * 2 for p in parts); B = min(p[1] - p[2].shape[1] * 2 for p in parts); n = parts[0][2].shape[0]; A = np.zeros((n, int((T - B) / 2), int((R - L) / 2)), parts[0][2].dtype)
    for l, t, a in parts: y, x = int((T - t) / 2), int((l - L) / 2); q = A[:, y:y + a.shape[1], x:x + a.shape[2]]; np.maximum(q, a, out=q)
    with rasterio.open(out + '/heights.tif', 'w', driver='GTiff', width=A.shape[2], height=A.shape[1], count=n, dtype=A.dtype, crs=crs, transform=from_origin(L, T, 2, 2), compress='deflate', predictor=3 if A.dtype.kind == 'f' else 2, tiled=True) as f: f.write(A); f.update_tags(bands=json.dumps(bands, default=str))
    print('  heights.tif', A.shape, bands[0])

SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter']
def osm(name, body):
    box = f'({SOUTH},{WEST},{NORTH},{EAST})'; q = '[out:json][timeout:200];(' + ''.join(p + box + ';' for p in body) + ');out tags geom;'
    for k in range(6):
        try: d = json.loads(get(SERVERS[k % len(SERVERS)], urllib.parse.urlencode({'data': q}).encode())); break
        except Exception as e: print('  busy, trying again:', e); time.sleep(8 + 8 * k)
    else: raise SystemExit(f'OpenStreetMap did not answer for {name}. Run this again in a few minutes; finished files are kept.')
    with gzip.open(f'{out}/{name}.json.gz', 'wt', encoding='utf8') as f: json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
    print(f'  {name}.json.gz', len(d['elements']), 'things')

if __name__ == '__main__':
    jobs = {'heights.tif': heights, 'streets.json.gz': lambda: osm('streets', ['way[highway]', 'way[railway]', 'way[man_made=bridge]']),
      'buildings.json.gz': lambda: osm('buildings', ['way[building]["building:levels"]', 'way[building][height]', 'way[building][name]', 'relation[building]["building:levels"]', 'relation[building][name]', 'way["building:part"]']),
      'places.json.gz': lambda: osm('places', ['node[natural=tree]', 'way[natural=tree_row]', 'node[highway]', 'node[shop]', 'node[amenity]', 'node[tourism]', 'node[office]', 'way[barrier]', 'way[leisure]', 'way[landuse]', 'way[amenity]'])}
    for f, job in jobs.items():
        if os.path.exists(f'{out}/{f}'): print(f, 'is already here'); continue
        print('Fetching', f); job()
    print('Done. Everything is in', out)
