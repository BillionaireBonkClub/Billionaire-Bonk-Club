import test from 'node:test';
import assert from 'node:assert/strict';
import { unpack, search, plan, moving } from './engine.js';

// A made-up network, packed the same way as build.py
function make(stations, trains, links = []) {
  const out = [], put = n => { while (n > 127) { out.push(n & 127 | 128); n >>= 7; } out.push(n); };
  put(trains.length); for (const t of trains) { put(t.calls.length); t.calls.forEach(c => put(c[0] * 4 + (c[3] ?? 3))); }
  put(trains.length); trains.forEach((t, i) => { put(i); for (let k = 1; k < t.calls.length; k++) { put(t.calls[k][1] - t.calls[k - 1][2]); put(t.calls[k][2] - t.calls[k][1]); } });
  put(trains.length); for (const t of trains) { put(t.calls.length); t.calls.forEach(c => put(c[4] ?? 0)); }
  put(trains.length); trains.forEach((t, i) => { put(i ? 1 : 0); put(t.calls[0][2]); put(t.op ?? 0); put(t.split ?? 0); put(i); put(t.days ?? 1); });
  return unpack({ stations: stations.map((c, i) => ['S' + i, 'S' + i, 0, 0, c]), operators: [['Op', 0], ['Other', 0], ['Op', 1]], platforms: ['', '1', '2'], links }, Uint8Array.from(out));
}
const c = (s, a, d = a, f, p) => [s, a, d, f, p];
test('planned platforms come through', () => {
  const T = make([5, 5], [{ calls: [c(0, 600, 600, 3, 1), c(1, 630, 630, 3, 2)] }]);
  assert.deepEqual(search(T, [0], [1], 0, 590)[0].legs[0].calls.map(x => x.pf), ['1', '2']);
});
test('changes need the station minimum time', () => {
  const T = make([5, 5, 5], [{ calls: [c(0, 600), c(1, 630)] }, { calls: [c(1, 634), c(2, 660)] }, { calls: [c(1, 635), c(2, 670)] }]);
  const [j] = search(T, [0], [2], 0, 590); assert.equal(j.arr, 670); assert.equal(j.ch, 1);
});
test('a link between stations includes both platform times', () => {
  const T = make([5, 5, 7, 5], [{ calls: [c(0, 600), c(1, 630)] }, { calls: [c(2, 651), c(3, 660)] }, { calls: [c(2, 652), c(3, 670)] }], [[1, 2, 10, 0, 1439, 1, 'walk']]);
  const [j] = search(T, [0], [3], 0, 590); assert.equal(j.arr, 670); assert.equal(j.legs[0].link.mins, 10);
});
test('set-down-only and pick-up-only calls are respected', () => {
  const T = make([5, 5, 5], [{ calls: [c(0, 600), c(1, 620, 620, 1), c(2, 640)] }, { calls: [c(0, 605), c(1, 625, 625, 2), c(2, 645)] }]);
  assert.equal(search(T, [0], [1], 0, 590)[0].dep, 605); assert.equal(search(T, [1], [2], 0, 590)[0].dep, 620);
});
test('trains only run on their days, and overnight trains carry over', () => {
  const T = make([5, 5, 5], [{ calls: [c(0, 1430), c(1, 1450), c(2, 1470)], days: 1 }, { calls: [c(0, 600), c(2, 640)], days: 2 }]);
  assert.equal(search(T, [0], [2], 0, 590).length, 0); assert.equal(search(T, [1], [2], 1, 0)[0].dep, 10);
  assert.equal(search(T, [0], [2], 1, 590)[0].arr, 640);
});
test('a faster train overtaking a slower one is found', () => {
  const T = make([5, 5], [{ calls: [c(0, 600), c(1, 700)] }, { calls: [c(0, 610), c(1, 650)] }]);
  assert.deepEqual(search(T, [0], [1], 0, 590).map(j => j.dep), [610]);
});
test('wishes: avoid places and operators, no buses, fewer changes, longer changes', () => {
  const T = make([5, 5, 5, 5], [{ calls: [c(0, 600), c(1, 610), c(3, 620)] }, { calls: [c(0, 600), c(2, 630)] }, { calls: [c(2, 640), c(3, 700)], op: 1 }, { calls: [c(0, 605), c(3, 690)], op: 2 }]);
  const run = r => search(T, [0], [3], 0, 590, 60, r).map(j => j.arr);
  assert.deepEqual(run({}), [620]); assert.deepEqual(run({ avoid: [1] }), [690]); assert.deepEqual(run({ avoid: [1], noBus: true }), [700]);
  assert.deepEqual(run({ avoid: [1], noBus: true, avoidOps: ['Other'] }), []); assert.deepEqual(run({ avoid: [1], noBus: true, maxTrains: 1 }), []); assert.deepEqual(run({ avoid: [1], noBus: true, extra: 10 }), []);
});
test('via joins two searches, stays on a through train, and arrive-by keeps to the limit', () => {
  const T = make([5, 5, 5], [{ calls: [c(0, 600), c(1, 620, 622), c(2, 640)] }, { calls: [c(0, 610), c(2, 630)] }, { calls: [c(0, 700), c(1, 720)] }, { calls: [c(1, 724), c(2, 740)] }, { calls: [c(1, 726), c(2, 750)] }]);
  const a = plan(T, { from: [0], to: [2], day: 0, time: 590, rules: { via: [1] } }).journeys;
  assert.deepEqual(a.map(j => [j.dep, j.arr, j.ch]), [[600, 640, 0], [700, 750, 1]]); assert.equal(a[0].legs[0].calls.length, 3);
  assert.deepEqual(plan(T, { from: [0], to: [2], day: 0, time: 640, rules: { arriveBy: true } }).journeys.map(j => j.arr), [630]);
});
test('moving lists one entry per train at any moment, on running days only', () => {
  const T = make([5, 5, 5], [{ calls: [c(0, 600), c(1, 610, 612), c(2, 620)] }, { calls: [c(0, 600), c(2, 640)], days: 2 }, { calls: [c(0, 600), c(2, 640)], op: 2 }]);
  const at = t => { const m = moving(T, t, t + 1), r = []; for (let i = 0; i < m.length; i += 6) if (m[i + 2] <= t && t < m[i + 3]) r.push([...m.slice(i, i + 2)]); return r; };
  assert.deepEqual(at(605), [[0, 1]]); assert.deepEqual(at(611), [[1, 1]]); assert.deepEqual(at(619), [[1, 2]]); assert.deepEqual(at(620), []); assert.deepEqual(at(1440 + 605), [[0, 2]]);
});
