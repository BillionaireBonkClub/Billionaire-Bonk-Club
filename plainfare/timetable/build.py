"""Pack a GTFS copy of the National Rail timetable for the private test planner.

Usage: python3 build.py gtfs-national-rail-only.zip [first-date YYYY-MM-DD] [days, up to 31]
Writes data/network.json and data/timetable.bin. Never commit or publish these: the
source is under the Rail Settlement Plan data licence and its terms are unconfirmed.
"""
import csv, datetime as dt, io, json, pathlib, sys, zipfile

z = zipfile.ZipFile(sys.argv[1])
first = dt.date.fromisoformat(sys.argv[2]) if len(sys.argv) > 2 else dt.date.today()
days = int(sys.argv[3]) if len(sys.argv) > 3 else 28
assert 1 <= days <= 31
def rows(f): return csv.DictReader(io.TextIOWrapper(z.open(f), 'utf-8-sig', newline=''))
def date(s): return dt.datetime.strptime(s, '%Y%m%d').date()
info = next(rows('feed_info.txt'))
days = min(days, (date(info['feed_end_date']) - first).days + 1)
assert days > 0 and first >= date(info['feed_start_date']), 'date is outside the timetable'

# Which days each service runs, as bits
runs = {}
for r in rows('calendar.txt'):
    a, b, m = date(r['start_date']), date(r['end_date']), 0
    for i in range(days):
        d = first + dt.timedelta(i)
        if a <= d <= b and r[d.strftime('%A').lower()] == '1': m |= 1 << i
    runs[r['service_id']] = m
for r in rows('calendar_dates.txt'):
    i = (date(r['date']) - first).days
    if 0 <= i < days:
        m = runs.get(r['service_id'], 0)
        runs[r['service_id']] = m | 1 << i if r['exception_type'] == '1' else m & ~(1 << i)

agency = {r['agency_id']: r['agency_name'] for r in rows('agency.txt')}
ops, op_ix, route = [], {}, {}
for r in rows('routes.txt'):
    v = (agency[r['agency_id']], int(r['route_type'] == '714'))
    if v not in op_ix: op_ix[v] = len(ops); ops.append(v)
    route[r['route_id']] = op_ix[v]
trips, shape_of = {}, {}
for r in rows('trips.txt'):
    if runs.get(r['service_id']):
        trips[r['trip_id']] = (runs[r['service_id']], route[r['route_id']])
        if not ops[route[r['route_id']]][1]: shape_of[r['trip_id']] = r['shape_id']

parent, st, platform = {}, {}, {}
for r in rows('stops.txt'):
    parent[r['stop_id']] = r['parent_station'] or r['stop_id']
    platform[r['stop_id']] = r['platform_code']
    if r['location_type'] == '1': st[r['stop_id']] = r
calls = {}
mins = lambda t: int(t[:-6]) * 60 + int(t[-5:-3])
for r in rows('stop_times.txt'):
    if r['trip_id'] in trips:
        calls.setdefault(r['trip_id'], []).append((int(r['stop_sequence']), parent[r['stop_id']], mins(r['arrival_time']), mins(r['departure_time']),
            (r['pickup_type'] != '1') + 2 * (r['drop_off_type'] != '1'), platform[r['stop_id']]))
for c in calls.values(): c.sort()

full = [(m, op, calls[t], 0) for t, (m, op) in trips.items() if len(calls.get(t, [])) > 1]
# Trains that divide or join: add the through journey as a train of its own
change, links, through = {}, [], 0
for r in rows('transfers.txt'):
    a, b = parent[r['from_stop_id']], parent[r['to_stop_id']]
    if r['transfer_type'] == '4':
        x, y = r['from_trip_id'], r['to_trip_id']
        if x not in trips or y not in trips or a != b: continue
        m = trips[x][0] & trips[y][0]
        i = next((i for i, c in enumerate(calls[x]) if c[1] == a), 0)
        j = next((j for j, c in enumerate(calls[y]) if c[1] == a), len(calls[y]))
        if not m or not i or j >= len(calls[y]) - 1 or calls[y][j][3] < calls[x][i][2]: continue
        p, q = calls[x][i], calls[y][j]
        full.append((m, trips[x][1], calls[x][:i] + [(0, a, p[2], q[3], 3, p[5])] + calls[y][j + 1:], i)); through += 1
    elif a == b: change[a] = round(int(r['min_transfer_time']) / 60)
    else:
        m = 0
        for i in range(days):
            d = first + dt.timedelta(i)
            if r['start_date'] <= d.isoformat() <= r['end_date'] and r[d.strftime('%A').lower()] == '1': m |= 1 << i
        if m: links.append((a, b, round(int(r['min_transfer_time']) / 60), mins(r['start_time']), mins(r['end_time']), m, r['mode'].split('|')[0].lower()))

used = sorted({c[1] for t in full for c in t[2]}, key=lambda s: st[s]['stop_name'])
ix = {s: i for i, s in enumerate(used)}
groups = {r['area_id']: r['area_name'] for r in rows('areas.txt')}
members = {}
for r in rows('stop_areas.txt'):
    if r['stop_id'] in ix: members.setdefault(r['area_id'], []).append(ix[r['stop_id']])

# Shared stopping patterns and run times keep the file small. All numbers are LEB128.
out = bytearray()
def put(n):
    while n > 127: out.append(n & 127 | 128); n >>= 7
    out.append(n)
pats, pat_ix, prof, prof_ix, packed = [], {}, [], {}, {}
names, plats, plat_ix = {'': 0}, [], {}
for m, op, c, split in full:
    p = tuple((ix[s], f) for _, s, _, _, f, _ in c)
    if p not in pat_ix: pat_ix[p] = len(pats); pats.append(p)
    rel, last = [], c[0][3]
    for k, (_, _, a, d, _, _) in enumerate(c):
        if k: rel += [max(0, a - last), max(0, d - a)]; last = max(last, a, d)
    q = (pat_ix[p], tuple(rel))
    if q not in prof_ix: prof_ix[q] = len(prof); prof.append(q)
    v = tuple(names.setdefault(x[5], len(names)) for x in c)
    if v not in plat_ix: plat_ix[v] = len(plats); plats.append(v)
    k = (prof_ix[q], c[0][3], op, split, plat_ix[v]); packed[k] = packed.get(k, 0) | m
put(len(pats))
for p in pats:
    put(len(p))
    for s, f in p: put(s * 4 + f)
put(len(prof))
for p, rel in prof:
    put(p)
    for v in rel: put(v)
put(len(plats))
for v in plats:
    put(len(v))
    for x in v: put(x)
put(len(packed)); prev = 0
for (p, s, op, split, v), m in sorted(packed.items()):
    put(p - prev); prev = p; put(s); put(op); put(split); put(v); put(m)
here = pathlib.Path(__file__).parent / 'data'; here.mkdir(exist_ok=True)
(here / 'timetable.bin').write_bytes(out)
(here / 'network.json').write_text(json.dumps({
    'first': first.isoformat(), 'days': days, 'asOf': date(info['feed_start_date']).isoformat(), 'operators': ops, 'platforms': list(names),
    'stations': [[st[s]['stop_name'], st[s]['stop_code'], round(float(st[s]['stop_lat']), 4), round(float(st[s]['stop_lon']), 4), change.get(s, 5), int(st[s]['stop_desc'] or 0) % 9, int(st[s]['wheelchair_boarding'] or 0), st[s]['stop_url'].rstrip('/').split('/')[-1]] for s in used],
    'groups': [[groups[a], v] for a, v in members.items() if len(v) > 1 and not any(w in groups[a].upper() for w in ('ZONE', 'BUS', 'TRAVELCARD', 'PLUS'))],
    'links': [[ix[a], ix[b], *r] for a, b, *r in links if a in ix and b in ix]}, separators=(',', ':'), ensure_ascii=False))

# The track between calls: the shape lists every station a train passes
spot = {}
for s, r in st.items():
    k = (round(float(r['stop_lat']), 4), round(float(r['stop_lon']), 4))
    if k != (0, 0): spot[k] = s
want, line = set(shape_of.values()), {}
for r in rows('shapes.txt'):
    if r['shape_id'] in want:
        s = spot.get((round(float(r['shape_pt_lat']), 4), round(float(r['shape_pt_lon']), 4)))
        if s: line.setdefault(r['shape_id'], []).append((int(r['shape_pt_sequence']), s))
line = {k: [s for _, s in sorted(v)] for k, v in line.items()}
nodes = {s: i for i, s in enumerate(used)}
node = lambda s: nodes.setdefault(s, len(nodes))
seen, edges, count = set(), set(), {}
for t, sh in shape_of.items():
    c = calls.get(t); key = (sh, tuple(x[1] for x in c)) if c else None
    if not key or key in seen or sh not in line: continue
    seen.add(key); w, at = line[sh], 0
    for a, b in zip(w, w[1:]):
        if a != b: edges.add((min(node(a), node(b)), max(node(a), node(b))))
    for a, b in zip(key[1], key[1][1:]):
        try: i = w.index(a, at); j = w.index(b, i + 1)
        except ValueError: continue
        at = j; v = tuple(node(x) for x in w[i + 1:j])
        if v: d = count.setdefault((node(a), node(b)), {}); d[v] = d.get(v, 0) + 1
pos = [(float(st[s]['stop_lon']) * .58, float(st[s]['stop_lat'])) for s in nodes]
far = lambda a, b: ((pos[a][0] - pos[b][0]) ** 2 + (pos[a][1] - pos[b][1]) ** 2) ** .5
# Drop long hops where the same journey can be traced through stations in between
import heapq
hops, near = set(edges), {}
for a, b in edges: near.setdefault(a, set()).add(b); near.setdefault(b, set()).add(a)
for a, b in sorted(edges, key=lambda e: -far(*e)):
    limit, q, done = far(a, b) * 1.25, [(0, a)], set()
    while q:
        d, x = heapq.heappop(q)
        if x == b: near[a].discard(b); near[b].discard(a); edges.discard((a, b)); break
        if x in done: continue
        done.add(x)
        for y in near[x]:
            if (x, y) != (a, b) and d + far(x, y) <= limit: heapq.heappush(q, (d + far(x, y), y))
(here / 'rail.json').write_text(json.dumps({'extra': [[round(float(st[s]['stop_lat']), 4), round(float(st[s]['stop_lon']), 4)] for s in list(nodes)[len(used):]],
    'edges': sorted(edges), 'hops': sorted(hops - edges), 'via': [[a, b, *max(d, key=d.get)] for (a, b), d in count.items()]}, separators=(',', ':')))
print(f'{len(edges)} track sections')
print(f'{len(full)} trains ({through} through portions), {len(used)} stations, {len(pats)} patterns, {len(out)/1e6:.1f} MB')
