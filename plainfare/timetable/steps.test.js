import test from 'node:test';
import assert from 'node:assert/strict';
import { changeSteps, tube } from './steps.js';
const S = [['Leeds', 'LDS', 0, 0, 10, 3, 1, 'leeds'], ['London Euston', 'EUS', 0, 0, 15, 3, 1, 'euston'], ['London Paddington', 'PAD', 0, 0, 15, 3, 1, 'paddington']];
const leg = (s, pf, arr, link) => ({ calls: [{ s, pf, arr }], link }), nxt = (s, pf, dep) => ({ calls: [{ s, pf, dep }] });
test('names both platforms and flags a tight change', () => {
  const c = changeSteps(S, leg(0, '5', 600), nxt(0, '9', 611));
  assert.deepEqual(c.steps, ['Get off at platform 5.', 'Follow signs to platform 9.']); assert.equal(c.tight, true); assert.equal(c.least, 10);
});
test('same platform, and unknown platforms, are said plainly', () => {
  assert.match(changeSteps(S, leg(0, '5', 600), nxt(0, '5', 640)).steps[1], /^Stay on platform 5/);
  assert.match(changeSteps(S, leg(0, '', 600), nxt(0, '', 640)).steps.join(), /No platform is planned.*departure screens/);
});
test('crossing London names the Tube line and both walks', () => {
  const c = changeSteps(S, leg(1, '4', 600, { mins: 13, mode: 'transfer' }), nxt(2, '1', 660));
  assert.deepEqual(c.steps, ['Get off at platform 4.', 'Walk to Euston Square Tube station.', 'Take the Circle or Hammersmith & City line, westbound, to Paddington.', 'At London Paddington, follow signs to platform 1.']);
  assert.equal(c.least, 43); assert.equal(tube('PAD', 'EUS').way, 'eastbound'); assert.equal(tube('EUS', 'XXX'), null);
});
