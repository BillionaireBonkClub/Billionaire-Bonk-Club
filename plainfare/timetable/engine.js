// Finds train journeys: the latest departure for every useful arrival time and number of
// changes (range RAPTOR). Times are minutes after midnight on the day asked for.
const MAX_TRAINS = 5, FAR = 1e6;

export function unpack(net, bytes) {
  let at = 0;
  const num = () => { let v = 0, m = 1, b; do { b = bytes[at++]; v += (b & 127) * m; m *= 128; } while (b > 127); return v; };
  const patterns = Array.from({ length: num() }, () => Array.from({ length: num() }, num));
  const profiles = Array.from({ length: num() }, () => {
    const p = num(), n = patterns[p].length, arr = new Int32Array(n), dep = new Int32Array(n);
    for (let i = 1; i < n; i++) { arr[i] = dep[i - 1] + num(); dep[i] = arr[i] + num(); }
    return { p, arr, dep };
  });
  const platforms = Array.from({ length: num() }, () => Array.from({ length: num() }, num));
  let last = 0;
  const trips = Array.from({ length: num() }, () => ({ prof: last += num(), start: num(), op: num(), split: num(), pf: platforms[num()], days: num() }));
  const links = net.stations.map(() => []);
  net.links.forEach(([a, b, mins, from, to, days, mode]) => links[a].push({ b, mins, from, to, days, mode }));
  return { net, patterns, profiles, trips, links, cache: new Map() };
}

function dayOf(T, day) {
  if (T.cache.has(day)) return T.cache.get(day);
  const byPattern = new Map();
  for (const t of T.trips) for (const back of [0, 1]) { // yesterday's trains can still be running
    const d = day - back; if (d < 0 || !(t.days / 2 ** d & 1)) continue;
    const f = T.profiles[t.prof], start = t.start - back * 1440;
    if (back && start + f.arr.at(-1) < 0) continue;
    if (!byPattern.has(f.p)) byPattern.set(f.p, []);
    byPattern.get(f.p).push({ t, start, arr: f.arr, dep: f.dep });
  }
  const routes = [], at = T.net.stations.map(() => []);
  for (const [p, list] of byPattern) {
    list.sort((a, b) => a.start - b.start);
    const chains = []; // within a chain no train overtakes another
    for (const x of list) {
      let c = chains.find(c => { const y = c.at(-1); return x.arr.every((_, i) => x.start + x.arr[i] >= y.start + y.arr[i] && x.start + x.dep[i] >= y.start + y.dep[i]); });
      if (!c) chains.push(c = []); c.push(x);
    }
    const stops = T.patterns[p].map(v => v >> 2), flags = T.patterns[p].map(v => v & 3);
    for (const trips of chains) { stops.forEach((s, i) => at[s].push([routes.length, i])); routes.push({ stops, flags, trips }); }
  }
  const made = { routes, at };
  if (T.cache.size > 3) T.cache.delete(T.cache.keys().next().value);
  T.cache.set(day, made); return made;
}

export function search(T, from, to, day, after, window = 240) {
  const { routes, at } = dayOf(T, day), n = T.net.stations.length, dest = new Set(to);
  const events = new Map();
  for (const s of from) for (const [r, i] of at[s]) {
    if (!(routes[r].flags[i] & 1) || i === routes[r].stops.length - 1) continue;
    for (const x of routes[r].trips) { const d = x.start + x.dep[i]; if (d >= after && d < after + window) { if (!events.has(d)) events.set(d, new Set()); events.get(d).add(s); } }
  }
  const ready = Array.from({ length: MAX_TRAINS + 1 }, () => new Int32Array(n).fill(FAR));
  const how = ready.map(() => new Array(n).fill(null));
  const reach = new Array(MAX_TRAINS + 1).fill(FAR), found = [];
  for (const d of [...events.keys()].sort((a, b) => b - a)) {
    let marked = new Set();
    for (const s of events.get(d)) { ready[0][s] = d; how[0][s] = null; marked.add(s); for (let k = 1; k <= MAX_TRAINS; k++) if (d < ready[k][s]) { ready[k][s] = d; how[k][s] = null; } }
    const best = new Array(MAX_TRAINS + 1).fill(null);
    for (let k = 1; k <= MAX_TRAINS && marked.size; k++) {
      const scan = new Map();
      for (const s of marked) for (const [r, i] of at[s]) if (!(scan.get(r) <= i)) scan.set(r, i);
      marked = new Set();
      const set = (s, time, via) => {
        if (time >= ready[k][s] || time >= reach[k]) return;
        for (let j = k; j <= MAX_TRAINS && time < ready[j][s]; j++) { ready[j][s] = time; how[j][s] = via; }
        marked.add(s);
      };
      for (const [r, first] of scan) {
        const { stops, flags, trips } = routes[r]; let cur = trips.length, board = -1, prev = null;
        for (let i = first; i < stops.length; i++) {
          const s = stops[i], x = trips[cur];
          if (x && flags[i] & 2) {
            const a = x.start + x.arr[i];
            if (a < reach[k]) {
              const via = { prev, x, stops, board, off: i, link: null };
              if (dest.has(s)) { for (let j = k; j <= MAX_TRAINS; j++) reach[j] = Math.min(reach[j], a); best[k] = { arr: a, via }; }
              else {
                set(s, a + T.net.stations[s][4], via);
                for (const l of T.links[s]) if (l.days / 2 ** day & 1 && a % 1440 >= l.from && a % 1440 <= l.to) // leave one platform, travel, reach the next
                  set(l.b, a + T.net.stations[s][4] + l.mins + T.net.stations[l.b][4], { ...via, link: l });
              }
            }
          }
          if (flags[i] & 1 && ready[k - 1][s] < FAR) {
            const t = ready[k - 1][s]; let c = cur;
            while (c > 0 && trips[c - 1].start + trips[c - 1].dep[i] >= t) c--;
            if (c < cur) { cur = c; board = i; prev = how[k - 1][s]; }
          }
        }
      }
    }
    for (const b of best) if (b) {
      const legs = [];
      for (let v = b.via; v; v = v.prev) legs.unshift({
        operator: T.net.operators[v.x.t.op][0], bus: !!T.net.operators[v.x.t.op][1], towards: v.stops.at(-1),
        divides: v.x.t.split > v.board && v.x.t.split < v.off ? v.stops[v.x.t.split] : null,
        link: v.link && { mins: v.link.mins, mode: v.link.mode, to: v.link.b },
        calls: v.stops.slice(v.board, v.off + 1).map((s, i) => ({ s, arr: v.x.start + v.x.arr[v.board + i], dep: v.x.start + v.x.dep[v.board + i], pf: T.net.platforms[v.x.t.pf[v.board + i]] })) });
      const dep = legs[0].calls[0].dep; found.push({ legs, dep, arr: b.arr, dur: b.arr - dep, ch: legs.length - 1 });
    }
  }
  // An extra change must save at least ten minutes, and very slow options are dropped
  const fit = found.filter(j => !found.some(o => o !== j && o.ch < j.ch && o.dep >= j.dep - 5 && o.arr <= j.arr + 10 && o.dur <= j.dur + 10));
  const quick = Math.min(...fit.map(j => j.dur));
  return fit.filter(j => j.dur <= quick * 1.5 + 20).sort((a, b) => a.dep - b.dep || a.arr - b.arr);
}
