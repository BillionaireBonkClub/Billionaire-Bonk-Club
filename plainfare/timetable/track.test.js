import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeId, decodeId, milestones, where, calendar } from './track.js';
import { unpack, search } from './engine.js';
function make() { // 0 to 1, then two trains from 2 (a walk from 1) to 3
  const out = [], put = n => { while (n > 127) { out.push(n & 127 | 128); n >>= 7; } out.push(n); }, tr = [[[0, 0, 0], [1, 60, 62], [3, 200, 200]], [[2, 0, 0], [3, 40, 40]]], runs = [[0, 600], [1, 680], [1, 700]];
  put(2); for (const t of tr) { put(t.length); t.forEach(c => put(c[0] * 4 + 3)); } put(2); tr.forEach((t, i) => { put(i); for (let k = 1; k < t.length; k++) { put(t[k][1] - t[k - 1][2]); put(t[k][2] - t[k][1]); } });
  put(1); put(3); [0, 0, 0].forEach(put); put(3); let last = 0; for (const [p, s] of runs) { put(p - last); last = p; put(s); put(0); put(0); put(0); put(3); }
  return unpack({ asOf: '2026-12-17', days: 2, stations: ['Ayr', 'Bow', 'Coe', 'Dee'].map(n => [n, n, 0, 0, 5]), operators: [['Op', 0]], platforms: [''], links: [[1, 2, 5, 0, 1439, 3, 'walk']] }, Uint8Array.from(out));
}
const T = make(), j = search(T, [0], [3], 0, 590)[0], name = s => T.net.stations[s][0];
test('a journey ID brings back the same trip and rejects typos', () => {
  const id = encodeId(T, 0, j.legs), d = decodeId(T, ' ' + id.toLowerCase().replace(/-/g, ' ')); assert.equal(d.day, 0); assert.equal(d.journey.code, id); assert.deepEqual(d.journey.legs, j.legs); assert.equal(j.legs.length, 2);
  let wrong = 0; for (let i = 0; i < id.length; i++) if (id[i] !== '-') wrong += !!decodeId(T, id.slice(0, i) + (id[i] === '7' ? '8' : '7') + id.slice(i + 1)); assert.equal(wrong, 0); assert.equal(decodeId(T, 'hello'), null); assert.equal(decodeId(T, ''), null);
});
test('where follows the trip from start to finish', () => {
  const at = t => where(j, t, name); assert.equal(at(500).state, 'before'); assert.deepEqual(at(630).hop, [0, 1, .5]); assert.equal(at(665).state, 'change'); assert.match(at(665).text, /from Coe in 15 minutes/); assert.equal(at(720).state, 'done'); assert.equal(at(690).state, 'ride');
});
test('calendar has one alarm per chosen moment and short lines', () => {
  const list = milestones(j, name), c = calendar({ ...j, code: 'X' }, list, name, t => new Date(Date.UTC(2027, 0, 12, 0, t)));
  assert.equal(c.match(/BEGIN:VALARM/g).length, list.length); assert.match(c, /DTSTART:20270112T100000Z/); assert.ok(c.split('\r\n').every(l => l.length <= 75));
});
