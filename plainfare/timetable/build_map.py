"""Make the map background: data/land.json and land.bin (coast, water, towns, names) and data/relief.webp (hills and woodland).

Usage: python3 build_map.py area.parquet cover.parquet water.parquet ter.npz places.json
The parquet files are Overture Maps divisions/division_area, base/land_cover and base/water, cut to 11W-3.4E, 49-61N.
ter.npz is a mosaic of AWS terrain tiles (zoom 8); places.json is ne_10m_populated_places_simple from Natural Earth.
"""
import json, pathlib, sys
import numpy as np, pyarrow.parquet as pq, shapely
from PIL import Image, ImageDraw, ImageFilter
from scipy.ndimage import gaussian_filter, map_coordinates
here = pathlib.Path(__file__).parent / 'data'
W0, E0, S0, N0 = -11, 3.4, 49, 61
box = shapely.box(W0 - 1, S0 - 1, E0 + 1, N0 + 1)
def rings(gs, tol, small, d=4):
    out = []
    for g in shapely.get_parts(shapely.simplify(gs, tol)):
        if g.is_empty or g.geom_type != 'Polygon' or g.area < small: continue
        out.append([[round(y, d), round(x, d)] for x, y in g.exterior.coords[:-1]])
    return out
A = pq.read_table(sys.argv[1]); land = {'gb': [], 'near': []}
for c, k, g in zip(A['country'].to_pylist(), A['class'].to_pylist(), shapely.from_wkb(A['geometry'].to_numpy())):
    if k == 'land': land['gb' if c in ('GB', 'IM') else 'near'] += rings(shapely.get_parts(shapely.intersection(shapely.make_valid(g), box)), .0004, .00001)
Wt = pq.read_table(sys.argv[3]); g = shapely.from_wkb(Wt['geometry'].to_numpy())
g = g[(shapely.get_dimensions(g) == 2)]; g = shapely.make_valid(g[shapely.area(g) > .000004])
land['water'] = rings(shapely.get_parts(shapely.union_all(g[shapely.intersects(g, shapely.box(-8, 49.8, 2, 59))])), .0005, .00001)
C = pq.read_table(sys.argv[2]); zoom = [c['min_zoom'] for c in C['cartography'].to_pylist()]; kind = np.array(C['subtype'].to_pylist())
print('cover zooms', sorted(set(zoom))); zoom = np.array(zoom); cg = shapely.from_wkb(C['geometry'].to_numpy())
def level(k, z): return cg[(kind == k) & (zoom == max(q for q in set(zoom[kind == k]) if q <= z))]
t = shapely.get_parts(shapely.make_valid(level('urban', 9)))
land['towns'] = rings(t[shapely.intersects(t, shapely.box(-6.5, 49.8, 1.9, 59))], .0012, .00012)
P = json.load(open(sys.argv[5]))['features']
land['names'] = sorted([[p['name'], round(p['latitude'], 3), round(p['longitude'], 3), p['pop_max']] for p in (f['properties'] for f in P) if p['adm0name'] == 'United Kingdom' and p['longitude'] > -5.6], key=lambda n: -n[3])
# land.bin: every outline in turn, as a point count and steps of latitude and longitude in 1e-4 degrees, all zigzag LEB128
out, counts = bytearray(), {}
def put(v):
    v = v * 2 if v >= 0 else -v * 2 - 1
    while v > 127: out.append(v & 127 | 128); v >>= 7
    out.append(v)
for k in ('gb', 'near', 'towns', 'water'):
    counts[k] = len(land[k])
    for r in land[k]:
        put(len(r)); y = x = 0
        for a, b in r: a, b = round(a * 1e4), round(b * 1e4); put(a - y); put(b - x); y, x = a, b
(here / 'land.bin').write_bytes(out)
(here / 'land.json').write_text(json.dumps({**counts, 'names': land['names']}, separators=(',', ':'), ensure_ascii=False))
print({k: (len(v), sum(map(len, v))) for k, v in land.items()}, (here / 'land.bin').stat().st_size // 1024, 'KB')
# Hills: light from the north west, on the same flat projection the map uses (58 by 100 per degree)
Q = 2.6; w, h = int((E0 - W0) * 58 * Q), int((N0 - S0) * 100 * Q)
Z = np.load(sys.argv[4]); n = 256 * 2 ** int(Z['z'])
lon, lat = np.linspace(W0, E0, w), np.linspace(N0, S0, h)
X = (lon + 180) / 360 * n - Z['x0'] * 256; Y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n - Z['y0'] * 256
e = map_coordinates(gaussian_filter(np.maximum(Z['A'], 0), 1.6), np.meshgrid(Y, X, indexing='ij'), order=1)
gy, gx = np.gradient(e); m = 111320 / 100 / Q; gx, gy = gx / m * 5, gy / m * 5
nx, ny, nz = -gx, -gy, np.ones_like(e); L = np.sqrt(nx ** 2 + ny ** 2 + 1); light = (nx * -.5 + ny * -.5 + nz * .707) / L
wood = Image.new('L', (w, h)); d = ImageDraw.Draw(wood)
for p in shapely.get_parts(level('forest', 7)):
    if p.geom_type == 'Polygon' and p.area > 2e-5: d.polygon([((x - W0) * 58 * Q, (N0 - y) * 100 * Q) for x, y in p.exterior.coords], fill=255)
wood = np.asarray(wood.filter(ImageFilter.GaussianBlur(1.1))) / 255
stops, cols = [0, 60, 180, 400, 750, 1300], np.array([[244, 243, 232], [237, 240, 220], [226, 232, 203], [226, 222, 196], [222, 211, 190], [246, 243, 238]], float)
rgb = np.stack([np.interp(e, stops, cols[:, i]) for i in range(3)], -1)
rgb = rgb * (1 - .42 * wood[..., None]) + np.array([176, 205, 160]) * .42 * wood[..., None]
rgb *= np.clip(1 + (light - .707) * .6, .66, 1.1)[..., None]
Image.fromarray(np.clip(rgb, 0, 255).astype('u1')).save(here / 'relief.webp', quality=74, method=5)
print('relief', w, h, (here / 'relief.webp').stat().st_size // 1024, 'KB')
