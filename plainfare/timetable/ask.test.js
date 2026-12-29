import test from 'node:test';
import assert from 'node:assert/strict';
import { basic, resolve } from './ask.js';
const P = ['Brighton', 'Edinburgh', 'Leeds', 'Bath Spa', 'York', 'Reading', 'Bognor Regis', 'Birmingham New Street'].map((name, i) => ({ name, code: 'X' + i, of: [i], busy: 9 })).concat({ name: 'London (any)', code: 'All', of: [20, 21], busy: 99 });
const O = ['Northern', 'CrossCountry', 'LNER'], ctx = { today: '2026-12-29, Tuesday, 10:00', trip: { from: 'Leeds', to: 'Bath Spa', date: '2027-01-12', time: '08:00' } };
const go = t => { const b = basic(t, ctx, P, O); return b.search && resolve(b.search, P, O, [20, 30]); };
test('basic mode reads places, wishes and times', () => {
  let q = go('I want to go from Brighton to Edinburgh but avoid London and Northern trains');
  assert.deepEqual([q.from.name, q.to.name, q.rules.avoid, q.rules.avoidOps], ['Brighton', 'Edinburgh', [20, 30], ['Northern']]);
  q = go('get me to York by 6pm tomorrow with no replacement buses'); assert.deepEqual([q.from.name, q.to.name, q.date, q.time, q.rules.arriveBy, q.rules.noBus], ['Leeds', 'York', '2026-12-30', '18:00', true, true]);
  q = go('Brighton to Bognor on Friday morning via Reading'); assert.deepEqual([q.to.name, q.date, q.time, q.rules.via], ['Bognor Regis', '2027-01-01', '08:00', [5]]);
  assert.equal(go('from Narnia to York').problem, 'Narnia'); assert.equal(go('Hello, Leeds to York').from.name, 'Leeds');
  assert.equal(go('direct trains only please').rules.maxTrains, 1); assert.equal(go("I've got heavy luggage").rules.extra, 10);
});
test('basic mode is honest about prices and asks when lost', () => {
  assert.match(basic("What's my cheapest option?", ctx, P, O).say, /can't see real fares/); assert.equal(basic('hello', ctx, P, O).search, null);
});
test('AI answers are checked before use', () => {
  assert.equal(resolve({ from: 'Narnia', to: 'York' }, P, O, []).problem, 'Narnia'); assert.equal(resolve('x', P, O, []), null);
  const q = resolve({ from: 'Leeds', to: 'York', date: 'soon', time: '99:99', arriveBy: true, maxChanges: 99, sort: 'evil', avoid: 'Reading', avoidOperators: ['nobody'] }, P, O, []);
  assert.deepEqual([q.date, q.time, q.sort, q.rules], [undefined, undefined, 'dep', { avoid: [5] }]);
});
