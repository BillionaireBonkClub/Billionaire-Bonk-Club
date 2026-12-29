// Serves the site and fetches live departures, so the rail API key never reaches the browser.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const BASE = 'https://api1.raildata.org.uk/1010-live-departure-board-dep1_2/LDBWS/api/20220120';
const CACHE_MS = 30_000;

export function simplify(board) {
  return (board.trainServices ?? []).map(s => {
    const call = (s.subsequentCallingPoints ?? []).flatMap(g => g.callingPoint ?? []).find(c => c.crs === board.filtercrs);
    return {
      due: s.std, expected: s.etd, platform: s.platform ?? null, operator: s.operator ?? '',
      to: (s.destination ?? []).map(d => d.locationName).join(' and '),
      cancelled: Boolean(s.isCancelled) || s.etd === 'Cancelled',
      reason: s.cancelReason ?? s.delayReason ?? null,
      arrives: call ? (/^\d\d:\d\d/.test(call.et ?? '') ? call.et : call.st) : null,
    };
  });
}

export function makeServer({ key, base = BASE, fetcher = fetch, now = Date.now } = {}) {
  const cache = new Map();
  const live = (from, to) => {
    const id = from + to, hit = cache.get(id);
    if (hit && now() - hit.at < CACHE_MS) return hit.data;
    if (cache.size > 2000) cache.clear();
    const data = (async () => {
      const r = await fetcher(`${base}/GetDepBoardWithDetails/${from}?numRows=8&filterCrs=${to}&filterType=to&timeWindow=120`,
        { headers: { 'x-apikey': key, accept: 'application/json' }, signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new Error(`rail feed returned ${r.status}`);
      const b = await r.json();
      return { updated: b.generatedAt ?? null, trains: simplify({ ...b, filtercrs: to }) };
    })();
    cache.set(id, { at: now(), data });
    data.catch(() => cache.delete(id));
    return data;
  };
  const json = (res, code, body) => res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));

  return createServer(async (req, res) => {
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { return json(res, 400, { error: 'bad_request' }); }
    if (req.method !== 'GET') return json(res, 405, { error: 'method_not_allowed' });
    if (url.pathname === '/api/departures') {
      const from = url.searchParams.get('from') ?? '', to = url.searchParams.get('to') ?? '';
      if (![from, to].every(c => /^[A-Z]{3}$/.test(c)) || from === to) return json(res, 400, { error: 'bad_station' });
      if (!key) return json(res, 503, { error: 'not_connected' });
      try { return json(res, 200, await live(from, to)); }
      catch (e) { console.error('Live departures failed:', e.message); return json(res, 502, { error: 'feed_unavailable' }); }
    }
    if (url.pathname === '/' || url.pathname === '/index.html') {
      const html = await readFile(new URL('./index.html', import.meta.url));
      return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff' }).end(html);
    }
    json(res, 404, { error: 'not_found' });
  });
}

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const port = process.env.PORT || 3000;
  makeServer({ key: process.env.RAIL_API_KEY }).listen(port, () =>
    console.log(`Plainfare on port ${port}. Live trains: ${process.env.RAIL_API_KEY ? 'on' : 'off, set RAIL_API_KEY'}`));
}
