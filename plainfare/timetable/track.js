// Journey IDs and following a trip. The ID holds the trip itself (day, trains and stops), so nothing is
// stored anywhere and it says nothing about who is travelling. It only works with the timetable it was made from.
import { legOf, dayOf } from './engine.js';
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', CHECK = 1021;
function running(T, d) {
  T.days ||= new Map(); if (!T.days.has(d)) T.days.set(d, d < 0 ? [] : T.trips.filter(t => t.days / 2 ** d & 1).map(t => t.i));
  return T.days.get(d);
}
const size = (T, i) => T.profiles[T.trips[i].prof].arr.length;
const check = (T, n) => Number((n * 7919n + BigInt([...T.net.asOf].reduce((h, c) => (h * 31 + c.charCodeAt()) % CHECK, 7))) % BigInt(CHECK));

// After the first train, a connection is saved as "the nth train out of this station", which keeps IDs short
const exits = (T, s) => [s, ...new Set(T.links[s].map(l => l.b))];
function leaving(T, day, s, after) {
  const { routes, at } = dayOf(T, day), out = [];
  for (const [r, on] of at[s]) if (on < routes[r].stops.length - 1) for (const x of routes[r].trips) { const dep = x.start + x.dep[on]; if (dep >= after) out.push([dep, x.t.i, x.start, on]); }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[3] - b[3]);
}
export function encodeId(T, day, legs) {
  const parts = [[day, T.net.days], [legs.length - 1, 8]];
  legs.forEach(({ ref: [i, back, on, off], calls }, k) => {
    const n = size(T, i);
    if (!k) { const list = running(T, day - back); parts.push([back, 2], [list.indexOf(i), list.length], [on, n - 1]); }
    else { const end = legs[k - 1].calls.at(-1), ways = exits(T, end.s), at = ways.indexOf(calls[0].s), nth = at < 0 ? -1 : leaving(T, day, calls[0].s, end.arr).findIndex(x => x[1] === i && x[3] === on);
      parts.push([at, ways.length], nth < 32 ? [0, 2] : [1, 2], [nth, nth < 32 ? 32 : 8192]); }
    parts.push([off - on - 1, n - on - 1]);
  });
  let n = 0n; for (const [v, base] of parts.reverse()) { if (v < 0 || v >= base) return null; n = n * BigInt(base) + BigInt(v); }
  n = n * BigInt(CHECK) + BigInt(check(T, n));
  let s = ''; do { s = ABC[Number(n % 32n)] + s; n /= 32n; } while (n); return s.padStart(8, '0').replace(/(.{4})(?=.)/g, '$1-');
}
export function decodeId(T, text) {
  const s = String(text).toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1'); if (s.length < 8 || s.length > 40 || [...s].some(c => !ABC.includes(c))) return null;
  let n = 0n; for (const c of s) n = n * 32n + BigInt(ABC.indexOf(c));
  const sum = Number(n % BigInt(CHECK)); n /= BigInt(CHECK); if (sum !== check(T, n)) return null;
  const take = base => { const v = Number(n % BigInt(base)); n /= BigInt(base); return v; };
  const day = take(T.net.days), count = take(8) + 1, legs = [];
  for (let k = 0; k < count; k++) {
    let i, start, on;
    if (!k) { const back = take(2), list = running(T, day - back); if (!list.length) return null; i = list[take(list.length)]; start = T.trips[i].start - back * 1440; on = take(size(T, i) - 1); }
    else { const end = legs[k - 1].calls.at(-1), ways = exits(T, end.s), s = ways[take(ways.length)], x = leaving(T, day, s, end.arr)[take(take(2) ? 8192 : 32)]; if (!x) return null; [, i, start, on] = x;
      if (s !== end.s) { const all = T.links[end.s].filter(l => l.b === s), l = all.find(l => l.days / 2 ** day & 1 && end.arr % 1440 >= l.from && end.arr % 1440 <= l.to) || all[0]; legs[k - 1].link = { mins: l.mins, mode: l.mode, to: l.b }; } }
    legs.push(legOf(T, T.trips[i], start, on, on + 1 + take(size(T, i) - on - 1)));
  }
  if (n) return null;
  const dep = legs[0].calls[0].dep, arr = legs.at(-1).calls.at(-1).arr;
  return { day, journey: { legs, dep, arr, dur: arr - dep, ch: count - 1, code: encodeId(T, day, legs) } };
}

// The moments worth telling someone about, in order. `name` turns a station number into its name
export function milestones(j, name) {
  const out = [];
  j.legs.forEach((l, i) => {
    const a = l.calls[0], z = l.calls.at(-1), last = i === j.legs.length - 1;
    out.push({ t: a.dep, step: i * 2, title: `Due to leave ${name(a.s)}`, note: `${l.operator}${a.pf ? `, platform ${a.pf}` : ''}` });
    if (last && z.arr - a.dep > 25) out.push({ t: z.arr - 15, title: `Due into ${name(z.s)} in 15 minutes`, note: 'Check for delays if you’re meeting them', soon: true });
    out.push({ t: z.arr, step: i * 2 + 1, title: last ? `Due into ${name(z.s)}` : `Due into ${name(z.s)} to change`, note: z.pf ? `Platform ${z.pf}` : '' });
  });
  return out;
}
// Where the trip should be at a moment, by the timetable. `now` is minutes after midnight on the day of travel
export function where(j, now, name) {
  const mins = n => n < 1 ? 'less than a minute' : n < 60 ? `${Math.ceil(n)} minute${Math.ceil(n) === 1 ? '' : 's'}` : n < 1440 ? `${Math.floor(n / 60)}h ${Math.floor(n % 60)}m` : `${Math.round(n / 1440)} day${Math.round(n / 1440) === 1 ? '' : 's'}`;
  const f = Math.max(0, Math.min(1, (now - j.dep) / (j.arr - j.dep)));
  if (now < j.dep) return { state: 'before', done: 0, head: `Sets off in ${mins(j.dep - now)}`, text: `From ${name(j.legs[0].calls[0].s)}`, hop: null };
  if (now >= j.arr) return { state: 'done', done: 1, head: 'Journey finished', text: `Due into ${name(j.legs.at(-1).calls.at(-1).s)} ${mins(now - j.arr)} ago`, hop: null };
  for (let i = 0; i < j.legs.length; i++) {
    const c = j.legs[i].calls;
    if (now < c[0].dep) return { state: 'change', done: f, head: `Changing at ${name(j.legs[i - 1].calls.at(-1).s)}`, text: `Next train${c[0].s === j.legs[i - 1].calls.at(-1).s ? '' : ` from ${name(c[0].s)}`} in ${mins(c[0].dep - now)}`, hop: [j.legs[i - 1].calls.at(-1).s, j.legs[i - 1].calls.at(-1).s, 0] };
    for (let k = 1; k < c.length; k++) {
      if (now < c[k].arr) return { state: 'ride', done: f, head: `Next stop ${name(c[k].s)}`, text: `${mins(c[k].arr - now)} away, after ${name(c[k - 1].s)}`, hop: [c[k - 1].s, c[k].s, (now - c[k - 1].dep) / (c[k].arr - c[k - 1].dep || 1)] };
      if (k < c.length - 1 && now < c[k].dep) return { state: 'ride', done: f, head: `At ${name(c[k].s)}`, text: `Next stop ${name(c[k + 1].s)}`, hop: [c[k].s, c[k].s, 0] };
    }
  }
}
// A calendar file with a reminder for each chosen moment, so alerts arrive with the page closed.
// `date` is the day of travel as YYYY-MM-DD, `utc` turns that date plus minutes into a UTC Date
export function calendar(j, list, name, utc) {
  const stamp = d => d.toISOString().replace(/[-:]|\.\d+/g, ''), clean = s => s.replace(/[\\,;]/g, c => '\\' + c).replace(/\n/g, '\\n');
  const fold = s => { const out = []; let line = ''; for (const c of s) { if (new TextEncoder().encode(line + c).length > 73) { out.push(line); line = ' '; } line += c; } out.push(line); return out.join('\r\n'); };
  const ends = `${name(j.legs[0].calls[0].s)} to ${name(j.legs.at(-1).calls.at(-1).s)}`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Plainfare//Journey//EN', ...list.flatMap((m, i) => ['BEGIN:VEVENT', `UID:${j.code}-${i}@plainfare`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(utc(m.t))}`, `DTEND:${stamp(utc(m.t + 1))}`, 'TRANSP:TRANSPARENT', `SUMMARY:${clean(m.title)}`, `DESCRIPTION:${clean(`${ends}. Journey ID ${j.code}. Timetabled, not live: check for delays.`)}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:PT0M', `DESCRIPTION:${clean(m.title)}`, 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}
