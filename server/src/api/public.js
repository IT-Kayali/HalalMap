import { route, HttpError } from '../router.js';
import { sendJson, str, toFloat } from '../lib/util.js';
import { haversineKm, parseBbox, bboxAround } from '../lib/geo.js';
import { rangesToDays, isOpenAt, localParts } from '../lib/hours.js';
import { allSettings, getSetting } from '../db.js';
import { eligibleAds, serializeAd, resolveRegion } from '../lib/ads.js';
import { nowIso } from '../lib/util.js';
import { ingestEvents } from '../lib/events.js';

const MAX_RESULTS = 500;
const MAX_CANDIDATES = 2000;

function serializeLocation(row, ctx, origin) {
  const days = rangesToDays(ctx.hoursByLoc.get(row.id) || []);
  const hoursOut = {};
  let hasHours = false;
  for (const k of ['0', '1', '2', '3', '4', '5', '6']) {
    hoursOut[k] = days[k].map(r => ({ open: r.open, close: r.close }));
    if (days[k].length) hasHours = true;
  }
  const openNow = hasHours ? isOpenAt(days, ctx.parts) : null;
  const images = (ctx.imagesByLoc.get(row.id) || []).map(i => i.url);
  const cert = row.cert_name || row.cert_issuer || row.cert_valid_until
    ? (row.cert_public ? { name: row.cert_name, issuer: row.cert_issuer, validUntil: row.cert_valid_until, checkedBy: row.cert_checked_by, checkedAt: row.last_check_at } : null)
    : null;
  const source = row.source
    ? { label: row.source, url: row.source_url || null }
    : null;
  return {
    id: row.id,
    name: row.name,
    category: row.category_key,
    categoryName: { de: row.cat_de, en: row.cat_en, ar: row.cat_ar },
    categoryColor: row.cat_color,
    cuisine: row.cuisine,
    description: row.description,
    address: {
      street: row.street,
      postalCode: row.postal_code,
      city: row.city,
      country: row.country,
    },
    lat: row.lat,
    lng: row.lng,
    phone: row.phone,
    website: row.website,
    social: {
      instagram: row.instagram,
      facebook: row.facebook,
      tiktok: row.tiktok,
    },
    logoUrl: row.logo_url,
    images,
    openingHours: hoursOut,
    hasOpeningHours: hasHours,
    openNow,
    halal: {
      status: row.status,
      lastCheck: row.last_check_at,
      certificate: cert,
      servesAlcohol: row.serves_alcohol === null ? null : !!row.serves_alcohol,
      servesPork: row.serves_pork === null ? null : !!row.serves_pork,
      slaughterMethod: row.slaughter_method || null,
    },
    priceRange: row.price_range,
    source,
    distanceKm: origin ? Math.round(haversineKm(origin.lat, origin.lng, row.lat, row.lng) * 100) / 100 : null,
    isDemo: !!row.is_demo,
    updatedAt: row.updated_at,
  };
}

function loadContext(db, rows) {
  const ids = rows.map(r => r.id);
  const hoursByLoc = new Map();
  const imagesByLoc = new Map();
  if (ids.length) {
    const ph = ids.map(() => '?').join(',');
    for (const h of db.prepare(`SELECT location_id, weekday, open_min, close_min FROM opening_hours WHERE location_id IN (${ph}) ORDER BY weekday, open_min`).all(...ids)) {
      if (!hoursByLoc.has(h.location_id)) hoursByLoc.set(h.location_id, []);
      hoursByLoc.get(h.location_id).push(h);
    }
    for (const i of db.prepare(`SELECT location_id, url FROM location_images WHERE location_id IN (${ph}) ORDER BY sort, id`).all(...ids)) {
      if (!imagesByLoc.has(i.location_id)) imagesByLoc.set(i.location_id, []);
      imagesByLoc.get(i.location_id).push(i);
    }
  }
  const settings = allSettings(db);
  return { hoursByLoc, imagesByLoc, parts: localParts(settings.timezone || 'Europe/Berlin') };
}

const BASE_SELECT = `SELECT l.*, c.key AS category_key, c.name_de AS cat_de, c.name_en AS cat_en, c.name_ar AS cat_ar, c.color AS cat_color
  FROM locations l JOIN categories c ON c.id = l.category_id`;

export function registerPublicRoutes(db) {
  route('GET', '/api/v1/health', () => ({ ok: true, time: new Date().toISOString() }));

  route('GET', '/api/v1/config', () => {
    const s = allSettings(db);
    const cats = db.prepare('SELECT key,name_de,name_en,name_ar,icon,color FROM categories WHERE active = 1 ORDER BY sort, id').all();
    const cities = db.prepare('SELECT name,country,lat,lng FROM cities WHERE active = 1 ORDER BY name').all();
    const countries = db.prepare("SELECT DISTINCT country FROM cities WHERE active = 1").all().map(r => r.country);
    return {
      appName: s.app_name,
      version: s.version,
      branding: { brandColor: s.brand_color || '#0E7C5A' },
      defaultLanguage: s.default_language,
      languages: ['ar', 'de', 'en', 'fr'],
      supportedCountries: countries.length ? countries : String(s.supported_countries).split(','),
      maintenance: { active: s.maintenance_mode === '1', text: s.maintenance_text || '' },
      legal: { imprint: s.imprint, privacy: s.privacy },
      contact: { email: s.contact_email, phone: s.contact_phone },
      map: { tileUrl: s.tile_url, attribution: s.tile_attribution },
      routing: { url: s.route_service_url || '', available: Boolean((s.route_service_url || '').trim()) },
      adsPopup: {
        enabled: s.ad_popup_enabled === '1',
        everyNStarts: Number(s.ad_popup_every_n_starts || 3),
        cooldownHours: Number(s.ad_popup_cooldown_hours || 24),
      },
      categories: cats,
      cities: cities.map(c => ({ name: c.name, country: c.country, lat: c.lat, lng: c.lng })),
    };
  });

  route('GET', '/api/v1/categories', () => {
    const cats = db.prepare('SELECT key,name_de,name_en,name_ar,icon,color FROM categories WHERE active = 1 ORDER BY sort, id').all();
    return { categories: cats };
  });

  route('GET', '/api/v1/cities', () => {
    const cities = db.prepare('SELECT name,country,lat,lng FROM cities WHERE active = 1 ORDER BY name').all();
    const counts = db.prepare("SELECT city, COUNT(*) AS c FROM locations WHERE published = 1 AND status = 'verified' GROUP BY city").all();
    const byCity = new Map(counts.map(r => [r.city, r.c]));
    return { cities: cities.map(c => ({ name: c.name, country: c.country, lat: c.lat, lng: c.lng, locationCount: byCity.get(c.name) || 0 })) };
  });

  route('GET', '/api/v1/locations', (ctx) => {
    const q = ctx.query;
    const where = ["l.published = 1", "l.status = 'verified'"];
    const params = [];
    const bbox = parseBbox(q.bbox);
    const lat = toFloat(q.lat);
    const lng = toFloat(q.lng);
    const radiusKm = toFloat(q.radius);
    if (bbox) {
      where.push('l.lat >= ? AND l.lat <= ? AND l.lng >= ? AND l.lng <= ?');
      params.push(bbox.minLat, bbox.maxLat, bbox.minLng, bbox.maxLng);
    } else if (lat !== null && lng !== null && radiusKm) {
      const b = bboxAround(lat, lng, Math.min(radiusKm, 200));
      where.push('l.lat >= ? AND l.lat <= ? AND l.lng >= ? AND l.lng <= ?');
      params.push(b.minLat, b.maxLat, b.minLng, b.maxLng);
    }
    const city = str(q.city, 120);
    if (city) { where.push('l.city = ?'); params.push(city); }
    const cats = String(q.category || '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 10);
    if (cats.length) { where.push(`c.key IN (${cats.map(() => '?').join(',')})`); params.push(...cats); }
    const term = str(q.q, 120);
    if (term) {
      const like = `%${term}%`;
      where.push('(l.name LIKE ? OR l.city LIKE ? OR l.postal_code LIKE ? OR l.street LIKE ? OR l.cuisine LIKE ? OR l.description LIKE ?)');
      params.push(like, like, like, like, like, like);
    }
    if (q.certified === '1') where.push("l.cert_name IS NOT NULL AND l.cert_name <> ''");
    if (q.no_alcohol === '1') where.push('l.serves_alcohol = 0');
    if (q.no_pork === '1') where.push('l.serves_pork = 0');
    // unstunned: nur ohne Betäubung; ohne Fleisch zählt nicht als Treffer.
    if (q.slaughter === 'unstunned') where.push("l.slaughter_method = 'unstunned'");
    const issuer = str(q.issuer, 200);
    if (issuer) { where.push('l.cert_public = 1 AND l.cert_issuer = ?'); params.push(issuer); }
    const ids = String(q.ids || '').split(',').map(v => Number.parseInt(v, 10)).filter(Number.isFinite).slice(0, 200);
    if (ids.length) { where.push(`l.id IN (${ids.map(() => '?').join(',')})`); params.push(...ids); }

    const sql = `${BASE_SELECT} WHERE ${where.join(' AND ')} ORDER BY l.name LIMIT ${MAX_CANDIDATES}`;
    const rows = db.prepare(sql).all(...params);
    const context = loadContext(db, rows);
    const origin = lat !== null && lng !== null ? { lat, lng } : null;
    let items = rows.map(r => serializeLocation(r, context, origin));
    if (origin && radiusKm) items = items.filter(i => i.distanceKm <= radiusKm);
    if (q.open_now === '1') items = items.filter(i => i.openNow === true);
    const sort = String(q.sort || (origin ? 'distance' : 'name'));
    if (sort === 'distance' && origin) items.sort((a, b) => (a.distanceKm - b.distanceKm) || a.name.localeCompare(b.name, 'de'));
    else items.sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const offset = Math.max(0, Number.parseInt(q.offset || '0', 10) || 0);
    const limit = Math.min(MAX_RESULTS, Math.max(1, Number.parseInt(q.limit || '200', 10) || 200));
    const total = items.length;
    return { total, count: Math.min(limit, Math.max(0, total - offset)), locations: items.slice(offset, offset + limit), generatedAt: new Date().toISOString() };
  });

  route('GET', '/api/v1/locations/:id', (ctx) => {
    const id = Number.parseInt(ctx.params.id, 10);
    if (!Number.isFinite(id)) throw new HttpError(400, 'bad_id', 'Ungültige ID');
    const row = db.prepare(`${BASE_SELECT} WHERE l.id = ? AND l.published = 1 AND l.status = 'verified'`).get(id);
    if (!row) throw new HttpError(404, 'not_found', 'Standort nicht gefunden');
    const context = loadContext(db, [row]);
    const lat = toFloat(ctx.query.lat);
    const lng = toFloat(ctx.query.lng);
    const origin = lat !== null && lng !== null ? { lat, lng } : null;
    return { location: serializeLocation(row, context, origin) };
  });


  // Aktive Nutzung: eine Zeile pro anonymer App-Kennung und Tag. Keine Koordinaten,
  // keine Geräte-IDs. Nur wenn die App die Zustimmung zu Nutzungszahlen hat.
  route('POST', '/api/v1/app/ping', (ctx) => {
    const sessionId = str(ctx.body && ctx.body.sessionId, 80);
    if (!sessionId) throw new HttpError(400, 'bad_request', 'sessionId fehlt.');
    const language = str(ctx.body && ctx.body.language, 8);
    const country = str(ctx.body && ctx.body.country, 2) || 'DE';
    const day = new Date().toISOString().slice(0, 10);
    db.prepare('INSERT OR IGNORE INTO app_active (session_id, day, language, country, created_at) VALUES (?,?,?,?,?)')
      .run(sessionId, day, language, country, nowIso());
    return { ok: true };
  });


  // Routen-Proxy: Die App fragt den eigenen Server, der Server fragt den Anbieter.
  // Vorteile: der Anbieter-Schlüssel bleibt serverseitig, der Anbieter sieht die
  // Server-IP statt der Geräte-IP, und die Anbieterwahl bleibt im Admin-Panel.
  route('GET', '/api/v1/route', async (ctx) => {
    const s = allSettings(db);
    const base = (s.route_service_url || '').trim().replace(/\/$/, '');
    if (!base) throw new HttpError(503, 'no_route_service', 'Kein Routendienst eingetragen.');
    const from = String(ctx.query.from || '').split(',').map(Number);
    const to = String(ctx.query.to || '').split(',').map(Number);
    if (from.length !== 2 || to.length !== 2 || from.some(n => !Number.isFinite(n)) || to.some(n => !Number.isFinite(n))) {
      throw new HttpError(400, 'bad_request', 'from und to als lat,lng angeben.');
    }
    const provider = (s.route_provider || 'osrm').trim();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      let url, init = { signal: controller.signal, headers: {} };
      if (provider === 'openrouteservice') {
        const key = (s.route_api_key || '').trim();
        if (!key) throw new HttpError(503, 'no_route_key', 'Kein Schlüssel für den Routendienst hinterlegt.');
        url = `${base}/v2/directions/driving-car/geojson`;
        init.method = 'POST';
        init.headers = { 'content-type': 'application/json', authorization: key };
        init.body = JSON.stringify({ coordinates: [[from[1], from[0]], [to[1], to[0]]] });
      } else {
        url = `${base}/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`;
      }
      const res = await fetch(url, init);
      if (!res.ok) throw new HttpError(502, 'route_upstream', `Routendienst antwortet mit ${res.status}.`);
      const data = await res.json();
      let distance = null, duration = null, geometry = null;
      if (provider === 'openrouteservice') {
        const feature = (data.features || [])[0];
        if (feature) {
          distance = feature.properties?.summary?.distance ?? null;
          duration = feature.properties?.summary?.duration ?? null;
          geometry = feature.geometry?.coordinates ?? null;
        }
      } else {
        const r = (data.routes || [])[0];
        if (r) {
          distance = r.distance ?? null;
          duration = r.duration ?? null;
          geometry = r.geometry?.coordinates ?? null;
        }
      }
      if (distance === null || !geometry) throw new HttpError(502, 'route_empty', 'Routendienst liefert keine Route.');
      return { provider, distance, duration, geometry };
    } catch (e) {
      if (e instanceof HttpError) throw e;
      throw new HttpError(502, 'route_failed', 'Routendienst nicht erreichbar.');
    } finally {
      clearTimeout(timer);
    }
  });

  route('GET', '/api/v1/ads', (ctx) => {
    const s = allSettings(db);
    if (s.ads_enabled !== '1') return { ads: [], rotationSeconds: Number(s.ads_rotation_seconds || 8), enabled: false };
    const lat = toFloat(ctx.query.lat);
    const lng = toFloat(ctx.query.lng);
    let city = str(ctx.query.city, 120);
    if (!city && lat !== null && lng !== null) {
      const nearest = db.prepare('SELECT name, lat, lng FROM cities WHERE active = 1').all()
        .map(c => ({ name: c.name, km: haversineKm(lat, lng, c.lat, c.lng) }))
        .filter(c => c.km <= 40)
        .sort((a, b) => a.km - b.km)[0];
      if (nearest) city = nearest.name;
    }
    const country = str(ctx.query.country, 2) || 'DE';
    const region = resolveRegion(db, city);
    const rotationSeconds = Number(s.ads_rotation_seconds || 8);
    const ads = eligibleAds(db, { city, region, country }).slice(0, 6).map(c => serializeAd(c, rotationSeconds));
    return { ads, rotationSeconds, enabled: ads.length > 0, context: { city, region, country } };
  });

  route('POST', '/api/v1/events', (ctx) => {
    const body = ctx.body || {};
    const city = str(body.city, 120);
    const country = str(body.country, 2) || 'DE';
    return ingestEvents(db, { sessionId: String(body.sessionId || ''), events: body.events, city, country });
  });

  route('POST', '/api/v1/push/devices', (ctx) => {
    const body = ctx.body || {};
    const token = str(body.token, 400);
    if (!token || token.length < 20) throw new HttpError(400, 'bad_token', 'Gerätekennung fehlt.');
    const language = ['de', 'en', 'ar'].includes(body.language) ? body.language : 'de';
    const radius = toFloat(body.radiusKm);
    const lat = toFloat(body.lat);
    const lng = toFloat(body.lng);
    const city = str(body.city, 120);
    const country = (str(body.country, 2) || 'DE').toUpperCase();
    const platform = ['android', 'ios', 'web'].includes(body.platform) ? body.platform : 'android';
    const existing = db.prepare('SELECT id FROM push_devices WHERE token = ?').get(token);
    const now = new Date().toISOString();
    if (existing) {
      db.prepare(`UPDATE push_devices SET platform = ?, language = ?, radius_km = ?, city = ?, country = ?, lat = ?, lng = ?, enabled = 1, last_seen_at = ? WHERE id = ?`)
        .run(platform, language, radius, city, country, lat, lng, now, existing.id);
      return { ok: true, id: existing.id, updated: true };
    }
    const info = db.prepare(`INSERT INTO push_devices (token, platform, language, radius_km, city, country, lat, lng, enabled, created_at, last_seen_at)
      VALUES (?,?,?,?,?,?,?,?,1,?,?)`).run(token, platform, language, radius, city, country, lat, lng, now, now);
    return { ok: true, id: Number(info.lastInsertRowid), updated: false };
  });

  route('PUT', '/api/v1/push/devices/preferences', (ctx) => {
    const body = ctx.body || {};
    const token = str(body.token, 400);
    if (!token) throw new HttpError(400, 'bad_token', 'Gerätekennung fehlt.');
    const device = db.prepare('SELECT * FROM push_devices WHERE token = ?').get(token);
    if (!device) throw new HttpError(404, 'not_found', 'Gerät nicht registriert.');
    const sets = { last_seen_at: new Date().toISOString() };
    if (body.enabled !== undefined) sets.enabled = body.enabled ? 1 : 0;
    if (body.radiusKm !== undefined) sets.radius_km = toFloat(body.radiusKm, null);
    if (body.city !== undefined) sets.city = str(body.city, 120);
    if (body.language !== undefined && ['de', 'en', 'ar'].includes(body.language)) sets.language = body.language;
    if (body.lat !== undefined) sets.lat = toFloat(body.lat, null);
    if (body.lng !== undefined) sets.lng = toFloat(body.lng, null);
    const cols = Object.keys(sets);
    db.prepare(`UPDATE push_devices SET ${cols.map(c => `${c} = ?`).join(', ')} WHERE id = ?`).run(...cols.map(c => sets[c]), device.id);
    const updated = db.prepare('SELECT enabled, radius_km, city, language FROM push_devices WHERE id = ?').get(device.id);
    return { ok: true, enabled: !!updated.enabled, radiusKm: updated.radius_km, city: updated.city, language: updated.language };
  });

  route('DELETE', '/api/v1/push/devices', (ctx) => {
    const token = str((ctx.body || {}).token, 400);
    if (!token) throw new HttpError(400, 'bad_token', 'Gerätekennung fehlt.');
    db.prepare('DELETE FROM push_devices WHERE token = ?').run(token);
    return { ok: true };
  });

  // Meldungen aus der App landen als Ticket im Admin-Panel.
  // Art: closed (geschlossen), change (Änderung), new (neu eröffnet), add (fehlt noch).
  const TICKET_KINDS = ['closed', 'change', 'new', 'add'];
  const TICKET_RATE = new Map(); // sehr einfache Bremse: max. 20 Meldungen pro Minute und Prozess

  function createTicket(ctx, forcedKind) {
    const body = ctx.body || {};
    const kind = TICKET_KINDS.includes(forcedKind || body.kind) ? (forcedKind || body.kind) : 'change';
    const message = str(body.message, 2000);
    const contact = str(body.contact, 200);
    const locationId = Number.parseInt(body.locationId, 10);
    const name = str(body.name, 160);
    const address = str(body.address, 200);
    const city = str(body.city, 120);
    const lat = toFloat(body.lat, null);
    const lng = toFloat(body.lng, null);
    if (!message || message.trim().length < 5) throw new HttpError(400, 'bad_message', 'Bitte beschreibe kurz, worum es geht (mindestens 5 Zeichen).');
    let loc = null;
    if (Number.isFinite(locationId)) {
      loc = db.prepare('SELECT id, name, city FROM locations WHERE id = ?').get(locationId);
      if (!loc) throw new HttpError(404, 'not_found', 'Standort nicht gefunden.');
    } else if (kind === 'closed' || kind === 'change') {
      throw new HttpError(400, 'bad_location', 'Zu welchem Standort gehört die Meldung?');
    }
    if ((kind === 'add' || kind === 'new') && !name) throw new HttpError(400, 'bad_name', 'Bitte gib den Namen des Geschäfts an.');
    const minute = new Date().toISOString().slice(0, 16);
    const hits = TICKET_RATE.get(minute) || 0;
    if (hits > 30) throw new HttpError(429, 'too_many', 'Zu viele Meldungen in kurzer Zeit. Bitte später erneut.');
    TICKET_RATE.set(minute, hits + 1);
    const now = new Date().toISOString();
    const info = db.prepare(`INSERT INTO tickets (kind, location_id, location_name, name, address, city, lat, lng, message, contact, status, created_at, updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?, 'new', ?, ?)`)
      .run(kind, loc ? loc.id : null, loc ? loc.name : null, name || null, address || null, city || (loc ? loc.city : null),
        lat, lng, message.trim(), contact || null, now, now);
    return { ok: true, id: Number(info.lastInsertRowid), kind };
  }

  route('POST', '/api/v1/tickets', (ctx) => createTicket(ctx, null));
  // Alte App-Versionen schicken weiterhin /reports; das wird zu einer Änderungsmeldung.
  route('POST', '/api/v1/reports', (ctx) => createTicket(ctx, 'change'));
}
