import test from 'node:test';
import assert from 'node:assert/strict';
import { darkness } from './sky.js';
test('winter afternoons get dark early and summer evenings stay light', () => {
  assert.equal(darkness('2027-01-12', 720), 0); assert.equal(darkness('2027-01-12', 1080), 1); assert.equal(darkness('2027-01-12', 60), 1);
  const dusk = darkness('2027-01-12', 980); assert.ok(dusk > 0 && dusk < 1); assert.equal(darkness('2027-06-21', 1200), 0); assert.equal(darkness('2027-06-21', 0), 1);
});
