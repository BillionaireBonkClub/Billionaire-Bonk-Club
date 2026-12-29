// A pan-and-zoom map drawn on canvas from station, track and coastline data.
const C = { sea: '#2b46f0', land: '#ffffff', near: '#dfe4ff', town: '#e9ecff', rail: '#aab4e8', dot: '#5b68b8', ink: '#0d1440', route: '#ff4b2b' };
const px = lon => (lon + 8) * 58, py = lat => (61 - lat) * 100;

export function makeMap(canvas, { onPick, pad }) {
  const g = canvas.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W = 1, H = 1, dpr = 1, v = { x: 300, y: 560, k: .6 }, net, XY = [], land, rail, ways = new Map(), tracks, route = null, shown = 1, anim = 0, order = [];
  const path = (rings, close) => { const p = new Path2D(); for (const r of rings) { r.forEach(([a, b], i) => i ? p.lineTo(px(b), py(a)) : p.moveTo(px(b), py(a))); if (close) p.closePath(); } return p; };
  const at = s => XY[s], sx = x => (x - v.x) * v.k + W / 2, sy = y => (y - v.y) * v.k + H / 2;
  function draw() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.sea; g.fillRect(0, 0, W, H);
    const k = v.k * dpr; g.setTransform(k, 0, 0, k, (W / 2 - v.x * v.k) * dpr, (H / 2 - v.y * v.k) * dpr);
    g.lineJoin = g.lineCap = 'round';
    if (land) { g.fillStyle = C.near; g.fill(land.near); g.fillStyle = C.land; g.fill(land.gb); g.fillStyle = C.town; g.fill(land.towns); }
    if (tracks) { g.strokeStyle = C.rail; g.lineWidth = Math.min(2.4, .8 + v.k * .25) / v.k; g.stroke(tracks); }
    if (route) {
      for (const w of route.walks) { g.strokeStyle = C.ink; g.setLineDash([2 / v.k, 7 / v.k]); g.lineWidth = 4 / v.k; g.beginPath(); g.moveTo(...w[0]); g.lineTo(...w[1]); g.stroke(); }
      g.setLineDash([]);
      let left = route.length * shown;
      for (const [w, col] of [[10, '#fff'], [6, C.route]]) { left = route.length * shown; g.strokeStyle = col; g.lineWidth = w / v.k; for (const l of route.lines) { if (left <= 0) break; g.beginPath(); g.moveTo(...l[0]); for (let i = 1; i < l.length && left > 0; i++) { const [a, b] = [l[i - 1], l[i]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), f = Math.min(1, left / (d || 1)); g.lineTo(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f); left -= d; } g.stroke(); } }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const taken = [], label = (s, big, late) => {
      const [x, y] = at(s), X = sx(x), Y = sy(y); if (X < -20 || Y < -20 || X > W + 20 || Y > H + 20) return;
      g.font = `${big ? 700 : 500} ${big ? 15 : 13}px Figtree, Arial, sans-serif`;
      const t = net.stations[s][0], w = g.measureText(t).width;
      for (const [dx, dy] of [[12, 5], [-12 - w, 5], [-w / 2, -14], [-w / 2, 26]]) {
        const b = [X + dx - 3, Y + dy - 14, w + 6, 19];
        if (taken.some(o => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3]) || (big && (b[0] < 0 || b[0] + b[2] > W))) continue;
        taken.push(b); const ink = () => { g.font = `${big ? 700 : 500} ${big ? 15 : 13}px Figtree, Arial, sans-serif`; if (big) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(b[0] - 4, b[1] - 2, b[2] + 8, b[3] + 5, 8); g.fill(); } else { g.strokeStyle = '#fff'; g.lineWidth = 4; g.strokeText(t, X + dx, Y + dy); }
        g.fillStyle = C.ink; g.fillText(t, X + dx, Y + dy); }; late ? late.push(ink) : ink(); return true;
      }
    };
    if (net) {
      const main = new Set(route?.ends), stops = new Set(route?.stops);
      const late = []; if (route) for (const s of route.ends) if (at(s)) label(s, true, late);
      const r = v.k > 5 ? 4 : v.k > 3.2 ? 2.4 : 0;
      for (const s of order) {
        const p = at(s); if (!p || main.has(s)) continue; const X = sx(p[0]), Y = sy(p[1]); if (X < 0 || Y < 0 || X > W || Y > H) continue;
        const on = stops.has(s), size = on ? 3.6 : r || (net.stations[s][5] === 3 ? 2.6 : 0); if (!size) continue;
        g.beginPath(); g.arc(X, Y, size, 0, 7); g.fillStyle = on ? '#fff' : C.dot; g.fill(); if (on) { g.strokeStyle = C.route; g.lineWidth = 2; g.stroke(); }
        if (on ? v.k > 3 : v.k > 9 || (v.k > 5 && net.stations[s][5] >= 2) || (v.k > (route ? 1.6 : 1) && net.stations[s][5] === 3)) label(s);
      }
      late.forEach(f => f());
      if (route) for (const s of new Set(route.ends)) { const p = at(s); if (!p) continue; g.beginPath(); g.arc(sx(p[0]), sy(p[1]), 7, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 4; g.stroke(); }
    }
  }
  let queued = false; const paint = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  const clamp = z => Math.max(.35, Math.min(60, z));
  function fly(to, reveal) {
    const from = { ...v }, id = ++anim, t0 = performance.now(), ms = calm ? 0 : 650;
    if (reveal) shown = 0;
    const step = now => { if (id !== anim) return; const t = ms ? Math.min(1, (now - t0) / ms) : 1, e = 1 - (1 - t) ** 3, u = ms ? Math.min(1, Math.max(0, now - t0 - 250) / 900) : 1;
      v.k = from.k * (to.k / from.k) ** e; v.x = from.x + (to.x - from.x) * e; v.y = from.y + (to.y - from.y) * e; if (reveal) shown = 1 - (1 - u) ** 3; draw(); if (t < 1 || (reveal && u < 1)) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function fit(pts, reveal, most = 9) {
    if (!pts.length) return; const p = pad(), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = clamp(Math.min(most, (W - p.l - p.r) / (x1 - x0 || 1), (H - p.t - p.b) / (y1 - y0 || 1)));
    fly({ k, x: (x0 + x1) / 2 + (p.r - p.l) / 2 / k, y: (y0 + y1) / 2 + (p.b - p.t) / 2 / k }, reveal);
  }
  const home = () => fit([[px(-6.2), py(58.7)], [px(1.8), py(50)]]);
  const zoom = (f, X = W / 2, Y = H / 2) => { anim++; shown = 1; const k = clamp(v.k * f); v.x += (X - W / 2) * (1 / v.k - 1 / k); v.y += (Y - H / 2) * (1 / v.k - 1 / k); v.k = k; paint(); };
  function trace(calls) { const out = []; calls.forEach((c, i) => { if (i) for (const n of ways.get(calls[i - 1].s + '-' + c.s) || []) if (at(n)) out.push(at(n)); if (at(c.s)) out.push(at(c.s)); }); return out; }
  let last = null;
  const api = {
    home, zoom, paint,
    data(m) { if (m.net) { net = m.net; const own = net.stations.map(s => s[2] ? [px(s[3]), py(s[2])] : null); XY = own.concat(XY.slice(own.length)); order = net.stations.map((_, i) => i).sort((a, b) => net.stations[b][5] - net.stations[a][5]); }
      if (m.land) land = { gb: path(m.land.gb, true), near: path(m.land.near, true), towns: path(m.land.towns, true) };
      if (m.rail) rail = m.rail;
      if (net && rail && !tracks) { XY = XY.slice(0, net.stations.length).concat(rail.extra.map(e => [px(e[1]), py(e[0])])); tracks = new Path2D(); for (const [a, b] of rail.edges) if (at(a) && at(b)) { tracks.moveTo(...at(a)); tracks.lineTo(...at(b)); } for (const [a, b, ...n] of rail.via) ways.set(a + '-' + b, n); if (last) api.show(last, false); }
      paint(); },
    show(j, move = true) {
      last = j; if (!j) { route = null; paint(); return; }
      const lines = j.legs.map(l => trace(l.calls)).filter(l => l.length > 1);
      route = { lines, ends: [...new Set([j.legs[0].calls[0].s, j.legs.at(-1).calls.at(-1).s, ...j.legs.flatMap(l => [l.calls[0].s, l.calls.at(-1).s])])], stops: j.legs.flatMap(l => l.calls.map(c => c.s)),
        walks: j.legs.slice(1).map((l, i) => [at(j.legs[i].calls.at(-1).s), at(l.calls[0].s)]).filter(w => w[0] && w[1] && w[0] !== w[1]), length: lines.reduce((n, l) => n + l.reduce((m, p, i) => i ? m + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0, 0), 0) };
      if (move) fit(lines.flat(), true); else { shown = 1; paint(); } },
    focus(list) { const p = list.map(at).filter(Boolean); fit(p, false, p.length > 1 ? 40 : 26); },
  };
  // Drag, pinch, wheel, tap
  const on = new Map(); let moved = 0, gap = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.offsetX, e.offsetY]); moved = on.size > 1 ? 99 : 0; gap = 0; });
  canvas.addEventListener('pointermove', e => { const o = on.get(e.pointerId); if (!o) return; const n = [e.offsetX, e.offsetY];
    if (on.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 5) { anim++; shown = 1; v.x -= (n[0] - o[0]) / v.k; v.y -= (n[1] - o[1]) / v.k; paint(); } on.set(e.pointerId, n); }
    else { on.set(e.pointerId, n); const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; } });
  const up = e => { if (on.has(e.pointerId) && e.type === 'pointerup' && moved < 6 && net) { let best = null, near = 22; net.stations.forEach((s, i) => { const p = XY[i]; if (!p) return; const d = Math.hypot(sx(p[0]) - e.offsetX, sy(p[1]) - e.offsetY) - s[5] * 2; if (d < near) { near = d; best = i; } }); if (best !== null) onPick(best); } on.delete(e.pointerId); gap = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener('keydown', e => { const d = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key]; if (d) { e.preventDefault(); anim++; shown = 1; v.x += d[0] / v.k; v.y += d[1] / v.k; paint(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); });
  let first = true;
  new ResizeObserver(() => { W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = W * dpr; canvas.height = H * dpr; if (first && W > 1) { first = false; home(); } draw(); }).observe(canvas);
  document.fonts?.ready.then(paint);
  return api;
}
