// What a ten-year, ticket-selling version of this site might cost, next to the government contract.
// `known` means a published fee. Everything else is our estimate, set on the cautious side.
export const GOV = 804e6, YEARS = 10, PERSON = 60000;
export const COSTS = [
  { name: 'The planner', how: 'Map, timetable, step-by-step changes, journey tracking, check-ins, refunds and Buffer. Already built, so nothing more to pay.', once: 0, known: true },
  { name: 'Keep it online', how: '£60,000 a year for hosting, live train data, backups and the AI helper.', year: 60000 },
  { name: 'The team', how: 'people', team: true },
  { name: 'Finish the shop', how: '£300,000 for payments, ticket barcodes, accounts, refunds and phone apps.', once: 300000 },
  { name: 'Security checks', how: '£12,000 a year for an outside firm to try to break in.', year: 12000 },
  { name: 'Insurance, legal and accounts', how: '£40,000 a year.', year: 40000 },
  { name: 'Apply to sell tickets', how: 'Up to £10,000 plus VAT, paid once.', once: 12000, known: true },
  { name: 'Get approved', how: 'Rail industry testing at £1,000 a day. We allowed 30 days.', once: 30000 },
  { name: 'Ticket licence', how: 'About £15,000 a year.', year: 15000, known: true },
  { name: 'The bond', how: 'A safety deposit in case we fail. We used the top of the £300,000 to £500,000 guide and counted it as spent.', once: 500000 },
];
export function budget(people) {
  let left = GOV;
  const rows = COSTS.map(c => { const cost = (c.once || 0) + ((c.year || 0) + (c.team ? people * PERSON : 0)) * YEARS; left -= cost; return { ...c, cost, left }; });
  const total = GOV - left;
  return { rows, total, left, share: total / GOV, days: total / (GOV / (YEARS * 365)) };
}
