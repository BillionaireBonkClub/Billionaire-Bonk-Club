// A pan-and-zoom map drawn on canvas: shaded hills, coast, towns and the real shape of the railway.
const DAY = { halo: '#fbfaf3e6', sea: '#9fcfe3', shore: '#c9e6f0', land: '#f1f1e4', far: '#e6e8dd', town: '#dcd3cb', water: '#9fcfe3', rail: '#56607c', ink: '#0f2733', soft: '#4d5c66' };
const NIGHT = { halo: '#050f1ae6', sea: '#06131f', shore: '#0c2a3d', land: '#0e2232', far: '#0a1a27', town: '#f2a93b', water: '#06131f', rail: '#4d7f9c', ink: '#e9f3f7', soft: '#a9c0cb', dark: true };
export const LEG = ['#e8361c', '#4038d6', '#00795c', '#b01474', '#8a5200'];
const px = lon => (lon + 8) * 58, py = lat => (61 - lat) * 100;

// tracks.bin and land.bin: for each line, a point count, then steps of latitude and longitude in small parts of a degree, all zigzag LEB128
function reader(buf, unit) {
  const b = new Uint8Array(buf); let i = 0;
  const num = () => { let v = 0, s = 0, c; do { c = b[i++]; v += (c & 127) * 2 ** s; s += 7; } while (c > 127); return v; }, step = () => { const v = num(); return v % 2 ? -(v + 1) / 2 : v / 2; };
  return () => { let y = 0, x = 0; const p = []; for (let n = step(); n > 0; n--) { y += step(); x += step(); p.push([px(x / unit), py(y / unit)]); } return p; };
}
export function readTracks(buf, pairs) {
  const line = reader(buf, 1e5), ways = new Map();
  for (const [s, t] of pairs) { const p = line(); if (p.length > 1) { ways.set(s + '-' + t, p); ways.set(t + '-' + s, [...p].reverse()); } }
  return ways;
}

// Joins b on to a at a station the train doesn't call at. If b first runs back along a, that detour is cut out
export function joinTracks(a, b) {
  const near = .06, reach = 6; let best = null;
  for (let j = 1, run = 0; j < b.length - 1 && run < reach; j++) {
    run += Math.hypot(b[j][0] - b[j - 1][0], b[j][1] - b[j - 1][1]);
    for (let i = a.length - 1, back = 0; i > 0 && back < reach; i--) {
      const p = a[i - 1], q = a[i], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy) || 1e-9, f = Math.max(0, Math.min(1, ((b[j][0] - p[0]) * dx + (b[j][1] - p[1]) * dy) / L / L));
      back += L * (1 - f);
      if (Math.hypot(p[0] + dx * f - b[j][0], p[1] + dy * f - b[j][1]) < near && back + run > near * 6) { best = [i, j]; break; }
      back += L * f;
    }
  }
  if (best) { a.length = best[0]; a.push(...b.slice(best[1])); } else a.push(...b);
  return a;
}

export function makeMap(canvas, { onPick, onTrain, pad, live, night }) {
  let g = canvas.getContext('2d'), C = DAY, dark = 0; const dayG = g, nightG = night.getContext('2d'), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let W = 1, H = 1, dpr = 1, v = { x: 300, y: 560, k: .6 }, net, XY = [], land, rail, raw, ways = new Map(), via = new Map(), fine, rough, route = null, shown = 1, anim = 0, order = [], relief = null;
  const img = new Image(); img.onload = () => { relief = img; paint(); }; img.src = new URL('data/relief.webp', import.meta.url).href;
  // Rounds corners by curving between the middles of the sides
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const ring = (r, p) => { if (r.length < 3) return; p.moveTo(...mid(r.at(-1), r[0])); r.forEach((q, i) => p.quadraticCurveTo(...q, ...mid(q, r[(i + 1) % r.length]))); p.closePath(); };
  const path = rings => { const p = new Path2D(); for (const r of rings) ring(r, p); return p; };
  const at = s => XY[s], sx = x => (x - v.x) * v.k + W / 2, sy = y => (y - v.y) * v.k + H / 2;
  // Small shapes are grouped into squares, so only what's near the view gets drawn
  const group = (list, add) => { const m = new Map(); for (const l of list) { if (!l.length) continue; const id = Math.floor(l[0][0] / 45) + ',' + Math.floor(l[0][1] / 45); let c = m.get(id); if (!c) m.set(id, c = { p: new Path2D(), x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 }); add(l, c.p); for (const [x, y] of l) { c.x0 = Math.min(c.x0, x); c.x1 = Math.max(c.x1, x); c.y0 = Math.min(c.y0, y); c.y1 = Math.max(c.y1, y); } } return [...m.values()]; };
  const inView = cells => { const x = W / 2 / v.k + 3, y = H / 2 / v.k + 3; return cells.filter(c => c.x1 > v.x - x && c.x0 < v.x + x && c.y1 > v.y - y && c.y0 < v.y + y); };
  const trail = (l, p = new Path2D()) => { l.forEach((q, i) => i ? p.lineTo(...q) : p.moveTo(...q)); return p; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function draw() { if (aboard) return slide(); base(); if (dark > .02) { g = nightG; C = NIGHT; base(); g = dayG; C = DAY; } dots(); }
  function base() {
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.fillStyle = C.sea; g.fillRect(0, 0, W, H);
    const k = v.k * dpr; g.setTransform(k, 0, 0, k, (W / 2 - v.x * v.k) * dpr, (H / 2 - v.y * v.k) * dpr);
    g.lineJoin = g.lineCap = 'round';
    if (land) {
      g.strokeStyle = C.shore; g.lineWidth = 7 / v.k; g.stroke(land.all);
      g.fillStyle = C.land; g.fill(land.all);
      if (relief) { g.save(); g.clip(land.all); g.globalAlpha = Math.max(.35, Math.min(1, 1.25 - v.k / 40)) * (C.dark ? .13 : 1); g.imageSmoothingQuality = 'high'; g.drawImage(relief, px(-11), py(61), 14.4 * 58, 1200); g.restore(); }
      g.globalAlpha = .55; g.fillStyle = C.far; g.fill(land.near); g.globalAlpha = 1;
      const towns = inView(land.towns); g.strokeStyle = g.fillStyle = C.town;
      if (C.dark) for (const [a, w] of [[.13, 9], [.18, 4]]) { g.globalAlpha = a; g.lineWidth = w / v.k; for (const c of towns) g.stroke(c.p); }
      g.globalAlpha = C.dark ? (v.k < 2 ? .8 : .3) : .8; for (const c of towns) g.fill(c.p); g.globalAlpha = 1; g.fillStyle = C.water; for (const c of inView(land.water)) g.fill(c.p);
    }
    if (fine) { g.globalAlpha = route ? .5 : .8; g.strokeStyle = C.rail; g.lineWidth = Math.min(2.6, .7 + v.k * .16) / v.k; if (v.k > 3) for (const c of inView(fine)) g.stroke(c.p); else g.stroke(rough); g.globalAlpha = 1; }
    for (const [x0, x1, y0, y1, X0, Y0, X1, Y1] of [[2.3, 3.4, 53, 48, 2.3, 0, 3.4, 0], [-6, 5, 49.45, 49, 0, 49.45, 0, 49]]) { // the map data stops here, so fade it out
      const f = X0 ? g.createLinearGradient(px(X0), 0, px(X1), 0) : g.createLinearGradient(0, py(Y0), 0, py(Y1)); f.addColorStop(0, C.sea + '00'); f.addColorStop(.85, C.sea); g.fillStyle = f; g.fillRect(px(x0), py(y0), px(x1) - px(x0) + 900, py(y1) - py(y0) + 900); }
    let head = null;
    if (route) {
      for (const w of route.walks) { g.strokeStyle = C.ink; g.setLineDash([1 / v.k, 8 / v.k]); g.lineWidth = 4.5 / v.k; g.beginPath(); g.moveTo(...w[0]); g.lineTo(...w[1]); g.stroke(); }
      g.setLineDash([]);
      let parts = route.lines.map(l => [l.path, l.col]);
      if (shown < 1) { let left = route.length * shown; parts = []; for (const l of route.lines) { if (left <= 0) break; const cut = [l.pts[0]]; for (let i = 1; i < l.pts.length && left > 0; i++) { const a = l.pts[i - 1], b = l.pts[i], d = dist(a, b), f = Math.min(1, left / (d || 1)); cut.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); left -= d; } head = [cut.at(-1), l.col]; parts.push([trail(cut), l.col]); } }
      for (const [p] of parts) { g.strokeStyle = '#fff'; g.lineWidth = 9.5 / v.k; g.stroke(p); }
      for (const [p, c] of parts) { g.strokeStyle = c; g.lineWidth = 5.5 / v.k; g.stroke(p); }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const seen = (X, Y) => X > -20 && Y > -20 && X < W + 20 && Y < H + 20, calls = route?.stops, r = v.k > 14 ? 5 : v.k > 6 ? 3.4 : v.k > 3.4 ? 2.2 : 0;
    if (r && net) for (const s of order) { // dots first, so names always sit on top
      const p = at(s); if (!p || calls?.has(s) || (v.k < 6 && net.stations[s][5] < 2)) continue; const X = sx(p[0]), Y = sy(p[1]); if (!seen(X, Y)) continue;
      g.beginPath(); g.arc(X, Y, C.dark ? r * .7 : r, 0, 7); g.fillStyle = C.dark ? '#7fa9c0' : '#fff'; g.fill(); if (C.dark) continue; g.strokeStyle = C.rail; g.lineWidth = r > 3 ? 2 : 1.4; g.stroke();
    }
    if (calls && shown === 1) for (const p of calls.values()) { g.beginPath(); g.arc(sx(p[0]), sy(p[1]), v.k > 3 ? 4 : 2.6, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = C.ink; g.lineWidth = v.k > 3 ? 2 : 1.2; g.stroke(); }
    const edge = pad().r > 400 ? W - 424 : W - 4; // stay clear of the open chat
    const taken = [], text = (t, X, Y, { size = 13, weight = 500, ink = C.ink, spots, pill, late }) => {
      g.font = `${weight} ${size}px Figtree, Arial, sans-serif`; const w = g.measureText(t).width;
      for (const [dx, dy] of spots || [[11, 4], [-11 - w, 4], [-w / 2, -13], [-w / 2, 23]]) {
        const b = [X + dx - 4, Y + dy - size, w + 8, size + 6];
        if (taken.some(o => b[0] < o[0] + o[2] && o[0] < b[0] + b[2] && b[1] < o[1] + o[3] && o[1] < b[1] + b[3]) || (pill && (b[0] < 4 || b[0] + b[2] > edge))) continue;
        taken.push(pill ? [b[0] - 6, b[1] - 5, b[2] + 12, b[3] + 10] : b);
        const put = () => { g.font = `${weight} ${size}px Figtree, Arial, sans-serif`;
          if (pill) { g.save(); g.shadowColor = '#0f273340'; g.shadowBlur = 10; g.shadowOffsetY = 2; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(b[0] - 5, b[1] - 4, b[2] + 10, b[3] + 7, 10); g.fill(); g.restore(); } else { g.strokeStyle = C.halo; g.lineWidth = 3.5; g.lineJoin = 'round'; g.strokeText(t, X + dx, Y + dy); }
          g.fillStyle = pill ? DAY.ink : ink; g.fillText(t, X + dx, Y + dy); };
        late ? late.push(put) : put(); return true;
      }
    };
    if (!net) return;
    const ends = new Map(route?.ends.map(e => [e.s, e])), stops = route?.stops || new Map(), late = [];
    for (const e of ends.values()) { taken.push([sx(e.p[0]) - 9, sy(e.p[1]) - 9, 18, 18]); }
    for (const e of ends.values()) { const X = sx(e.p[0]), Y = sy(e.p[1]); if (seen(X, Y)) text(e.text, X, Y, { size: 15, weight: 700, pill: true, late, spots: (w => [[20, 5], [-20 - w, 5], [-w / 2, -24], [-w / 2, 34], [20, -16], [20, 28], [-20 - w, -16], [-20 - w, 28]])((g.font = '700 15px Figtree, Arial, sans-serif', g.measureText(e.text).width)) }); }
    if (v.k > 3) for (const [s, p] of stops) if (!ends.has(s)) { const X = sx(p[0]), Y = sy(p[1]); if (seen(X, Y)) text(net.stations[s][0], X, Y, { weight: 600 }); }
    // Keep place names off the route itself
    if (route) for (const l of route.lines) { let q = null; for (const p of l.pts) { const X = sx(p[0]), Y = sy(p[1]); if ((!q || Math.hypot(X - q[0], Y - q[1]) > 12) && seen(X, Y)) { taken.push([X - 6, Y - 6, 12, 12]); q = [X, Y]; } } }
    if (land && v.k < 9) for (const [n, la, lo, pop] of land.names) {
      if (v.k < (pop > 1.5e6 ? .4 : pop > 5e5 ? .75 : pop > 2e5 ? 1.2 : 1.9)) continue; const X = sx(px(lo)), Y = sy(py(la));
      if (seen(X, Y) && !(route && (route.ends.some(e => e.text.startsWith(n)) || (v.k > 3 && [...stops.keys()].some(s => net.stations[s][0].startsWith(n)))))) text(n, X, Y, { size: pop > 1.5e6 ? 17 : pop > 5e5 ? 15 : 13, weight: pop > 5e5 ? 700 : 600, ink: route ? C.soft : C.ink, spots: (w => [[-w / 2, 5], [-w / 2, 22], [-w / 2, -12]])(g.measureText(n).width) });
    }
    if (v.k > 7) for (const s of order) {
      const p = at(s); if (!p || ends.has(s) || stops.has(s)) continue; const X = sx(p[0]), Y = sy(p[1]); if (!seen(X, Y)) continue;
      if (v.k > 13 || (v.k > 7 && net.stations[s][5] >= 2) || (v.k > 9 && net.stations[s][5] === 3)) text(net.stations[s][0], X, Y, { ink: route ? C.soft : C.ink });
    }
    for (const e of ends.values()) { g.beginPath(); g.arc(sx(e.p[0]), sy(e.p[1]), 7.5, 0, 7); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = C.ink; g.lineWidth = 4; g.stroke(); }
    if (spot) { g.beginPath(); g.arc(sx(spot[0]), sy(spot[1]), 13, 0, 7); g.strokeStyle = C.ink; g.lineWidth = 3; g.stroke(); }
    if (head) { g.beginPath(); g.arc(sx(head[0][0]), sy(head[0][1]), 9, 0, 7); g.fillStyle = head[1]; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3.5; g.stroke(); }
    late.forEach(f => f());
  }
  // Trains, on their own canvas above the map so the map itself isn't redrawn for every frame
  const o = live.getContext('2d'), lines = new Map(); let hops = null, now = 0, fade = 0, mark = null, near = [], hot = null;
  function line(a, b) {
    const id = a * 4096 + b; if (lines.has(id)) return lines.get(id);
    const p = a === b ? [ways.get(a + '-' + b)?.[0] || at(a)] : trace([{ s: a }, { s: b }]).pts, d = [0]; for (let i = 1; i < p.length; i++) d.push(d[i - 1] + dist(p[i], p[i - 1]));
    const l = p.length && p[0] ? { p, d, L: d.at(-1) } : null; lines.set(id, l); return l;
  }
  const along = (l, q) => { if (q <= 0) return l.p[0]; if (q >= l.L) return l.p.at(-1); let i = 1, hi = l.d.length - 1; while (i < hi) { const m = (i + hi) >> 1; l.d[m] < q ? i = m + 1 : hi = m; } const f = (q - l.d[i - 1]) / (l.d[i] - l.d[i - 1] || 1), a = l.p[i - 1], b = l.p[i]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; };
  function dots() {
    o.setTransform(dpr, 0, 0, dpr, 0, 0); o.clearRect(0, 0, W, H);
    if (mark && route && fine) { const l = line(mark[0], mark[1]), h = l && along(l, l.L * mark[2]); if (h) { const X = sx(h[0]), Y = sy(h[1]), u = calm ? .3 : (performance.now() / 1800) % 1; o.globalAlpha = (1 - u) * .7; o.fillStyle = LEG[0]; o.beginPath(); o.arc(X, Y, 11 + 20 * u, 0, 7); o.fill(); o.globalAlpha = 1; o.beginPath(); o.arc(X, Y, 11, 0, 7); o.fill(); o.strokeStyle = '#fff'; o.lineWidth = 4; o.stroke(); } }
    near = []; if (!hops || !fine || route) { fade = 0; return; }
    fade = Math.min(1, fade + .03); const long = Math.min(26, 2.4 + v.k * 1.7) / v.k, w = Math.min(7, 1.3 + Math.min(v.k, 2) * 1.1 + v.k * .2), p = new Path2D();
    for (let i = 0; i < hops.length; i += 6) {
      const a = hops[i + 2], b = hops[i + 3]; if (now < a || now >= b) continue; const l = line(hops[i], hops[i + 1]); if (!l) continue;
      const f = (now - a) / (b - a), e = f + .35 * (f * f * (3 - 2 * f) - f), q = l.L * e, h = along(l, q), X = sx(h[0]), Y = sy(h[1]); if (X < -20 || Y < -20 || X > W + 20 || Y > H + 20) continue;
      const t = along(l, q - long); p.moveTo(sx(t[0]), sy(t[1])); p.lineTo(X + .01, Y); near.push([X, Y, hops[i + 4], hops[i + 5]]);
    }
    o.lineCap = o.lineJoin = 'round'; const ink = (col, wide, a) => { if (a > .01) { o.globalAlpha = fade * a; o.strokeStyle = col; o.lineWidth = wide; o.stroke(p); } };
    ink('#fff', w + (v.k < 1.3 ? 1.2 : 2.4), 1 - dark); ink(LEG[0], w, 1 - dark); ink('#ff9d2e', w * 4.5, dark * .16); ink('#ffb84d', w * 2.2, dark * .35); ink('#fff3d6', w, dark); o.globalAlpha = 1;
    const h = hot && near.find(n => n[2] === hot[2] && n[3] === hot[3]); if (h) { o.beginPath(); o.arc(h[0], h[1], 13, 0, 7); o.strokeStyle = dark > .5 ? '#fff' : DAY.ink; o.lineWidth = 3; o.stroke(); }
  }
  let aboard = null, goal = 0; const spotOf = h => { const l = h && route && fine && line(h[0], h[1]); return l && along(l, l.L * h[2]); };
  // While riding, a patch of map bigger than the screen is drawn once and slid along, then redrawn further on
  function slide() {
    const a = aboard, M = 520, q = Math.min(dpr, 1.5), dusk = dark > .5, w = W + 2 * M, h = H + 2 * M;
    if (a.x === undefined || a.dusk !== dusk || a.w !== w || a.h !== h || Math.abs(v.x - a.x) * v.k > M - 4 || Math.abs(v.y - a.y) * v.k > M - 4) {
      const dx = v.x - a.px, dy = v.y - a.py, L = Math.hypot(dx, dy) * v.k, ahead = L > 2 ? M * .75 / v.k / Math.hypot(dx, dy) : 0, keepV = v, keep = [W, H, dpr];
      a.x = v.x + dx * ahead; a.y = v.y + dy * ahead; a.px = v.x; a.py = v.y; a.dusk = dusk; a.w = w; a.h = h; a.buf.width = w * q; a.buf.height = h * q;
      g = a.buf.getContext('2d'); C = dusk ? NIGHT : DAY; W = w; H = h; dpr = q; v = { k: keepV.k, x: a.x, y: a.y }; try { base(); } finally { g = dayG; C = DAY; [W, H, dpr] = keep; v = keepV; }
    }
    dayG.setTransform(dpr, 0, 0, dpr, 0, 0); dayG.drawImage(a.buf, (a.x - v.x) * v.k - M, (a.y - v.y) * v.k - M, w, h); dots();
  }
  let queued = false; const paint = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; draw(); }); } };
  const clamp = z => Math.max(.35, Math.min(140, z));
  function fly(to, reveal) {
    const from = { ...v }, id = ++anim, t0 = performance.now(), ms = calm ? 0 : 800;
    if (reveal) shown = 0;
    const step = now => { if (id !== anim) return; const t = ms ? Math.min(1, (now - t0) / ms) : 1, e = 1 - (1 - t) ** 3, u = ms ? Math.min(1, Math.max(0, now - t0 - 250) / 900) : 1;
      v.k = from.k * (to.k / from.k) ** e; v.x = from.x + (to.x - from.x) * e; v.y = from.y + (to.y - from.y) * e; if (reveal) shown = u < .5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2; draw(); if (t < 1 || (reveal && u < 1)) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function fit(pts, reveal, most = 30) {
    if (!pts.length) return; const p = pad(), xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = clamp(Math.min(most, (W - p.l - p.r) / (x1 - x0 || 1), (H - p.t - p.b) / (y1 - y0 || 1)));
    fly({ k, x: (x0 + x1) / 2 + (p.r - p.l) / 2 / k, y: (y0 + y1) / 2 + (p.b - p.t) / 2 / k }, reveal);
  }
  const home = () => fit([[px(-6.2), py(58.7)], [px(1.8), py(50)]]);
  const zoom = (f, X = W / 2, Y = H / 2) => { anim++; shown = 1; const k = clamp(v.k * f); v.x += (X - W / 2) * (1 / v.k - 1 / k); v.y += (Y - H / 2) * (1 / v.k - 1 / k); v.k = k; paint(); };
  // The line a train follows between its stops, joined up from the track between each pair of stations
  function trace(calls) {
    const out = [], spots = new Map(); let was = null;
    for (const c of calls) {
      if (was !== null) { const hops = [was, ...(via.get(was + '-' + c.s) || []), c.s]; for (let i = 1; i < hops.length; i++) { const w = ways.get(hops[i - 1] + '-' + hops[i]) || [at(hops[i - 1]), at(hops[i])].filter(Boolean); if (i === 1 && !spots.has(was) && w[0]) spots.set(was, w[0]); i > 1 ? joinTracks(out, w) : out.push(...w); } }
      const p = was === null ? null : out.at(-1); if (p) spots.set(c.s, p); else if (was !== null && at(c.s)) spots.set(c.s, at(c.s)); was = c.s;
    }
    return { pts: out, spots };
  }
  const clock = m => { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  let last = null, spot = null;
  const api = {
    home, zoom, paint,
    trains(list) { hops = list; }, tick(t) { now = t; dots(); }, mark(h) { mark = h; dots(); }, hot(t) { hot = t; dots(); },
    dark(x) { const was = dark; dark = x; if (aboard) return; night.style.opacity = x; if (was <= .02 && x > .02) paint(); },
    // Flies to the train, then keeps it still while the map slides past. `fast` is how many seconds the trip takes on screen
    board(h, fast) { const p = spotOf(h); if (!p) return; api.leave(); const q = pad(), k = Math.max(3.2, Math.min(14, 110 * fast / (route.length || 1))); goal = k; fly({ k, x: p[0] + (q.r - q.l) / 2 / k, y: p[1] + (q.b - q.t) / 2 / k }); },
    ride(h) { mark = h; const p = spotOf(h); if (!p) return; if (!aboard && goal) v = { ...v, k: goal }; const q = pad(), X = p[0] + (q.r - q.l) / 2 / v.k, Y = p[1] + (q.b - q.t) / 2 / v.k;
      if (!aboard) { anim++; shown = 1; aboard = { px: v.x, py: v.y, buf: document.createElement('canvas') }; night.style.opacity = 0; }
      const jump = Math.hypot(X - v.x, Y - v.y) * v.k > 60 ? .08 : 1; v.x += (X - v.x) * jump; v.y += (Y - v.y) * jump; slide(); },
    leave() { if (!aboard) return; aboard = null; night.style.opacity = dark; },
    count() { let n = 0; if (hops) for (let i = 0; i < hops.length; i += 6) if (now >= hops[i + 2] && now < hops[i + 3]) n++; return n; },
    data(m) {
      if (m.net) { net = m.net; const own = net.stations.map(s => s[2] ? [px(s[3]), py(s[2])] : null); XY = own; order = net.stations.map((_, i) => i).sort((a, b) => net.stations[b][5] - net.stations[a][5]); }
      if (m.land) { const line = reader(m.shapes, 1e4), some = n => Array.from({ length: n }, line), gb = some(m.land.gb), near = some(m.land.near); land = { all: path([...gb, ...near]), near: path(near), towns: group(some(m.land.towns), ring), water: group(some(m.land.water), ring), names: m.land.names }; }
      if (m.rail) rail = m.rail; if (m.tracks) raw = m.tracks;
      if (net && rail && raw && !fine) {
        XY = XY.concat(rail.extra.map(e => [px(e[1]), py(e[0])])); ways = readTracks(raw, rail.edges.concat(rail.hops)); fine = []; rough = new Path2D();
        for (const [a, b] of rail.edges) { const w = ways.get(a + '-' + b); if (!w) continue; fine.push(w); let p = w[0]; trail(w.filter((q, i) => { if (i && i < w.length - 1 && dist(p, q) < .35) return false; p = q; return true; }), rough); }
        fine = group(fine, trail);
        for (const [a, b, ...n] of rail.via) via.set(a + '-' + b, n);
        if (last) api.show(last, false);
      }
      paint(); },
    show(j, move = true) {
      last = j; spot = null; if (!j) { route = null; paint(); return; }
      const legs = j.legs.map(l => trace(l.calls)), lines = legs.map((l, i) => ({ pts: l.pts, col: LEG[i % LEG.length], path: trail(l.pts) })).filter(l => l.pts.length > 1);
      const stops = new Map(legs.flatMap(l => [...l.spots])), ends = [], end = (s, l, t) => { const p = l.spots.get(s) || at(s), had = ends.find(e => e.s === s); if (p && !had) ends.push({ s, p, text: `${net.stations[s][0]} ${clock(t)}` }); };
      j.legs.forEach((l, i) => { end(l.calls[0].s, legs[i], l.calls[0].dep); end(l.calls.at(-1).s, legs[i], l.calls.at(-1).arr); });
      route = { lines, ends, stops, walks: j.legs.slice(1).map((l, i) => [j.legs[i].calls.at(-1).s, l.calls[0].s]).filter(([a, b]) => a !== b).map(([a, b]) => [stops.get(a) || at(a), stops.get(b) || at(b)]).filter(w => w[0] && w[1]), length: lines.reduce((n, l) => n + l.pts.reduce((m, p, i) => i ? m + dist(p, l.pts[i - 1]) : 0, 0), 0) };
      if (move) fit(lines.flatMap(l => l.pts), true); else { anim++; shown = 1; paint(); } },
    focus(list) { const p = list.map(s => route?.stops.get(s) || at(s)).filter(Boolean); spot = p.length === 1 ? p[0] : null; fit(p, false, p.length > 1 ? 60 : 34); },
  };
  // Drag, pinch, wheel, tap
  const trainAt = (X, Y, r) => { let best = null; for (const n of near) { const d = Math.hypot(n[0] - X, n[1] - Y); if (d < r) { r = d; best = n; } } return best && [r, best]; };
  const on = new Map(); let moved = 0, gap = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); on.set(e.pointerId, [e.offsetX, e.offsetY]); moved = on.size > 1 ? 99 : 0; gap = 0; });
  canvas.addEventListener('pointermove', e => { const o = on.get(e.pointerId); if (!o) { if (e.pointerType === 'mouse') canvas.style.cursor = trainAt(e.offsetX, e.offsetY, 10) ? 'pointer' : ''; return; } const n = [e.offsetX, e.offsetY];
    if (on.size === 1) { moved += Math.hypot(n[0] - o[0], n[1] - o[1]); if (moved > 5) { anim++; shown = 1; v.x -= (n[0] - o[0]) / v.k; v.y -= (n[1] - o[1]) / v.k; paint(); } on.set(e.pointerId, n); }
    else { on.set(e.pointerId, n); const [a, b] = [...on.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) zoom(d / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = d; } });
  const up = e => { if (on.has(e.pointerId) && e.type === 'pointerup' && moved < 6 && net) { let best = null, near = 22; const tr = trainAt(e.offsetX, e.offsetY, 18); net.stations.forEach((s, i) => { const p = XY[i]; if (!p) return; const d = Math.hypot(sx(p[0]) - e.offsetX, sy(p[1]) - e.offsetY) - s[5] * 2; if (d < near) { near = d; best = i; } }); if (tr && (v.k < 4 || tr[0] < 9)) { hot = tr[1]; onTrain(hot[2], hot[3]); dots(); } else if (best !== null) onPick(best); } on.delete(e.pointerId); gap = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(-e.deltaY * (e.ctrlKey ? .01 : .0016)), e.offsetX, e.offsetY); }, { passive: false });
  canvas.addEventListener('keydown', e => { const d = { ArrowLeft: [-60, 0], ArrowRight: [60, 0], ArrowUp: [0, -60], ArrowDown: [0, 60] }[e.key]; if (d) { e.preventDefault(); anim++; shown = 1; v.x += d[0] / v.k; v.y += d[1] / v.k; paint(); } else if (e.key === '+' || e.key === '=') zoom(1.4); else if (e.key === '-') zoom(1 / 1.4); });
  let first = true;
  new ResizeObserver(() => { W = canvas.clientWidth; H = canvas.clientHeight; dpr = Math.min(2, devicePixelRatio || 1); canvas.width = W * dpr; canvas.height = H * dpr; live.width = W * dpr; live.height = H * dpr; night.width = W * dpr; night.height = H * dpr; if (first && W > 1) { first = false; home(); } draw(); }).observe(canvas);
  document.fonts?.ready.then(paint);
  return api;
}
