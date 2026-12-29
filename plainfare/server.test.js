import test from 'node:test';
import assert from 'node:assert/strict';
import { makeServer } from './server.js';

const board = { generatedAt: '2027-01-05T08:00:00Z', trainServices: [
  { std: '08:30', etd: 'On time', platform: '4', operator: 'LNER', destination: [{ locationName: 'Edinburgh' }], subsequentCallingPoints: [{ callingPoint: [{ crs: 'YRK', st: '10:24', et: '10:31' }] }] },
  { std: '09:00', etd: 'Cancelled', isCancelled: true, cancelReason: 'a fault', destination: [{ locationName: 'Leeds' }] }] };
async function run(opts, fn) {
  const s = makeServer(opts); await new Promise(r => s.listen(0, r));
  try { await fn(p => fetch(`http://localhost:${s.address().port}${p}`)); } finally { s.close(); }
}
test('returns simplified trains, sends the key upstream and caches', async () => {
  const calls = [];
  const fetcher = async (u, o) => { calls.push([u, o.headers['x-apikey']]); return Response.json(board); };
  await run({ key: 'k', fetcher }, async get => {
    const r = await get('/api/departures?from=KGX&to=YRK'), text = await r.text(), b = JSON.parse(text);
    assert.equal(b.trains[0].arrives, '10:31'); assert.equal(b.trains[0].cancelled, false);
    assert.equal(b.trains[1].cancelled, true); assert.equal(b.trains[1].arrives, null);
    await get('/api/departures?from=KGX&to=YRK');
    assert.equal(calls.length, 1); assert.equal(calls[0][1], 'k'); assert.match(calls[0][0], /KGX\?.*filterCrs=YRK/);
  });
});
test('rejects bad stations and reports a missing key', () => run({}, async get => {
  assert.equal((await get('/api/departures?from=../x&to=YRK')).status, 400);
  assert.equal((await get('/api/departures?from=KGX&to=YRK')).status, 503);
  assert.equal((await get('/server.js')).status, 404);
  assert.equal((await get('/')).status, 200);
}));
test('a feed failure is reported and not cached', async () => {
  let n = 0; const fetcher = async () => ++n === 1 ? new Response('', { status: 500 }) : Response.json({});
  await run({ key: 'k', fetcher }, async get => {
    assert.equal((await get('/api/departures?from=KGX&to=YRK')).status, 502);
    assert.deepEqual((await (await get('/api/departures?from=KGX&to=YRK')).json()).trains, []);
  });
});
