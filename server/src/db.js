import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS admin_users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'editor' CHECK (role IN ('admin','editor','viewer')),
  password_hash TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  ip TEXT,
  user_agent TEXT
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key TEXT NOT NULL UNIQUE,
  name_de TEXT NOT NULL,
  name_en TEXT NOT NULL,
  name_ar TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'store',
  color TEXT NOT NULL DEFAULT '#0E7C5A',
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS cities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'DE',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  UNIQUE (name, country)
);
CREATE TABLE IF NOT EXISTS locations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  cuisine TEXT,
  description TEXT,
  street TEXT,
  postal_code TEXT,
  city TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'DE',
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  phone TEXT,
  website TEXT,
  instagram TEXT,
  facebook TEXT,
  tiktok TEXT,
  logo_url TEXT,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','recheck','disabled')),
  published INTEGER NOT NULL DEFAULT 0,
  last_check_at TEXT,
  next_check_at TEXT,
  internal_notes TEXT,
  cert_name TEXT,
  cert_issuer TEXT,
  cert_number TEXT,
  cert_valid_until TEXT,
  cert_public INTEGER NOT NULL DEFAULT 1,
  cert_document_url TEXT,
  serves_alcohol INTEGER,
  serves_pork INTEGER,
  price_range TEXT,
  is_demo INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  verified_at TEXT
);
CREATE TABLE IF NOT EXISTS location_images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS opening_hours (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  open_min INTEGER NOT NULL,
  close_min INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS audit_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER,
  user_email TEXT,
  action TEXT NOT NULL,
  entity TEXT,
  entity_id TEXT,
  detail TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_id INTEGER NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  message TEXT NOT NULL,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_locations_status ON locations (status, published);
CREATE INDEX IF NOT EXISTS idx_locations_geo ON locations (lat, lng);
CREATE INDEX IF NOT EXISTS idx_locations_city ON locations (city);
CREATE INDEX IF NOT EXISTS idx_locations_category ON locations (category_id);
CREATE INDEX IF NOT EXISTS idx_hours_location ON opening_hours (location_id);
CREATE INDEX IF NOT EXISTS idx_images_location ON location_images (location_id);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_log (created_at);
CREATE TABLE IF NOT EXISTS sponsors (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  contact_name TEXT,
  email TEXT,
  phone TEXT,
  notes TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS banners (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sponsor_id INTEGER NOT NULL REFERENCES sponsors(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  image_url TEXT NOT NULL,
  target_url TEXT NOT NULL,
  alt_text TEXT,
  active INTEGER NOT NULL DEFAULT 1,
  sort INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS campaigns (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  banner_id INTEGER NOT NULL REFERENCES banners(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('city','region','country','all')),
  city TEXT,
  region TEXT,
  country TEXT,
  starts_at TEXT,
  ends_at TEXT,
  rotation_seconds INTEGER NOT NULL DEFAULT 8,
  weight INTEGER NOT NULL DEFAULT 1,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ad_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  campaign_id INTEGER NOT NULL,
  banner_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('impression','click')),
  session_id TEXT NOT NULL,
  city TEXT,
  country TEXT,
  occurred_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS location_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  location_id INTEGER NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('pin_click','detail_view','route_click','phone_click','website_click','favorite_add')),
  session_id TEXT NOT NULL,
  city TEXT,
  country TEXT,
  occurred_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS app_active (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_id TEXT NOT NULL,
  day TEXT NOT NULL,
  language TEXT,
  country TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(session_id, day)
);
CREATE TABLE IF NOT EXISTS push_devices (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL DEFAULT 'android',
  language TEXT NOT NULL DEFAULT 'de',
  radius_km REAL,
  city TEXT,
  country TEXT NOT NULL DEFAULT 'DE',
  lat REAL,
  lng REAL,
  enabled INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_seen_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  scope TEXT NOT NULL DEFAULT 'all' CHECK (scope IN ('city','region','country','all')),
  city TEXT,
  region TEXT,
  country TEXT,
  location_id INTEGER,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','sending','sent','failed')),
  scheduled_at TEXT,
  sent_at TEXT,
  target_count INTEGER NOT NULL DEFAULT 0,
  sent_count INTEGER NOT NULL DEFAULT 0,
  failed_count INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  created_by TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS push_deliveries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id INTEGER NOT NULL,
  device_id INTEGER NOT NULL,
  status TEXT NOT NULL,
  error TEXT,
  sent_at TEXT NOT NULL,
  UNIQUE (message_id, device_id)
);
CREATE INDEX IF NOT EXISTS idx_ad_events_time ON ad_events (occurred_at);
CREATE INDEX IF NOT EXISTS idx_ad_events_campaign ON ad_events (campaign_id, kind);
CREATE INDEX IF NOT EXISTS idx_loc_events_time ON location_events (occurred_at);
CREATE INDEX IF NOT EXISTS idx_loc_events_location ON location_events (location_id, kind);
CREATE INDEX IF NOT EXISTS idx_campaigns_active ON campaigns (active, scope);
CREATE INDEX IF NOT EXISTS idx_app_active_day ON app_active (day);
CREATE INDEX IF NOT EXISTS idx_push_devices_city ON push_devices (city);
CREATE INDEX IF NOT EXISTS idx_push_messages_status ON push_messages (status, scheduled_at);

-- Meldungen aus der App: Hinweise zu einem Standort oder Vorschläge für neue Orte.
CREATE TABLE IF NOT EXISTS tickets (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  kind TEXT NOT NULL DEFAULT 'change' CHECK (kind IN ('closed','change','new','add')),
  location_id INTEGER,
  location_name TEXT,
  name TEXT,
  address TEXT,
  city TEXT,
  lat REAL,
  lng REAL,
  category_id INTEGER,
  message TEXT NOT NULL,
  contact TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','done','rejected')),
  admin_note TEXT,
  handled_by TEXT,
  handled_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_tickets_status ON tickets (status, created_at);
CREATE INDEX IF NOT EXISTS idx_tickets_location ON tickets (location_id);

`;

function ensureColumn(db, table, column, ddl) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${ddl}`);
}

export function openDb(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  try { db.exec('PRAGMA journal_mode = WAL;'); } catch { /* memory db */ }
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  ensureColumn(db, 'cities', 'region', 'TEXT');
  ensureColumn(db, 'locations', 'region', 'TEXT');
  ensureColumn(db, 'push_messages', 'title_en', 'TEXT');
  ensureColumn(db, 'push_messages', 'title_ar', 'TEXT');
  ensureColumn(db, 'push_messages', 'body_en', 'TEXT');
  ensureColumn(db, 'push_messages', 'body_ar', 'TEXT');
  ensureColumn(db, 'push_deliveries', 'location_id', 'INTEGER');
  ensureColumn(db, 'campaigns', 'preview_count', 'INTEGER NOT NULL DEFAULT 0');
  // Herkunft jeder Zeile (OSM, Website, Telefonat, Besuch) und wer ein Zertifikat geprüft hat.
  ensureColumn(db, 'locations', 'source', 'TEXT');
  ensureColumn(db, 'locations', 'source_url', 'TEXT');
  ensureColumn(db, 'locations', 'cert_checked_by', 'TEXT');
  ensureColumn(db, 'location_images', 'caption', 'TEXT');
  // Schlachtart bei Fleisch: unstunned, stunned, mixed, no_meat; NULL = unbekannt.
  ensureColumn(db, 'locations', 'slaughter_method', 'TEXT');
  migrateReportsToTickets(db);
  migrateSecretsOutOfSettings(db, file);
  try { db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_push_delivery_location ON push_deliveries (location_id, device_id) WHERE location_id IS NOT NULL'); } catch { /* bestand */ }
  return db;
}

/// Alte Meldungen (Tabelle reports) einmalig in das Ticket-System übernehmen.
function migrateReportsToTickets(db) {
  const count = db.prepare('SELECT COUNT(*) AS c FROM tickets').get().c;
  if (count > 0) return;
  let rows = [];
  try { rows = db.prepare('SELECT * FROM reports').all(); } catch { return; }
  if (!rows.length) return;
  const ins = db.prepare(`INSERT INTO tickets (kind, location_id, location_name, message, contact, status, created_at, updated_at)
    VALUES ('change', ?, (SELECT name FROM locations WHERE id = ?), ?, ?, ?, ?, ?)`);
  for (const r of rows) {
    const status = ['new', 'in_progress', 'done'].includes(r.status) ? r.status : 'new';
    ins.run(r.location_id, r.location_id, r.message, r.contact, status, r.created_at, r.created_at);
  }
}

export const DEFAULT_SETTINGS = {
  app_name: 'HalalMap',
  contact_email: 'kontakt@example.com',
  contact_phone: '',
  imprint: 'HalalMap (Impressum noch nicht ausgefüllt)\n\nAngaben gemäß § 5 TMG:\nName, Straße, PLZ Ort, Kontakt.\n\nDiese Angaben sind im Admin-Panel unter Einstellungen zu ergänzen.',
  privacy: 'Datenschutzerklärung (Entwurf)\n\nHalalMap funktioniert ohne Konto und ohne Registrierung. Es werden keine Namen, E-Mail-Adressen oder Werbe-IDs gespeichert.\n\nKarte: Der Standort wird nur auf dem Gerät verwendet, um nahe Standorte anzuzeigen, und für die Karte nicht an den Server übertragen.\n\nMeldungen (optional): Wenn du Benachrichtigungen einschaltest, werden eine Gerätekennung, die App-Sprache, der eingestellte Radius und optional die zuletzt bekannten Koordinaten an den Server übertragen, damit passende neue Standorte gemeldet werden können. Du kannst das jederzeit abschalten.\n\nWerbung (optional): Beim Laden von Werbung werden nur Stadt und Land übertragen, keine Koordinaten. Die Stadt wird bei Bedarf auf dem Gerät aus der Position bestimmt. Anzeigen und Klicks werden mit einer zufälligen App-Kennung gezählt, nicht personenbezogen.\n\nRoute (optional): Wenn ein Routendienst eingetragen ist, gehen die Koordinaten von Start und Ziel an diesen Dienst.\n\nFavoriten: Favoriten werden ausschließlich lokal auf dem Gerät gespeichert.\n\nKartendaten: Die Kartenkacheln werden von OpenStreetMap geladen. Dabei wird die IP-Adresse an den Kachel-Server übertragen.\n\nDiese Erklärung ist ein Entwurf und vor Veröffentlichung rechtlich zu prüfen.',
  maintenance_mode: '0',
  maintenance_text: '',
  default_language: 'de',
  timezone: 'Europe/Berlin',
  supported_countries: 'DE',
  recheck_warn_days: '30',
  tile_url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  tile_attribution: '© OpenStreetMap-Mitwirkende',
  // Optionaler Routendienst (OSRM-kompatibel). Leer = nur Luftlinie in der App.
  route_service_url: '',
  // Anbieter für Straßenrouten: osrm (eigener Server) oder openrouteservice (Schlüssel nötig).
  // Der Schlüssel liegt nur auf dem Server und ist aus Sicherungen ausgenommen.
  route_provider: 'osrm',
  route_api_key: '',
  version: '1.1.0',
  // Farbe der App und des Admin-Panels. Hex mit #, wird im Admin geprüft.
  brand_color: '#0E7C5A',
  admin_color: '#0E7C5A',
  ads_enabled: '1',
  // Werbe-Popup in der App: standardmäßig aus, Häufigkeit und Pause einstellbar
  ad_popup_enabled: '0',
  ad_popup_every_n_starts: '3',
  ad_popup_cooldown_hours: '24',
  ads_rotation_seconds: '8',
  push_enabled: '0',
  push_radius_default_km: '10',
  push_auto_new_location: '0',
  fcm_project_id: '',
};

// Schlüssel, die niemals in Einstellungen, API-Antworten oder Sicherungen auftauchen dürfen.
export const SECRET_SETTING_KEYS = ['fcm_service_account_json', 'fcm_service_account', 'service_account', 'route_api_key'];

export function getSetting(db, key, def = null) {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key);
  return row ? row.value : def;
}

export function setSetting(db, key, value) {
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .run(key, String(value));
}

export function allSettings(db) {
  const out = { ...DEFAULT_SETTINGS };
  for (const row of db.prepare('SELECT key, value FROM settings').all()) {
    if (SECRET_SETTING_KEYS.includes(row.key)) continue;
    out[row.key] = row.value;
  }
  return out;
}

/// Alte Datenbanken konnten den Firebase-Schlüssel in den Einstellungen haben.
/// Er wird beim Öffnen in eine Datei neben der Datenbank verschoben und aus der
/// Tabelle gelöscht, damit er nie wieder in einer Sicherung landet.
export function migrateSecretsOutOfSettings(db, dbFile) {
  const rows = db.prepare(`SELECT key, value FROM settings WHERE key IN (${SECRET_SETTING_KEYS.map(() => '?').join(',')})`).all(...SECRET_SETTING_KEYS);
  if (!rows.length) return null;
  const dir = dbFile === ':memory:' ? null : path.dirname(path.resolve(dbFile));
  let moved = 0;
  for (const row of rows) {
    if (dir && row.value) {
      try {
        const target = path.join(dir, 'fcm-service-account.json');
        if (!fs.existsSync(target)) fs.writeFileSync(target, row.value, { mode: 0o600 });
        moved += 1;
      } catch { /* Datei konnte nicht geschrieben werden */ }
    }
    db.prepare('DELETE FROM settings WHERE key = ?').run(row.key);
  }
  return { removed: rows.length, moved };
}
