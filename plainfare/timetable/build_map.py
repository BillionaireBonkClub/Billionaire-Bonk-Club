"""Make data/land.json, the map background, from public domain Natural Earth data.

Usage: python3 build_map.py countries-10m.json ne_10m_urban_areas.geojson
(world-atlas on npm, and nvkelso/natural-earth-vector on GitHub)
"""
import json, pathlib, sys
topo, urban = json.load(open(sys.argv[1])), json.load(open(sys.argv[2]))
(sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
arcs = []
for a in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in a: x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)
def ring(ids):
    out = []
    for i in ids: out += (arcs[i] if i >= 0 else arcs[~i][::-1])[1 if out else 0:]
    return out
def tidy(r, d=3):
    out = []
    for x, y in r:
        p = [round(y, d), round(x, d)]
        if not out or p != out[-1]: out.append(p)
    return out
inside = lambda r: any(-11.5 < x < 4 and 48.5 < y < 61.5 for x, y in r)
land = {'gb': [], 'near': []}
for g in topo['objects']['countries']['geometries']:
    if g['type'] not in ('Polygon', 'MultiPolygon'): continue
    for poly in [g['arcs']] if g['type'] == 'Polygon' else g['arcs']:
        r = ring(poly[0])
        if inside(r): land['gb' if g['properties']['name'] == 'United Kingdom' else 'near'].append(tidy([(max(-16, min(9, x)), max(46, min(63, y))) for x, y in r]))
def area(r): return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:]))) / 2
towns = []
for f in urban['features']:
    g = f['geometry']
    for poly in [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']:
        r = poly[0]
        if all(-6.5 < x < 1.9 and 49.8 < y < 59 for x, y in r) and area(r) > .0004: towns.append(tidy(r))
out = pathlib.Path(__file__).parent / 'data' / 'land.json'
out.write_text(json.dumps({**land, 'towns': towns}, separators=(',', ':')))
print({k: len(v) for k, v in land.items()}, len(towns), 'towns', out.stat().st_size // 1024, 'KB')
