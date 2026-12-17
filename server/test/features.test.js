// Tests für das Funktionspaket vom 17.12.: Quellen, Tickets, Zertifikate, Fotos, Excel.
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@halalmap.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Demo-Passwort-2026';

import { buildXlsx, parseXlsx } from '../src/lib/xlsx.js';
import { createZip } from '../src/lib/zip.js';

let pass = 0; const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass += 1; console.log(`  ok   ${name}`); }
  else { failures.push(name + (extra ? ` → ${JSON.stringify(extra).slice(0, 300)}` : '')); console.log(`  FAIL ${name}`, extra ? JSON.stringify(extra).slice(0, 300) : ''); }
}
function eq(actual, expected, name) { ok(actual === expected, name, { actual, expected }); }

async function api(path, { method = 'GET', body, cookie } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  if (method !== 'GET') headers['x-requested-with'] = 'halalmap-admin';
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json, text, headers: res.headers, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
}

// 1x1 transparentes PNG
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

(async () => {
  console.log(`\n=== HalalMap Funktions-Test gegen ${BASE} ===\n`);
  const login = await api('/api/v1/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  const cookie = login.cookie;
  eq(login.status, 200, 'Anmeldung im Admin-Panel');

  console.log('[1] Quelle und Zertifikat in der öffentlichen API');
  const list = await api('/api/v1/locations?limit=500');
  const withSource = (list.json.locations || []).filter(l => l.source && l.source.label);
  ok(withSource.length > 0, 'Standorte liefern eine Quelle', { count: withSource.length });
  const certLoc = (list.json.locations || []).find(l => l.halal.certificate);
  ok(!!certLoc, 'mindestens ein Standort hat ein öffentliches Zertifikat');
  ok(certLoc && 'checkedBy' in certLoc.halal.certificate, 'Zertifikat nennt die prüfende Person (auch wenn leer)');

  console.log('[2] Tickets aus der App');
  const target = list.json.locations[0];
  const closed = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'closed', locationId: target.id, message: 'Laden ist dauerhaft geschlossen (Test).', contact: '' } });
  eq(closed.status, 200, 'Meldung "geschlossen" wird angenommen');
  eq(closed.json.kind, 'closed', 'Art der Meldung wird gespeichert');
  const change = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'change', locationId: target.id, message: 'Öffnungszeiten am Freitag falsch (Test).' } });
  eq(change.status, 200, 'Meldung "Änderung" wird angenommen');
  const addNew = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'add', name: 'Test Imbiss', city: 'Bonn', address: 'Teststraße 5', message: 'Fehlt in der App (Test).' } });
  eq(addNew.status, 200, 'Meldung "hinzufügen" ohne Standort wird angenommen');
  const brandNew = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'new', name: 'Neu Eröffnet', city: 'Köln', message: 'Hat neu eröffnet (Test).' } });
  eq(brandNew.status, 200, 'Meldung "neu eröffnet" wird angenommen');
  const noLocation = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'closed', message: 'Ohne Standort (Test).' } });
  eq(noLocation.status, 400, 'geschlossen ohne Standort wird abgelehnt');
  const noName = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'add', city: 'Bonn', message: 'Ohne Namen (Test).' } });
  eq(noName.status, 400, 'hinzufügen ohne Namen wird abgelehnt');
  const shortMsg = await api('/api/v1/tickets', { method: 'POST', body: { kind: 'change', locationId: target.id, message: 'x' } });
  eq(shortMsg.status, 400, 'zu kurze Meldung wird abgelehnt');
  const legacy = await api('/api/v1/reports', { method: 'POST', body: { locationId: target.id, message: 'Alte App-Version meldet etwas (Test).' } });
  eq(legacy.status, 200, 'alte /reports-Schnittstelle funktioniert weiter');

  console.log('[3] Ticket-Ansicht im Admin');
  const tickets = await api('/api/v1/admin/tickets', { cookie });
  eq(tickets.status, 200, 'Ticket-Liste antwortet');
  ok(tickets.json.tickets.some(t => t.kind === 'closed' && t.location_name), 'Ticket zeigt Art und Standortnamen');
  ok(tickets.json.counts.new >= 5, 'Zählung nach Status vorhanden', tickets.json.counts);
  const ticketId = addNew.json.id;
  const patch = await api(`/api/v1/admin/tickets/${ticketId}`, { method: 'PATCH', cookie, body: { status: 'in_progress', adminNote: 'Wird geprüft (Test).' } });
  eq(patch.status, 200, 'Ticket-Status lässt sich ändern');
  eq(patch.json.ticket.admin_note, 'Wird geprüft (Test).', 'Admin-Notiz wird gespeichert');
  const toLocation = await api(`/api/v1/admin/tickets/${ticketId}/location`, { method: 'POST', cookie, body: {} });
  eq(toLocation.status, 200, 'aus Meldung wird ein Standort-Entwurf');
  eq(toLocation.json.location.status, 'pending', 'Entwurf ist nicht veröffentlicht');
  ok(toLocation.json.location.name === 'Test Imbiss', 'Entwurf übernimmt den Namen', toLocation.json.location.name);
  const again = await api(`/api/v1/admin/tickets/${ticketId}/location`, { method: 'POST', cookie, body: {} });
  eq(again.status, 400, 'zweiter Entwurf aus demselben Ticket wird abgelehnt');

  console.log('[4] Übersicht aller Geschäfte');
  const overview = await api('/api/v1/admin/overview', { cookie });
  eq(overview.status, 200, 'Übersicht antwortet');
  ok(overview.json.summary.total >= 15, 'Übersicht enthält alle Standorte', overview.json.summary);
  ok(overview.json.summary.withSource > 0, 'Übersicht zählt Standorte mit Quelle');
  ok(overview.json.locations.every(l => 'photo_count' in l && 'open_tickets' in l), 'Übersicht nennt Fotos und offene Meldungen je Standort');
  const withTickets = overview.json.locations.find(l => l.open_tickets > 0);
  ok(!!withTickets, 'offene Meldungen werden je Standort gezählt');

  console.log('[5] Excel-Export');
  const xlsxRes = await api('/api/v1/admin/export.xlsx?type=locations', { cookie });
  eq(xlsxRes.status, 200, 'Excel-Export antwortet');
  const ct = xlsxRes.headers.get('content-type') || '';
  ok(ct.includes('spreadsheetml'), 'Excel-Export hat den richtigen Dateityp', ct);
  const raw = await fetch(`${BASE}/api/v1/admin/export.xlsx?type=locations`, { headers: { cookie } }).then(r => r.arrayBuffer());
  const parsed = parseXlsx(Buffer.from(raw));
  eq(parsed.length, 1, 'Excel-Datei enthält ein Blatt');
  eq(parsed[0].name, 'Standorte', 'Blatt heißt Standorte');
  const header = parsed[0].rows[0];
  ok(header.includes('Quelle'), 'Excel-Spalte Quelle vorhanden');
  ok(header.includes('Zertifikat_geprueft_von'), 'Excel-Spalte für Zertifikatsprüfer vorhanden');
  ok(parsed[0].rows.length > 15, 'Excel enthält alle Standorte', parsed[0].rows.length);
  const ticketXlsx = await fetch(`${BASE}/api/v1/admin/export.xlsx?type=tickets`, { headers: { cookie } }).then(r => r.arrayBuffer());
  const ticketSheet = parseXlsx(Buffer.from(ticketXlsx))[0];
  ok(ticketSheet.rows.length > 1 && ticketSheet.rows[0].includes('Meldung'), 'Excel-Export der Meldungen enthält Zeilen');

  console.log('[6] Excel-Import');
  const rows = [
    ['Name', 'Kategorie', 'Stadt', 'Land', 'Strasse', 'Breitengrad', 'Laengengrad', 'Kueche', 'Pruefstatus', 'Quelle', 'Quelle_URL', 'Zertifikat', 'Zertifizierer', 'Zertifikat_gueltig_bis', 'Zertifikat_geprueft_von', 'Alkohol'],
    ['Excel Döner', 'restaurant', 'Bonn', 'DE', 'Testweg 1', 50.733, 7.099, 'Türkisch', 'Prüfung ausstehend', 'OpenStreetMap', 'https://www.openstreetmap.org/node/1', 'HALAL Zertifikat', 'Teststelle e.V.', '2027-06-30', 'Redaktion Test', 'nein'],
    ['Excel Bäckerei', 'bakery', 'Bonn', 'DE', 'Testweg 2', 50.734, 7.098, 'Bäckerei', 'Geprüft', 'Telefonat', '', '', '', '', '', ''],
  ];
  const importBuf = buildXlsx([{ name: 'Standorte', rows }]);
  const preview = await api('/api/v1/admin/locations/import.xlsx', { method: 'POST', cookie, body: { dataBase64: importBuf.toString('base64'), dryRun: true } });
  eq(preview.status, 200, 'Excel-Import Vorschau antwortet');
  eq(preview.json.created, 2, 'Vorschau erkennt zwei neue Standorte', preview.json);
  const imported = await api('/api/v1/admin/locations/import.xlsx', { method: 'POST', cookie, body: { dataBase64: importBuf.toString('base64') } });
  eq(imported.status, 200, 'Excel-Import läuft');
  eq(imported.json.created, 2, 'zwei Standorte angelegt');
  const check = await api('/api/v1/admin/locations?q=Excel%20D%C3%B6ner&perPage=5', { cookie });
  const created = check.json.items[0];
  ok(!!created, 'importierter Standort ist auffindbar');
  eq(created.source, 'OpenStreetMap', 'Quelle wird importiert');
  eq(created.certCheckedBy, 'Redaktion Test', 'Zertifikatsprüfer wird importiert');
  eq(created.servesAlcohol, false, 'Alkohol-Angabe wird importiert');
  const again2 = await api('/api/v1/admin/locations/import.xlsx', { method: 'POST', cookie, body: { dataBase64: importBuf.toString('base64') } });
  eq(again2.json.updated, 2, 'zweiter Import aktualisiert statt zu verdoppeln');

  console.log('[7] Fotos als ZIP');
  const mapping = buildXlsx([{ name: 'Fotos', rows: [['Datei', 'Standort'], ['excel-doener.jpg', 'Excel Döner'], ['excel-baeckerei.png', 'Excel Bäckerei']] }]);
  const zip = createZip([
    { name: 'fotos.xlsx', data: mapping },
    { name: 'excel-doener.jpg', data: PNG },
    { name: 'excel-baeckerei.png', data: PNG },
    { name: 'unbekannt.jpg', data: PNG },
  ]);
  const photoRes = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: zip.toString('base64') } });
  eq(photoRes.status, 200, 'Foto-ZIP wird angenommen');
  eq(photoRes.json.attached, 2, 'zwei Bilder zugeordnet', photoRes.json);
  ok(photoRes.json.unmatched.includes('unbekannt.jpg'), 'nicht zuordenbares Bild wird gemeldet');
  const afterPhotos = await api(`/api/v1/admin/locations/${created.id}`, { cookie });
  ok(afterPhotos.json.location.images.length >= 1, 'Bild hängt am richtigen Standort');
  const publicAfter = await api(`/api/v1/locations/${created.id}`);
  ok(publicAfter.status === 404, 'unveröffentlichter Standort bleibt aus der App heraus');

  console.log(`\n=== Ergebnis: ${pass} Prüfungen bestanden, ${failures.length} fehlgeschlagen ===`);
  if (failures.length) { console.log(failures.map(f => ` - ${f}`).join('\n')); process.exitCode = 1; }
})();
