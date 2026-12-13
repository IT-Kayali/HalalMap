// Push-Versand über Firebase Cloud Messaging (HTTP v1).
// FCM ist kostenlos, ohne Begrenzung der Gerätezahl und ohne Konto in der App.
// Voraussetzung: ein Firebase-Projekt des Betreibers und ein Service-Konto-Schlüssel (JSON),
// der im Admin-Panel unter Einstellungen hinterlegt wird. Ohne Schlüssel wird nichts gesendet
// und der Versand meldet klar "nicht eingerichtet" statt Erfolg vorzutäuschen.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { haversineKm } from './geo.js';
import { nowIso } from './util.js';

// Der Firebase-Dienstkonto-Schlüssel liegt ausschließlich auf dem Server:
// als Datei im Datenordner (data/fcm-service-account.json, Rechte 600) oder
// über die Umgebungsvariablen FCM_SERVICE_ACCOUNT_JSON / FCM_SERVICE_ACCOUNT_FILE.
// Er steht bewusst NICHT in der Datenbank, nicht in der API und nicht in Sicherungen.
export function secretFilePath() {
  const dir = process.env.DATA_DIR || path.join(process.cwd(), 'data');
  return path.join(dir, 'fcm-service-account.json');
}

export function readServiceAccount() {
  const fromEnv = process.env.FCM_SERVICE_ACCOUNT_JSON;
  if (fromEnv) {
    try { return JSON.parse(fromEnv); } catch { return null; }
  }
  const file = process.env.FCM_SERVICE_ACCOUNT_FILE || secretFilePath();
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

let tokenCache = { key: '', token: '', expiresAt: 0 };

export function fcmConfig() {
  const parsed = readServiceAccount();
  if (!parsed || !parsed.client_email || !parsed.private_key || !parsed.project_id) return null;
  return parsed;
}

function base64url(input) {
  return Buffer.from(input).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

async function accessToken(serviceAccount) {
  const cacheKey = serviceAccount.client_email + serviceAccount.project_id;
  if (tokenCache.key === cacheKey && tokenCache.token && tokenCache.expiresAt > Date.now() + 60000) return tokenCache.token;
  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(JSON.stringify({
    iss: serviceAccount.client_email,
    scope: 'https://www.googleapis.com/auth/firebase.messaging',
    aud: serviceAccount.token_uri || 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  }));
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(serviceAccount.private_key).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
  const assertion = `${header}.${claims}.${signature}`;
  const res = await fetch(serviceAccount.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Error(`FCM-Anmeldung fehlgeschlagen: ${data.error_description || data.error || res.status}`);
  tokenCache = { key: cacheKey, token: data.access_token, expiresAt: Date.now() + (data.expires_in || 3600) * 1000 };
  return data.access_token;
}

function messageForDevice(message, device) {
  const lang = ['de', 'en', 'ar'].includes(device.language) ? device.language : 'de';
  const title = (lang === 'en' && message.title_en) || (lang === 'ar' && message.title_ar) || message.title;
  const body = (lang === 'en' && message.body_en) || (lang === 'ar' && message.body_ar) || message.body;
  return {
    token: device.token,
    notification: { title, body },
    data: {
      locationId: message.location_id ? String(message.location_id) : '',
      messageId: String(message.id),
      type: message.location_id ? 'new_location' : 'broadcast',
    },
    android: { priority: 'high', notification: { channel_id: 'halalmap_default' } },
    apns: { payload: { aps: { sound: 'default' } } },
  };
}

export function targetDevices(db, message) {
  let devices = db.prepare('SELECT * FROM push_devices WHERE enabled = 1').all();
  if (message.scope === 'city' && message.city) {
    devices = devices.filter(d => (d.city || '').toLowerCase() === String(message.city).toLowerCase());
  } else if (message.scope === 'country' && message.country) {
    devices = devices.filter(d => (d.country || 'DE').toUpperCase() === String(message.country).toUpperCase());
  } else if (message.scope === 'region' && message.region) {
    const cityNames = new Set(db.prepare('SELECT name FROM cities WHERE lower(region) = lower(?)').all(message.region).map(r => r.name.toLowerCase()));
    devices = devices.filter(d => d.city && cityNames.has(d.city.toLowerCase()));
  }
  if (message.location_id) {
    const loc = db.prepare('SELECT id, lat, lng, city, country FROM locations WHERE id = ?').get(message.location_id);
    if (loc) {
      devices = devices.filter(d => {
        if (d.lat === null || d.lng === null) return (d.city || '').toLowerCase() === (loc.city || '').toLowerCase();
        const radius = d.radius_km || 10;
        return haversineKm(d.lat, d.lng, loc.lat, loc.lng) <= radius;
      });
    }
  }
  return devices;
}

export async function sendMessage(db, messageId) {
  const message = db.prepare('SELECT * FROM push_messages WHERE id = ?').get(messageId);
  if (!message) throw new Error('Nachricht nicht gefunden.');
  const serviceAccount = fcmConfig();
  if (!serviceAccount) {
    db.prepare("UPDATE push_messages SET status = 'failed', error = ? WHERE id = ?")
      .run('Firebase ist nicht eingerichtet (Service-Konto-Schlüssel fehlt).', messageId);
    return { ok: false, error: 'not_configured', sent: 0, failed: 0 };
  }
  const devices = targetDevices(db, message);
  db.prepare("UPDATE push_messages SET status = 'sending', target_count = ? WHERE id = ?").run(devices.length, messageId);
  let token;
  try {
    token = await accessToken(serviceAccount);
  } catch (e) {
    db.prepare("UPDATE push_messages SET status = 'failed', error = ? WHERE id = ?").run(String(e.message || e), messageId);
    return { ok: false, error: String(e.message || e), sent: 0, failed: 0 };
  }
  let sent = 0;
  let failed = 0;
  const endpoint = `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`;
  for (const device of devices) {
    if (message.location_id) {
      const already = db.prepare('SELECT 1 FROM push_deliveries WHERE location_id = ? AND device_id = ?').get(message.location_id, device.id);
      if (already) continue;
    }
    let status = 'sent';
    let error = null;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ message: messageForDevice(message, device) }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        status = 'failed';
        error = data.error?.message || `HTTP ${res.status}`;
        if (error === 'UNREGISTERED' || error === 'NOT_FOUND' || error === 'INVALID_ARGUMENT') {
          db.prepare('UPDATE push_devices SET enabled = 0 WHERE id = ?').run(device.id);
        }
      }
    } catch (e) {
      status = 'failed';
      error = String(e.message || e);
    }
    db.prepare('INSERT OR IGNORE INTO push_deliveries (message_id, device_id, status, error, sent_at, location_id) VALUES (?,?,?,?,?,?)')
      .run(messageId, device.id, status, error, nowIso(), message.location_id || null);
    if (status === 'sent') sent += 1; else failed += 1;
  }
  const finalStatus = failed > 0 && sent === 0 ? 'failed' : 'sent';
  db.prepare('UPDATE push_messages SET status = ?, sent_at = ?, sent_count = ?, failed_count = ?, error = ? WHERE id = ?')
    .run(finalStatus, nowIso(), sent, failed, failed ? `${failed} Zustellungen fehlgeschlagen` : null, messageId);
  return { ok: true, sent, failed, devices: devices.length };
}

export function queueNewLocationMessage(db, location, { getSetting }) {
  if (getSetting(db, 'push_enabled', '0') !== '1') return null;
  if (!fcmConfig()) return null;
  const title = `Neu in ${location.city}: ${location.name}`;
  const body = `${location.name} ist jetzt geprüft und in HalalMap zu finden.`;
  const info = db.prepare(`INSERT INTO push_messages (title, body, title_en, body_en, title_ar, body_ar, scope, city, country, location_id, status, created_by, created_at)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
    title, body,
    `New in ${location.city}: ${location.name}`, `${location.name} is now verified and listed in HalalMap.`,
    `جديد في ${location.city}: ${location.name}`, `${location.name} تم التحقق منه وهو الآن في حلال ماب.`,
    'city', location.city, location.country || 'DE', location.id, 'draft', 'system', nowIso(),
  );
  return Number(info.lastInsertRowid);
}
