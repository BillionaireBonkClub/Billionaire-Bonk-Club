import test from 'node:test';
import assert from 'node:assert/strict';
import { DONATE, donateBox } from './donate.js';
test('stays closed until a recipient and a way to pay are set', () => {
  for (const d of [{ who: '', wallet: 'abc', network: 'Bitcoin', card: '' }, { who: 'A', wallet: 'abc', network: '', card: '' }, { who: 'A', wallet: '', network: '', card: 'javascript:alert(1)' }])
    assert.match(donateBox(d), /aren't open yet/);
});
test('shows the recipient, network and escaped address', () => {
  const h = donateBox({ who: 'Test Ltd', wallet: '<b>abc', network: 'Bitcoin', card: 'https://example.com/x' });
  assert.match(h, /Test Ltd/); assert.match(h, /only on the Bitcoin network/); assert.ok(!h.includes('<b>abc')); assert.match(h, /href="https:\/\/example.com\/x"/);
});
test('any published wallet names its network and recipient', () => { if (DONATE.wallet) assert.ok(DONATE.network && DONATE.who); });
