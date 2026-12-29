import test from 'node:test';
import assert from 'node:assert/strict';
import { budget, GOV } from './costs.js';
test('the breakdown adds up and what is left is the rest', () => {
  const b = budget(8);
  assert.equal(b.total, 842000 + (60000 + 12000 + 40000 + 15000 + 8 * 60000) * 10); assert.equal(b.total + b.left, GOV);
  assert.equal(b.rows.at(-1).left, b.left); assert.equal(b.rows.reduce((n, r) => n + r.cost, 0), b.total); assert.equal(budget(9).total - b.total, 600000);
});
