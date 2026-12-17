import http from 'node:http';
const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'admin@halalmap.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Demo-Passwort-2026';

let pass = 0; const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass += 1; console.log(`  ok   ${name}`); }
  else { failures.push(name + (extra ? ` → ${JSON.stringify(extra).slice(0, 240)}` : '')); console.log(`  FAIL ${name}`, extra ? JSON.stringify(extra).slice(0, 240) : ''); }
}
function eq(a, b, name) { ok(a === b, name, { actual: a, expected: b }); }

async function api(path, { method = 'GET', body, cookie, csrf = true } = {}) {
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

(async () => {
  console.log(`\n=== HalalMap Stufe 2 – API-Test gegen ${BASE} ===\n`);
  const login = await api('/api/v1/admin/login', { method: 'POST', body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  eq(login.status, 200, 'Admin-Login');
  const cookie = login.cookie;

  console.log('[1] Werbung: Auslieferung nach Gebiet');
  const berlin = await api('/api/v1/ads?city=Berlin&country=DE');
  eq(berlin.status, 200, 'Werbe-Endpunkt antwortet');
  ok(berlin.json.ads.length >= 2, 'Berlin bekommt Stadt- und Bundes-Kampagne', berlin.json.ads.length);
  eq(berlin.json.ads[0].campaignId, 1, 'Stadt-Kampagne steht vor der deutschlandweiten');
  ok(berlin.json.ads.every(a => a.isAd === true), 'jede Auslieferung ist als Werbung gekennzeichnet');
  ok(berlin.json.ads.every(a => a.imageUrl && a.targetUrl), 'Bild und Ziellink sind gesetzt');
  const munich = await api('/api/v1/ads?city=München&country=DE');
  eq(munich.json.ads.length, 1, 'München bekommt nur die deutschlandweite Kampagne');
  eq(munich.json.ads[0].campaignId, 3, 'richtige Kampagne für München');
  const empty = await api('/api/v1/ads?city=Kiel&country=DE');
  ok(empty.json.ads.length >= 1, 'Kiel bekommt die deutschlandweite Kampagne');
  const byCoords = await api('/api/v1/ads?lat=52.52&lng=13.405');
  eq(byCoords.json.context.city, 'Berlin', 'Stadt wird aus Koordinaten erkannt');
  eq(byCoords.json.ads[0].campaignId, 1, 'Koordinaten liefern die Stadt-Kampagne');
  ok(berlin.json.rotationSeconds >= 3, 'Rotationsintervall wird mitgeliefert');

  console.log('\n[2] Ereignisse: Zählung, Doppelzählung, Missbrauch');
  const session = 'sess-test-0001';
  const first = await api('/api/v1/events', { method: 'POST', body: { sessionId: session, city: 'Berlin', country: 'DE', events: [{ type: 'ad_impression', campaignId: 1 }, { type: 'ad_click', campaignId: 1 }] } });
  eq(first.status, 200, 'Ereignisse werden angenommen');
  eq(first.json.stored, 2, 'Anzeige und Klick gespeichert');
  const second = await api('/api/v1/events', { method: 'POST', body: { sessionId: session, city: 'Berlin', country: 'DE', events: [{ type: 'ad_impression', campaignId: 1 }, { type: 'ad_click', campaignId: 1 }] } });
  eq(second.json.stored, 0, 'zweite Anzeige und zweiter Klick derselben Sitzung werden nicht doppelt gezählt');
  eq(second.json.ignored, 2, 'Doppelte werden als ignoriert gemeldet');
  const locId = (await api('/api/v1/locations?limit=1')).json.locations[0].id;
  const locEvents = await api('/api/v1/events', { method: 'POST', body: { sessionId: session, events: [{ type: 'detail_view', locationId: locId }, { type: 'detail_view', locationId: locId }, { type: 'pin_click', locationId: locId }, { type: 'route_click', locationId: locId }] } });
  eq(locEvents.json.stored, 3, 'Detailaufruf nur einmal, Pin- und Routenklick gezählt');
  const badSession = await api('/api/v1/events', { method: 'POST', body: { sessionId: 'x', events: [{ type: 'detail_view', locationId: locId }] } });
  eq(badSession.status, 200, 'ungültige Sitzung wird abgelehnt');
  ok(badSession.json.stored === 0 && badSession.json.errors.length > 0, 'Ablehnungsgrund wird genannt');
  const unknown = await api('/api/v1/events', { method: 'POST', body: { sessionId: 'sess-test-0002', events: [{ type: 'hack_attempt' }, { type: 'detail_view', locationId: 999999 }] } });
  eq(unknown.json.stored, 0, 'unbekannte Ereignisse und fremde Standorte werden verworfen');

  console.log('\n[3] Werbestatistik');
  const adStats = await api('/api/v1/admin/stats/ads?range=7d', { cookie });
  eq(adStats.status, 200, 'Werbestatistik antwortet');
  ok(adStats.json.totals.impressions >= 1, 'Anzeigen werden gezählt');
  ok(adStats.json.totals.clicks >= 1, 'Klicks werden gezählt');
  ok(typeof adStats.json.totals.ctr === 'number', 'Klickrate wird berechnet');
  ok(adStats.json.byCampaign.some(c => c.id === 1 && c.impressions >= 1), 'Kampagne erscheint in der Auswertung');
  ok(adStats.json.byDay.length >= 1, 'Tagesauswertung vorhanden');
  ok(adStats.json.byCity.some(c => c.city === 'Berlin'), 'Städteauswertung vorhanden');
  const adCsv = await fetch(`${BASE}/api/v1/admin/stats/ads/export.csv?range=7d`, { headers: { cookie } });
  const adCsvText = await adCsv.text();
  eq(adCsv.status, 200, 'CSV-Export der Werbestatistik');
  ok(adCsvText.includes('Kampagne;Sponsor;Banner'), 'CSV-Kopfzeile korrekt');
  ok(adCsvText.includes('Demo Berlin'), 'CSV enthält die Kampagne');
  const rangeToday = await api('/api/v1/admin/stats/ads?range=today', { cookie });
  ok(rangeToday.json.range.from.slice(0, 10) === new Date().toISOString().slice(0, 10), 'Zeitraum "heute" beginnt heute');
  const rangeCustom = await api('/api/v1/admin/stats/ads?range=custom&from=2020-01-01&to=2020-01-02', { cookie });
  eq(rangeCustom.json.totals.impressions, 0, 'eigener Zeitraum ohne Daten liefert 0');

  console.log('\n[4] Standortstatistik');
  const locStats = await api('/api/v1/admin/stats/locations?range=7d', { cookie });
  ok(locStats.json.totals.detail_view >= 1, 'Detailaufrufe gezählt');
  ok(locStats.json.totals.route_click >= 1, 'Routen-Klicks gezählt');
  const entry = locStats.json.locations.find(l => l.id === locId);
  ok(entry && entry.detail_view === 1, 'Standortzeile zählt genau einen Detailaufruf', entry);
  const locCsv = await fetch(`${BASE}/api/v1/admin/stats/locations/export.csv?range=7d`, { headers: { cookie } });
  const locCsvText = await locCsv.text();
  ok(locCsvText.includes('Standort;Stadt;Land;Schnellansichten'), 'Standort-CSV korrekt');

  console.log('\n[5] Sponsoren, Banner, Kampagnen');
  const sponsor = await api('/api/v1/admin/sponsors', { method: 'POST', cookie, body: { name: 'Test Sponsor', contactName: 'Test', email: 'test@example.com' } });
  eq(sponsor.status, 200, 'Sponsor anlegen');
  const badBanner = await api('/api/v1/admin/banners', { method: 'POST', cookie, body: { sponsorId: sponsor.json.id, title: 'Ohne Bild', targetUrl: 'https://example.com' } });
  eq(badBanner.status, 400, 'Banner ohne Bild wird abgelehnt');
  const badUrl = await api('/api/v1/admin/banners', { method: 'POST', cookie, body: { sponsorId: sponsor.json.id, title: 'Falscher Link', imageUrl: '/uploads/ad-demo-1.png', targetUrl: 'javascript:alert(1)' } });
  eq(badUrl.status, 400, 'unsicherer Ziellink wird abgelehnt');
  const banner = await api('/api/v1/admin/banners', { method: 'POST', cookie, body: { sponsorId: sponsor.json.id, title: 'Test Banner', imageUrl: '/uploads/ad-demo-1.png', targetUrl: 'https://example.com/ziel' } });
  eq(banner.status, 200, 'Banner anlegen');
  const campaign = await api('/api/v1/admin/campaigns', { method: 'POST', cookie, body: { bannerId: banner.json.id, name: 'Test Kampagne', scope: 'city', city: 'Kiel', rotationSeconds: 6 } });
  eq(campaign.status, 200, 'Kampagne anlegen');
  const kiel = await api('/api/v1/ads?city=Kiel&country=DE');
  ok(kiel.json.ads.some(a => a.campaignId === campaign.json.id), 'neue Kampagne wird ausgeliefert');
  const expired = await api('/api/v1/admin/campaigns', { method: 'POST', cookie, body: { bannerId: banner.json.id, name: 'Abgelaufen', scope: 'city', city: 'Kiel', startsAt: '2020-01-01', endsAt: '2020-02-01' } });
  const kielAfter = await api('/api/v1/ads?city=Kiel&country=DE');
  ok(!kielAfter.json.ads.some(a => a.campaignId === expired.json.id), 'abgelaufene Kampagne wird nicht ausgeliefert');
  const paused = await api(`/api/v1/admin/campaigns/${campaign.json.id}`, { method: 'PATCH', cookie, body: { active: false } });
  eq(paused.status, 200, 'Kampagne pausieren');
  const kielPaused = await api('/api/v1/ads?city=Kiel&country=DE');
  ok(!kielPaused.json.ads.some(a => a.campaignId === campaign.json.id), 'pausierte Kampagne verschwindet sofort');
  await api(`/api/v1/admin/campaigns/${campaign.json.id}`, { method: 'PATCH', cookie, body: { active: true } });
  const adsOff = await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { ads_enabled: '0' } });
  eq(adsOff.status, 200, 'Werbung global abschalten');
  const noAds = await api('/api/v1/ads?city=Berlin');
  eq(noAds.json.ads.length, 0, 'ohne Werbung liefert die API nichts (App blendet den Bereich aus)');
  await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { ads_enabled: '1' } });

  console.log('\n[6] Push-Verwaltung ohne Firebase');
  const pushStatus = await api('/api/v1/admin/push/status', { cookie });
  eq(pushStatus.status, 200, 'Push-Status abrufbar');
  eq(pushStatus.json.configured, false, 'Firebase ist in dieser Umgebung nicht eingerichtet');
  const device = await api('/api/v1/push/devices', { method: 'POST', body: { token: 'test-token-1234567890abcdef', platform: 'android', language: 'de', radiusKm: 10, lat: 52.52, lng: 13.405, city: 'Berlin' } });
  eq(device.status, 200, 'Gerät registrieren');
  const deviceAgain = await api('/api/v1/push/devices', { method: 'POST', body: { token: 'test-token-1234567890abcdef', language: 'en', radiusKm: 25, city: 'Berlin' } });
  eq(deviceAgain.json.updated, true, 'erneute Registrierung aktualisiert das Gerät');
  const prefs = await api('/api/v1/push/devices/preferences', { method: 'PUT', body: { token: 'test-token-1234567890abcdef', enabled: false } });
  eq(prefs.json.enabled, false, 'Benachrichtigungen lassen sich abschalten');
  await api('/api/v1/push/devices/preferences', { method: 'PUT', body: { token: 'test-token-1234567890abcdef', enabled: true } });
  const devices = await api('/api/v1/admin/push/devices', { cookie });
  ok(devices.json.enabled >= 1, 'Admin sieht registrierte Geräte');
  const msg = await api('/api/v1/admin/push/messages', { method: 'POST', cookie, body: { title: 'Testnachricht', body: 'Nur ein Test.', scope: 'city', city: 'Berlin' } });
  eq(msg.status, 200, 'Nachricht als Entwurf anlegen');
  const sendFail = await api(`/api/v1/admin/push/messages/${msg.json.id}/send`, { method: 'POST', cookie });
  eq(sendFail.status, 400, 'Versand ohne Firebase wird klar abgelehnt');
  eq(sendFail.json.error, 'push_not_configured', 'Fehlercode nennt die fehlende Einrichtung');
  const scheduled = await api('/api/v1/admin/push/messages', { method: 'POST', cookie, body: { title: 'Geplant', body: 'Später senden.', scope: 'all', scheduledAt: new Date(Date.now() + 86400000).toISOString() } });
  const list = await api('/api/v1/admin/push/messages', { cookie });
  const scheduledMsg = list.json.messages.find(m => m.id === scheduled.json.id);
  eq(scheduledMsg.status, 'scheduled', 'Nachricht mit Zeitpunkt ist geplant');
  const pushStats = await api('/api/v1/admin/stats/push?range=30d', { cookie });
  ok(pushStats.json.totals.devices >= 1, 'Push-Statistik zählt Geräte');
  const unreg = await api('/api/v1/push/devices', { method: 'DELETE', body: { token: 'test-token-1234567890abcdef' } });
  eq(unreg.status, 200, 'Gerät abmelden');
  const afterUnreg = await api('/api/v1/admin/push/devices', { cookie });
  eq(afterUnreg.json.total, 0, 'abgemeldetes Gerät ist entfernt');

  console.log('\n[7] Automatische Nachricht bei Freigabe');
  const created = await api('/api/v1/admin/locations', { method: 'POST', cookie, body: { name: 'Push Test Ort', categoryId: 1, city: 'Bremen', lat: 53.08, lng: 8.80 } });
  const before = (await api('/api/v1/admin/push/messages', { cookie })).json.messages.length;
  await api(`/api/v1/admin/locations/${created.json.location.id}/status`, { method: 'POST', cookie, body: { status: 'verified', note: 'Testfreigabe' } });
  const after = (await api('/api/v1/admin/push/messages', { cookie })).json.messages.length;
  eq(after, before, 'ohne Firebase wird keine Push-Nachricht erzeugt (kein vorgetäuschter Versand)');

  console.log('\n[8] Dienstkonto-Schlüssel bleibt serverseitig');
  const settingsRes = await api('/api/v1/admin/settings', { cookie });
  ok(!JSON.stringify(settingsRes.json).includes('private_key'), 'Einstellungen enthalten keinen Schlüssel');
  const backupRes = await api('/api/v1/admin/backup', { cookie });
  ok(!JSON.stringify(backupRes.json).includes('private_key'), 'Sicherung enthält keinen Schlüssel');
  const setAttempt = await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { fcm_service_account_json: '{"private_key":"BOOM"}' } });
  eq(setAttempt.status, 200, 'Einstellungen speichern antwortet');
  ok(!JSON.stringify(setAttempt.json).includes('BOOM'), 'über die Einstellungen lässt sich kein Schlüssel hinterlegen');
  const afterAttempt = await api('/api/v1/admin/settings', { cookie });
  ok(!JSON.stringify(afterAttempt.json).includes('BOOM'), 'Schlüssel wird nicht gespeichert und nicht zurückgegeben');
  const restoreOld = await api('/api/v1/admin/restore', { method: 'POST', cookie, body: { format: 'halalmap-backup', version: 1, tables: { settings: [{ key: 'fcm_service_account_json', value: '{"private_key":"ALT"}' }, { key: 'app_name', value: 'HalalMap' }] } } });
  eq(restoreOld.status, 200, 'alte Sicherung lässt sich einspielen');
  const settingsAfterRestore = await api('/api/v1/admin/settings', { cookie });
  ok(!JSON.stringify(settingsAfterRestore.json).includes('ALT'), 'Schlüssel aus alter Sicherung wird verworfen');
  eq(settingsAfterRestore.json.settings.app_name, 'HalalMap', 'normale Einstellungen werden wiederhergestellt');

  console.log('\n[9] Werbe-Vorschau und aktive Nutzung getrennt gezählt');
  const cfg = await api('/api/v1/config');
  ok(typeof (cfg.json.routing || {}).url === 'string', 'Konfiguration enthält einen Routendienst-Eintrag (leer erlaubt)');
  ok((cfg.json.languages || []).includes('fr'), 'Französisch ist in der Sprachliste');
  const statsBefore = (await api('/api/v1/admin/stats/ads', { cookie })).json;
  const campId = statsBefore.campaigns[0].id;
  const impBefore = statsBefore.totals.impressions;
  const prevBefore = statsBefore.totals.previews || 0;
  const pv = await api(`/api/v1/admin/campaigns/${campId}/preview`, { method: 'POST', cookie });
  eq(pv.status, 200, 'Vorschau antwortet');
  ok(!!(pv.json.ad && pv.json.ad.campaignId === campId), 'Vorschau liefert die Anzeige wie in der App');
  eq(pv.json.previews, 1, 'erste Vorschau wird gezählt');
  const statsAfter = (await api('/api/v1/admin/stats/ads', { cookie })).json;
  eq(statsAfter.totals.impressions, impBefore, 'Vorschau erzeugt keine Anzeige (Impression)');
  eq(statsAfter.totals.previews, prevBefore + 1, 'Vorschau wird in der Statistik separat gezählt');
  ok(typeof statsAfter.totals.devices === 'number', 'Statistik weist aktive Geräte aus');
  const campRow = statsAfter.byCampaign[0] || {};
  ok(typeof campRow.devices === 'number' && typeof campRow.previews === 'number', 'je Kampagne werden Geräte und Vorschauen ausgewiesen');


  console.log('\n[10] Aktive Nutzung und Werbe-Popup');
  const cfg2 = await api('/api/v1/config');
  ok(cfg2.json.adsPopup && cfg2.json.adsPopup.enabled === false, 'Werbe-Popup ist standardmäßig aus');
  const ping1 = await api('/api/v1/app/ping', { method: 'POST', body: { sessionId: 'test-geraet-1', language: 'ar' } });
  eq(ping1.status, 200, 'Ping wird angenommen');
  await api('/api/v1/app/ping', { method: 'POST', body: { sessionId: 'test-geraet-1', language: 'ar' } });
  await api('/api/v1/app/ping', { method: 'POST', body: { sessionId: 'test-geraet-2', language: 'de' } });
  const act = (await api('/api/v1/admin/stats/active', { cookie })).json;
  eq(act.devices, 2, 'zwei verschiedene App-Kennungen zählen als zwei Geräte, doppelte Pings nicht');
  ok(Array.isArray(act.byDay), 'Tagesreihe vorhanden');
  const pingNo = await api('/api/v1/app/ping', { method: 'POST', body: {} });
  eq(pingNo.status, 400, 'Ping ohne Kennung wird abgelehnt');


  console.log('\n[11] Straßenroute über den eigenen Server');
  const cfg3 = await api('/api/v1/config');
  eq(cfg3.json.routing.available, false, 'ohne Adresse ist keine Route verfügbar');
  const noSvc = await api('/api/v1/route?from=52.5,13.4&to=53.5,9.9');
  eq(noSvc.status, 503, 'ohne Routendienst antwortet der Server mit 503');
  const mock = http.createServer((req, res) => {
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ routes: [{ distance: 255000, duration: 9600, geometry: { coordinates: [[13.4, 52.5], [9.9, 53.5]] } }] }));
  });
  await new Promise(r => mock.listen(8899, '127.0.0.1', r));
  try {
    await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { route_service_url: 'http://127.0.0.1:8899', route_provider: 'osrm' } });
    const cfg4 = await api('/api/v1/config');
    eq(cfg4.json.routing.available, true, 'mit Adresse ist die Route verfügbar');
    const r = await api('/api/v1/route?from=52.5,13.4&to=53.5,9.9');
    eq(r.status, 200, 'Route wird über den Server geholt');
    eq(r.json.distance, 255000, 'Entfernung kommt vom Dienst, nicht geschätzt');
    eq(r.json.duration, 9600, 'Dauer kommt vom Dienst');
    ok(Array.isArray(r.json.geometry) && r.json.geometry.length === 2, 'Geometrie wird durchgereicht');
    const bad = await api('/api/v1/route?from=abc&to=53.5,9.9');
    eq(bad.status, 400, 'ungültige Koordinaten werden abgelehnt');
    await api('/api/v1/admin/settings', { method: 'PUT', cookie, body: { route_api_key: 'GEHEIMER-SCHLUESSEL-123' } });
    const sres = await api('/api/v1/admin/settings', { cookie });
    ok(!JSON.stringify(sres.json).includes('GEHEIMER-SCHLUESSEL-123'), 'Routendienst-Schlüssel wird nicht zurückgegeben');
    const bk = await api('/api/v1/admin/backup', { cookie });
    ok(!JSON.stringify(bk.json).includes('GEHEIMER-SCHLUESSEL-123'), 'Routendienst-Schlüssel ist nicht in der Sicherung');
  } finally {
    await new Promise(r => mock.close(r));
  }

  console.log(`\n=== Ergebnis: ${pass} Prüfungen bestanden, ${failures.length} fehlgeschlagen ===`);
  if (failures.length) { console.log('\nFehlgeschlagen:'); for (const f of failures) console.log(' - ' + f); process.exit(1); }
})().catch(e => { console.error('Testlauf abgebrochen:', e); process.exit(1); });
