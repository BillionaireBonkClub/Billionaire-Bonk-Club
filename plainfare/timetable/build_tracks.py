"""Follow the real track between stations and write data/tracks.bin.

Usage: python3 build_tracks.py rail.parquet
rail.parquet is Overture Maps transportation/segment, subtype rail, cut to Great Britain (ODbL, from OpenStreetMap).
Run build.py first. tracks.bin holds, for each edge then each hop in rail.json, a point count
and steps of latitude and longitude in 1e-5 degrees, all zigzag LEB128.
"""
import json, math, pathlib, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np, pyarrow.parquet as pq, shapely
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
from scipy.spatial import cKDTree
here = pathlib.Path(__file__).parent / 'data'
rail, net = json.loads((here / 'rail.json').read_text()), json.loads((here / 'network.json').read_text())
place = [(s[2], s[3]) if s[2] else None for s in net['stations']] + [tuple(e) for e in rail['extra']]
pairs = rail['edges'] + rail['hops']
KX, KY = 111320 * math.cos(math.radians(54.5)), 111320
T = pq.read_table(sys.argv[1], columns=['class', 'rail_flags', 'geometry'])
xy, a, b, w = [], [], [], []; base = 0
for c, f, g in zip(T['class'].to_pylist(), T['rail_flags'].to_pylist(), shapely.from_wkb(T['geometry'].to_numpy())):
    bad = {v for x in f or [] for v in x['values'] or []} & {'is_abandoned', 'is_disused', 'is_under_construction'}
    if bad or c not in ('standard_gauge', 'unknown', 'light_rail', 'subway'): continue
    p = shapely.get_coordinates(shapely.segmentize(g, .002)); d = np.hypot(np.diff(p[:, 0]) * KX, np.diff(p[:, 1]) * KY)
    i = np.arange(base, base + len(p)); xy.append(p); a.append(i[:-1]); b.append(i[1:]); w.append(d * (1 if c == 'standard_gauge' else 3) + .01); base += len(p)
xy = np.concatenate(xy); a, b, w = map(np.concatenate, (a, b, w))
_, first, same = np.unique(np.round(xy * 1e7).astype('i8'), axis=0, return_index=True, return_inverse=True); same = same.ravel()
xy = xy[first] * (KX, KY); a, b = same[a], same[b]; n = len(xy)
tree = cKDTree(xy); st = {}
for s in {s for p in pairs for s in p}:
    if not place[s]: continue
    q = (place[s][1] * KX, place[s][0] * KY); i = tree.query_ball_point(q, 160) or tree.query_ball_point(q, 500) or tree.query_ball_point(q, 1500)
    if i: st[s] = (np.array(i), np.hypot(*(xy[i] - q).T) * 4)
# Each station gets two one-way nodes, out and in, so no route can cut through a station
ids = {s: n + 2 * k for k, s in enumerate(st)}; N = n + 2 * len(st)
A, B, W = [a, b], [b, a], [w, w]
for s, (i, d) in st.items(): A += [np.full(len(i), ids[s]), i]; B += [i, np.full(len(i), ids[s] + 1)]; W += [d + .01, d + .01]
A, B, W = map(np.concatenate, (A, B, W)); order = np.lexsort((W, B, A)); A, B, W = A[order], B[order], W[order]
keep = np.r_[True, (A[1:] != A[:-1]) | (B[1:] != B[:-1])]
graph = coo_matrix((W[keep], (A[keep], B[keep])), shape=(N, N)).tocsr()
def run(job):
    s, ends = job; out = {}; m = np.array(place[s])[::-1] * (KX, KY)
    span = max(np.hypot(*(np.array(place[t])[::-1] * (KX, KY) - m)) for t in ends)
    dist, prev = dijkstra(graph, indices=ids[s], limit=span * 1.7 + 4000, return_predecessors=True)
    for t in ends:
        j = ids[t] + 1; straight = np.hypot(*(np.array(place[t])[::-1] * (KX, KY) - m))
        if not np.isfinite(dist[j]) or dist[j] > straight * 1.7 + 4000: continue
        path = []
        while (j := prev[j]) >= 0 and j < n: path.append(j)
        if len(path) > 1: out[s, t] = xy[path[::-1]]
    return out
if __name__ == '__main__':
    jobs = {}
    for s, t in pairs:
        if s in ids and t in ids: jobs.setdefault(s, []).append(t)
    got = {}
    with ProcessPoolExecutor() as ex:
        for r in ex.map(run, jobs.items(), chunksize=8): got.update(r)
    out, pts, miss = bytearray(), 0, []
    def put(v):
        v = v * 2 if v >= 0 else -v * 2 - 1
        while v > 127: out.append(v & 127 | 128); v >>= 7
        out.append(v)
    for s, t in pairs:
        p = got.get((s, t))
        if p is None:
            miss.append((s, t)); p = np.array([[place[x][1] * KX, place[x][0] * KY] for x in (s, t) if place[x]])
        q = np.round(shapely.get_coordinates(shapely.simplify(shapely.linestrings(p), 12)) / (KX, KY) * 1e5).astype(int) if len(p) > 1 else []
        put(len(q)); pts += len(q); y = x = 0
        for X, Y in q: put(int(Y) - y); put(int(X) - x); y, x = int(Y), int(X)
    (here / 'tracks.bin').write_bytes(out)
    nm = lambda i: net['stations'][i][0] if i < len(net['stations']) else f'node {i}'
    print(f'{len(pairs)} sections, {pts} points, {len(out) // 1024} KB, {len(miss)} left straight:', ', '.join(f'{nm(s)}-{nm(t)}' for s, t in miss[:25]))
