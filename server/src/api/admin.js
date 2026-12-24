import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { route, HttpError } from '../router.js';
import { str, toInt, toFloat, triBool, nowIso, todayDate, parseSlaughter, SLAUGHTER_LABEL } from '../lib/util.js';
import { hashPassword, verifyPassword, newToken, sha256 } from '../auth.js';
import { validLat, validLng, haversineKm } from '../lib/geo.js';
import { parseHHMM, fmtHHMM, rangesToDays } from '../lib/hours.js';
import { allSettings, setSetting, getSetting, DEFAULT_SETTINGS, SECRET_SETTING_KEYS } from '../db.js';
import { resolveRange, adStats, locationStats, pushStats, activeStats, toCsvRows } from '../lib/stats.js';
import { sendMessage, fcmConfig, queueNewLocationMessage } from '../lib/push.js';
import { parseCsv, toCsv } from '../lib/csv.js';
import { buildXlsx, parseXlsx } from '../lib/xlsx.js';
import { readZip } from '../lib/zip.js';
import { buildTablePdf } from '../lib/pdf.js';
import { serializeAd } from '../lib/ads.js';

const ROLE_RANK = { viewer: 1, editor: 2, admin: 3 };
const STATUSES = ['pending', 'verified', 'recheck', 'disabled'];
const STATUS_LABEL = { pending: 'Prüfung ausstehend', verified: 'Geprüft', recheck: 'Erneute Prüfung erforderlich', disabled: 'Deaktiviert' };
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const SESSION_HOURS = 12;

function audit(db, user, action, entity, entityId, detail) {
  db.prepare('INSERT INTO audit_log (user_id,user_email,action,entity,entity_id,detail,created_at) VALUES (?,?,?,?,?,?,?)')
    .run(user ? user.id : null, user ? user.email : null, action, entity || null,
      entityId === undefined || entityId === null ? null : String(entityId), detail || null, nowIso());
}

function requireRole(user, role) {
  if (!user) throw new HttpError(401, 'unauthorized', 'Bitte anmelden.');
  if ((ROLE_RANK[user.role] || 0) < ROLE_RANK[role]) throw new HttpError(403, 'forbidden', 'Keine Berechtigung für diese Aktion.');
}

const publicUser = u => ({ id: u.id, email: u.email, name: u.name, role: u.role, active: !!u.active, createdAt: u.created_at, lastLoginAt: u.last_login_at });

function adminLocation(db, id) {
  const row = db.prepare('SELECT l.*, c.key AS category_key, c.name_de AS cat_name FROM locations l JOIN categories c ON c.id = l.category_id WHERE l.id = ?').get(id);
  if (!row) return null;
  const hours = db.prepare('SELECT weekday, open_min, close_min FROM opening_hours WHERE location_id = ? ORDER BY weekday, open_min').all(id);
  const images = db.prepare('SELECT id, url, sort FROM location_images WHERE location_id = ? ORDER BY sort, id').all(id);
  return {
    id: row.id, name: row.name, categoryId: row.category_id, categoryKey: row.category_key, categoryName: row.cat_name,
    cuisine: row.cuisine, description: row.description, street: row.street, postalCode: row.postal_code,
    city: row.city, country: row.country, lat: row.lat, lng: row.lng, phone: row.phone, website: row.website,
    instagram: row.instagram, facebook: row.facebook, tiktok: row.tiktok, logoUrl: row.logo_url,
    status: row.status, statusLabel: STATUS_LABEL[row.status] || row.status, published: !!row.published,
    lastCheckAt: row.last_check_at, nextCheckAt: row.next_check_at, internalNotes: row.internal_notes,
    certName: row.cert_name, certIssuer: row.cert_issuer, certNumber: row.cert_number,
    certValidUntil: row.cert_valid_until, certPublic: !!row.cert_public, certDocumentUrl: row.cert_document_url,
    source: row.source, sourceUrl: row.source_url, certCheckedBy: row.cert_checked_by,
    photoCount: images.length + (row.logo_url ? 1 : 0),
    openTickets: db.prepare("SELECT COUNT(*) AS c FROM tickets WHERE location_id = ? AND status IN ('new','in_progress')").get(id).c,
    servesAlcohol: row.serves_alcohol === null ? null : !!row.serves_alcohol,
    servesPork: row.serves_pork === null ? null : !!row.serves_pork,
    slaughterMethod: row.slaughter_method || null,
    priceRange: row.price_range, isDemo: !!row.is_demo, createdAt: row.created_at, updatedAt: row.updated_at,
    verifiedAt: row.verified_at,
    openingHours: hours.map(h => ({ weekday: h.weekday, open: fmtHHMM(h.open_min), close: fmtHHMM(h.close_min), openMin: h.open_min, closeMin: h.close_min })),
    images,
  };
}

function parseHoursInput(input) {
  if (!Array.isArray(input)) return { rows: [], error: null };
  const rows = [];
  for (const item of input.slice(0, 40)) {
    const weekday = toInt(item.weekday, null);
    if (weekday === null || weekday < 0 || weekday > 6) return { rows: [], error: 'Ungültiger Wochentag in den Öffnungszeiten.' };
    const open = typeof item.open === 'number' ? item.open : parseHHMM(item.open);
    let close = typeof item.close === 'number' ? item.close : parseHHMM(item.close);
    if (open === null || close === null) return { rows: [], error: `Ungültige Uhrzeit (${item.open}–${item.close}). Format HH:MM.` };
    if (close <= open) close += 1440;
    if (close - open > 1440) return { rows: [], error: 'Öffnungszeit länger als 24 Stunden.' };
    rows.push({ weekday, open_min: open, close_min: close });
  }
  return { rows, error: null };
}

const TEXT_FIELDS = [
  ['cuisine', 'cuisine', 120], ['description', 'description', 4000], ['street', 'street', 200],
  ['postalCode', 'postal_code', 20], ['phone', 'phone', 60], ['website', 'website', 300],
  ['instagram', 'instagram', 200], ['facebook', 'facebook', 200], ['tiktok', 'tiktok', 200],
  ['logoUrl', 'logo_url', 500], ['internalNotes', 'internal_notes', 8000], ['certName', 'cert_name', 200],
  ['certIssuer', 'cert_issuer', 200], ['certNumber', 'cert_number', 120], ['certDocumentUrl', 'cert_document_url', 500],
  ['source', 'source', 60], ['sourceUrl', 'source_url', 500], ['certCheckedBy', 'cert_checked_by', 120],
  ['priceRange', 'price_range', 20], ['country', 'country', 2],
];

function validateLocation(db, body, partial = false) {
  const errors = {};
  const out = {};
  const has = k => Object.prototype.hasOwnProperty.call(body, k);
  if (!partial || has('name')) {
    const name = str(body.name, 160);
    if (!name || name.length < 2) errors.name = 'Name ist erforderlich (mindestens 2 Zeichen).';
    else out.name = name;
  }
  if (!partial || has('categoryId') || has('category')) {
    let catId = toInt(body.categoryId, null);
    if (catId === null && body.category) {
      const c = db.prepare('SELECT id FROM categories WHERE key = ?').get(String(body.category));
      catId = c ? c.id : null;
    }
    if (catId === null || !db.prepare('SELECT id FROM categories WHERE id = ?').get(catId)) errors.categoryId = 'Kategorie ist erforderlich.';
    else out.category_id = catId;
  }
  if (!partial || has('city')) {
    const city = str(body.city, 120);
    if (!city) errors.city = 'Stadt ist erforderlich.';
    else out.city = city;
  }
  for (const [key, col] of [['lat', 'lat'], ['lng', 'lng']]) {
    if (!partial || has(key)) {
      const v = toFloat(body[key], null);
      const ok = v !== null && (col === 'lat' ? validLat(v) : validLng(v));
      if (!ok) errors[key] = col === 'lat' ? 'Breitengrad fehlt oder ist ungültig.' : 'Längengrad fehlt oder ist ungültig.';
      else out[col] = v;
    }
  }
  if (!partial || has('status')) {
    const status = body.status ? String(body.status) : 'pending';
    if (!STATUSES.includes(status)) errors.status = 'Unbekannter Prüfstatus.';
    else out.status = status;
  }
  for (const [key, col, max] of TEXT_FIELDS) if (has(key)) out[col] = str(body[key], max);
  for (const [key, col] of [['lastCheckAt', 'last_check_at'], ['nextCheckAt', 'next_check_at'], ['certValidUntil', 'cert_valid_until']]) {
    if (has(key)) {
      const v = str(body[key], 30);
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) errors[key] = 'Datum bitte als JJJJ-MM-TT angeben.';
      else out[col] = v;
    }
  }
  for (const [key, col] of [['servesAlcohol', 'serves_alcohol'], ['servesPork', 'serves_pork']]) if (has(key)) out[col] = triBool(body[key]);
  if (has('slaughterMethod')) {
    const method = parseSlaughter(body.slaughterMethod);
    if (method === undefined) errors.slaughterMethod = 'Unbekannte Schlachtart.';
    else out.slaughter_method = method;
  }
  if (has('certPublic')) out.cert_public = triBool(body.certPublic) ? 1 : 0;
  if (has('isDemo')) out.is_demo = triBool(body.isDemo) ? 1 : 0;
  let hours = null;
  if (has('openingHours')) {
    const parsed = parseHoursInput(body.openingHours);
    if (parsed.error) errors.openingHours = parsed.error;
    else hours = parsed.rows;
  }
  return { errors, values: out, hours, hasErrors: Object.keys(errors).length > 0 };
}

function writeHours(db, locationId, rows) {
  db.prepare('DELETE FROM opening_hours WHERE location_id = ?').run(locationId);
  const ins = db.prepare('INSERT INTO opening_hours (location_id, weekday, open_min, close_min) VALUES (?,?,?,?)');
  for (const r of rows) ins.run(locationId, r.weekday, r.open_min, r.close_min);
}

function plusMonths(dateStr, months) {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + months);
  return d.toISOString().slice(0, 10);
}

function listQuery(db, q, forExport = false) {
  const where = [];
  const params = [];
  const term = str(q.q, 120);
  if (term) {
    const like = `%${term}%`;
    where.push('(l.name LIKE ? OR l.city LIKE ? OR l.postal_code LIKE ? OR l.street LIKE ? OR l.cuisine LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (q.city) { where.push('l.city = ?'); params.push(String(q.city)); }
  if (q.country) { where.push('l.country = ?'); params.push(String(q.country)); }
  if (q.category) { where.push('c.key = ?'); params.push(String(q.category)); }
  if (q.status) { where.push('l.status = ?'); params.push(String(q.status)); }
  if (q.due === '1') { where.push("l.next_check_at IS NOT NULL AND l.next_check_at <= ? AND l.status IN ('verified','recheck')"); params.push(todayDate()); }
  const order = q.due === '1' ? 'l.next_check_at ASC' : 'l.updated_at DESC';
  const ids = db.prepare(`SELECT l.id FROM locations l JOIN categories c ON c.id = l.category_id ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`)
    .all(...params).map(r => r.id);
  if (forExport) return ids;
  const page = Math.max(1, toInt(q.page, 1));
  const perPage = Math.min(100, Math.max(5, toInt(q.perPage, 25)));
  return { total: ids.length, page, perPage, items: ids.slice((page - 1) * perPage, page * perPage).map(id => adminLocation(db, id)).filter(Boolean) };
}

const CSV_HEADER = ['Nr', 'Name', 'Kategorie', 'Stadt', 'Land', 'Strasse', 'PLZ', 'Breitengrad', 'Laengengrad', 'Telefon', 'Website',
  'Kueche', 'Beschreibung', 'Pruefstatus', 'Letzte_Pruefung', 'Naechste_Pruefung', 'Alkohol', 'Schweinefleisch',
  'Zertifikat', 'Zertifizierer', 'Zertifikat_Nr', 'Zertifikat_gueltig_bis', 'Oeffnungszeiten', 'Interne_Notizen',
  'Quelle', 'Quelle_URL', 'Zertifikat_geprueft_von', 'Schlachtung'];
const CSV_KEYS = ['id', 'name', 'category', 'city', 'country', 'street', 'postal_code', 'lat', 'lng', 'phone', 'website',
  'cuisine', 'description', 'status', 'last_check_at', 'next_check_at', 'serves_alcohol', 'serves_pork',
  'cert_name', 'cert_issuer', 'cert_number', 'cert_valid_until', 'opening_hours', 'internal_notes',
  'source', 'source_url', 'cert_checked_by', 'slaughter_method'];
const HEADER_ALIASES = {
  id: ['nr', 'id', 'standort_id', 'standortnr', 'standort_nr'],
  name: ['name', 'standort', 'restaurant'], category: ['kategorie', 'category'], city: ['stadt', 'city'],
  country: ['land', 'country'], street: ['strasse', 'straße', 'street', 'adresse'], postal_code: ['plz', 'postal_code', 'postleitzahl'],
  lat: ['breitengrad', 'lat', 'latitude'], lng: ['laengengrad', 'längengrad', 'lng', 'lon', 'longitude'],
  phone: ['telefon', 'phone', 'tel'], website: ['website', 'web'], cuisine: ['kueche', 'küche', 'cuisine', 'kuechenrichtung'],
  description: ['beschreibung', 'description'], status: ['pruefstatus', 'prüfstatus', 'status'],
  last_check_at: ['letzte_pruefung', 'letzte prüfung', 'last_check_at'], next_check_at: ['naechste_pruefung', 'nächste prüfung', 'next_check_at'],
  serves_alcohol: ['alkohol', 'serves_alcohol'], serves_pork: ['schweinefleisch', 'serves_pork'],
  slaughter_method: ['schlachtung', 'schlachtart', 'betaeubung', 'betäubung', 'slaughter_method'],
  cert_name: ['zertifikat', 'cert_name'], cert_issuer: ['zertifizierer', 'cert_issuer'],
  cert_number: ['zertifikat_nr', 'zertifikat_nummer', 'cert_number'],
  cert_valid_until: ['zertifikat_gueltig_bis', 'zertifikat_gültig_bis', 'cert_valid_until'],
  opening_hours: ['oeffnungszeiten', 'öffnungszeiten', 'opening_hours'], internal_notes: ['interne_notizen', 'internal_notes', 'notizen'],
  source: ['quelle', 'source', 'herkunft'], source_url: ['quelle_url', 'quell_url', 'source_url', 'quelllink'],
  cert_checked_by: ['zertifikat_geprueft_von', 'zertifikat_geprüft_von', 'cert_checked_by', 'zertifikat_pruefer'],
};
const STATUS_ALIASES = {
  'prüfung ausstehend': 'pending', 'pruefung ausstehend': 'pending', 'ausstehend': 'pending', 'pending': 'pending',
  'geprüft': 'verified', 'geprueft': 'verified', 'verified': 'verified', 'freigegeben': 'verified',
  'erneute prüfung erforderlich': 'recheck', 'erneute prüfung': 'recheck', 'recheck': 'recheck',
  'deaktiviert': 'disabled', 'disabled': 'disabled', 'inaktiv': 'disabled',
};

const TICKET_KIND_LABEL = { closed: 'geschlossen', change: 'Änderung', new: 'neu eröffnet', add: 'hinzufügen' };
const TICKET_STATUS_LABEL = { new: 'neu', in_progress: 'in Arbeit', done: 'erledigt', rejected: 'abgelehnt' };
const XLSX_LOCATION_HEADER = ['Nr', 'Name', 'Kategorie', 'Stadt', 'Land', 'Strasse', 'PLZ', 'Breitengrad', 'Laengengrad',
  'Telefon', 'Website', 'Kueche', 'Beschreibung', 'Pruefstatus', 'Letzte_Pruefung', 'Naechste_Pruefung', 'Alkohol',
  'Schweinefleisch', 'Zertifikat', 'Zertifizierer', 'Zertifikat_Nr', 'Zertifikat_gueltig_bis', 'Zertifikat_geprueft_von',
  'Quelle', 'Quelle_URL', 'Fotos', 'Offene_Meldungen', 'Oeffnungszeiten', 'Interne_Notizen', 'Schlachtung'];

function hoursToText(rows) {
  const days = rangesToDays(rows);
  return [1, 2, 3, 4, 5, 6, 0].map(d => `${d}:${(days[d] || []).map(r => `${fmtHHMM(r.open)}-${fmtHHMM(r.close)}`).join('|') || '-'}`).join(',');
}

function hoursFromText(text) {
  const rows = [];
  for (const part of String(text || '').split(',')) {
    const m = part.trim().match(/^([0-6]):(.*)$/);
    if (!m) continue;
    const weekday = Number(m[1]);
    for (const range of m[2].split('|')) {
      const rm = range.trim().match(/^(\d{1,2}:\d{2})-(\d{1,2}:\d{2})$/);
      if (!rm) continue;
      const open = parseHHMM(rm[1]);
      let close = parseHHMM(rm[2]);
      if (open === null || close === null) continue;
      if (close <= open) close += 1440;
      rows.push({ weekday, open_min: open, close_min: close });
    }
  }
  return rows;
}


/// Findet eine Kategorie über Schlüssel, deutschen, englischen oder arabischen Namen,
/// auch mit ae/oe/ue statt Umlauten ("Baeckerei" → baeckerei).
function findCategory(db, raw) {
  const value = String(raw || '').trim();
  if (!value) return null;
  const lower = value.toLowerCase();
  const direct = db.prepare('SELECT id FROM categories WHERE key = ? OR lower(name_de) = ? OR lower(name_en) = ?').get(lower, lower, lower);
  if (direct) return direct;
  const norm = v => String(v || '').toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '');
  const wanted = norm(value);
  for (const c of db.prepare('SELECT id, key, name_de, name_en, name_ar FROM categories').all()) {
    if ([c.key, c.name_de, c.name_en].some(v => norm(v) === wanted)) return { id: c.id };
  }
  return null;
}

/// Normalisiert Text für den Vergleich: Kleinschreibung, Umlaute ausgeschrieben,
/// Satzzeichen weg, "Str." wird zu "strasse".
function normText(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/\bstr\.?(?=\s|$)/g, 'strasse')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/// Zerlegt "Hauptstr. 12a" in Straßenname und Hausnummer.
function splitStreet(value) {
  const text = normText(value);
  if (!text) return { street: '', number: '' };
  const m = text.match(/^(.*?)\s+(\d+\s*[a-z]?)$/);
  if (!m) return { street: text, number: '' };
  return { street: m[1].trim(), number: m[2].replace(/\s+/g, '') };
}

/// Straße + Hausnummer als Vergleichsschlüssel, leer wenn keine Straße eingetragen ist.
function streetKey(value) {
  const parts = splitStreet(value);
  if (!parts.street) return '';
  return `${parts.street} ${parts.number}`.trim();
}

/// Importiert Standorte aus einer Tabelle (CSV oder Excel).
///
/// Zuordnung in dieser Reihenfolge:
///   1. Standort-ID aus der Datei (Spalte "Nr") – dann zählt nur die ID.
///   2. Straße + Hausnummer und Stadt oder PLZ.
///   3. Gleicher Name und gleiche Stadt, aber nur wenn die Adresse nicht abweicht.
/// Alles andere wird als Konflikt gemeldet und nicht geschrieben.
function importLocationTable(db, parsed, dryRun, user) {
  if (!parsed.rows.length) throw new HttpError(400, 'empty_table', 'Die Datei enthält keine Datenzeilen.');
  const headerMap = {};
  for (const key of CSV_KEYS) {
    const aliases = HEADER_ALIASES[key] || [key];
    const found = parsed.header.find(h => aliases.includes(String(h).trim().toLowerCase()));
    if (found) headerMap[key] = found;
  }
  if (!headerMap.name || !headerMap.city) throw new HttpError(400, 'bad_header', 'Die Tabelle braucht mindestens die Spalten Name und Stadt.');

  const result = { created: 0, updated: 0, skipped: 0, conflicts: [], errors: [], dryRun: !!dryRun };
  result.conflictCount = 0;

  // Bestand einmal laden und indizieren, damit die Zuordnung nachvollziehbar bleibt.
  const existingRows = db.prepare('SELECT id, name, city, postal_code, street FROM locations').all();
  const byId = new Map(existingRows.map(l => [l.id, l]));
  const byStreet = new Map();
  const byNameCity = new Map();
  const index = (loc) => {
    const sk = streetKey(loc.street);
    if (sk) {
      if (!byStreet.has(sk)) byStreet.set(sk, []);
      if (!byStreet.get(sk).some(l => l.id === loc.id)) byStreet.get(sk).push(loc);
    }
    const nk = `${normText(loc.name)}|${normText(loc.city)}`;
    if (!byNameCity.has(nk)) byNameCity.set(nk, []);
    if (!byNameCity.get(nk).some(l => l.id === loc.id)) byNameCity.get(nk).push(loc);
  };
  existingRows.forEach(index);

  let lineNo = 1;
  for (const row of parsed.rows) {
    lineNo += 1;
    const get = k => (headerMap[k] ? String(row[headerMap[k]] || '').trim() : '');
    const name = get('name');
    const city = get('city');
    const postalCode = get('postal_code');
    const street = get('street');
    if (!name || !city) { result.skipped += 1; result.errors.push(`Zeile ${lineNo}: Name oder Stadt fehlt.`); continue; }
    const cat = findCategory(db, get('category'));
    if (!cat) { result.skipped += 1; result.errors.push(`Zeile ${lineNo}: unbekannte Kategorie "${get('category')}".`); continue; }
    // 1) Zuordnung über die Standort-ID, wenn sie in der Datei steht.
    const rawId = get('id');
    let target = null;
    let conflict = null;
    if (rawId) {
      const idNum = Number.parseInt(rawId, 10);
      if (!Number.isFinite(idNum)) conflict = `Standort-ID "${rawId}" ist keine Zahl.`;
      else if (!byId.has(idNum)) conflict = `Standort-ID ${idNum} gibt es nicht.`;
      else target = byId.get(idNum);
    } else {
      // 2) Zuordnung über Straße + Hausnummer und Stadt oder PLZ.
      const sk = streetKey(street);
      const addrMatches = sk
        ? (byStreet.get(sk) || []).filter(l => normText(l.city) === normText(city) || (postalCode && normText(l.postal_code) === normText(postalCode)))
        : [];
      if (addrMatches.length === 1) target = addrMatches[0];
      else if (addrMatches.length > 1) conflict = `Mehrere Standorte passen zur Adresse (IDs ${addrMatches.map(m => m.id).join(', ')}). Bitte die Standort-ID in die Spalte Nr schreiben.`;
      else {
        // 3) Gleicher Name und gleiche Stadt, aber nur ohne Adressabweichung.
        const nameCity = byNameCity.get(`${normText(name)}|${normText(city)}`) || [];
        if (nameCity.length > 1) {
          conflict = sk
            ? `Mehrere Standorte heißen "${name}" in ${city} (IDs ${nameCity.map(m => m.id).join(', ')}), keiner hat die Adresse "${street}". Bitte die Standort-ID in die Spalte Nr schreiben.`
            : `Mehrere Standorte heißen "${name}" in ${city} (IDs ${nameCity.map(m => m.id).join(', ')}). Bitte die Standort-ID in die Spalte Nr schreiben.`;
        } else if (nameCity.length === 1) {
          const candidate = nameCity[0];
          const candidateKey = streetKey(candidate.street);
          if (sk && candidateKey && sk !== candidateKey) {
            conflict = `Adresse weicht ab: Datei "${street}, ${city}", gespeichert "${candidate.street}, ${candidate.city}" (ID ${candidate.id}). Nichts geändert.`;
          } else if (sk && !candidateKey) {
            // Bestand ohne Straße: die Datei ergänzt sie, das ist keine Abweichung.
            target = candidate;
          } else {
            target = candidate;
          }
        }
      }
    }

    if (conflict) {
      result.conflictCount += 1;
      result.conflicts.push({ row: lineNo, name, city, reason: conflict });
      continue;
    }

    // Koordinaten sind Pflicht beim Anlegen. Bei einer Aktualisierung dürfen sie fehlen,
    // dann bleiben die gespeicherten Koordinaten stehen.
    const lat = toFloat(get('lat'), null);
    const lng = toFloat(get('lng'), null);
    const coordsOk = lat !== null && lng !== null && validLat(lat) && validLng(lng);
    if (!coordsOk && !target) {
      result.skipped += 1;
      result.errors.push(`Zeile ${lineNo}: Koordinaten fehlen oder sind ungültig.`);
      continue;
    }

    const statusRaw = get('status').toLowerCase();
    const status = STATUS_ALIASES[statusRaw] || (STATUSES.includes(statusRaw) ? statusRaw : 'pending');
    const values = {
      name, city, ...(coordsOk ? { lat, lng } : {}), category_id: cat.id, status,
      country: (get('country') || 'DE').slice(0, 2).toUpperCase(),
      street: street || null, postal_code: postalCode || null, phone: get('phone') || null,
      website: get('website') || null, cuisine: get('cuisine') || null, description: get('description') || null,
      last_check_at: get('last_check_at') || null, next_check_at: get('next_check_at') || null,
      serves_alcohol: triBool(get('serves_alcohol')), serves_pork: triBool(get('serves_pork')),
      cert_name: get('cert_name') || null, cert_issuer: get('cert_issuer') || null,
      cert_valid_until: get('cert_valid_until') || null, cert_number: get('cert_number') || null, internal_notes: get('internal_notes') || null,
      published: status === 'verified' ? 1 : 0,
    };
    if (get('source')) values.source = get('source');
    else if (!target) values.source = null;
    if (get('source_url')) values.source_url = get('source_url');
    if (get('cert_checked_by')) values.cert_checked_by = get('cert_checked_by');
    const slaughterRaw = get('slaughter_method');
    if (slaughterRaw) {
      const method = parseSlaughter(slaughterRaw);
      if (method === undefined) result.errors.push(`Zeile ${lineNo}: Schlachtung "${slaughterRaw}" unbekannt (erlaubt: ohne Betäubung, mit Betäubung, beides, kein Fleisch). Feld bleibt unverändert.`);
      else values.slaughter_method = method;
    }
    if (target) {
      for (const key of ['street', 'postal_code', 'phone', 'website', 'cuisine', 'description', 'last_check_at', 'next_check_at', 'cert_name', 'cert_issuer', 'cert_number', 'cert_valid_until', 'internal_notes']) {
        if (values[key] === null) delete values[key];
      }
    }
    const hours = hoursFromText(get('opening_hours'));
    if (dryRun) { if (target) result.updated += 1; else result.created += 1; continue; }
    const now = nowIso();
    const cols = Object.keys(values);
    if (target) {
      db.prepare(`UPDATE locations SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
        .run(...cols.map(c => values[c]), now, target.id);
      if (hours.length) writeHours(db, target.id, hours);
      result.updated += 1;
    } else {
      const info = db.prepare(`INSERT INTO locations (${cols.join(',')}, created_at, updated_at) VALUES (${cols.map(() => '?').join(',')}, ?, ?)`)
        .run(...cols.map(c => values[c]), now, now);
      const newId = Number(info.lastInsertRowid);
      if (hours.length) writeHours(db, newId, hours);
      index({ id: newId, name, city, postal_code: postalCode || null, street: street || null });
      byId.set(newId, { id: newId, name, city, postal_code: postalCode || null, street: street || null });
      result.created += 1;
    }
  }
  if (!dryRun) {
    audit(db, user, 'import', 'location', null,
      `Tabellen-Import: ${result.created} neu, ${result.updated} aktualisiert, ${result.skipped} übersprungen, ${result.conflictCount} Konflikte`);
  }
  return result;
}

export function registerAdminRoutes(db, { uploadDir }) {
  route('POST', '/api/v1/admin/login', (ctx) => {
    const body = ctx.body || {};
    const email = str(body.email, 200);
    const password = body.password;
    if (!email || !password) throw new HttpError(400, 'missing_credentials', 'E-Mail und Passwort sind erforderlich.');
    const user = db.prepare('SELECT * FROM admin_users WHERE email = ? COLLATE NOCASE').get(email.toLowerCase());
    if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
      audit(db, null, 'login_failed', 'admin_user', email, 'Fehlgeschlagener Login');
      throw new HttpError(401, 'invalid_credentials', 'E-Mail oder Passwort ist falsch.');
    }
    const token = newToken();
    const now = new Date();
    const expires = new Date(now.getTime() + SESSION_HOURS * 3600 * 1000);
    db.prepare('INSERT INTO sessions (token_hash,user_id,created_at,expires_at,ip,user_agent) VALUES (?,?,?,?,?,?)')
      .run(sha256(token), user.id, now.toISOString(), expires.toISOString(), ctx.ip || null, str(ctx.req.headers['user-agent'], 200));
    db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now.toISOString());
    db.prepare('UPDATE admin_users SET last_login_at = ? WHERE id = ?').run(now.toISOString(), user.id);
    audit(db, user, 'login', 'admin_user', user.id, 'Login erfolgreich');
    ctx.setCookie(`hm_session=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${SESSION_HOURS * 3600}${ctx.secure ? '; Secure' : ''}`);
    return { user: publicUser(user) };
  });

  route('POST', '/api/v1/admin/logout', (ctx) => {
    if (ctx.user) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(ctx.sessionHash);
      audit(db, ctx.user, 'logout', 'admin_user', ctx.user.id, null);
    }
    ctx.setCookie('hm_session=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0');
    return { ok: true };
  });

  route('GET', '/api/v1/admin/me', (ctx) => {
    if (!ctx.user) throw new HttpError(401, 'unauthorized', 'Bitte anmelden.');
    return { user: publicUser(ctx.user), settings: allSettings(db) };
  });

  route('POST', '/api/v1/admin/me/password', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const { currentPassword, newPassword } = ctx.body || {};
    if (!verifyPassword(currentPassword || '', ctx.user.password_hash)) throw new HttpError(400, 'bad_password', 'Das aktuelle Passwort ist falsch.');
    if (!newPassword || String(newPassword).length < 10) throw new HttpError(400, 'weak_password', 'Das neue Passwort braucht mindestens 10 Zeichen.');
    db.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(hashPassword(newPassword), ctx.user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?').run(ctx.user.id, ctx.sessionHash);
    audit(db, ctx.user, 'password_change', 'admin_user', ctx.user.id, null);
    return { ok: true };
  });

  route('GET', '/api/v1/admin/dashboard', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const today = todayDate();
    const soon = plusMonths(today, 1);
    const since30 = new Date(Date.now() - 30 * 86400000).toISOString();
    const byStatus = Object.fromEntries(STATUSES.map(s => [s, 0]));
    for (const r of db.prepare('SELECT status, COUNT(*) c FROM locations GROUP BY status').all()) byStatus[r.status] = r.c;
    const published = db.prepare("SELECT COUNT(*) c FROM locations WHERE published = 1 AND status = 'verified'").get().c;
    const totals = {
      locations: db.prepare('SELECT COUNT(*) c FROM locations').get().c,
      published, pending: byStatus.pending, recheck: byStatus.recheck, disabled: byStatus.disabled,
      newLast30: db.prepare('SELECT COUNT(*) c FROM locations WHERE created_at >= ?').get(since30).c,
      dueRechecks: db.prepare("SELECT COUNT(*) c FROM locations WHERE next_check_at IS NOT NULL AND next_check_at <= ? AND status IN ('verified','recheck')").get(today).c,
      openReports: db.prepare("SELECT COUNT(*) c FROM tickets WHERE status = 'new'").get().c,
      cities: db.prepare('SELECT COUNT(DISTINCT city) c FROM locations').get().c,
      categories: db.prepare('SELECT COUNT(*) c FROM categories WHERE active = 1').get().c,
    };
    return {
      totals, byStatus,
      byCity: db.prepare("SELECT city, country, COUNT(*) c FROM locations WHERE published = 1 AND status = 'verified' GROUP BY city, country ORDER BY c DESC, city LIMIT 12").all(),
      byCategory: db.prepare('SELECT c.key, c.name_de AS name, COUNT(*) c FROM locations l JOIN categories c ON c.id = l.category_id WHERE l.published = 1 GROUP BY c.key, c.name_de ORDER BY c DESC').all(),
      upcoming: db.prepare("SELECT id, name, city, next_check_at, status FROM locations WHERE next_check_at IS NOT NULL AND next_check_at <= ? AND status IN ('verified','recheck') ORDER BY next_check_at LIMIT 8").all(soon),
      generatedAt: nowIso(), stage: 1,
    };
  });

  route('GET', '/api/v1/admin/locations', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return listQuery(db, ctx.query);
  });

  route('GET', '/api/v1/admin/locations/export.csv', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const ids = listQuery(db, ctx.query, true);
    const rows = ids.map(id => {
      const l = adminLocation(db, id);
      const values = [
        l.id, l.name, l.categoryKey, l.city, l.country, l.street || '', l.postalCode || '', l.lat, l.lng,
        l.phone || '', l.website || '', l.cuisine || '', l.description || '', l.status,
        l.lastCheckAt || '', l.nextCheckAt || '',
        l.servesAlcohol === null ? '' : (l.servesAlcohol ? 'ja' : 'nein'),
        l.servesPork === null ? '' : (l.servesPork ? 'ja' : 'nein'),
        l.certName || '', l.certIssuer || '', l.certNumber || '', l.certValidUntil || '',
        hoursToText(l.openingHours.map(h => ({ weekday: h.weekday, open_min: h.openMin, close_min: h.closeMin }))),
        l.internalNotes || '', l.source || '', l.sourceUrl || '', l.certCheckedBy || '',
        l.slaughterMethod ? SLAUGHTER_LABEL[l.slaughterMethod] : '',
      ];
      const row = {};
      CSV_HEADER.forEach((label, i) => { row[label] = values[i]; });
      return row;
    });
    audit(db, ctx.user, 'export', 'location', null, `${rows.length} Standorte als CSV exportiert`);
    return { __raw: toCsv(rows, CSV_HEADER, ';', true), __filename: `halalmap-standorte-${todayDate()}.csv`, __contentType: 'text/csv; charset=utf-8' };
  });

  route('POST', '/api/v1/admin/locations/import', (ctx) => {
    requireRole(ctx.user, 'editor');
    const body = ctx.body || {};
    const csvText = str(body.csv, 4 * 1024 * 1024);
    const dryRun = !!body.dryRun;
    if (!csvText) throw new HttpError(400, 'no_csv', 'Keine CSV-Daten empfangen.');
    return importLocationTable(db, parseCsv(csvText), dryRun, ctx.user);
  });

  route('GET', '/api/v1/admin/locations/duplicates', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const rows = db.prepare('SELECT id, name, city, street, postal_code, lat, lng FROM locations').all();
    const groups = [];
    const byKey = new Map();
    for (const r of rows) {
      const key = `${r.name.toLowerCase().replace(/[^a-z0-9äöüß]+/g, '')}|${r.city.toLowerCase()}`;
      if (!byKey.has(key)) byKey.set(key, []);
      byKey.get(key).push(r);
    }
    for (const g of byKey.values()) if (g.length > 1) groups.push({ reason: 'Gleicher Name und gleiche Stadt', items: g });
    const seen = new Set(groups.flatMap(g => g.items.map(i => i.id)));
    for (let i = 0; i < rows.length; i++) {
      for (let j = i + 1; j < rows.length; j++) {
        const a = rows[i]; const b = rows[j];
        if (seen.has(a.id) && seen.has(b.id)) continue;
        if (haversineKm(a.lat, a.lng, b.lat, b.lng) < 0.08) groups.push({ reason: 'Weniger als 80 m Abstand', items: [a, b] });
      }
    }
    return { groups: groups.slice(0, 200) };
  });

  route('POST', '/api/v1/admin/locations', (ctx) => {
    requireRole(ctx.user, 'editor');
    const { errors, values, hours, hasErrors } = validateLocation(db, ctx.body || {}, false);
    if (hasErrors) throw new HttpError(400, 'validation_failed', 'Bitte prüfe die markierten Felder.', { fields: errors });
    const now = nowIso();
    if (values.status === 'verified') { values.published = 1; values.verified_at = values.last_check_at || todayDate(); if (!values.last_check_at) values.last_check_at = values.verified_at; }
    else values.published = 0;
    if (values.status === 'verified' && !values.next_check_at) values.next_check_at = plusMonths(values.last_check_at, 6);
    const cols = Object.keys(values);
    const info = db.prepare(`INSERT INTO locations (${cols.join(',')}, created_at, updated_at) VALUES (${cols.map(() => '?').join(',')}, ?, ?)`)
      .run(...cols.map(c => values[c]), now, now);
    const id = Number(info.lastInsertRowid);
    if (hours) writeHours(db, id, hours);
    audit(db, ctx.user, 'create', 'location', id, `${values.name} (${values.city})`);
    return { location: adminLocation(db, id) };
  });

  route('GET', '/api/v1/admin/locations/:id', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const id = toInt(ctx.params.id, null);
    const loc = id === null ? null : adminLocation(db, id);
    if (!loc) throw new HttpError(404, 'not_found', 'Standort nicht gefunden.');
    const history = db.prepare('SELECT user_email, action, detail, created_at FROM audit_log WHERE entity = ? AND entity_id = ? ORDER BY id DESC LIMIT 30').all('location', String(id));
    return { location: loc, history };
  });

  route('PATCH', '/api/v1/admin/locations/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const current = id === null ? null : db.prepare('SELECT * FROM locations WHERE id = ?').get(id);
    if (!current) throw new HttpError(404, 'not_found', 'Standort nicht gefunden.');
    const { errors, values, hours, hasErrors } = validateLocation(db, ctx.body || {}, true);
    if (hasErrors) throw new HttpError(400, 'validation_failed', 'Bitte prüfe die markierten Felder.', { fields: errors });
    if (Object.keys(values).length === 0 && !hours) return { location: adminLocation(db, id) };
    if (values.status !== undefined) {
      if (values.status === 'verified') {
        values.published = 1;
        if (!current.last_check_at) values.last_check_at = todayDate();
        values.verified_at = nowIso();
        if (!current.next_check_at) values.next_check_at = plusMonths(values.last_check_at || todayDate(), 6);
      } else values.published = 0;
    }
    const cols = Object.keys(values);
    if (cols.length) {
      db.prepare(`UPDATE locations SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
        .run(...cols.map(c => values[c]), nowIso(), id);
    } else {
      db.prepare('UPDATE locations SET updated_at = ? WHERE id = ?').run(nowIso(), id);
    }
    if (hours) writeHours(db, id, hours);
    audit(db, ctx.user, 'update', 'location', id, `${current.name}: ${cols.join(', ') || 'Öffnungszeiten'}`);
    return { location: adminLocation(db, id) };
  });

  route('POST', '/api/v1/admin/locations/:id/status', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const current = id === null ? null : db.prepare('SELECT * FROM locations WHERE id = ?').get(id);
    if (!current) throw new HttpError(404, 'not_found', 'Standort nicht gefunden.');
    const body = ctx.body || {};
    const status = String(body.status || '');
    if (!STATUSES.includes(status)) throw new HttpError(400, 'bad_status', 'Unbekannter Prüfstatus.');
    const note = str(body.note, 2000);
    if (status === 'verified' && !note) throw new HttpError(400, 'note_required', 'Für eine Freigabe ist eine Prüfnotiz erforderlich.');
    if (status === 'recheck' && !note) throw new HttpError(400, 'note_required', 'Bitte notiere den Grund für die erneute Prüfung.');
    const now = nowIso();
    const sets = { status, published: status === 'verified' ? 1 : 0, updated_at: now };
    if (status === 'verified') {
      sets.last_check_at = str(body.lastCheckAt, 30) || todayDate();
      sets.verified_at = now;
      sets.next_check_at = str(body.nextCheckAt, 30) || plusMonths(sets.last_check_at, 6);
    }
    if (body.nextCheckAt && status !== 'verified') sets.next_check_at = str(body.nextCheckAt, 30);
    const cols = Object.keys(sets);
    db.prepare(`UPDATE locations SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    if (note) {
      const stamp = `${todayDate()} ${ctx.user.email}: ${STATUS_LABEL[status]} – ${note}`;
      db.prepare('UPDATE locations SET internal_notes = ? WHERE id = ?')
        .run(current.internal_notes ? `${current.internal_notes}\n${stamp}` : stamp, id);
    }
    audit(db, ctx.user, 'status_change', 'location', id, `${current.status} → ${status}${note ? ': ' + note : ''}`);
    if (status === 'verified' && current.status !== 'verified') {
      try { queueNewLocationMessage(db, { ...current, ...db.prepare('SELECT * FROM locations WHERE id = ?').get(id) }, { getSetting }); } catch { /* Push ist optional */ }
    }
    return { location: adminLocation(db, id) };
  });

  route('POST', '/api/v1/admin/locations/:id/images', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    if (!id || !db.prepare('SELECT id FROM locations WHERE id = ?').get(id)) throw new HttpError(404, 'not_found', 'Standort nicht gefunden.');
    const body = ctx.body || {};
    const dataBase64 = String(body.dataBase64 || '');
    const filename = str(body.filename, 120) || 'bild.jpg';
    const m = dataBase64.match(/^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/);
    if (!m) throw new HttpError(400, 'bad_image', 'Nur PNG, JPEG, WEBP oder GIF erlaubt.');
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(400, 'image_too_large', 'Das Bild ist größer als 4 MB.');
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[m[1]];
    const safe = `${id}-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, safe), buf);
    const url = `/uploads/${safe}`;
    const isLogo = !!body.asLogo;
    if (isLogo) db.prepare('UPDATE locations SET logo_url = ?, updated_at = ? WHERE id = ?').run(url, nowIso(), id);
    else {
      const maxSort = db.prepare('SELECT COALESCE(MAX(sort),0) m FROM location_images WHERE location_id = ?').get(id).m;
      db.prepare('INSERT INTO location_images (location_id, url, sort) VALUES (?,?,?)').run(id, url, maxSort + 1);
    }
    audit(db, ctx.user, 'image_upload', 'location', id, `${filename} (${Math.round(buf.length / 1024)} KB)`);
    return { url, location: adminLocation(db, id) };
  });

  route('DELETE', '/api/v1/admin/locations/:id/images/:imageId', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const imageId = toInt(ctx.params.imageId, null);
    if (!id || !imageId) throw new HttpError(400, 'bad_id', 'Ungültige ID.');
    const img = db.prepare('SELECT * FROM location_images WHERE id = ? AND location_id = ?').get(imageId, id);
    if (img) {
      db.prepare('DELETE FROM location_images WHERE id = ?').run(imageId);
      const file = path.join(uploadDir, path.basename(img.url));
      try { fs.unlinkSync(file); } catch { /* already gone */ }
    }
    const loc = db.prepare('SELECT logo_url FROM locations WHERE id = ?').get(id);
    if (loc && loc.logo_url && loc.logo_url.includes(String(imageId))) { /* legacy, ignore */ }
    audit(db, ctx.user, 'image_delete', 'location', id, String(imageId));
    return { location: adminLocation(db, id) };
  });

  route('DELETE', '/api/v1/admin/locations/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const current = id === null ? null : db.prepare('SELECT name FROM locations WHERE id = ?').get(id);
    if (!current) throw new HttpError(404, 'not_found', 'Standort nicht gefunden.');
    db.prepare('DELETE FROM locations WHERE id = ?').run(id);
    audit(db, ctx.user, 'delete', 'location', id, current.name);
    return { ok: true };
  });

  route('POST', '/api/v1/admin/locations/bulk', (ctx) => {
    requireRole(ctx.user, 'editor');
    const body = ctx.body || {};
    const ids = Array.isArray(body.ids) ? body.ids.map(v => toInt(v, null)).filter(v => v !== null).slice(0, 500) : [];
    const patch = body.patch || {};
    if (!ids.length) throw new HttpError(400, 'no_ids', 'Keine Standorte ausgewählt.');
    const allowed = {};
    if (patch.status && STATUSES.includes(String(patch.status))) {
      allowed.status = String(patch.status);
      allowed.published = allowed.status === 'verified' ? 1 : 0;
    }
    if (patch.categoryId && db.prepare('SELECT id FROM categories WHERE id = ?').get(toInt(patch.categoryId, null))) allowed.category_id = toInt(patch.categoryId, null);
    if (patch.nextCheckAt && /^\d{4}-\d{2}-\d{2}$/.test(String(patch.nextCheckAt))) allowed.next_check_at = String(patch.nextCheckAt);
    if (patch.city) allowed.city = str(patch.city, 120);
    if (!Object.keys(allowed).length) throw new HttpError(400, 'empty_patch', 'Keine gültigen Änderungen übergeben.');
    const cols = Object.keys(allowed);
    const stmt = db.prepare(`UPDATE locations SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`);
    for (const id of ids) stmt.run(...cols.map(c => allowed[c]), nowIso(), id);
    audit(db, ctx.user, 'bulk_update', 'location', ids.join(','), `${ids.length} Standorte: ${cols.join(', ')}`);
    return { updated: ids.length };
  });

  // ---------- categories ----------
  route('GET', '/api/v1/admin/categories', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return { categories: db.prepare('SELECT c.*, (SELECT COUNT(*) FROM locations l WHERE l.category_id = c.id) AS location_count FROM categories c ORDER BY sort, id').all() };
  });

  route('POST', '/api/v1/admin/categories', (ctx) => {
    requireRole(ctx.user, 'admin');
    const b = ctx.body || {};
    const key = (str(b.key, 40) || '').toLowerCase().replace(/[^a-z0-9_]/g, '');
    if (!key) throw new HttpError(400, 'bad_key', 'Schlüssel fehlt (a-z, 0-9, _).');
    if (db.prepare('SELECT id FROM categories WHERE key = ?').get(key)) throw new HttpError(400, 'duplicate_key', 'Diesen Schlüssel gibt es schon.');
    const nameDe = str(b.nameDe, 80);
    if (!nameDe) throw new HttpError(400, 'bad_name', 'Deutscher Name fehlt.');
    const info = db.prepare('INSERT INTO categories (key,name_de,name_en,name_ar,icon,color,sort) VALUES (?,?,?,?,?,?,?)')
      .run(key, nameDe, str(b.nameEn, 80) || nameDe, str(b.nameAr, 80) || nameDe, str(b.icon, 40) || 'store', str(b.color, 20) || '#0E7C5A', toInt(b.sort, 99));
    audit(db, ctx.user, 'create', 'category', Number(info.lastInsertRowid), nameDe);
    return { ok: true, id: Number(info.lastInsertRowid) };
  });

  route('PATCH', '/api/v1/admin/categories/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const b = ctx.body || {};
    const sets = {};
    if (b.nameDe !== undefined) sets.name_de = str(b.nameDe, 80);
    if (b.nameEn !== undefined) sets.name_en = str(b.nameEn, 80);
    if (b.nameAr !== undefined) sets.name_ar = str(b.nameAr, 80);
    if (b.icon !== undefined) sets.icon = str(b.icon, 40);
    if (b.color !== undefined) sets.color = str(b.color, 20);
    if (b.sort !== undefined) sets.sort = toInt(b.sort, 99);
    if (b.active !== undefined) sets.active = triBool(b.active) ? 1 : 0;
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE categories SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    audit(db, ctx.user, 'update', 'category', id, cols.join(', '));
    return { ok: true };
  });

  // ---------- cities ----------
  route('GET', '/api/v1/admin/cities', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return { cities: db.prepare('SELECT ci.*, (SELECT COUNT(*) FROM locations l WHERE l.city = ci.name AND l.country = ci.country) AS location_count FROM cities ci ORDER BY ci.name').all() };
  });

  route('POST', '/api/v1/admin/cities', (ctx) => {
    requireRole(ctx.user, 'admin');
    const b = ctx.body || {};
    const name = str(b.name, 120);
    const lat = toFloat(b.lat, null);
    const lng = toFloat(b.lng, null);
    if (!name) throw new HttpError(400, 'bad_name', 'Stadtname fehlt.');
    if (lat === null || lng === null || !validLat(lat) || !validLng(lng)) throw new HttpError(400, 'bad_coords', 'Koordinaten fehlen oder sind ungültig.');
    const country = (str(b.country, 2) || 'DE').toUpperCase();
    if (db.prepare('SELECT id FROM cities WHERE name = ? AND country = ?').get(name, country)) throw new HttpError(400, 'duplicate', 'Diese Stadt gibt es schon.');
    db.prepare('INSERT INTO cities (name,country,lat,lng) VALUES (?,?,?,?)').run(name, country, lat, lng);
    audit(db, ctx.user, 'create', 'city', name, country);
    return { ok: true };
  });

  route('PATCH', '/api/v1/admin/cities/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const b = ctx.body || {};
    const sets = {};
    if (b.name !== undefined) sets.name = str(b.name, 120);
    if (b.lat !== undefined) sets.lat = toFloat(b.lat, null);
    if (b.lng !== undefined) sets.lng = toFloat(b.lng, null);
    if (b.active !== undefined) sets.active = triBool(b.active) ? 1 : 0;
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE cities SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    audit(db, ctx.user, 'update', 'city', id, cols.join(', '));
    return { ok: true };
  });

  // ---------- users ----------
  route('GET', '/api/v1/admin/users', (ctx) => {
    requireRole(ctx.user, 'admin');
    return { users: db.prepare('SELECT * FROM admin_users ORDER BY id').all().map(publicUser) };
  });

  route('POST', '/api/v1/admin/users', (ctx) => {
    requireRole(ctx.user, 'admin');
    const b = ctx.body || {};
    const email = (str(b.email, 200) || '').toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new HttpError(400, 'bad_email', 'Bitte eine gültige E-Mail angeben.');
    const role = ['admin', 'editor', 'viewer'].includes(b.role) ? b.role : 'editor';
    const password = String(b.password || '');
    if (password.length < 10) throw new HttpError(400, 'weak_password', 'Das Passwort braucht mindestens 10 Zeichen.');
    if (db.prepare('SELECT id FROM admin_users WHERE email = ?').get(email)) throw new HttpError(400, 'duplicate', 'Diese E-Mail ist schon angelegt.');
    const info = db.prepare('INSERT INTO admin_users (email,name,role,password_hash,created_at) VALUES (?,?,?,?,?)')
      .run(email, str(b.name, 120) || email, role, hashPassword(password), nowIso());
    audit(db, ctx.user, 'create', 'admin_user', Number(info.lastInsertRowid), `${email} (${role})`);
    return { ok: true };
  });

  route('PATCH', '/api/v1/admin/users/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const b = ctx.body || {};
    const sets = {};
    if (b.name !== undefined) sets.name = str(b.name, 120);
    if (b.role !== undefined) {
      if (!['admin', 'editor', 'viewer'].includes(b.role)) throw new HttpError(400, 'bad_role', 'Unbekannte Rolle.');
      sets.role = b.role;
    }
    if (b.active !== undefined) sets.active = triBool(b.active) ? 1 : 0;
    if (b.password) {
      if (String(b.password).length < 10) throw new HttpError(400, 'weak_password', 'Das Passwort braucht mindestens 10 Zeichen.');
      sets.password_hash = hashPassword(String(b.password));
    }
    if (sets.role && id === ctx.user.id && sets.role !== 'admin') throw new HttpError(400, 'self_demote', 'Du kannst dir nicht selbst die Admin-Rolle entziehen.');
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE admin_users SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    if (sets.active === 0 || sets.password_hash) db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    audit(db, ctx.user, 'update', 'admin_user', id, cols.join(', '));
    return { ok: true };
  });

  // ---------- reports ----------
  route('GET', '/api/v1/admin/reports', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return { reports: db.prepare(`SELECT t.*, l.name AS location_name, l.city AS location_city FROM tickets t LEFT JOIN locations l ON l.id = t.location_id ORDER BY t.created_at DESC LIMIT 200`).all() };
  });

  route('PATCH', '/api/v1/admin/reports/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const status = ['new', 'in_progress', 'done', 'rejected'].includes((ctx.body || {}).status) ? ctx.body.status : null;
    if (!status) throw new HttpError(400, 'bad_status', 'Unbekannter Status.');
    db.prepare('UPDATE tickets SET status = ?, handled_by = ?, handled_at = ?, updated_at = ? WHERE id = ?')
      .run(status, ctx.user.email, nowIso(), nowIso(), id);
    audit(db, ctx.user, 'report_status', 'ticket', id, status);
    return { ok: true };
  });

  // ---------- audit ----------
  route('GET', '/api/v1/admin/audit', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const limit = Math.min(500, Math.max(10, toInt(ctx.query.limit, 100)));
    return { entries: db.prepare('SELECT * FROM audit_log ORDER BY id DESC LIMIT ?').all(limit) };
  });

  // ---------- settings ----------
  route('GET', '/api/v1/admin/settings', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return { settings: allSettings(db) };
  });

  route('PUT', '/api/v1/admin/settings', (ctx) => {
    requireRole(ctx.user, 'admin');
    const b = ctx.body || {};
    const changed = [];
    const errors = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (SECRET_SETTING_KEYS.includes(key)) continue;
      if (Object.prototype.hasOwnProperty.call(b, key)) {
        const value = b[key] === null ? '' : String(b[key]);
        // Farben: nur #RRGGBB, sonst bleibt die alte Farbe stehen.
        if (key === 'brand_color' || key === 'admin_color') {
          if (value && !/^#[0-9a-fA-F]{6}$/.test(value)) {
            errors[key] = 'Farbe bitte als #RRGGBB angeben.';
            continue;
          }
        }
        setSetting(db, key, value);
        changed.push(key);
      }
    }
    if (Object.keys(errors).length) throw new HttpError(400, 'validation_failed', 'Bitte prüfe die markierten Felder.', { fields: errors });
    audit(db, ctx.user, 'settings_update', 'settings', null, changed.join(', '));
    return { settings: allSettings(db), changed };
  });

  // ---------- backup ----------
  route('GET', '/api/v1/admin/backup', (ctx) => {
    requireRole(ctx.user, 'admin');
    const dump = { format: 'halalmap-backup', version: 1, createdAt: nowIso(), tables: {} };
    for (const t of ['admin_users', 'categories', 'cities', 'locations', 'location_images', 'opening_hours', 'reports', 'settings', 'audit_log']) {
      const rows = db.prepare(`SELECT * FROM ${t}`).all();
      dump.tables[t] = t === 'settings' ? rows.filter(r => !SECRET_SETTING_KEYS.includes(r.key)) : rows;
    }
    audit(db, ctx.user, 'backup', 'system', null, 'JSON-Backup erstellt');
    return dump;
  });

  route('POST', '/api/v1/admin/restore', (ctx) => {
    requireRole(ctx.user, 'admin');
    const dump = ctx.body || {};
    if (dump.format !== 'halalmap-backup' || !dump.tables) throw new HttpError(400, 'bad_backup', 'Das ist keine gültige HalalMap-Sicherung.');
    const tables = ['location_images', 'opening_hours', 'reports', 'locations', 'categories', 'cities', 'settings', 'audit_log', 'admin_users'];
    db.exec('PRAGMA foreign_keys = OFF');
    db.exec('BEGIN');
    try {
      // Nur Tabellen leeren, die in der Sicherung enthalten sind. Sonst würde eine
      // unvollständige Datei zum Beispiel alle Benutzerkonten löschen.
      for (const t of tables) {
        if (!Array.isArray(dump.tables[t])) continue;
        db.exec(`DELETE FROM ${t}`);
      }
      for (const [t, rawRows] of Object.entries(dump.tables)) {
        if (!Array.isArray(rawRows) || !rawRows.length) continue;
        // Geheimnisse aus alten Sicherungen werden nie wieder eingespielt.
        const rows = t === 'settings' ? rawRows.filter(r => !SECRET_SETTING_KEYS.includes(r.key)) : rawRows;
        if (!rows.length) continue;
        const cols = Object.keys(rows[0]);
        const ins = db.prepare(`INSERT INTO ${t} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`);
        for (const r of rows) ins.run(...cols.map(c => (r[c] === undefined ? null : r[c])));
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      db.exec('PRAGMA foreign_keys = ON');
      throw new HttpError(400, 'restore_failed', `Wiederherstellung fehlgeschlagen: ${e.message}`);
    }
    db.exec('PRAGMA foreign_keys = ON');
    audit(db, ctx.user, 'restore', 'system', null, 'JSON-Backup eingespielt');
    return { ok: true };
  });

  // ---------- Sponsoren ----------
  route('GET', '/api/v1/admin/sponsors', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const sponsors = db.prepare(`SELECT s.*,
        (SELECT COUNT(*) FROM banners b WHERE b.sponsor_id = s.id) AS banner_count,
        (SELECT COUNT(*) FROM campaigns c JOIN banners b ON b.id = c.banner_id WHERE b.sponsor_id = s.id AND c.active = 1) AS active_campaigns
      FROM sponsors s ORDER BY s.name`).all();
    const banners = db.prepare(`SELECT b.*, s.name AS sponsor_name,
        (SELECT COUNT(*) FROM campaigns c WHERE c.banner_id = b.id) AS campaign_count
      FROM banners b JOIN sponsors s ON s.id = b.sponsor_id ORDER BY s.name, b.sort, b.id`).all();
    const campaigns = db.prepare(`SELECT c.*, b.title AS banner_title, s.name AS sponsor_name,
        (SELECT COUNT(*) FROM ad_events e WHERE e.campaign_id = c.id AND e.kind = 'impression') AS impressions,
        (SELECT COUNT(*) FROM ad_events e WHERE e.campaign_id = c.id AND e.kind = 'click') AS clicks,
        (SELECT COUNT(DISTINCT e.session_id) FROM ad_events e WHERE e.campaign_id = c.id AND e.kind = 'impression') AS devices
      FROM campaigns c JOIN banners b ON b.id = c.banner_id JOIN sponsors s ON s.id = b.sponsor_id
      ORDER BY c.active DESC, c.id DESC`).all();
    return { sponsors, banners, campaigns };
  });

  route('POST', '/api/v1/admin/sponsors', (ctx) => {
    requireRole(ctx.user, 'editor');
    const b = ctx.body || {};
    const name = str(b.name, 160);
    if (!name) throw new HttpError(400, 'bad_name', 'Name des Sponsors fehlt.');
    const info = db.prepare('INSERT INTO sponsors (name, contact_name, email, phone, notes, active, created_at) VALUES (?,?,?,?,?,1,?)')
      .run(name, str(b.contactName, 160), str(b.email, 200), str(b.phone, 60), str(b.notes, 2000), nowIso());
    audit(db, ctx.user, 'create', 'sponsor', Number(info.lastInsertRowid), name);
    return { id: Number(info.lastInsertRowid) };
  });

  route('PATCH', '/api/v1/admin/sponsors/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const b = ctx.body || {};
    const sets = {};
    if (b.name !== undefined) sets.name = str(b.name, 160);
    if (b.contactName !== undefined) sets.contact_name = str(b.contactName, 160);
    if (b.email !== undefined) sets.email = str(b.email, 200);
    if (b.phone !== undefined) sets.phone = str(b.phone, 60);
    if (b.notes !== undefined) sets.notes = str(b.notes, 2000);
    if (b.active !== undefined) sets.active = triBool(b.active) ? 1 : 0;
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE sponsors SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    audit(db, ctx.user, 'update', 'sponsor', id, cols.join(', '));
    return { ok: true };
  });

  route('DELETE', '/api/v1/admin/sponsors/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const sponsor = id === null ? null : db.prepare('SELECT name FROM sponsors WHERE id = ?').get(id);
    if (!sponsor) throw new HttpError(404, 'not_found', 'Sponsor nicht gefunden.');
    db.prepare('DELETE FROM sponsors WHERE id = ?').run(id);
    audit(db, ctx.user, 'delete', 'sponsor', id, sponsor.name);
    return { ok: true };
  });

  // ---------- Werbebanner ----------
  route('POST', '/api/v1/admin/banners', (ctx) => {
    requireRole(ctx.user, 'editor');
    const b = ctx.body || {};
    const sponsorId = toInt(b.sponsorId, null);
    if (!sponsorId || !db.prepare('SELECT id FROM sponsors WHERE id = ?').get(sponsorId)) throw new HttpError(400, 'bad_sponsor', 'Sponsor fehlt.');
    const title = str(b.title, 160);
    const targetUrl = str(b.targetUrl, 500);
    if (!title) throw new HttpError(400, 'bad_title', 'Titel fehlt.');
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) throw new HttpError(400, 'bad_url', 'Ziellink muss mit http:// oder https:// beginnen.');
    const imageUrl = str(b.imageUrl, 500);
    if (!imageUrl) throw new HttpError(400, 'bad_image', 'Bild fehlt. Bitte zuerst ein Bild hochladen.');
    const info = db.prepare('INSERT INTO banners (sponsor_id, title, image_url, target_url, alt_text, active, sort, created_at) VALUES (?,?,?,?,?,1,?,?)')
      .run(sponsorId, title, imageUrl, targetUrl, str(b.altText, 200), toInt(b.sort, 0), nowIso());
    audit(db, ctx.user, 'create', 'banner', Number(info.lastInsertRowid), `${title} (${targetUrl})`);
    return { id: Number(info.lastInsertRowid) };
  });

  route('PATCH', '/api/v1/admin/banners/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const b = ctx.body || {};
    const sets = {};
    if (b.title !== undefined) sets.title = str(b.title, 160);
    if (b.imageUrl !== undefined) sets.image_url = str(b.imageUrl, 500);
    if (b.targetUrl !== undefined) {
      const url = str(b.targetUrl, 500);
      if (url && !/^https?:\/\//i.test(url)) throw new HttpError(400, 'bad_url', 'Ziellink muss mit http:// oder https:// beginnen.');
      sets.target_url = url;
    }
    if (b.altText !== undefined) sets.alt_text = str(b.altText, 200);
    if (b.active !== undefined) sets.active = triBool(b.active) ? 1 : 0;
    if (b.sort !== undefined) sets.sort = toInt(b.sort, 0);
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE banners SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    audit(db, ctx.user, 'update', 'banner', id, cols.join(', '));
    return { ok: true };
  });

  route('DELETE', '/api/v1/admin/banners/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const banner = id === null ? null : db.prepare('SELECT title FROM banners WHERE id = ?').get(id);
    if (!banner) throw new HttpError(404, 'not_found', 'Banner nicht gefunden.');
    db.prepare('DELETE FROM banners WHERE id = ?').run(id);
    audit(db, ctx.user, 'delete', 'banner', id, banner.title);
    return { ok: true };
  });

  route('POST', '/api/v1/admin/banners/image', (ctx) => {
    requireRole(ctx.user, 'editor');
    const dataBase64 = String((ctx.body || {}).dataBase64 || '');
    const m = dataBase64.match(/^data:(image\/(png|jpeg|webp|gif));base64,(.+)$/);
    if (!m) throw new HttpError(400, 'bad_image', 'Nur PNG, JPEG, WEBP oder GIF erlaubt.');
    const buf = Buffer.from(m[3], 'base64');
    if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(400, 'image_too_large', 'Das Bild ist größer als 4 MB.');
    const ext = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }[m[1]];
    const name = `ad-${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
    fs.mkdirSync(uploadDir, { recursive: true });
    fs.writeFileSync(path.join(uploadDir, name), buf);
    audit(db, ctx.user, 'image_upload', 'banner', null, name);
    return { url: `/uploads/${name}` };
  });

  // ---------- Kampagnen ----------
  route('POST', '/api/v1/admin/campaigns', (ctx) => {
    requireRole(ctx.user, 'editor');
    const b = ctx.body || {};
    const bannerId = toInt(b.bannerId, null);
    if (!bannerId || !db.prepare('SELECT id FROM banners WHERE id = ?').get(bannerId)) throw new HttpError(400, 'bad_banner', 'Banner fehlt.');
    const name = str(b.name, 160) || 'Kampagne';
    const scope = ['city', 'region', 'country', 'all'].includes(b.scope) ? b.scope : 'all';
    if (scope === 'city' && !str(b.city, 120)) throw new HttpError(400, 'bad_city', 'Für eine Stadt-Kampagne fehlt die Stadt.');
    if (scope === 'region' && !str(b.region, 120)) throw new HttpError(400, 'bad_region', 'Für eine Region-Kampagne fehlt die Region.');
    const dates = {};
    for (const key of ['startsAt', 'endsAt']) {
      const v = str(b[key], 10);
      if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, 'bad_date', 'Datum bitte als JJJJ-MM-TT.');
      dates[key] = v || null;
    }
    const info = db.prepare(`INSERT INTO campaigns (banner_id, name, scope, city, region, country, starts_at, ends_at, rotation_seconds, weight, active, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,1,?)`).run(
      bannerId, name, scope, str(b.city, 120), str(b.region, 120), (str(b.country, 2) || 'DE').toUpperCase(),
      dates.startsAt, dates.endsAt, Math.max(3, toInt(b.rotationSeconds, 8)), Math.max(1, toInt(b.weight, 1)), nowIso());
    audit(db, ctx.user, 'create', 'campaign', Number(info.lastInsertRowid), `${name} (${scope})`);
    return { id: Number(info.lastInsertRowid) };
  });

  route('PATCH', '/api/v1/admin/campaigns/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const b = ctx.body || {};
    const sets = {};
    if (b.name !== undefined) sets.name = str(b.name, 160);
    if (b.scope !== undefined) {
      if (!['city', 'region', 'country', 'all'].includes(b.scope)) throw new HttpError(400, 'bad_scope', 'Unbekanntes Gebiet.');
      sets.scope = b.scope;
    }
    if (b.city !== undefined) sets.city = str(b.city, 120);
    if (b.region !== undefined) sets.region = str(b.region, 120);
    if (b.country !== undefined) sets.country = (str(b.country, 2) || 'DE').toUpperCase();
    for (const [key, col] of [['startsAt', 'starts_at'], ['endsAt', 'ends_at']]) {
      if (b[key] !== undefined) {
        const v = str(b[key], 10);
        if (v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new HttpError(400, 'bad_date', 'Datum bitte als JJJJ-MM-TT.');
        sets[col] = v || null;
      }
    }
    if (b.rotationSeconds !== undefined) sets.rotation_seconds = Math.max(3, toInt(b.rotationSeconds, 8));
    if (b.weight !== undefined) sets.weight = Math.max(1, toInt(b.weight, 1));
    if (b.active !== undefined) sets.active = triBool(b.active) ? 1 : 0;
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE campaigns SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    audit(db, ctx.user, 'update', 'campaign', id, cols.join(', '));
    return { ok: true };
  });

  // Vorschau im Panel: zeigt die Anzeige wie in der App und zählt sie als Vorschau,
  // niemals als Anzeige (impression).
  route('POST', '/api/v1/admin/campaigns/:id/preview', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const id = toInt(ctx.params.id, null);
    const campaign = id === null ? null : db.prepare(`SELECT c.*, b.title, b.image_url, b.target_url, b.alt_text, s.name AS sponsor_name
      FROM campaigns c JOIN banners b ON b.id = c.banner_id JOIN sponsors s ON s.id = b.sponsor_id
      WHERE c.id = ?`).get(id);
    if (!campaign) throw new HttpError(404, 'not_found', 'Kampagne nicht gefunden.');
    db.prepare('UPDATE campaigns SET preview_count = preview_count + 1 WHERE id = ?').run(id);
    const rotation = Number(getSetting(db, 'ads_rotation_seconds', '8')) || 8;
    return { ad: serializeAd(campaign, rotation), previews: (campaign.preview_count || 0) + 1 };
  });

  route('DELETE', '/api/v1/admin/campaigns/:id', (ctx) => {
    requireRole(ctx.user, 'admin');
    const id = toInt(ctx.params.id, null);
    const campaign = id === null ? null : db.prepare('SELECT name FROM campaigns WHERE id = ?').get(id);
    if (!campaign) throw new HttpError(404, 'not_found', 'Kampagne nicht gefunden.');
    db.prepare('DELETE FROM campaigns WHERE id = ?').run(id);
    audit(db, ctx.user, 'delete', 'campaign', id, campaign.name);
    return { ok: true };
  });


  // ---------- Statistiken ----------
  route('GET', '/api/v1/admin/stats/active', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    return { ...activeStats(db, range), range };
  });

  route('GET', '/api/v1/admin/stats/ads', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    return { ...adStats(db, range), range, campaigns: db.prepare('SELECT id, name FROM campaigns ORDER BY id DESC').all() };
  });

  route('GET', '/api/v1/admin/stats/ads/export.csv', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    const stats = adStats(db, range);
    const rows = toCsvRows(stats.byCampaign, [
      ['name', 'Kampagne'], ['sponsor', 'Sponsor'], ['title', 'Banner'],
      ['impressions', 'Anzeigen'], ['clicks', 'Klicks'], ['ctr', 'Klickrate_Prozent'],
    ]);
    audit(db, ctx.user, 'export', 'stats_ads', null, `${range.from} bis ${range.to}`);
    return {
      __raw: toCsv(rows, ['Kampagne', 'Sponsor', 'Banner', 'Anzeigen', 'Klicks', 'Klickrate_Prozent'], ';', true),
      __filename: `werbestatistik-${range.from.slice(0, 10)}-${range.to.slice(0, 10)}.csv`,
      __contentType: 'text/csv; charset=utf-8',
    };
  });

  route('GET', '/api/v1/admin/stats/locations', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    return { ...locationStats(db, range), range };
  });

  route('GET', '/api/v1/admin/stats/locations/export.csv', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    const stats = locationStats(db, range);
    const rows = toCsvRows(stats.locations, [
      ['name', 'Standort'], ['city', 'Stadt'], ['country', 'Land'], ['pin_click', 'Schnellansichten'],
      ['detail_view', 'Detailaufrufe'], ['route_click', 'Routen_Klicks'], ['phone_click', 'Telefon_Klicks'],
      ['website_click', 'Website_Klicks'], ['favorite_add', 'Favoriten'],
    ]);
    audit(db, ctx.user, 'export', 'stats_locations', null, `${range.from} bis ${range.to}`);
    return {
      __raw: toCsv(rows, ['Standort', 'Stadt', 'Land', 'Schnellansichten', 'Detailaufrufe', 'Routen_Klicks', 'Telefon_Klicks', 'Website_Klicks', 'Favoriten'], ';', true),
      __filename: `standortstatistik-${range.from.slice(0, 10)}-${range.to.slice(0, 10)}.csv`,
      __contentType: 'text/csv; charset=utf-8',
    };
  });

  route('GET', '/api/v1/admin/stats/push', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    return { ...pushStats(db, range), range };
  });

  // ---------- Push-Verwaltung ----------
  route('GET', '/api/v1/admin/push/status', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const configured = !!fcmConfig();
    return {
      configured,
      enabled: getSetting(db, 'push_enabled', '0') === '1',
      autoNewLocation: getSetting(db, 'push_auto_new_location', '0') === '1',
      defaultRadiusKm: Number(getSetting(db, 'push_radius_default_km', '10')),
      projectId: configured ? fcmConfig().project_id : null,
      keySource: configured ? (process.env.FCM_SERVICE_ACCOUNT_JSON ? 'Umgebungsvariable' : 'Datei auf dem Server') : null,
      devices: db.prepare('SELECT COUNT(*) c FROM push_devices WHERE enabled = 1').get().c,
    };
  });

  route('GET', '/api/v1/admin/push/devices', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return {
      total: db.prepare('SELECT COUNT(*) c FROM push_devices').get().c,
      enabled: db.prepare('SELECT COUNT(*) c FROM push_devices WHERE enabled = 1').get().c,
      byCity: db.prepare("SELECT COALESCE(city, 'ohne Stadt') AS city, COUNT(*) c FROM push_devices WHERE enabled = 1 GROUP BY city ORDER BY c DESC LIMIT 20").all(),
      byLanguage: db.prepare('SELECT language, COUNT(*) c FROM push_devices WHERE enabled = 1 GROUP BY language').all(),
    };
  });

  route('GET', '/api/v1/admin/push/messages', (ctx) => {
    requireRole(ctx.user, 'viewer');
    return {
      messages: db.prepare(`SELECT m.*, l.name AS location_name FROM push_messages m LEFT JOIN locations l ON l.id = m.location_id ORDER BY m.created_at DESC LIMIT 100`).all(),
    };
  });

  route('POST', '/api/v1/admin/push/messages', (ctx) => {
    requireRole(ctx.user, 'editor');
    const b = ctx.body || {};
    const title = str(b.title, 120);
    const body = str(b.body, 400);
    if (!title || !body) throw new HttpError(400, 'bad_message', 'Titel und Text sind erforderlich.');
    const scope = ['city', 'region', 'country', 'all'].includes(b.scope) ? b.scope : 'all';
    if (scope === 'city' && !str(b.city, 120)) throw new HttpError(400, 'bad_city', 'Für eine Stadt-Kampagne fehlt die Stadt.');
    if (scope === 'region' && !str(b.region, 120)) throw new HttpError(400, 'bad_region', 'Für eine Region fehlt die Angabe.');
    let scheduled = str(b.scheduledAt, 30);
    if (scheduled) {
      const d = new Date(scheduled);
      if (Number.isNaN(d.getTime())) throw new HttpError(400, 'bad_date', 'Sendezeitpunkt ist ungültig.');
      scheduled = d.toISOString();
    }
    const info = db.prepare(`INSERT INTO push_messages (title, body, title_en, body_en, title_ar, body_ar, scope, city, region, country, location_id, status, scheduled_at, created_by, created_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
      title, body, str(b.titleEn, 120), str(b.bodyEn, 400), str(b.titleAr, 120), str(b.bodyAr, 400),
      scope, str(b.city, 120), str(b.region, 120), (str(b.country, 2) || 'DE').toUpperCase(),
      toInt(b.locationId, null), scheduled ? 'scheduled' : 'draft', scheduled, ctx.user.email, nowIso());
    audit(db, ctx.user, 'create', 'push_message', Number(info.lastInsertRowid), `${title} (${scope})`);
    return { id: Number(info.lastInsertRowid) };
  });

  route('PATCH', '/api/v1/admin/push/messages/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const message = id === null ? null : db.prepare('SELECT * FROM push_messages WHERE id = ?').get(id);
    if (!message) throw new HttpError(404, 'not_found', 'Nachricht nicht gefunden.');
    if (message.status === 'sent' || message.status === 'sending') throw new HttpError(400, 'locked', 'Gesendete Nachrichten lassen sich nicht mehr ändern.');
    const b = ctx.body || {};
    const sets = {};
    for (const [key, col] of [['title', 'title'], ['body', 'body'], ['titleEn', 'title_en'], ['bodyEn', 'body_en'], ['titleAr', 'title_ar'], ['bodyAr', 'body_ar'], ['city', 'city'], ['region', 'region']]) {
      if (b[key] !== undefined) sets[col] = str(b[key], 400);
    }
    if (b.scope !== undefined) {
      if (!['city', 'region', 'country', 'all'].includes(b.scope)) throw new HttpError(400, 'bad_scope', 'Unbekanntes Gebiet.');
      sets.scope = b.scope;
    }
    if (b.scheduledAt !== undefined) {
      const v = str(b.scheduledAt, 30);
      if (v) {
        const d = new Date(v);
        if (Number.isNaN(d.getTime())) throw new HttpError(400, 'bad_date', 'Sendezeitpunkt ist ungültig.');
        sets.scheduled_at = d.toISOString();
        sets.status = 'scheduled';
      } else {
        sets.scheduled_at = null;
        sets.status = 'draft';
      }
    }
    const cols = Object.keys(sets);
    if (!cols.length) return { ok: true };
    db.prepare(`UPDATE push_messages SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), id);
    audit(db, ctx.user, 'update', 'push_message', id, cols.join(', '));
    return { ok: true };
  });

  route('POST', '/api/v1/admin/push/messages/:id/send', async (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const message = id === null ? null : db.prepare('SELECT * FROM push_messages WHERE id = ?').get(id);
    if (!message) throw new HttpError(404, 'not_found', 'Nachricht nicht gefunden.');
    if (message.status === 'sent') throw new HttpError(400, 'already_sent', 'Diese Nachricht wurde bereits gesendet.');
    if (!fcmConfig()) {
      throw new HttpError(400, 'push_not_configured', 'Firebase ist nicht eingerichtet. Service-Konto-Schlüssel unter Einstellungen hinterlegen (Anleitung: docs/PUSH-SETUP.md).');
    }
    const result = await sendMessage(db, id);
    audit(db, ctx.user, 'push_send', 'push_message', id, `${result.sent} gesendet, ${result.failed} fehlgeschlagen`);
    return result;
  });

  route('DELETE', '/api/v1/admin/push/messages/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    db.prepare('DELETE FROM push_messages WHERE id = ? AND status <> ?').run(id, 'sent');
    audit(db, ctx.user, 'delete', 'push_message', id, null);
    return { ok: true };
  });


  route('GET', '/api/v1/admin/stats/ads/export.pdf', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    const stats = adStats(db, range);
    const pdf = buildTablePdf({
      title: 'Werbestatistik HalalMap',
      subtitle: `Zeitraum ${range.from.slice(0, 10)} bis ${range.to.slice(0, 10)} · Anzeigen ${stats.totals.impressions} · Klicks ${stats.totals.clicks} · Klickrate ${stats.totals.ctr} %`,
      columns: [
        { key: 'name', label: 'Kampagne', width: 130 },
        { key: 'sponsor', label: 'Sponsor', width: 130 },
        { key: 'impressions', label: 'Anzeigen', width: 70 },
        { key: 'clicks', label: 'Klicks', width: 60 },
        { key: 'ctr', label: 'Klickrate %', width: 80 },
      ],
      rows: stats.byCampaign,
      footer: 'Erfasst werden Anzeigen und Klicks in der App, keine Besuche. Stand: ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
    });
    audit(db, ctx.user, 'export', 'stats_ads_pdf', null, `${range.from} bis ${range.to}`);
    return { __raw: pdf, __filename: `werbestatistik-${range.from.slice(0, 10)}.pdf`, __contentType: 'application/pdf', __binary: true };
  });

  route('GET', '/api/v1/admin/stats/locations/export.pdf', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const range = resolveRange(ctx.query);
    const stats = locationStats(db, range);
    const pdf = buildTablePdf({
      title: 'Standortstatistik HalalMap',
      subtitle: `Zeitraum ${range.from.slice(0, 10)} bis ${range.to.slice(0, 10)} · Detailaufrufe ${stats.totals.detail_view} · Routen-Klicks ${stats.totals.route_click}`,
      columns: [
        { key: 'name', label: 'Standort', width: 150 },
        { key: 'city', label: 'Stadt', width: 90 },
        { key: 'pin_click', label: 'Pin', width: 45 },
        { key: 'detail_view', label: 'Details', width: 55 },
        { key: 'route_click', label: 'Route', width: 50 },
        { key: 'phone_click', label: 'Telefon', width: 55 },
        { key: 'website_click', label: 'Website', width: 55 },
      ],
      rows: stats.locations,
      footer: 'Klicks und Aufrufe in der App, keine Besuche und keine Reservierungen. Stand: ' + new Date().toISOString().slice(0, 16).replace('T', ' '),
    });
    audit(db, ctx.user, 'export', 'stats_locations_pdf', null, `${range.from} bis ${range.to}`);
    return { __raw: pdf, __filename: `standortstatistik-${range.from.slice(0, 10)}.pdf`, __contentType: 'application/pdf', __binary: true };
  });

  // ---------- Übersicht aller Geschäfte ----------
  route('GET', '/api/v1/admin/overview', (ctx) => {
    requireRole(ctx.user, 'viewer');
    // Schnellansichten: zählt nur, was die App mit Einwilligung der Nutzer sendet
    // (eine Stelle in der App: Öffnen der Kurzansicht über den Pin). Nicht öffentlich.
    const cutoff30 = new Date(Date.now() - 30 * 24 * 3600 * 1000).toISOString();
    const rows = db.prepare(`SELECT l.id, l.name, l.city, l.street, l.status, l.published, l.source, l.source_url,
        l.cert_name, l.cert_issuer, l.cert_valid_until, l.cert_checked_by, l.logo_url, l.last_check_at, l.next_check_at,
        l.updated_at, l.is_demo, c.name_de AS category_name, c.key AS category_key,
        (SELECT COUNT(*) FROM location_images i WHERE i.location_id = l.id) AS photo_count,
        (SELECT COUNT(*) FROM tickets t WHERE t.location_id = l.id AND t.status IN ('new','in_progress')) AS open_tickets,
        (SELECT COUNT(*) FROM location_events e WHERE e.location_id = l.id AND e.kind = 'pin_click') AS preview_total,
        (SELECT COUNT(*) FROM location_events e WHERE e.location_id = l.id AND e.kind = 'pin_click' AND e.occurred_at >= ?) AS preview_30d
      FROM locations l JOIN categories c ON c.id = l.category_id
      ORDER BY l.name COLLATE NOCASE`).all(cutoff30);
    const summary = {
      total: rows.length,
      published: rows.filter(r => r.published).length,
      pending: rows.filter(r => r.status === 'pending').length,
      recheck: rows.filter(r => r.status === 'recheck').length,
      disabled: rows.filter(r => r.status === 'disabled').length,
      withPhotos: rows.filter(r => r.photo_count > 0 || r.logo_url).length,
      withCertificate: rows.filter(r => r.cert_name).length,
      withSource: rows.filter(r => r.source).length,
      openTickets: db.prepare("SELECT COUNT(*) AS c FROM tickets WHERE status IN ('new','in_progress')").get().c,
      previews30d: db.prepare("SELECT COUNT(*) AS c FROM location_events WHERE kind = 'pin_click' AND occurred_at >= ?").get(cutoff30).c,
      previewsTotal: db.prepare("SELECT COUNT(*) AS c FROM location_events WHERE kind = 'pin_click'").get().c,
      unlinkedTickets: db.prepare("SELECT COUNT(*) AS c FROM tickets WHERE location_id IS NULL AND status IN ('new','in_progress')").get().c,
    };
    return { summary, locations: rows.map(r => ({ ...r, published: !!r.published, is_demo: !!r.is_demo })) };
  });

  // ---------- Meldungen / Tickets ----------
  route('GET', '/api/v1/admin/tickets', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const where = [];
    const params = [];
    if (ctx.query.status) { where.push('t.status = ?'); params.push(String(ctx.query.status)); }
    if (ctx.query.kind) { where.push('t.kind = ?'); params.push(String(ctx.query.kind)); }
    const rows = db.prepare(`SELECT t.*, l.name AS location_name, l.city AS location_city
      FROM tickets t LEFT JOIN locations l ON l.id = t.location_id
      ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
      ORDER BY CASE t.status WHEN 'new' THEN 0 WHEN 'in_progress' THEN 1 ELSE 2 END, t.created_at DESC LIMIT 500`).all(...params);
    const counts = db.prepare("SELECT status, COUNT(*) AS c FROM tickets GROUP BY status").all();
    return { tickets: rows, counts: Object.fromEntries(counts.map(r => [r.status, r.c])) };
  });

  route('PATCH', '/api/v1/admin/tickets/:id', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const current = id === null ? null : db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!current) throw new HttpError(404, 'not_found', 'Meldung nicht gefunden.');
    const body = ctx.body || {};
    const sets = {};
    if (body.status !== undefined) {
      if (!['new', 'in_progress', 'done', 'rejected'].includes(String(body.status))) throw new HttpError(400, 'bad_status', 'Unbekannter Status.');
      sets.status = String(body.status);
      sets.handled_by = ctx.user.email;
      sets.handled_at = nowIso();
    }
    if (body.adminNote !== undefined) sets.admin_note = str(body.adminNote, 4000);
    if (!Object.keys(sets).length) throw new HttpError(400, 'no_change', 'Keine Änderung übergeben.');
    const cols = Object.keys(sets);
    db.prepare(`UPDATE tickets SET ${cols.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...cols.map(c => sets[c]), nowIso(), id);
    audit(db, ctx.user, 'ticket_update', 'ticket', id, cols.map(c => `${c}=${sets[c]}`).join(', '));
    return { ticket: db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) };
  });

  // Aus einer Meldung „neu“ oder „hinzufügen“ einen Entwurf anlegen, damit nichts doppelt getippt wird.
  route('POST', '/api/v1/admin/tickets/:id/location', (ctx) => {
    requireRole(ctx.user, 'editor');
    const id = toInt(ctx.params.id, null);
    const ticket = id === null ? null : db.prepare('SELECT * FROM tickets WHERE id = ?').get(id);
    if (!ticket) throw new HttpError(404, 'not_found', 'Meldung nicht gefunden.');
    if (ticket.location_id && db.prepare('SELECT id FROM locations WHERE id = ?').get(ticket.location_id)) {
      throw new HttpError(400, 'already_linked', 'Diese Meldung hängt schon an einem Standort.');
    }
    const name = str(ticket.name, 160) || str(ticket.location_name, 160);
    const city = str(ticket.city, 120);
    if (!name || !city) throw new HttpError(400, 'missing_data', 'Name und Stadt fehlen in der Meldung. Bitte im Standort-Formular ergänzen.');
    const cat = db.prepare('SELECT id FROM categories WHERE key = ?').get(str((ctx.body || {}).categoryKey, 40) || 'restaurant')
      || db.prepare('SELECT id FROM categories ORDER BY sort, id LIMIT 1').get();
    const lat = ticket.lat === null || ticket.lat === undefined ? 0 : Number(ticket.lat);
    const lng = ticket.lng === null || ticket.lng === undefined ? 0 : Number(ticket.lng);
    const now = nowIso();
    const info = db.prepare(`INSERT INTO locations (name, category_id, city, country, street, lat, lng, status, published, internal_notes, source, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?, 'pending', 0, ?, 'App-Meldung', ?, ?)`)
      .run(name, cat.id, city, 'DE', str(ticket.address, 200) || null, lat, lng, `Aus Meldung #${ticket.id}: ${ticket.message}`.slice(0, 4000), now, now);
    const locationId = Number(info.lastInsertRowid);
    db.prepare("UPDATE tickets SET location_id = ?, status = 'in_progress', handled_by = ?, handled_at = ?, updated_at = ? WHERE id = ?")
      .run(locationId, ctx.user.email, now, now, id);
    audit(db, ctx.user, 'ticket_to_location', 'ticket', id, `Standort ${locationId} als Entwurf angelegt`);
    return { locationId, location: adminLocation(db, locationId) };
  });

  // ---------- Excel: Export und Import ----------
  route('GET', '/api/v1/admin/export.xlsx', (ctx) => {
    requireRole(ctx.user, 'viewer');
    const type = String(ctx.query.type || 'locations');
    const now = todayDate();
    if (type === 'tickets') {
      const rows = db.prepare(`SELECT t.*, l.name AS location_name FROM tickets t LEFT JOIN locations l ON l.id = t.location_id ORDER BY t.created_at DESC`).all();
      const sheet = [['Nr', 'Art', 'Status', 'Standort', 'Vorschlag_Name', 'Adresse', 'Stadt', 'Meldung', 'Kontakt', 'Bearbeitet_von', 'Bearbeitet_am', 'Eingegangen', 'Admin_Notiz']];
      for (const r of rows) sheet.push([r.id, TICKET_KIND_LABEL[r.kind] || r.kind, TICKET_STATUS_LABEL[r.status] || r.status, r.location_name || '', r.name || '', r.address || '', r.city || '', r.message, r.contact || '', r.handled_by || '', r.handled_at || '', r.created_at, r.admin_note || '']);
      audit(db, ctx.user, 'export', 'tickets_xlsx', null, `${rows.length} Meldungen`);
      return { __raw: buildXlsx([{ name: 'Meldungen', rows: sheet, columnWidths: [6, 12, 12, 28, 28, 28, 18, 50, 20, 20, 20, 20, 40] }]), __filename: `halalmap-meldungen-${now}.xlsx`, __contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', __binary: true };
    }
    const ids = listQuery(db, ctx.query, true);
    const rows = ids.map(id => adminLocation(db, id));
    const sheet = [XLSX_LOCATION_HEADER];
    for (const l of rows) {
      sheet.push([l.id, l.name, l.categoryKey, l.city, l.country, l.street || '', l.postalCode || '', l.lat, l.lng,
        l.phone || '', l.website || '', l.cuisine || '', l.description || '', STATUS_LABEL[l.status] || l.status,
        l.lastCheckAt || '', l.nextCheckAt || '',
        l.servesAlcohol === null ? '' : (l.servesAlcohol ? 'ja' : 'nein'),
        l.servesPork === null ? '' : (l.servesPork ? 'ja' : 'nein'),
        l.certName || '', l.certIssuer || '', l.certNumber || '', l.certValidUntil || '', l.certCheckedBy || '',
        l.source || '', l.sourceUrl || '',
        l.photoCount, l.openTickets,
        hoursToText(l.openingHours.map(h => ({ weekday: h.weekday, open_min: h.openMin, close_min: h.closeMin }))),
        l.internalNotes || '', l.slaughterMethod ? SLAUGHTER_LABEL[l.slaughterMethod] : '']);
    }
    audit(db, ctx.user, 'export', 'locations_xlsx', null, `${rows.length} Standorte`);
    return { __raw: buildXlsx([{ name: 'Standorte', rows: sheet, columnWidths: [6, 30, 14, 18, 6, 30, 8, 12, 12, 16, 26, 18, 40, 16, 12, 12, 10, 12, 24, 24, 14, 12, 18, 16, 26, 8, 8, 40, 40, 16] }]), __filename: `halalmap-standorte-${now}.xlsx`, __contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', __binary: true };
  });

  route('POST', '/api/v1/admin/locations/import.xlsx', (ctx) => {
    requireRole(ctx.user, 'editor');
    const body = ctx.body || {};
    const dataBase64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!dataBase64) throw new HttpError(400, 'no_file', 'Keine Datei empfangen.');
    const buf = Buffer.from(dataBase64, 'base64');
    if (buf.length > 12 * 1024 * 1024) throw new HttpError(400, 'too_large', 'Die Datei ist größer als 12 MB.');
    let sheets;
    try { sheets = parseXlsx(buf); } catch (e) { throw new HttpError(400, 'bad_xlsx', `Datei konnte nicht gelesen werden: ${e.message}`); }
    const sheet = sheets.find(s => /standort|location|geschäft|geschaft/i.test(s.name)) || sheets[0];
    if (!sheet || !sheet.rows.length) throw new HttpError(400, 'empty_table', 'Die Datei enthält keine Tabelle.');
    const header = sheet.rows[0].map(h => String(h || '').trim());
    const rows = sheet.rows.slice(1)
      .filter(r => r.some(v => String(v || '').trim() !== ''))
      .map(r => Object.fromEntries(header.map((h, i) => [h, r[i] === undefined ? '' : String(r[i])])));
    // Eigene Spaltenüberschriften aus dem Export verstehen (Nr, Fotos, Offene_Meldungen werden ignoriert).
    const result = importLocationTable(db, { header, rows }, !!body.dryRun, ctx.user);
    result.sheets = sheets.map(s => s.name);
    return result;
  });

  // ---------- Fotos als ZIP ----------
  // Formate, die die App anzeigen kann. Alles andere wird mit Grund gemeldet.
  const IMAGE_EXT = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp' };
  const UNSUPPORTED_EXT = { heic: 'HEIC', heif: 'HEIF', avif: 'AVIF', tif: 'TIFF', tiff: 'TIFF', pdf: 'PDF', svg: 'SVG' };

  function imageExtOf(name) {
    const m = String(name || '').toLowerCase().match(/\.([a-z0-9]+)$/);
    return m ? m[1] : '';
  }

  /// Erkennt das echte Bildformat an den ersten Bytes. So werden falsch benannte
  /// Dateien richtig gespeichert und fremde Inhalte abgelehnt.
  function detectImageType(buf) {
    if (!buf || buf.length < 12) return null;
    const hex = buf.subarray(0, 12).toString('hex');
    if (hex.startsWith('ffd8ff')) return 'jpg';
    if (hex.startsWith('89504e47')) return 'png';
    if (hex.startsWith('47494638')) return 'gif';
    if (hex.startsWith('52494646') && buf.subarray(8, 12).toString('ascii') === 'WEBP') return 'webp';
    if (hex.startsWith('424d')) return 'bmp';
    return null;
  }

  route('POST', '/api/v1/admin/photos/import', (ctx) => {
    requireRole(ctx.user, 'editor');
    const body = ctx.body || {};
    const mode = body.mode === 'replace' ? 'replace' : 'append';
    const dryRun = !!body.dryRun;
    const dataBase64 = String(body.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
    if (!dataBase64) throw new HttpError(400, 'no_file', 'Keine ZIP-Datei empfangen.');
    const buf = Buffer.from(dataBase64, 'base64');
    if (buf.length > 60 * 1024 * 1024) throw new HttpError(400, 'too_large', 'Die ZIP-Datei ist größer als 60 MB.');
    let entries;
    try { entries = readZip(buf); } catch (e) { throw new HttpError(400, 'bad_zip', `ZIP konnte nicht gelesen werden: ${e.message}`); }
    const files = entries.filter(e => !e.name.startsWith('__MACOSX/') && !e.name.endsWith('/'));
    if (!files.length) throw new HttpError(400, 'empty_zip', 'Die ZIP-Datei enthält keine Dateien.');

    // Freiwillige Zuordnungstabelle Datei -> Standort
    const mappingEntry = files.find(e => /(^|\/)(fotos|photos)\.(xlsx|csv)$/i.test(e.name));
    const mapping = new Map();
    if (mappingEntry) {
      const lower = mappingEntry.name.toLowerCase();
      let rows = [];
      if (lower.endsWith('.xlsx')) {
        const sheets = parseXlsx(mappingEntry.data);
        const sheet = sheets[0];
        if (sheet && sheet.rows.length) rows = sheet.rows.slice(1).map(r => ({ datei: String(r[0] || '').trim(), standort: String(r[1] || '').trim() }));
      } else {
        const parsed = parseCsv(mappingEntry.data.toString('utf8'));
        const headerMap = {};
        for (const h of parsed.header) {
          const key = h.toLowerCase();
          if (['datei', 'dateiname', 'file', 'bild', 'foto'].includes(key)) headerMap.file = h;
          if (['standort', 'name', 'location', 'geschäft', 'geschaft'].includes(key)) headerMap.location = h;
        }
        if (headerMap.file && headerMap.location) rows = parsed.rows.map(r => ({ datei: r[headerMap.file], standort: r[headerMap.location] }));
      }
      for (const r of rows) if (r.datei) mapping.set(r.datei.toLowerCase(), r.standort);
    }

    const norm = v => String(v || '').toLowerCase()
      .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '');
    const allLocations = db.prepare('SELECT id, name, city FROM locations').all();
    const byId = new Map(allLocations.map(l => [l.id, l]));
    const byName = new Map();
    const bySlug = new Map();
    const addTo = (map, key, loc) => {
      if (!key) return;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push(loc);
    };
    for (const l of allLocations) {
      addTo(byName, norm(l.name), l);
      addTo(bySlug, `${norm(l.name)}|${norm(l.city)}`, l);
    }

    const report = [];
    const skipped = [];
    const skip = (file, reason, extra) => {
      skipped.push({ file, reason, ...extra });
      report.push({ file, status: 'skipped', reason, ...extra });
    };

    // ---------- Phase 1: alles prüfen, noch nichts schreiben oder löschen ----------
    const buckets = new Map(); // locationId -> { loc, ok: [], failed: [] }
    const imageFiles = files.filter(e => {
      const ext = imageExtOf(e.name);
      return IMAGE_EXT[ext] || UNSUPPORTED_EXT[ext];
    });
    if (imageFiles.length > 400) throw new HttpError(400, 'too_many', 'Mehr als 400 Bilder auf einmal. Bitte in Teilen hochladen.');

    for (const entry of files) {
      const base = path.basename(entry.name);
      const ext = imageExtOf(base);
      if (mappingEntry && entry.name === mappingEntry.name) {
        report.push({ file: base, status: 'info', reason: 'Zuordnungstabelle gelesen' });
        continue;
      }
      if (!ext || (!IMAGE_EXT[ext] && !UNSUPPORTED_EXT[ext])) {
        skip(base, 'keine Bilddatei');
        continue;
      }

      // Zuordnung zuerst, damit ein Fehler beim Bild seinem Laden zugeordnet werden kann.
      const target = mapping.get(base.toLowerCase()) || mapping.get(entry.name.toLowerCase());
      let loc = null;
      let ambiguous = false;
      if (target) {
        const asId = Number.parseInt(target, 10);
        if (Number.isFinite(asId) && byId.has(asId)) loc = byId.get(asId);
        else {
          const [namePart, cityPart] = String(target).split('|');
          const slugHits = bySlug.get(`${norm(namePart)}|${norm(cityPart)}`) || [];
          const nameHits = byName.get(norm(namePart)) || [];
          if (slugHits.length === 1) loc = slugHits[0];
          else if (slugHits.length > 1) ambiguous = true;
          else if (nameHits.length === 1) loc = nameHits[0];
          else if (nameHits.length > 1) ambiguous = true;
        }
      }
      if (!loc && !ambiguous) {
        const idMatch = base.match(/^(\d+)[\s._-]/);
        if (idMatch && byId.has(Number(idMatch[1]))) loc = byId.get(Number(idMatch[1]));
      }
      if (!loc && !ambiguous) {
        const stem = norm(base.replace(/\.[a-z0-9]+$/i, '').replace(/[-_ ]*\d+$/, ''));
        const stemHits = byName.get(stem) || [];
        if (stemHits.length === 1) loc = stemHits[0];
        else if (stemHits.length > 1) ambiguous = true;
      }
      const bucketFor = l => {
        const b = buckets.get(l.id) || { loc: l, ok: [], failed: [] };
        buckets.set(l.id, b);
        return b;
      };

      // Unbekanntes Format: Grund nennen, auch wenn der Laden nicht erkannt wurde.
      if (UNSUPPORTED_EXT[ext]) {
        const reason = `Format ${UNSUPPORTED_EXT[ext]} wird nicht unterstützt. Bitte als JPG, PNG, WEBP, GIF oder BMP speichern.`;
        if (loc) bucketFor(loc).failed.push({ file: base, reason });
        skip(base, reason, loc ? { locationId: loc.id, locationName: loc.name, city: loc.city } : undefined);
        continue;
      }
      if (!loc) {
        skip(base, ambiguous ? 'mehrere Standorte heißen so, bitte Standort-Nummer im Dateinamen oder Tabelle verwenden' : 'kein Standort mit diesem Namen gefunden');
        continue;
      }

      const bucket = bucketFor(loc);
      const fail = reason => {
        bucket.failed.push({ file: base, reason });
        skip(base, reason, { locationId: loc.id, locationName: loc.name, city: loc.city });
      };
      if (entry.data.length > MAX_IMAGE_BYTES) { fail(`größer als ${Math.round(MAX_IMAGE_BYTES / 1024 / 1024)} MB`); continue; }
      const detected = detectImageType(entry.data);
      if (!detected) { fail('Datei ist kein gültiges Bild (JPG, PNG, WEBP, GIF oder BMP erwartet)'); continue; }
      bucket.ok.push({ name: base, data: entry.data, ext: detected === 'jpg' ? 'jpg' : detected, sourceExt: ext });
    }

    // ---------- Plan je Standort ----------
    const planned = [];
    for (const bucket of buckets.values()) {
      const existing = db.prepare('SELECT id, url FROM location_images WHERE location_id = ? ORDER BY sort, id').all(bucket.loc.id);
      const blocked = mode === 'replace' && bucket.failed.length > 0;
      planned.push({
        loc: bucket.loc,
        ok: bucket.ok,
        failed: bucket.failed,
        existing,
        blocked,
        action: blocked ? 'blocked' : (mode === 'replace' ? 'replace' : 'add'),
      });
    }
    const withFiles = planned.filter(p => p.ok.length > 0);
    const writable = withFiles.filter(p => !p.blocked);
    const preview = {
      locationsAffected: withFiles.length,
      locationsBlocked: withFiles.length - writable.length,
      filesToAdd: writable.reduce((sum, p) => sum + p.ok.length, 0),
      filesBlocked: withFiles.filter(p => p.blocked).reduce((sum, p) => sum + p.ok.length, 0),
      photosToReplace: mode === 'replace' ? writable.reduce((sum, p) => sum + p.existing.length, 0) : 0,
      filesSkipped: skipped.length,
    };
    const locationSummary = planned.map(p => ({
      id: p.loc.id,
      name: p.loc.name,
      city: p.loc.city,
      filesToAdd: p.ok.length,
      photosToReplace: mode === 'replace' ? p.existing.length : 0,
      blocked: p.blocked,
      blockedReason: p.blocked ? `${p.failed.length} Datei(en) dieses Ladens konnten nicht übernommen werden` : null,
    }));

    if (dryRun) {
      return { dryRun: true, mode, preview, locations: locationSummary, report, unmatched: skipped.map(s => `${s.file}: ${s.reason}`), added: 0, replaced: 0, skipped: skipped.length, attached: 0, errors: [] };
    }

    // ---------- Phase 2: schreiben, erst danach alte Fotos entfernen ----------
    const result = { mode, added: 0, replaced: 0, skipped: skipped.length, attached: 0, preview, locations: locationSummary, report, unmatched: skipped.map(s => `${s.file}: ${s.reason}`), errors: [] };
    for (const plan of planned) {
      if (plan.ok.length === 0) continue;
      if (plan.blocked) {
        for (const f of plan.ok) {
          const reason = `nicht übernommen, weil eine andere Datei dieses Ladens fehlgeschlagen ist (${plan.failed[0].file}: ${plan.failed[0].reason})`;
          skipped.push({ file: f.name, reason, locationId: plan.loc.id, locationName: plan.loc.name });
          result.report.push({ file: f.name, status: 'skipped', reason, locationId: plan.loc.id, locationName: plan.loc.name });
        }
        result.skipped += plan.ok.length;
        continue;
      }
      const written = [];
      const insertedIds = [];
      try {
        fs.mkdirSync(uploadDir, { recursive: true });
        for (const f of plan.ok) {
          const safe = `${plan.loc.id}-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${f.ext}`;
          const full = path.join(uploadDir, safe);
          fs.writeFileSync(full, f.data);
          written.push({ path: full, url: `/uploads/${safe}` });
        }
        let maxSort = db.prepare('SELECT COALESCE(MAX(sort),0) AS m FROM location_images WHERE location_id = ?').get(plan.loc.id).m;
        for (let i = 0; i < plan.ok.length; i++) {
          const info = db.prepare('INSERT INTO location_images (location_id, url, sort, caption) VALUES (?,?,?,?)')
            .run(plan.loc.id, written[i].url, ++maxSort, plan.ok[i].name);
          insertedIds.push(Number(info.lastInsertRowid));
        }
        // Erst jetzt, nachdem alle neuen Fotos gespeichert und verknüpft sind, die alten entfernen.
        if (plan.action === 'replace') {
          for (const old of plan.existing) {
            db.prepare('DELETE FROM location_images WHERE id = ?').run(old.id);
            try { fs.unlinkSync(path.join(uploadDir, path.basename(old.url))); } catch { /* Datei war schon weg */ }
          }
          result.replaced += 1;
        }
        result.added += plan.ok.length;
        result.attached += plan.ok.length;
        for (const f of plan.ok) {
          const renamed = f.sourceExt !== f.ext;
          result.report.push({ file: f.name, status: plan.action === 'replace' ? 'replaced' : 'added', locationId: plan.loc.id, locationName: plan.loc.name, city: plan.loc.city, ...(renamed ? { note: `Inhalt ist ${f.ext.toUpperCase()}, als ${f.ext} gespeichert` } : {}) });
        }
      } catch (err) {
        // Rollback: neue Dateien und Zeilen entfernen, alte Fotos bleiben unangetastet.
        for (const id of insertedIds) {
          try { db.prepare('DELETE FROM location_images WHERE id = ?').run(id); } catch { /* egal */ }
        }
        for (const w of written) {
          try { fs.unlinkSync(w.path); } catch { /* egal */ }
        }
        const reason = `Speichern fehlgeschlagen: ${err.message}. Die bisherigen Fotos dieses Ladens bleiben erhalten.`;
        for (const f of plan.ok) {
          skipped.push({ file: f.name, reason, locationId: plan.loc.id, locationName: plan.loc.name });
          result.report.push({ file: f.name, status: 'skipped', reason, locationId: plan.loc.id, locationName: plan.loc.name });
        }
        result.skipped += plan.ok.length;
        result.errors.push(`${plan.loc.name}: ${err.message}`);
      }
    }

    audit(db, ctx.user, 'import', 'photos', null,
      `Foto-Import (${mode === 'replace' ? 'ersetzen' : 'hinzufügen'}): ${result.added} hinzugefügt, ${result.replaced} Läden ersetzt, ${result.skipped} übersprungen`);
    return result;
  });

}
