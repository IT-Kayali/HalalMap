const WD = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
export function localParts(tz, date = new Date()) {
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: tz, weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  const parts = fmt.formatToParts(date);
  const get = t => { const p = parts.find(x => x.type === t); return p ? p.value : ''; };
  let hour = Number.parseInt(get('hour'), 10);
  if (!Number.isFinite(hour)) hour = 0;
  if (hour === 24) hour = 0;
  const weekday = WD[get('weekday')];
  return { weekday: Number.isFinite(weekday) ? weekday : new Date().getDay(), minutes: hour * 60 + Number.parseInt(get('minute'), 10) || 0 };
}
export function parseHHMM(s) {
  if (typeof s !== 'string') return null;
  const m = s.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]); const mi = Number(m[2]);
  if (h > 28 || mi > 59) return null;
  return h * 60 + mi;
}
export function fmtHHMM(min) {
  const m = ((min % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
export function isOpenAt(rangesByDay, parts) {
  const { weekday, minutes } = parts;
  for (const r of rangesByDay[weekday] || []) {
    if (minutes >= r.open && minutes < r.close) return true;
  }
  const prev = (weekday + 6) % 7;
  for (const r of rangesByDay[prev] || []) {
    if (r.close > 1440 && minutes + 1440 < r.close && minutes + 1440 >= r.open) return true;
  }
  return false;
}
export function rangesToDays(rows) {
  const out = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (const r of rows || []) {
    if (!out[r.weekday]) continue;
    out[r.weekday].push({ open: r.open_min, close: r.close_min });
  }
  for (const k of Object.keys(out)) out[k].sort((a, b) => a.open - b.open);
  return out;
}
export function daysToRows(days) {
  const rows = [];
  for (const k of ['0', '1', '2', '3', '4', '5', '6']) {
    for (const r of days[k] || []) rows.push({ weekday: Number(k), open_min: r.open, close_min: r.close });
  }
  return rows;
}
