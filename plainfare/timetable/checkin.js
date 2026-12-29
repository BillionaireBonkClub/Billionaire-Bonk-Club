// Check-ins. A traveller's code is the journey ID, a dot, then a private part made for them. Check-ins are saved
// under a scrambled form of the whole code, with only a step number and a time: no names and no trip details.
const ABC = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const newSecret = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => ABC[b & 31]).join('');
export function splitCode(text) {
  const [trip, own = ''] = String(text).trim().split('.'), s = own.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return { trip, secret: s.length === 6 && [...s].every(c => ABC.includes(c)) ? s : '', bad: String(text).includes('.') && s.length !== 6 };
}
const clock = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
// Two steps for each train: getting on, then getting off
export function steps(j, name) {
  return j.legs.flatMap((l, i) => { const a = l.calls[0], z = l.calls.at(-1), last = i === j.legs.length - 1, ride = l.bus ? 'bus' : 'train';
    return [{ t: a.dep, ask: `I’m on the ${clock(a.dep)} ${ride}`, told: `On the ${clock(a.dep)} ${ride} from ${name(a.s)}` }, { t: z.arr, ask: last ? 'I’ve arrived' : `I’m off at ${name(z.s)}`, told: last ? `Arrived at ${name(z.s)}` : `Off the ${ride} at ${name(z.s)}` }]; });
}
export const clean = (c, n) => Object.fromEntries(Object.entries(c && typeof c === 'object' ? c : {}).filter(([k, v]) => /^\d+$/.test(k) && +k < n && Number.isFinite(v) && v > 0));
export const nextStep = (list, checks) => { const done = Object.keys(checks).map(Number), n = done.length ? Math.max(...done) + 1 : 0; return n < list.length ? n : null; };
// What a follower should be told. `now` is minutes after midnight on the day of travel
export function report(list, checks, now) {
  const n = nextStep(list, checks), last = n === null ? list.length - 1 : n - 1, late = n === null ? 0 : Math.floor(now - list[n].t);
  return { last: last >= 0 ? last : null, done: n === null, late: late >= 10 && late < 1440 ? late : 0 };
}
// Shared storage where the page has it, otherwise this device only. `change(checks, shared)` runs on every update
export async function openCheckins(code, change) {
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('plainfare:' + code))), id = [...hash].slice(0, 20).map(b => b.toString(16).padStart(2, '0')).join(''), key = 'plainfare-check-' + id;
  const read = () => { try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; } }, store = c => { try { localStorage.setItem(key, JSON.stringify(c)); } catch { /* storage blocked */ } };
  let doc = null, stop = () => {}, closed = false, busy = Promise.resolve();
  const local = () => { if (!closed) change(read(), false); }, heard = e => { if (e.key === key && !doc) local(); };
  addEventListener('storage', heard); local();
  (async () => { let db = null; try { db = await window.claude?.use('db'); } catch { /* not available */ } if (!db || closed) return;
    doc = db.doc('checkins/' + id);
    stop = doc.onSnapshot(s => { if (closed) return; if (s.exists) { store(s.data().checks); change(s.data().checks, true); } else if (!s.metadata.fromCache) change(read(), true); }, () => { doc = null; local(); }); })();
  return {
    save(checks) { store(checks); change(checks, !!doc); if (!doc) return Promise.resolve(false); busy = busy.catch(() => {}).then(() => doc.set({ checks })).then(() => true, () => { change(checks, false); return false; }); return busy; },
    close() { closed = true; stop(); removeEventListener('storage', heard); },
  };
}
