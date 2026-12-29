// Turns a change of trains into plain steps. Uses only what the data says: it never guesses
// at stairs, corridors or turnings inside a station.
const TUBE = [ // [line, direction when read left to right, direction back, stops by station code]
  ['Elizabeth line', 'eastbound', 'westbound', ['PAD', 'ZFD', 'LST']],
  ['Circle or Hammersmith & City line', 'eastbound', 'westbound', ['PAD', 'EUS', 'KGX', 'ZFD', 'MOG', 'LST']],
  ['Victoria line', 'southbound', 'northbound', ['KGX', 'EUS', 'VIC', 'VXH']],
  ['Northern line (Bank branch)', 'southbound', 'northbound', ['EUS', 'KGX', 'OLD', 'MOG', 'LBG']],
  ['Northern line (Charing Cross branch)', 'southbound', 'northbound', ['EUS', 'CHX', 'WAT']],
  ['Bakerloo line', 'southbound', 'northbound', ['PAD', 'MYB', 'CHX', 'WAT']],
  ['Jubilee line', 'eastbound', 'westbound', ['WAT', 'LBG']],
  ['Circle or District line', 'eastbound', 'westbound', ['VIC', 'BFR', 'CST', 'FST']],
  ['Circle line', '', '', ['PAD', 'VIC']], ['Circle line', '', '', ['KGX', 'ZFD', 'MOG', 'LST', 'FST']],
];
const TUBE_NAME = { FST: 'Tower Hill', KGX: "King's Cross St Pancras", STP: "King's Cross St Pancras", ZFD: 'Farringdon', LST: 'Liverpool Street', PAD: 'Paddington', EUS: 'Euston', VIC: 'Victoria', VXH: 'Vauxhall', OLD: 'Old Street', MOG: 'Moorgate', LBG: 'London Bridge', CHX: 'Charing Cross', WAT: 'Waterloo', MYB: 'Marylebone', BFR: 'Blackfriars', CST: 'Cannon Street' };
export function tube(a, b) {
  const n = c => c === 'STP' ? 'KGX' : c, x = n(a), y = n(b);
  for (const [line, there, back, s] of TUBE) {
    const i = s.indexOf(x), j = s.indexOf(y); if (i < 0 || j < 0 || i === j) continue;
    const stop = c => c === 'EUS' && line.startsWith('Circle') ? 'Euston Square' : TUBE_NAME[c];
    return { line, way: i < j ? there : back, on: stop(x), off: stop(y) };
  }
  return null;
}
export function changeSteps(stations, leg, next) {
  const a = leg.calls.at(-1), b = next.calls[0], A = stations[a.s], B = stations[b.s], wait = b.dep - a.arr, link = leg.link, out = [];
  const plat = p => p ? `platform ${p}` : null;
  out.push(a.pf ? `Get off at ${plat(a.pf)}.` : 'Get off the train. No platform is planned in advance here.');
  if (!link) {
    if (next.bus) out.push('Follow signs for rail replacement buses.');
    else if (a.pf && a.pf === b.pf) out.push(`Stay on ${plat(b.pf)}. Your next train is planned from the same one.`);
    else out.push(b.pf ? `Follow signs to ${plat(b.pf)}.` : 'Check the departure screens for your next platform.');
  } else {
    const t = tube(A[1], B[1]);
    if (link.mode === 'walk') out.push(`Leave the station and walk to ${B[0]}, about ${link.mins} minutes.`);
    else if (t) { if (t.on !== TUBE_NAME[A[1]]) out.push(`Walk to ${t.on} Tube station.`); out.push(`Take the ${t.line}${t.way ? ', ' + t.way + ',' : ''} to ${t.off}.`); if (t.off !== TUBE_NAME[B[1]]) out.push(`Walk to ${B[0]}.`); }
    else out.push(`${{ tube: 'Take the Tube', metro: 'Take the metro', tram: 'Take the tram', bus: 'Take a bus', ferry: 'Take the ferry' }[link.mode] || 'Travel across town'} to ${B[0]}, about ${link.mins} minutes.`);
    out.push(b.pf ? `At ${B[0]}, follow signs to ${plat(b.pf)}.` : `At ${B[0]}, check the departure screens for your platform.`);
  }
  const least = link ? A[4] + link.mins + B[4] : A[4];
  return { steps: out, wait, least, tight: wait - least < 4, tube: !!link && link.mode !== 'walk', access: [...new Set([a.s, b.s])].map(s => [stations[s][0], stations[s][6], stations[s][7]]) };
}
