import test from 'node:test';
import assert from 'node:assert/strict';
import { readTracks, joinTracks } from './map.js';
const enc = ns => new Uint8Array(ns.flatMap(v => { v = v < 0 ? -v * 2 - 1 : v * 2; const o = []; while (v > 127) { o.push(v & 127 | 128); v = Math.floor(v / 128); } return [...o, v]; })).buffer;
test('reads each track in both directions and skips empty ones', () => {
  const w = readTracks(enc([0, 2, 5400000, -150000, -1000, 200, 2, 5000000, 0, 10, 10]), [[9, 8], [1, 2], [3, 4]]);
  assert.equal(w.size, 4);
  const [a, b] = w.get('1-2');
  assert.ok(Math.abs(a[0] - 6.5 * 58) < 1e-6 && Math.abs(a[1] - 700) < 1e-6 && Math.abs(b[1] - 701) < 1e-6);
  assert.deepEqual(w.get('2-1'), [b, a]);
});
test('cuts out a detour into a station the train passes, and leaves a normal join alone', () => {
  assert.deepEqual(joinTracks([[0, 0], [5, 0], [5, 2]], [[5, 2], [5.01, 1], [5, .01], [9, 0]]), [[0, 0], [5, 0], [5, .01], [9, 0]]);
  assert.deepEqual(joinTracks([[0, 0], [5, 0]], [[5, 0], [7, 0], [9, 0]]), [[0, 0], [5, 0], [5, 0], [7, 0], [9, 0]]);
});
