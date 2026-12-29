import test from 'node:test';
import assert from 'node:assert/strict';
import { steps, splitCode, newSecret, nextStep, report, clean } from './checkin.js';
const leg = (a, b, dep, arr) => ({ calls: [{ s: a, dep }, { s: b, arr }] }), name = s => 'ABCD'[s], list = steps({ legs: [leg(0, 1, 489, 555), leg(2, 3, 603, 867)] }, name);
test('each train has an on step and an off step', () => { assert.deepEqual(list.map(s => s.ask), ['I’m on the 08:09 train', 'I’m off at B', 'I’m on the 10:03 train', 'I’ve arrived']); });
test('codes split into a trip and a private part', () => {
  const s = newSecret(); assert.deepEqual(splitCode(` AB12-CD34.${s.toLowerCase()} `), { trip: 'AB12-CD34', secret: s, bad: false }); assert.equal(splitCode('AB12-CD34').secret, ''); assert.equal(splitCode('AB12.12').bad, true); assert.notEqual(newSecret(), s);
});
test('followers hear the latest step, and when one is overdue', () => {
  assert.equal(nextStep(list, {}), 0); assert.equal(nextStep(list, { 0: 1, 1: 1 }), 2); assert.equal(nextStep(list, { 3: 1 }), null);
  assert.deepEqual(report(list, {}, 480), { last: null, done: false, late: 0 }); assert.equal(report(list, {}, 505).late, 16); assert.deepEqual(report(list, { 0: 1 }, 500), { last: 0, done: false, late: 0 }); assert.equal(report(list, { 3: 1 }, 2000).done, true);
  assert.deepEqual(clean({ 0: 5, 9: 5, x: 1, 1: '<b>' }, 4), { 0: 5 }); assert.deepEqual(clean(null, 4), {});
});
