import test from 'node:test';
import assert from 'node:assert/strict';
import { unpack, search } from './engine.js';

// A made-up network, packed the same way as build.py
function make(stations, trains, links = []) {
  const out = [], put = n => { while (n > 127) { out.push(n & 127 | 128); n >>= 7; } out.push(n); };
  put(trains.length); for (const t of trains) { put(t.calls.length); t.calls.forEach(c => put(c[0] * 4 + (c[3] ?? 3))); }
  put(trains.length); trains.forEach((t, i) => { put(i); for (let k = 1; k < t.calls.length; k++) { put(t.calls[k][1] - t.calls[k - 1][2]); put(t.calls[k][2] - t.calls[k][1]); } });
  put(trains.length); for (const t of trains) { put(t.calls.length); t.calls.forEach(c => put(c[4] ?? 0)); }
  put(trains.length); trains.forEach((t, i) => { put(i ? 1 : 0); put(t.calls[0][2]); put(0); put(t.split ?? 0); put(i); put(t.days ?? 1); });
  return unpack({ stations: stations.map((c, i) => ['S' + i, 'S' + i, 0, 0, c]), operators: [['Op', 0]], platforms: ['', '1', '2'], links }, Uint8Array.from(out));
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
