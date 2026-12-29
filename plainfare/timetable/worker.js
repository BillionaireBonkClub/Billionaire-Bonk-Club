import { unpack, plan, moving } from './engine.js';
import { encodeId, decodeId } from './track.js';
// Shared by the worker and, where workers are blocked, by the page itself
export const planner = postMessage => { let T; return async m => {
  try {
    if (m.plan) { const r = plan(T, m.plan); for (const j of r.journeys) j.code = encodeId(T, m.plan.day, j.legs); return postMessage({ id: m.id, ...r }); }
    if (m.find) return postMessage({ found: decodeId(T, m.find) || {} });
    if (m.moving) return postMessage({ hops: moving(T, ...m.moving), span: m.moving });
    const get = async f => { const r = await fetch(new URL('data/' + f, m.base)); if (!r.ok) throw Error(f + ' ' + r.status); return r; };
    get('rail.json').then(r => r.json()).then(rail => postMessage({ rail }), () => {});
    get('tracks.bin').then(r => r.arrayBuffer()).then(tracks => postMessage({ tracks }), () => {});
    Promise.all([get('land.json').then(r => r.json()), get('land.bin').then(r => r.arrayBuffer())]).then(([land, shapes]) => postMessage({ land, shapes }), () => {});
    const net = await (await get('network.json')).json(), r = await get('timetable.bin'), parts = []; let n = 0;
    for (const rd = r.body.getReader(); ;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; postMessage({ loaded: n }); }
    const all = new Uint8Array(n); let at = 0; for (const p of parts) { all.set(p, at); at += p.length; }
    T = unpack(net, all); postMessage({ net });
  } catch (e) { postMessage({ id: m.id, error: String(e.message || e) }); }
}; };
if (typeof WorkerGlobalScope !== 'undefined') { const run = planner(m => postMessage(m)); onmessage = e => run(e.data); }
