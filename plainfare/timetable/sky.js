// How dark it is over Britain, 0 for day to 1 for night. `date` is YYYY-MM-DD, `min` is minutes after midnight, UK time
export function darkness(date, min) {
  const [y, m, d] = date.split('-').map(Number), day = (Date.UTC(y, m - 1, d) - Date.UTC(y, 0, 0)) / 864e5;
  const tilt = -.4093 * Math.cos(2 * Math.PI / 365 * (day + 10)), half = Math.acos(Math.max(-1, Math.min(1, -Math.tan(.93) * Math.tan(tilt)))) * 720 / Math.PI;
  const summer = day > 87 && day < 300 ? 60 : 0, off = Math.abs(((min % 1440) + 1440) % 1440 - summer - 730), f = Math.max(0, Math.min(1, (off - half + 25) / 80));
  return f * f * (3 - 2 * f);
}
