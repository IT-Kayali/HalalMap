const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@halalmap.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Demo-Passwort-2026';

let pass = 0; const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass += 1; console.log(`  ok   ${name}`); }
  else { failures.push(name + (extra ? ` → ${JSON.stringify(extra).slice(0, 300)}` : '')); console.log(`  FAIL ${name}`, extra ? JSON.stringify(extra).slice(0, 300) : ''); }
}
function eq(actual, expected, name) { ok(actual === expected, name, { actual, expected }); }

async function api(path, { method = 'GET', body, cookie, csrf = true, raw = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (cookie) headers.cookie = cookie;
  if (csrf && method !== 'GET') headers['x-requested-with'] = 'halalmap-admin';
  const res = await fetch(BASE + path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json, text, headers: res.headers, cookie: (res.headers.get('set-cookie') || '').split(';')[0] };
}

async function login(email, password) {
  const r = await api('/api/v1/admin/login', { method: 'POST', body: { email, password } });
  return { ...r, cookie: r.cookie };
}

(async () => {
  console.log(`\n=== HalalMap API-Test gegen ${BASE} ===\n`);
  console.log('[1] Öffentliche Endpunkte');
  const health = await api('/api/v1/health');
  eq(health.status, 200, 'health antwortet 200');
  const config = await api('/api/v1/config');
  ok(config.json && config.json.appName === 'HalalMap', 'config liefert App-Namen');
  ok(Array.isArray(config.json.categories) && config.json.categories.length === 5, 'config liefert 5 Kategorien');
  ok(config.json.cities.length >= 20, 'config liefert Städteliste');

  const all = await api('/api/v1/locations?limit=500');
  eq(all.status, 200, 'Standortliste antwortet 200');
  eq(all.json.total, 12, 'nur die 12 freigegebenen Standorte sind öffentlich');
  ok(all.json.locations.every(l => l.halal.status === 'verified'), 'alle öffentlichen Standorte haben Status verified');
  ok(!all.json.locations.some(l => l.name.includes('Grillhaus Sonne')), 'Standort mit Status pending ist nicht öffentlich');
  ok(!all.json.locations.some(l => l.name.includes('Burger Halal')), 'Standort mit Status recheck ist nicht öffentlich');
  ok(all.json.locations.every(l => l.internalNotes === undefined), 'interne Notizen werden nicht ausgeliefert');
  ok(all.json.locations.every(l => l.isDemo === true), 'Demo-Kennzeichnung ist gesetzt');

  const detail = await api(`/api/v1/locations/${all.json.locations[0].id}`);
  eq(detail.status, 200, 'Detailseite eines freigegebenen Standorts');
  const pending = await api('/api/v1/locations?q=Grillhaus%20Sonne');
  eq(pending.json.total, 0, 'Suche findet nicht freigegebene Standorte nicht');
  const one = all.json.locations.find(l => l.category === 'restaurant');
  ok(one.openingHours && Object.keys(one.openingHours).length === 7, 'Öffnungszeiten für alle 7 Wochentage vorhanden');
  ok(typeof one.openNow === 'boolean', 'openNow wird berechnet');

  console.log('\n[2] Suche und Filter');
  const byCat = await api('/api/v1/locations?category=metzgerei');
  ok(byCat.json.total >= 2 && byCat.json.locations.every(l => l.category === 'metzgerei'), 'Filter nach Kategorie');
  const byCity = await api('/api/v1/locations?city=Berlin');
  ok(byCity.json.total === 2 && byCity.json.locations.every(l => l.address.city === 'Berlin'), 'Filter nach Stadt');
  const byTerm = await api('/api/v1/locations?q=D%C3%B6ner');
  ok(byTerm.json.total === 1, 'Suche nach Name');
  const byCuisine = await api('/api/v1/locations?q=Afghanisch');
  eq(byCuisine.json.total, 1, 'Suche nach Küchenrichtung');
  const certified = await api('/api/v1/locations?certified=1');
  ok(certified.json.locations.every(l => l.halal.certificate), 'Filter: Zertifikat vorhanden');
  const noAlc = await api('/api/v1/locations?no_alcohol=1');
  ok(noAlc.json.locations.every(l => l.halal.servesAlcohol === false), 'Filter: kein Alkohol');
  const noPork = await api('/api/v1/locations?no_pork=1');
  ok(noPork.json.locations.every(l => l.halal.servesPork === false), 'Filter: kein Schweinefleisch');
  const radius = await api('/api/v1/locations?lat=52.52&lng=13.405&radius=5');
  ok(radius.json.total === 2 && radius.json.locations.every(l => l.distanceKm <= 5), 'Radiusfilter 5 km um Berlin');
  ok(radius.json.locations[0].distanceKm <= radius.json.locations[1].distanceKm, 'Sortierung nach Entfernung');
  const bbox = await api('/api/v1/locations?bbox=13.35,52.45,13.50,52.56');
  eq(bbox.json.total, 2, 'Bounding-Box-Abfrage für den Kartenausschnitt');
  const byName = await api('/api/v1/locations?sort=name');
  const names = byName.json.locations.map(l => l.name);
  eq(names.join('|'), [...names].sort((a, b) => a.localeCompare(b, 'de')).join('|'), 'Sortierung nach Name');
  const openNow = await api('/api/v1/locations?open_now=1');
  ok(openNow.json.locations.every(l => l.openNow === true), 'Filter: aktuell geöffnet');
  const idsFilter = await api(`/api/v1/locations?ids=${all.json.locations[0].id},${all.json.locations[1].id}`);
  eq(idsFilter.json.total, 2, 'Abruf bestimmter IDs (Favoriten)');

  console.log('\n[3] Zugriffsschutz');
  const noAuth = await api('/api/v1/admin/locations');
  eq(noAuth.status, 401, 'Admin-API ohne Login gesperrt');
  const badLogin = await login(ADMIN_EMAIL, 'falsch');
  eq(badLogin.status, 401, 'Login mit falschem Passwort abgelehnt');
  const admin = await login(ADMIN_EMAIL, ADMIN_PASSWORD);
  eq(admin.status, 200, 'Login als Admin erfolgreich');
  ok(!!admin.cookie, 'Session-Cookie wird gesetzt');
  const me = await api('/api/v1/admin/me', { cookie: admin.cookie });
  eq(me.json.user.role, 'admin', 'Session liefert Admin-Rolle');
  const noCsrf = await api('/api/v1/admin/locations', { method: 'POST', cookie: admin.cookie, csrf: false, body: { name: 'X', city: 'Y', lat: 1, lng: 1, categoryId: 1 } });
  eq(noCsrf.status, 403, 'Mutation ohne CSRF-Header blockiert');

  console.log('\n[4] Standorte anlegen und prüfen');
  const invalid = await api('/api/v1/admin/locations', { method: 'POST', cookie: admin.cookie, body: { name: '' } });
  eq(invalid.status, 400, 'Validierung: leerer Name abgelehnt');
  ok(invalid.json.fields && invalid.json.fields.name, 'Validierung nennt das Feld');
  const created = await api('/api/v1/admin/locations', {
    method: 'POST', cookie: admin.cookie,
    body: {
      name: 'Test Imbiss Zur Probe', categoryId: 2, city: 'Berlin', country: 'DE', street: 'Teststraße 1', postalCode: '10115',
      lat: 52.5311, lng: 13.3846, phone: '+49 30 000000', website: 'https://example.com', cuisine: 'Türkisch',
      description: 'Automatisch angelegter Testdatensatz.', status: 'pending', servesAlcohol: false, servesPork: false,
      openingHours: [{ weekday: 1, open: '11:00', close: '22:00' }, { weekday: 2, open: '11:00', close: '22:00' }],
      internalNotes: 'Interner Testvermerk',
    },
  });
  eq(created.status, 200, 'Standort anlegen');
  const locId = created.json.location.id;
  ok(locId > 0, 'Neue Standort-ID');
  eq(created.json.location.published, false, 'Neuer Standort ist nicht veröffentlicht');
  const notPublicYet = await api(`/api/v1/locations/${locId}`);
  eq(notPublicYet.status, 404, 'Ungeprüfter Standort ist öffentlich nicht erreichbar');
  const verifyNoNote = await api(`/api/v1/admin/locations/${locId}/status`, { method: 'POST', cookie: admin.cookie, body: { status: 'verified' } });
  eq(verifyNoNote.status, 400, 'Freigabe ohne Prüfnotiz abgelehnt');
  const verify = await api(`/api/v1/admin/locations/${locId}/status`, { method: 'POST', cookie: admin.cookie, body: { status: 'verified', note: 'Zertifikat geprüft (Test)' } });
  eq(verify.status, 200, 'Freigabe mit Prüfnotiz');
  eq(verify.json.location.published, true, 'Freigabe veröffentlicht den Standort');
  ok(verify.json.location.lastCheckAt, 'Datum der letzten Prüfung gesetzt');
  ok(verify.json.location.nextCheckAt, 'Nächste Prüfung geplant');
  ok(verify.json.location.internalNotes.includes('Zertifikat geprüft'), 'Prüfnotiz im internen Feld protokolliert');
  const nowPublic = await api(`/api/v1/locations/${locId}`);
  eq(nowPublic.status, 200, 'Freigegebener Standort ist öffentlich sichtbar');
  const recheck = await api(`/api/v1/admin/locations/${locId}/status`, { method: 'POST', cookie: admin.cookie, body: { status: 'recheck', note: 'Zertifikat abgelaufen (Test)' } });
  eq(recheck.json.location.published, false, 'Erneute Prüfung nimmt den Standort offline');
  const gonePublic = await api(`/api/v1/locations/${locId}`);
  eq(gonePublic.status, 404, 'Standort mit erneuter Prüfung ist nicht öffentlich');
  await api(`/api/v1/admin/locations/${locId}/status`, { method: 'POST', cookie: admin.cookie, body: { status: 'verified', note: 'Wieder freigegeben (Test)' } });

  const patched = await api(`/api/v1/admin/locations/${locId}`, { method: 'PATCH', cookie: admin.cookie, body: { phone: '+49 30 111111', servesAlcohol: true, openingHours: [{ weekday: 3, open: '10:00', close: '23:00' }] } });
  eq(patched.status, 200, 'Standort bearbeiten');
  eq(patched.json.location.phone, '+49 30 111111', 'Telefonnummer aktualisiert');
  eq(patched.json.location.servesAlcohol, true, 'Alkohol-Flag aktualisiert');
  eq(patched.json.location.openingHours.length, 1, 'Öffnungszeiten ersetzt');
  eq(patched.json.location.openingHours[0].open, '10:00', 'Neue Öffnungszeit gespeichert');
  const badPatch = await api(`/api/v1/admin/locations/${locId}`, { method: 'PATCH', cookie: admin.cookie, body: { lat: 999 } });
  eq(badPatch.status, 400, 'Ungültige Koordinaten abgelehnt');

  console.log('\n[5] Bilder');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const img = await api(`/api/v1/admin/locations/${locId}/images`, { method: 'POST', cookie: admin.cookie, body: { filename: 'test.png', dataBase64: `data:image/png;base64,${png}` } });
  eq(img.status, 200, 'Bild-Upload');
  const imgUrl = img.json.url;
  ok(imgUrl.startsWith('/uploads/'), 'Bild-URL wird zurückgegeben');
  const imgFetch = await fetch(BASE + imgUrl);
  eq(imgFetch.status, 200, 'Hochgeladenes Bild ist abrufbar');
  const badImg = await api(`/api/v1/admin/locations/${locId}/images`, { method: 'POST', cookie: admin.cookie, body: { filename: 'x.txt', dataBase64: 'data:text/plain;base64,QQ==' } });
  eq(badImg.status, 400, 'Nicht-Bild wird abgelehnt');
  const delImg = await api(`/api/v1/admin/locations/${locId}/images/${img.json.location.images[0].id}`, { method: 'DELETE', cookie: admin.cookie });
  eq(delImg.status, 200, 'Bild löschen');

  console.log('\n[6] CSV Import/Export');
  const exp = await fetch(`${BASE}/api/v1/admin/locations/export.csv`, { headers: { cookie: admin.cookie } });
  const csv = await exp.text();
  eq(exp.status, 200, 'CSV-Export antwortet 200');
  ok(csv.includes('Name;Kategorie;Stadt'), 'CSV-Kopfzeile korrekt');
  ok(csv.includes('Test Imbiss Zur Probe'), 'Export enthält den Teststandort');
  ok(csv.split('\r\n').filter(Boolean).length >= 16, 'Export enthält alle Standorte');
  const importCsv = 'Name;Kategorie;Stadt;Land;Strasse;PLZ;Breitengrad;Laengengrad;Pruefstatus;Oeffnungszeiten\nImport Testladen;lebensmittel;Köln;DE;Testweg 5;50667;50.94;6.95;Prüfung ausstehend;1:09:00-18:00,2:09:00-18:00\nImport Fehler;lebensmittel;Köln;DE;;;abc;6.95;geprüft;\n';
  const dry = await api('/api/v1/admin/locations/import', { method: 'POST', cookie: admin.cookie, body: { csv: importCsv, dryRun: true } });
  eq(dry.json.created, 1, 'Import-Vorschau erkennt neuen Standort');
  eq(dry.json.skipped, 1, 'Import-Vorschau meldet fehlerhafte Zeile');
  const imp = await api('/api/v1/admin/locations/import', { method: 'POST', cookie: admin.cookie, body: { csv: importCsv } });
  eq(imp.json.created, 1, 'CSV-Import legt Standort an');
  const importedList = await api('/api/v1/admin/locations?q=Import%20Testladen', { cookie: admin.cookie });
  eq(importedList.json.total, 1, 'Importierter Standort ist im Admin sichtbar');
  const importedLoc = importedList.json.items[0];
  eq(importedLoc.status, 'pending', 'Importierter Standort ist nicht freigegeben');
  eq(importedLoc.openingHours.length, 2, 'Öffnungszeiten aus CSV importiert');
  const importAgain = await api('/api/v1/admin/locations/import', { method: 'POST', cookie: admin.cookie, body: { csv: importCsv.replace('Import Testladen', 'Import Testladen') } });
  eq(importAgain.json.updated, 1, 'Zweiter Import aktualisiert statt zu duplizieren');

  console.log('\n[7] Duplikate, Sammelbearbeitung');
  const dupCsv = 'Name;Kategorie;Stadt;Breitengrad;Laengengrad;Pruefstatus\nImport Testladen;lebensmittel;Köln;50.9401;6.9502;Prüfung ausstehend\n';
  await api('/api/v1/admin/locations', { method: 'POST', cookie: admin.cookie, body: { name: 'Import Testladen', categoryId: 5, city: 'Köln', lat: 50.9402, lng: 6.9503, status: 'pending' } });
  const dups = await api('/api/v1/admin/locations/duplicates', { cookie: admin.cookie });
  ok(dups.json.groups.length >= 1, 'Duplikaterkennung findet doppelte Standorte');
  const bulk = await api('/api/v1/admin/locations/bulk', { method: 'POST', cookie: admin.cookie, body: { ids: [importedLoc.id], patch: { nextCheckAt: '2027-01-15' } } });
  eq(bulk.json.updated, 1, 'Sammelbearbeitung aktualisiert Standorte');
  const bulkCheck = await api(`/api/v1/admin/locations/${importedLoc.id}`, { cookie: admin.cookie });
  eq(bulkCheck.json.location.nextCheckAt, '2027-01-15', 'Sammelbearbeitung hat das Datum gesetzt');
  const delLoc = await api(`/api/v1/admin/locations/${importedLoc.id}`, { method: 'DELETE', cookie: admin.cookie });
  eq(delLoc.status, 200, 'Standort löschen');

  console.log('\n[8] Rollen und Rechte');
  const newEditor = await api('/api/v1/admin/users', { method: 'POST', cookie: admin.cookie, body: { email: 'editor@test.local', password: 'EditorPasswort123', role: 'editor', name: 'Test Redakteur' } });
  eq(newEditor.status, 200, 'Admin legt Redakteur an');
  const weakPw = await api('/api/v1/admin/users', { method: 'POST', cookie: admin.cookie, body: { email: 'x@test.local', password: 'kurz', role: 'editor' } });
  eq(weakPw.status, 400, 'Zu kurzes Passwort abgelehnt');
  const editor = await login('editor@test.local', 'EditorPasswort123');
  eq(editor.status, 200, 'Redakteur kann sich anmelden');
  const editorList = await api('/api/v1/admin/locations', { cookie: editor.cookie });
  eq(editorList.status, 200, 'Redakteur darf Standorte lesen');
  const editorCreate = await api('/api/v1/admin/locations', { method: 'POST', cookie: editor.cookie, body: { name: 'Editor Test', categoryId: 1, city: 'Bonn', lat: 50.73, lng: 7.09 } });
  eq(editorCreate.status, 200, 'Redakteur darf Standorte anlegen');
  const editorSettings = await api('/api/v1/admin/settings', { method: 'PUT', cookie: editor.cookie, body: { app_name: 'Hack' } });
  eq(editorSettings.status, 403, 'Redakteur darf Einstellungen nicht ändern');
  const editorUsers = await api('/api/v1/admin/users', { cookie: editor.cookie });
  eq(editorUsers.status, 403, 'Redakteur sieht keine Benutzerverwaltung');
  const editorDelete = await api(`/api/v1/admin/locations/${editorCreate.json.location.id}`, { method: 'DELETE', cookie: editor.cookie });
  eq(editorDelete.status, 403, 'Redakteur darf nicht löschen');
  await api('/api/v1/admin/users', { method: 'POST', cookie: admin.cookie, body: { email: 'viewer@test.local', password: 'ViewerPasswort123', role: 'viewer' } });
  const viewer = await login('viewer@test.local', 'ViewerPasswort123');
  const viewerCreate = await api('/api/v1/admin/locations', { method: 'POST', cookie: viewer.cookie, body: { name: 'Viewer Test', categoryId: 1, city: 'Bonn', lat: 50.73, lng: 7.09 } });
  eq(viewerCreate.status, 403, 'Nur-Leser darf nichts anlegen');

  console.log('\n[9] Meldungen, Protokoll, Einstellungen, Backup');
  const report = await api('/api/v1/reports', { method: 'POST', body: { locationId: locId, message: 'Öffnungszeiten stimmen nicht (Test).', contact: '' } });
  eq(report.status, 200, 'Fehlermeldung aus der App wird angenommen');
  const badReport = await api('/api/v1/reports', { method: 'POST', body: { locationId: locId, message: 'x' } });
  eq(badReport.status, 400, 'Zu kurze Meldung abgelehnt');
  const reports = await api('/api/v1/admin/reports', { cookie: admin.cookie });
  ok(reports.json.reports.some(r => r.message.includes('Öffnungszeiten stimmen nicht')), 'Meldung erscheint im Admin-Panel');
  const reportId = reports.json.reports[0].id;
  const reportDone = await api(`/api/v1/admin/reports/${reportId}`, { method: 'PATCH', cookie: admin.cookie, body: { status: 'done' } });
  eq(reportDone.status, 200, 'Meldung kann abgeschlossen werden');
  const auditLog = await api('/api/v1/admin/audit', { cookie: admin.cookie });
  ok(auditLog.json.entries.some(e => e.action === 'status_change'), 'Prüfstatus-Wechsel ist protokolliert');
  ok(auditLog.json.entries.some(e => e.action === 'login'), 'Login ist protokolliert');
  const setRes = await api('/api/v1/admin/settings', { method: 'PUT', cookie: admin.cookie, body: { maintenance_text: 'Wartung am Sonntag' } });
  eq(setRes.status, 200, 'Einstellungen speichern');
  const cfg2 = await api('/api/v1/config');
  eq(cfg2.json.maintenance.text, 'Wartung am Sonntag', 'Einstellung wirkt auf die App-Konfiguration');
  const dash = await api('/api/v1/admin/dashboard', { cookie: admin.cookie });
  ok(dash.json.totals.locations >= 15, 'Dashboard zählt Standorte');
  ok(dash.json.totals.published >= 12, 'Dashboard zählt veröffentlichte Standorte');
  ok(Array.isArray(dash.json.byCity) && dash.json.byCity.length > 0, 'Dashboard liefert Städteverteilung');
  const backup = await api('/api/v1/admin/backup', { cookie: admin.cookie });
  ok(backup.json.format === 'halalmap-backup' && backup.json.tables.locations.length > 0, 'Backup enthält Tabellen');
  const restore = await api('/api/v1/admin/restore', { method: 'POST', cookie: admin.cookie, body: backup.json });
  eq(restore.status, 200, 'Backup lässt sich wiederherstellen');
  const afterRestore = await api('/api/v1/admin/locations?q=Test%20Imbiss%20Zur%20Probe', { cookie: admin.cookie });
  eq(afterRestore.json.total, 1, 'Daten nach Wiederherstellung vollständig');

  console.log('\n[10] Logout');
  const logout = await api('/api/v1/admin/logout', { method: 'POST', cookie: admin.cookie });
  eq(logout.status, 200, 'Logout');
  const afterLogout = await api('/api/v1/admin/me', { cookie: admin.cookie });
  eq(afterLogout.status, 401, 'Session nach Logout ungültig');

  console.log(`\n=== Ergebnis: ${pass} Prüfungen bestanden, ${failures.length} fehlgeschlagen ===`);
  if (failures.length) { console.log('\nFehlgeschlagen:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})().catch(e => { console.error('Testlauf abgebrochen:', e); process.exit(1); });
