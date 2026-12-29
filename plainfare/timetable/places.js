// Finds a station or group of stations from what someone typed.
export const norm = s => String(s).toLowerCase().replace(/[’'.]/g, '').replace(/[-&()]/g, ' ').replace(/\s+/g, ' ').trim();
export function rank(places, text, most = 6) {
  const q = norm(text); if (!q) return [];
  return places.map(p => { p.n ??= norm(p.name); const s = p.code.toLowerCase() === q || p.n === q ? 0 : p.n.startsWith(q + ' ') || p.n.startsWith(q) ? p.of.length > 1 ? 1 : 2 : (' ' + p.n).includes(' ' + q) ? 3 : p.n.includes(q) ? 4 : 9; return [s, p]; })
    .filter(x => x[0] < 9).sort((a, b) => a[0] - b[0] || b[1].busy - a[1].busy).slice(0, most).map(x => x[1]);
}
// One confident answer or null. Tries "York" as written, then without words like "station"
export function find(places, text) {
  const q = norm(text).replace(/^(the|central) /, '').replace(/ (train )?station$/, '').replace(/^st pancras.*/, 'london st pancras').replace(/^kings cross$/, 'london kings cross').replace(/^euston$/, 'london euston').replace(/^paddington$/, 'london paddington');
  if (q.length < 3) return null; const p = rank(places, q, 1)[0];
  return p && (p.n === q || (' ' + p.n).includes(' ' + q)) ? p : null;
}
// Central London is every station within 6 km of Charing Cross, so trains skirting the edge still count as avoiding it
export const centralLondon = stations => stations.flatMap((s, i) => s[2] && Math.hypot((s[2] - 51.508) * 111.3, (s[3] + .125) * 69.3) < 6 ? [i] : []);
export const isLondon = t => /^(central |crossing |going through |changing in |inner )*london( \(any\)| terminals)?$/.test(String(t).toLowerCase().trim());
