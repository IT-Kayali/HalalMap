export function nowIso() { return new Date().toISOString(); }
export function toInt(v, def = null) {
  if (v === undefined || v === null || v === '') return def;
  const n = Number.parseInt(String(v), 10);
  return Number.isFinite(n) ? n : def;
}
export function toFloat(v, def = null) {
  if (v === undefined || v === null || v === '') return def;
  const n = Number.parseFloat(String(v));
  return Number.isFinite(n) ? n : def;
}
export function triBool(v) {
  if (v === true || v === 1 || v === '1' || v === 'true' || v === 'ja' || v === 'yes') return 1;
  if (v === false || v === 0 || v === '0' || v === 'false' || v === 'nein' || v === 'no') return 0;
  return null;
}
export function str(v, max = 5000) {
  if (v === undefined || v === null) return null;
  const s = String(v).trim();
  if (!s) return null;
  return s.slice(0, max);
}
export function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(body),
    'cache-control': 'no-store',
  });
  res.end(body);
}
export function badRequest(res, message, fields) {
  sendJson(res, 400, { error: 'bad_request', message, fields: fields || undefined });
}
export function isEmail(s) { return typeof s === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s); }
export function slugify(s) {
  return String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[äöüß]/g, m => ({ 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss' }[m] || m))
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);
}
export function todayDate() { return new Date().toISOString().slice(0, 10); }

/** Schlachtart bei Fleisch. Leer = unbekannt. */
export const SLAUGHTER_METHODS = ['unstunned', 'stunned', 'mixed', 'no_meat'];
export const SLAUGHTER_LABEL = { unstunned: 'ohne Betäubung', stunned: 'mit Betäubung', mixed: 'beides', no_meat: 'kein Fleisch' };
const SLAUGHTER_ALIASES = {
  unstunned: 'unstunned', 'ohne betäubung': 'unstunned', 'ohne betaeubung': 'unstunned', ohne: 'unstunned',
  'ohne betäubung geschächtet': 'unstunned', geschächtet: 'unstunned', geschaechtet: 'unstunned', 'without stunning': 'unstunned',
  stunned: 'stunned', 'mit betäubung': 'stunned', 'mit betaeubung': 'stunned', mit: 'stunned', 'with stunning': 'stunned',
  mixed: 'mixed', beides: 'mixed', gemischt: 'mixed', both: 'mixed',
  no_meat: 'no_meat', 'kein fleisch': 'no_meat', keins: 'no_meat', 'no meat': 'no_meat', vegetarisch: 'no_meat',
};
/** Liefert den Schlüssel, null für leer und undefined für einen unbekannten Wert. */
export function parseSlaughter(v) {
  if (v === null || v === undefined) return null;
  const key = String(v).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key || key === 'unbekannt' || key === 'unknown') return null;
  return SLAUGHTER_ALIASES[key];
}
