import { unpack, search } from './engine.js';
// Shared by the worker and, where workers are blocked, by the page itself
export const planner = postMessage => { let T; return async m => {
  try {
    if (m.search) return postMessage({ id: m.id, journeys: search(T, ...m.search) });
    const get = async f => { const r = await fetch(new URL('data/' + f, m.base)); if (!r.ok) throw Error(f + ' ' + r.status); return r; };
    get('rail.json').then(r => r.json()).then(rail => postMessage({ rail }), () => {});
    get('land.json').then(r => r.json()).then(land => postMessage({ land }), () => {});
    const net = await (await get('network.json')).json(), r = await get('timetable.bin'), parts = []; let n = 0;
    for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; postMessage({ loaded: n }); }
    const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    T = unpack(net, all); postMessage({ net });
  } catch (e) { postMessage({ id: m.id, error: String(e.message || e) }); }
}; };
if (typeof WorkerGlobalScope !== 'undefined') { const run = planner(m => postMessage(m)); onmessage = e => run(e.data); }
