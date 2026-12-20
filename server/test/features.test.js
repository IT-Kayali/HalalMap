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
  ok(photoRes.json.unmatched.some(u => u.startsWith('unbekannt.jpg')), 'nicht zuordenbares Bild wird gemeldet', photoRes.json.unmatched);
  const afterPhotos = await api(`/api/v1/admin/locations/${created.id}`, { cookie });
  ok(afterPhotos.json.location.images.length >= 1, 'Bild hängt am richtigen Standort');
  const publicAfter = await api(`/api/v1/locations/${created.id}`);
  ok(publicAfter.status === 404, 'unveröffentlichter Standort bleibt aus der App heraus');

  console.log('[8] Excel-Import: zwei Filialen gleichen Namens in einer Stadt');
  const mk = (name, city, street, phone) => api('/api/v1/admin/locations', {
    method: 'POST', cookie,
    body: { name, categoryId: 1, city, street, lat: 50.71 + Math.random() * 0.001, lng: 7.11, phone, status: 'pending' },
  });
  const branchA = await mk('Kette Testfiliale', 'Teststadt', 'Teststraße 1', '0228 111111');
  const branchB = await mk('Kette Testfiliale', 'Teststadt', 'Teststraße 2', '0228 222222');
  eq(branchA.status, 200, 'erste Testfiliale angelegt');
  eq(branchB.status, 200, 'zweite Testfiliale angelegt');
  const idA = branchA.json.location.id;
  const idB = branchB.json.location.id;
  ok(idA !== idB, 'zwei getrennte Standorte');

  const imp = rows => api('/api/v1/admin/locations/import.xlsx', {
    method: 'POST', cookie,
    body: { dataBase64: buildXlsx([{ name: 'Standorte', rows }]).toString('base64') },
  });
  const head = ['Name', 'Kategorie', 'Stadt', 'Strasse', 'Breitengrad', 'Laengengrad', 'Telefon'];

  // Ohne ID, gleicher Name und Stadt, aber eindeutige Adresse: nur die passende Filiale ändern.
  const byStreet = await imp([head, ['Kette Testfiliale', 'restaurant', 'Teststadt', 'Teststraße 2', 50.71, 7.11, '0228 999999']]);
  eq(byStreet.status, 200, 'Import über die Adresse läuft');
  eq(byStreet.json.updated, 1, 'genau eine Filiale aktualisiert');
  eq(byStreet.json.created, 0, 'keine neue Filiale angelegt');
  eq(byStreet.json.conflictCount, 0, 'kein Konflikt bei eindeutiger Adresse');
  const afterB = await api(`/api/v1/admin/locations/${idB}`, { cookie });
  const afterA = await api(`/api/v1/admin/locations/${idA}`, { cookie });
  eq(afterB.json.location.phone, '0228 999999', 'Adresse traf die zweite Filiale');
  eq(afterA.json.location.phone, '0228 111111', 'erste Filiale blieb unangetastet');

  // Gleicher Name und Stadt, aber dritte Adresse: Konflikt statt falscher Zuordnung.
  const deviation = await imp([head, ['Kette Testfiliale', 'restaurant', 'Teststadt', 'Teststraße 9', 50.71, 7.11, '0228 333333']]);
  eq(deviation.status, 200, 'Import mit abweichender Adresse antwortet');
  eq(deviation.json.updated, 0, 'abweichende Adresse schreibt nichts');
  eq(deviation.json.created, 0, 'abweichende Adresse legt nichts an');
  eq(deviation.json.conflictCount, 1, 'abweichende Adresse wird als Konflikt gemeldet');
  ok(/Mehrere Standorte|Adresse weicht ab/.test(deviation.json.conflicts[0].reason || ''), 'Konfliktgrund nennt Adresse oder Mehrdeutigkeit', deviation.json.conflicts[0]);

  // Eindeutiger Name in der Stadt, aber andere Straße: klare Adressabweichung.
  const solo = await mk('Einzel Testladen', 'Teststadt', 'Einzelweg 3', '0228 666666');
  const soloId = solo.json.location.id;
  const soloDeviation = await imp([['Name', 'Kategorie', 'Stadt', 'Strasse', 'Breitengrad', 'Laengengrad', 'Telefon'],
    ['Einzel Testladen', 'restaurant', 'Teststadt', 'Einzelweg 99', 50.71, 7.11, '0228 777777']]);
  eq(soloDeviation.json.conflictCount, 1, 'einzelne Filiale mit anderer Straße ist ein Konflikt');
  ok((soloDeviation.json.conflicts[0].reason || '').includes('Adresse weicht ab'), 'Konfliktgrund nennt die Adressabweichung', soloDeviation.json.conflicts[0]);
  const soloAfter = await api(`/api/v1/admin/locations/${soloId}`, { cookie });
  eq(soloAfter.json.location.phone, '0228 666666', 'abweichende Adresse überschreibt nichts');
  const stillA = await api(`/api/v1/admin/locations/${idA}`, { cookie });
  eq(stillA.json.location.phone, '0228 111111', 'keine der Filialen wurde verändert');

  // Mehrdeutig ohne Adresse: zwei Filialen gleichen Namens, Zeile ohne Straße.
  const ambiguous = await imp([['Name', 'Kategorie', 'Stadt', 'Breitengrad', 'Laengengrad', 'Telefon'],
    ['Kette Testfiliale', 'restaurant', 'Teststadt', 50.71, 7.11, '0228 444444']]);
  eq(ambiguous.json.conflictCount, 1, 'mehrdeutiger Name ohne Adresse ist ein Konflikt');
  ok((ambiguous.json.conflicts[0].reason || '').includes(String(idA)) && ambiguous.json.conflicts[0].reason.includes(String(idB)), 'Konflikt nennt beide Standort-IDs', ambiguous.json.conflicts[0]);

  // Mit Standort-ID: nur über die ID zuordnen, auch wenn Name und Straße abweichen.
  const byId = await imp([['Nr', 'Name', 'Kategorie', 'Stadt', 'Strasse', 'Breitengrad', 'Laengengrad', 'Telefon'],
    [String(idA), 'Kette Testfiliale Filiale Nord', 'restaurant', 'Teststadt', 'Neue Straße 7', 50.71, 7.11, '0228 555555']]);
  eq(byId.json.updated, 1, 'Zeile mit ID aktualisiert genau einen Standort');
  eq(byId.json.conflictCount, 0, 'Zeile mit gültiger ID ist kein Konflikt');
  const renamed = await api(`/api/v1/admin/locations/${idA}`, { cookie });
  eq(renamed.json.location.name, 'Kette Testfiliale Filiale Nord', 'Name wurde über die ID geändert');
  const untouchedB = await api(`/api/v1/admin/locations/${idB}`, { cookie });
  eq(untouchedB.json.location.name, 'Kette Testfiliale', 'zweite Filiale blieb unverändert');

  // Aktualisierung über die ID braucht keine Koordinaten.
  const noCoords = await imp([['Nr', 'Name', 'Kategorie', 'Stadt', 'Telefon'],
    [String(idB), 'Kette Testfiliale', 'restaurant', 'Teststadt', '0228 888888']]);
  eq(noCoords.json.updated, 1, 'Zeile mit ID ohne Koordinaten aktualisiert');
  eq(noCoords.json.skipped, 0, 'Zeile mit ID ohne Koordinaten wird nicht übersprungen');
  const coordsKept = await api(`/api/v1/admin/locations/${idB}`, { cookie });
  eq(coordsKept.json.location.phone, '0228 888888', 'Telefon wurde übernommen');
  ok(coordsKept.json.location.lat === 50.71, 'gespeicherte Koordinaten bleiben stehen', coordsKept.json.location.lat);

  // Unbekannte ID: Konflikt, nichts anlegen.
  const badId = await imp([['Nr', 'Name', 'Kategorie', 'Stadt', 'Breitengrad', 'Laengengrad'],
    ['999999', 'Geisterfiliale', 'restaurant', 'Teststadt', 50.71, 7.11]]);
  eq(badId.json.conflictCount, 1, 'unbekannte Standort-ID ist ein Konflikt');
  eq(badId.json.created, 0, 'unbekannte ID legt nichts an');

  console.log('[9] Export und Wiederimport über die Standort-ID');
  const exportRes = await fetch(`${BASE}/api/v1/admin/export.xlsx?type=locations`, { headers: { cookie } }).then(r => r.arrayBuffer());
  const exported = parseXlsx(Buffer.from(exportRes))[0];
  eq(exported.rows[0][0], 'Nr', 'Excel-Export beginnt mit der Standort-Nr');
  const reimport = await api('/api/v1/admin/locations/import.xlsx', { method: 'POST', cookie, body: { dataBase64: Buffer.from(exportRes).toString('base64') } });
  eq(reimport.json.conflictCount, 0, 'eigener Export lässt sich ohne Konflikt einlesen', reimport.json.conflicts.slice(0, 3));
  eq(reimport.json.created, 0, 'eigener Export legt keine Duplikate an');
  ok(reimport.json.updated >= 15, 'eigener Export aktualisiert alle Zeilen', reimport.json);

  console.log('[10] Fotos bei mehrdeutigem Namen');
  // Zwei frische Filialen mit gleichem Namen, damit die Zuordnung wirklich mehrdeutig ist.
  const photoA = await mk('Foto Kette', 'Fotostadt', 'Fotoweg 1', '0228 810001');
  const photoB = await mk('Foto Kette', 'Fotostadt', 'Fotoweg 2', '0228 810002');
  ok(photoA.status === 200 && photoB.status === 200, 'zwei Foto-Testfilialen angelegt');
  const zip2 = createZip([{ name: 'foto-kette.jpg', data: PNG }]);
  const photoAmb = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: zip2.toString('base64') } });
  eq(photoAmb.json.attached, 0, 'mehrdeutiger Name hängt kein Bild an');
  ok(photoAmb.json.unmatched.length === 1 && /mehrere Standorte/.test(photoAmb.json.unmatched[0]), 'mehrdeutiges Foto wird gemeldet', photoAmb.json.unmatched);
  const photoAafter = await api(`/api/v1/admin/locations/${photoA.json.location.id}`, { cookie });
  eq(photoAafter.json.location.images.length, 0, 'keine der beiden Filialen bekam das Bild');

  console.log('[11] Schnellansichten je Standort');
  const firstLoc = (await api('/api/v1/locations?limit=1')).json.locations[0];
  for (const session of ['testsession-aaa1', 'testsession-bbb2', 'testsession-ccc3']) {
    await api('/api/v1/events', { method: 'POST', body: { sessionId: session, events: [{ type: 'pin_click', locationId: firstLoc.id }] } });
  }
  const overview2 = await api('/api/v1/admin/overview', { cookie });
  const shopRow = overview2.json.locations.find(l => l.id === firstLoc.id);
  ok(shopRow && shopRow.preview_total >= 3, 'Übersicht zählt Schnellansichten je Standort', shopRow && shopRow.preview_total);
  ok(shopRow && shopRow.preview_30d >= 3, 'Übersicht nennt die Schnellansichten der letzten 30 Tage', shopRow && shopRow.preview_30d);
  ok(overview2.json.summary.previews30d >= 3, 'Übersicht fasst die Schnellansichten zusammen', overview2.json.summary.previews30d);
  const publicDetail = await api(`/api/v1/locations/${firstLoc.id}`);
  ok(!JSON.stringify(publicDetail.json).toLowerCase().includes('preview'), 'öffentliche Schnittstelle enthält keine Schnellansicht-Zahl');
  const stats = await api('/api/v1/admin/stats/locations', { cookie });
  ok(stats.status === 200 && Array.isArray(stats.json.locations), 'Statistik liefert die Standortzahlen weiter');
  const statsRow = (stats.json.locations || []).find(l => l.id === firstLoc.id);
  ok(statsRow && statsRow.pin_click >= 3, 'Statistik zählt dieselben Schnellansichten', statsRow && statsRow.pin_click);

  console.log('[12] Farben einstellbar');
  const badColor = await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { brand_color: 'grün' } });
  eq(badColor.status, 400, 'ungültige Farbe wird abgelehnt');
  ok(badColor.json && badColor.json.fields && badColor.json.fields.brand_color, 'Fehler nennt das Feld', badColor.json && badColor.json.fields);
  const goodColor = await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { brand_color: '#1D4ED8', admin_color: '#0F766E' } });
  eq(goodColor.status, 200, 'gültige Farben werden gespeichert');
  const cfgColor = await api('/api/v1/config');
  eq(cfgColor.json.branding.brandColor, '#1D4ED8', 'App-Konfiguration liefert die Farbe');
  const adminColor = await api('/api/v1/admin/settings', { cookie });
  eq(adminColor.json.settings.admin_color, '#0F766E', 'Admin-Farbe ist gespeichert');
  const back = await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { brand_color: '#0E7C5A', admin_color: '#0E7C5A' } });
  eq(back.status, 200, 'Farbe lässt sich zurücksetzen');

  console.log('[13] Foto-Import: Name, Formate, Ersetzen, Fehlerbericht');
  const BMP = Buffer.concat([Buffer.from('BM'), Buffer.alloc(60)]);
  const photoTarget = (await api('/api/v1/admin/locations?q=Excel%20D%C3%B6ner&perPage=1', { cookie })).json.items[0];
  const nameForFile = 'excel-doener.jpg';
  const zip3 = createZip([
    { name: 'fotos.csv', data: 'Datei;Standort\nexcel-doener.jpg;Excel Döner\nkaputt.jpg;Excel Döner\n' },
    { name: nameForFile, data: PNG },
    { name: 'excel-baeckerei.bmp', data: BMP },
    { name: 'iphone-bild.heic', data: Buffer.from('heic-heic-heic-heic') },
    { name: 'notiz.txt', data: 'kein Bild' },
    { name: 'kaputt.jpg', data: Buffer.from('das ist kein jpeg') },
  ]);
  const photoRun = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: zip3.toString('base64'), mode: 'append' } });
  eq(photoRun.status, 200, 'Foto-Import antwortet');
  eq(photoRun.json.added, 2, 'zwei Bilder übernommen (JPG per Tabelle, BMP per Name)', photoRun.json);
  eq(photoRun.json.skipped, 3, 'drei Dateien nicht übernommen', photoRun.json.report);
  const reasons = (photoRun.json.report || []).filter(r => r.status === 'skipped').map(r => `${r.file}: ${r.reason}`).join(' | ');
  ok(/iphone-bild\.heic/.test(reasons) && /HEIC/.test(reasons), 'HEIC wird mit Formatgrund gemeldet', reasons);
  ok(/notiz\.txt/.test(reasons) && /keine Bilddatei/.test(reasons), 'Textdatei wird gemeldet', reasons);
  ok(/kaputt\.jpg/.test(reasons) && /kein gültiges Bild/.test(reasons), 'falsche Bilddatei wird gemeldet', reasons);
  ok((photoRun.json.report || []).some(r => r.status === 'added' && r.locationId === photoTarget.id && r.locationName === 'Excel Döner'), 'Bericht nennt den zugeordneten Standort', photoRun.json.report);
  const bmpLoc = (await api('/api/v1/admin/locations?q=Excel%20B%C3%A4ckerei&perPage=1', { cookie })).json.items[0];
  const bmpAfter = await api(`/api/v1/admin/locations/${bmpLoc.id}`, { cookie });
  ok(bmpAfter.json.location.images.some(i => i.url.endsWith('.bmp')), 'BMP wird gespeichert');

  // Ersetzen: vorhandene Fotos des Ladens werden entfernt.
  const beforeReplace = await api(`/api/v1/admin/locations/${photoTarget.id}`, { cookie });
  ok(beforeReplace.json.location.images.length >= 1, 'vor dem Ersetzen gibt es Fotos');
  const zipReplace = createZip([{ name: 'excel-doener-2.jpg', data: PNG }]);
  const replaced = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: zipReplace.toString('base64'), mode: 'replace' } });
  eq(replaced.json.replaced, 1, 'Ersetzen wird gezählt', replaced.json);
  const afterReplace = await api(`/api/v1/admin/locations/${photoTarget.id}`, { cookie });
  eq(afterReplace.json.location.images.length, 1, 'nach dem Ersetzen bleibt genau ein Foto');

  // Zusätzlich: gleiche Datei nochmal im Modus "hinzufügen".
  const appended = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: zipReplace.toString('base64'), mode: 'append' } });
  eq(appended.json.added, 1, 'Hinzufügen zählt ein weiteres Foto');
  const afterAppend = await api(`/api/v1/admin/locations/${photoTarget.id}`, { cookie });
  eq(afterAppend.json.location.images.length, 2, 'vorhandene Fotos bleiben beim Hinzufügen');

  console.log('[14] Ersetzen-Modus: nichts geht verloren');
  const safeLoc = (await api('/api/v1/admin/locations?q=Excel%20B%C3%A4ckerei&perPage=1', { cookie })).json.items[0];
  const uploadDir = process.env.UPLOAD_DIR || '';
  // Zwei vorhandene Fotos anlegen.
  await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: createZip([{ name: 'baeckerei-1.jpg', data: PNG }]).toString('base64'), mode: 'append' } });
  await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: createZip([{ name: 'baeckerei-2.jpg', data: PNG }]).toString('base64'), mode: 'append' } });
  const before = (await api(`/api/v1/admin/locations/${safeLoc.id}`, { cookie })).json.location;
  eq(before.images.length, 2, 'zwei Fotos vor dem Ersetzen');

  // Vorschau: sagt, was ersetzt würde, und ändert nichts.
  const previewZip = createZip([
    { name: 'fotos.csv', data: `Datei;Standort\nneu-1.jpg;Excel Bäckerei\n` },
    { name: 'neu-1.jpg', data: PNG },
  ]);
  const replacePreview = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: previewZip.toString('base64'), mode: 'replace', dryRun: true } });
  eq(replacePreview.json.preview.locationsAffected, 1, 'Vorschau nennt einen betroffenen Laden', preview.json.preview);
  eq(replacePreview.json.preview.photosToReplace, 2, 'Vorschau nennt zwei zu ersetzende Fotos', replacePreview.json.preview);
  const afterPreview = (await api(`/api/v1/admin/locations/${safeLoc.id}`, { cookie })).json.location;
  eq(afterPreview.images.length, 2, 'Vorschau ändert nichts');

  // Ein Bild gelingt, ein zweites desselben Ladens scheitert: Laden bleibt unangetastet.
  const mixedZip = createZip([
    { name: 'fotos.csv', data: 'Datei;Standort\ngut-1.jpg;Excel Bäckerei\nkaputt.heic;Excel Bäckerei\n' },
    { name: 'gut-1.jpg', data: PNG },
    { name: 'kaputt.heic', data: Buffer.from('heic-heic-heic-heic') },
  ]);
  const mixed = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: mixedZip.toString('base64'), mode: 'replace' } });
  eq(mixed.status, 200, 'gemischter Ersetzen-Import antwortet');
  eq(mixed.json.replaced, 0, 'kein Laden ersetzt, wenn eine Datei scheitert', mixed.json);
  const afterMixed = (await api(`/api/v1/admin/locations/${safeLoc.id}`, { cookie })).json.location;
  eq(afterMixed.images.length, 2, 'alte Fotos bleiben erhalten');
  ok((mixed.json.report || []).some(r => r.file === 'gut-1.jpg' && /andere Datei dieses Ladens/.test(r.reason || '')), 'Bericht nennt den Grund für das zurückgehaltene Bild', mixed.json.report);
  ok((mixed.json.report || []).some(r => r.file === 'kaputt.heic' && /HEIC/.test(r.reason || '')), 'Bericht nennt den Formatfehler', mixed.json.report);

  // Speicherfehler nach gültiger Zuordnung: Rollback, alte Fotos bleiben.
  let storageChecked = false;
  if (uploadDir) {
    const fsmod = await import('node:fs');
    const mode = fsmod.statSync(uploadDir).mode & 0o777;
    fsmod.chmodSync(uploadDir, 0o555);
    try {
      const failZip = createZip([{ name: 'excel-baeckerei.jpg', data: PNG }]);
      const failed = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: failZip.toString('base64'), mode: 'replace' } });
      eq(failed.status, 200, 'Import mit Schreibfehler antwortet');
      eq(failed.json.replaced, 0, 'kein Laden ersetzt bei Schreibfehler', failed.json);
      ok((failed.json.report || []).some(r => /Speichern fehlgeschlagen/.test(r.reason || '')), 'Bericht nennt den Speicherfehler', failed.json.report);
      const afterFail = (await api(`/api/v1/admin/locations/${safeLoc.id}`, { cookie })).json.location;
      eq(afterFail.images.length, 2, 'alte Fotos bleiben nach Schreibfehler erhalten');
      storageChecked = true;
    } finally {
      fsmod.chmodSync(uploadDir, mode);
    }
  }
  ok(storageChecked, 'Speicherfehler wurde geprüft');

  // Jetzt sauber ersetzen.
  const cleanZip = createZip([{ name: 'excel-baeckerei.jpg', data: PNG }]);
  const clean = await api('/api/v1/admin/photos/import', { method: 'POST', cookie, body: { dataBase64: cleanZip.toString('base64'), mode: 'replace' } });
  eq(clean.json.replaced, 1, 'sauberer Ersetzen-Import ersetzt den Laden');
  const afterClean = (await api(`/api/v1/admin/locations/${safeLoc.id}`, { cookie })).json.location;
  eq(afterClean.images.length, 1, 'nach dem Ersetzen bleibt ein Foto');

  console.log('[S] Schlachtung und Zertifizierungsstelle');
  const slCreate = await api('/api/v1/admin/locations', { method: 'POST', cookie, body: {
    name: 'Schlachtung Testmetzger', categoryId: 1, city: 'Bonn', lat: 50.731, lng: 7.101,
    slaughterMethod: 'unstunned', certName: 'Halal-Zertifikat', certIssuer: 'Teststelle Schlachtung e.V.', certPublic: true,
  } });
  eq(slCreate.status, 200, 'Standort mit Schlachtart anlegen');
  const slId = slCreate.json.location.id;
  eq(slCreate.json.location.slaughterMethod, 'unstunned', 'Admin liefert die Schlachtart zurück');
  const slBad = await api(`/api/v1/admin/locations/${slId}`, { method: 'PATCH', cookie, body: { slaughterMethod: 'irgendwas' } });
  eq(slBad.status, 400, 'unbekannte Schlachtart wird abgelehnt');
  ok(slBad.json && slBad.json.fields && slBad.json.fields.slaughterMethod, 'Fehler nennt das Feld', slBad.json);
  await api(`/api/v1/admin/locations/${slId}`, { method: 'PATCH', cookie, body: { status: 'verified' } });
  const slPublic = await api(`/api/v1/locations/${slId}`);
  eq(slPublic.json.location.halal.slaughterMethod, 'unstunned', 'öffentliche API liefert die Schlachtart');
  const slFilter = await api('/api/v1/locations?slaughter=unstunned&limit=500');
  ok(slFilter.json.locations.some(l => l.id === slId), 'Filter "ohne Betäubung" findet den Standort');
  ok(slFilter.json.locations.every(l => l.halal.slaughterMethod === 'unstunned'), 'Filter liefert nur Standorte ohne Betäubung');
  const issuerFilter = await api(`/api/v1/locations?issuer=${encodeURIComponent('Teststelle Schlachtung e.V.')}`);
  ok(issuerFilter.json.locations.length === 1 && issuerFilter.json.locations[0].id === slId, 'Filter nach Zertifizierungsstelle', issuerFilter.json.locations.map(l => l.id));
  await api(`/api/v1/admin/locations/${slId}`, { method: 'PATCH', cookie, body: { certPublic: false } });
  const issuerHidden = await api(`/api/v1/locations?issuer=${encodeURIComponent('Teststelle Schlachtung e.V.')}`);
  eq(issuerHidden.json.locations.length, 0, 'internes Zertifikat ist nicht über den Filter auffindbar');
  await api(`/api/v1/admin/locations/${slId}`, { method: 'PATCH', cookie, body: { slaughterMethod: 'stunned' } });
  const slAfter = await api('/api/v1/locations?slaughter=unstunned&limit=500');
  ok(!slAfter.json.locations.some(l => l.id === slId), 'nach Änderung auf "mit Betäubung" nicht mehr im Filter');
  const slClear = await api(`/api/v1/admin/locations/${slId}`, { method: 'PATCH', cookie, body: { slaughterMethod: '' } });
  eq(slClear.json.location.slaughterMethod, null, 'leere Angabe setzt auf unbekannt zurück');
  const slCsv = 'Name;Kategorie;Stadt;Breitengrad;Laengengrad;Pruefstatus;Schlachtung\n'
    + 'Schlachtung Import Eins;restaurant;Bonn;50.7321;7.1022;Prüfung ausstehend;ohne Betäubung\n'
    + 'Schlachtung Import Zwei;restaurant;Bonn;50.7331;7.1033;Prüfung ausstehend;quatsch\n';
  const slImp = await api('/api/v1/admin/locations/import', { method: 'POST', cookie, body: { csv: slCsv } });
  eq(slImp.json.created, 2, 'CSV-Import mit Spalte Schlachtung legt Standorte an', slImp.json);
  ok((slImp.json.errors || []).some(e => /Schlachtung "quatsch" unbekannt/.test(e)), 'Import meldet unbekannte Schlachtart', slImp.json.errors);
  const slImported = await api('/api/v1/admin/locations?q=Schlachtung%20Import', { cookie });
  const one = slImported.json.items.find(i => i.name === 'Schlachtung Import Eins');
  const two = slImported.json.items.find(i => i.name === 'Schlachtung Import Zwei');
  eq((await api(`/api/v1/admin/locations/${one.id}`, { cookie })).json.location.slaughterMethod, 'unstunned', 'Import übernimmt "ohne Betäubung"');
  eq((await api(`/api/v1/admin/locations/${two.id}`, { cookie })).json.location.slaughterMethod, null, 'unbekannter Wert bleibt leer');
  const slExport = await api('/api/v1/admin/locations/export.csv?q=Schlachtung%20Import', { cookie });
  ok(/Schlachtung/.test(slExport.text.split('\n')[0]) && /ohne Betäubung/.test(slExport.text), 'CSV-Export enthält die Schlachtung');
  for (const id of [slId, one.id, two.id]) await api(`/api/v1/admin/locations/${id}`, { method: 'DELETE', cookie });

  console.log('[C] Zwischenspeicher, ETag und gzip für die App');
  const c1 = await fetch(BASE + '/api/v1/locations?limit=500', { headers: { 'accept-encoding': 'gzip' } });
  const c1Body = await c1.json();
  const etag = c1.headers.get('etag');
  ok(!!etag, 'Standortliste liefert einen ETag');
  eq(c1.headers.get('content-encoding'), 'gzip', 'Standortliste wird komprimiert ausgeliefert');
  ok(/max-age=60/.test(c1.headers.get('cache-control') || ''), 'Standortliste ist kurz zwischenspeicherbar', c1.headers.get('cache-control'));
  const c2 = await fetch(BASE + '/api/v1/locations?limit=500', { headers: { 'if-none-match': etag } });
  eq(c2.status, 304, 'unveränderte Daten: 304 ohne Inhalt');
  eq((await c2.text()).length, 0, '304 hat keinen Inhalt');
  const cfgA = await fetch(BASE + '/api/v1/config');
  const cfgEtag = cfgA.headers.get('etag');
  ok(!!cfgEtag, 'Konfiguration liefert einen ETag');
  const cachedLoc = c1Body.locations[0];
  const cacheRenamed = `${cachedLoc.name} (geändert)`;
  await api(`/api/v1/admin/locations/${cachedLoc.id}`, { method: 'PATCH', cookie, body: { name: cacheRenamed } });
  const c3 = await fetch(BASE + '/api/v1/locations?limit=500', { headers: { 'if-none-match': etag } });
  eq(c3.status, 200, 'nach einer Admin-Änderung liefert der Server neue Daten');
  ok((await c3.json()).locations.some(l => l.name === cacheRenamed), 'Änderung ist sofort in der öffentlichen Liste');
  ok(c3.headers.get('etag') !== etag, 'ETag ändert sich mit den Daten');
  const detail = await fetch(BASE + `/api/v1/locations/${cachedLoc.id}`);
  eq((await detail.json()).location.name, cacheRenamed, 'Einzelansicht zeigt die Änderung');
  await api(`/api/v1/admin/locations/${cachedLoc.id}`, { method: 'PATCH', cookie, body: { name: cachedLoc.name } });
  const imgUrl = (c1Body.locations.find(l => l.images.length) || {}).images?.[0];
  if (imgUrl && imgUrl.startsWith('/uploads/')) {
    const img = await fetch(BASE + imgUrl);
    ok(/immutable/.test(img.headers.get('cache-control') || ''), 'Bilder sind dauerhaft zwischenspeicherbar', img.headers.get('cache-control'));
  }

  console.log(`\n=== Ergebnis: ${pass} Prüfungen bestanden, ${failures.length} fehlgeschlagen ===`);
  if (failures.length) { console.log(failures.map(f => ` - ${f}`).join('\n')); process.exitCode = 1; }
})();
