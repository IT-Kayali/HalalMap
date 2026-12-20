import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, allSettings, setSetting } from './db.js';
import { hashPassword } from './auth.js';
import { daysToRows } from './lib/hours.js';
import { nowIso } from './lib/util.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CATEGORIES = [
  { key: 'restaurant', name_de: 'Restaurant', name_en: 'Restaurant', name_ar: 'مطعم', icon: 'restaurant', color: '#0E7C5A', sort: 1 },
  { key: 'imbiss', name_de: 'Imbiss', name_en: 'Snack bar', name_ar: 'مطعم سريع', icon: 'fastfood', color: '#C2410C', sort: 2 },
  { key: 'metzgerei', name_de: 'Metzgerei', name_en: 'Butcher', name_ar: 'ملحمة', icon: 'butcher', color: '#9D174D', sort: 3 },
  { key: 'baeckerei', name_de: 'Bäckerei', name_en: 'Bakery', name_ar: 'مخبز', icon: 'bakery', color: '#A16207', sort: 4 },
  { key: 'lebensmittel', name_de: 'Lebensmittelgeschäft', name_en: 'Grocery store', name_ar: 'بقالة', icon: 'grocery', color: '#1D4ED8', sort: 5 },
];

const CITIES = [
  ['Berlin', 52.52, 13.405], ['Hamburg', 53.5511, 9.9937], ['München', 48.1351, 11.582],
  ['Köln', 50.9375, 6.9603], ['Frankfurt am Main', 50.1109, 8.6821], ['Stuttgart', 48.7758, 9.1829],
  ['Düsseldorf', 51.2277, 6.7735], ['Leipzig', 51.3397, 12.3731], ['Dortmund', 51.5136, 7.4653],
  ['Essen', 51.4556, 7.0116], ['Bremen', 53.0793, 8.8017], ['Hannover', 52.3759, 9.732],
  ['Nürnberg', 49.4521, 11.0767], ['Mannheim', 49.4875, 8.466], ['Bonn', 50.7374, 7.0982],
  ['Münster', 51.9607, 7.6261], ['Karlsruhe', 49.0069, 8.4037], ['Wiesbaden', 50.0782, 8.2398],
  ['Augsburg', 48.3705, 10.8978], ['Aachen', 50.7753, 6.0839], ['Freiburg im Breisgau', 47.999, 7.8421],
  ['Kiel', 54.3233, 10.1228], ['Mainz', 49.9929, 8.2473], ['Saarbrücken', 49.2402, 6.9969],
  ['Erfurt', 50.9848, 11.0299], ['Rostock', 54.0924, 12.0991], ['Kassel', 51.3127, 9.4797],
  ['Potsdam', 52.3906, 13.0645], ['Magdeburg', 52.1205, 11.6276], ['Regensburg', 49.0134, 12.1016],
];

const FULL_WEEK = [[11 * 60, 22 * 60], [11 * 60, 22 * 60], [11 * 60, 22 * 60], [11 * 60, 22 * 60], [11 * 60, 23 * 60], [11 * 60, 23 * 60], [12 * 60, 21 * 60]];

function hoursFromSpec(spec) {
  const days = { 0: [], 1: [], 2: [], 3: [], 4: [], 5: [], 6: [] };
  for (let i = 0; i < 7; i++) {
    const s = spec[i];
    if (!s) continue;
    const pairs = Array.isArray(s[0]) ? s : [s];
    for (const [o, c] of pairs) days[i].push({ open: o, close: c });
  }
  return daysToRows(days);
}

const WEEK_CLOSED_MON = [null, ...FULL_WEEK.slice(1)];
const LATE = [[18 * 60, 2 * 60 + 1440], [18 * 60, 2 * 60 + 1440], [18 * 60, 2 * 60 + 1440], [18 * 60, 2 * 60 + 1440], [18 * 60, 3 * 60 + 1440], [18 * 60, 3 * 60 + 1440], [18 * 60, 2 * 60 + 1440]];
const SHOP = [[9 * 60, 19 * 60], [9 * 60, 19 * 60], [9 * 60, 19 * 60], [9 * 60, 19 * 60], [9 * 60, 19 * 60], [9 * 60, 18 * 60], null];
const BAKERY = [[7 * 60, 18 * 60], [7 * 60, 18 * 60], [7 * 60, 18 * 60], [7 * 60, 18 * 60], [7 * 60, 18 * 60], [7 * 60, 18 * 60], [8 * 60, 14 * 60]];
const SPLIT = [[12 * 60, 15 * 60], [12 * 60, 15 * 60], [12 * 60, 15 * 60], [12 * 60, 15 * 60], [12 * 60, 15 * 60], [12 * 60, 15 * 60], [12 * 60, 15 * 60]];

// Demo-Datensätze: erfunden, klar als Demo gekennzeichnet, keine echten Betriebe.
const DEMO = [
  { name: 'Demo Halal Grillhaus', cat: 'restaurant', cuisine: 'Türkisch', city: 'Berlin', lat: 52.5011, lng: 13.4186, hours: FULL_WEEK, status: 'verified', cert: ['Halal-Zertifikat (Demo)', 'Demo-Zertifizierungsstelle', 1], alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Grillgerichte, Meze und türkische Spezialitäten in Berlin-Kreuzberg.' },
  { name: 'Demo Anatolien Döner', cat: 'imbiss', cuisine: 'Türkisch', city: 'Berlin', lat: 52.5322, lng: 13.4013, hours: LATE, status: 'verified', cert: null, alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Döner und Lahmacun, lange geöffnet.' },
  { name: 'Demo Metzgerei Helal', cat: 'metzgerei', cuisine: null, city: 'Köln', lat: 50.9403, lng: 6.9512, hours: SHOP, status: 'verified', cert: ['Schlachthof-Zertifikat (Demo)', 'Demo-Zertifizierungsstelle', 1], alcohol: null, pork: 0, desc: 'Demo-Datensatz. Fleisch und Wurst, ausschließlich halal.' },
  { name: 'Demo Bäckerei Sumeia', cat: 'baeckerei', cuisine: null, city: 'Hamburg', lat: 53.5507, lng: 9.9976, hours: BAKERY, status: 'verified', cert: null, alcohol: null, pork: null, desc: 'Demo-Datensatz. Fladenbrot, Baklava und Gebäck.' },
  { name: 'Demo Orient Markt', cat: 'lebensmittel', cuisine: null, city: 'München', lat: 48.1288, lng: 11.5701, hours: SHOP, status: 'verified', cert: null, alcohol: 1, pork: null, desc: 'Demo-Datensatz. Lebensmittel, Gewürze und Tiefkühlware. Führt auch Alkohol.' },
  { name: 'Demo Syrisches Haus', cat: 'restaurant', cuisine: 'Syrisch', city: 'Frankfurt am Main', lat: 50.1089, lng: 8.6792, hours: WEEK_CLOSED_MON, status: 'verified', cert: ['Halal-Zertifikat (Demo)', 'Demo-Prüfstelle Nord', 1], alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Syrische Küche, Meze und Grillplatten.' },
  { name: 'Demo Pak Grill', cat: 'imbiss', cuisine: 'Pakistanisch', city: 'Stuttgart', lat: 48.7784, lng: 9.1800, hours: FULL_WEEK, status: 'verified', cert: null, alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Currys, Biryani und Grill.' },
  { name: 'Demo Baklava Ecke', cat: 'baeckerei', cuisine: null, city: 'Düsseldorf', lat: 51.2245, lng: 6.7755, hours: BAKERY, status: 'verified', cert: null, alcohol: null, pork: null, desc: 'Demo-Datensatz. Baklava, Künefe und türkischer Kaffee.' },
  { name: 'Demo Halal Fleischwelt', cat: 'metzgerei', cuisine: null, city: 'Dortmund', lat: 51.5149, lng: 7.4677, hours: SHOP, status: 'verified', cert: ['Metzgerei-Zertifikat (Demo)', 'Demo-Prüfstelle Nord', 1], alcohol: null, pork: 0, desc: 'Demo-Datensatz. Halal-Fleisch, Geflügel und Lamm.' },
  { name: 'Demo Afghan Kitchen', cat: 'restaurant', cuisine: 'Afghanisch', city: 'Leipzig', lat: 51.3406, lng: 12.3748, hours: SPLIT, status: 'verified', cert: null, alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Afghanische Küche, mittags und abends.' },
  { name: 'Demo Kebab Point Mitte', cat: 'imbiss', cuisine: 'Türkisch', city: 'Hannover', lat: 52.3744, lng: 9.7386, hours: LATE, status: 'verified', cert: null, alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Kebab, Pizza und Salate.' },
  { name: 'Demo Marokkanischer Feinkost', cat: 'lebensmittel', cuisine: null, city: 'Essen', lat: 51.4571, lng: 7.0144, hours: SHOP, status: 'verified', cert: null, alcohol: 0, pork: 0, desc: 'Demo-Datensatz. Feinkost, Oliven, Gewürze, Tee.' },
  { name: 'Demo Grillhaus Sonne', cat: 'restaurant', cuisine: 'Arabisch', city: 'Bremen', lat: 53.0785, lng: 8.8069, hours: FULL_WEEK, status: 'pending', cert: null, alcohol: null, pork: null, desc: 'Demo-Datensatz, noch nicht geprüft. Darf in der App nicht erscheinen.' },
  { name: 'Demo Burger Halal', cat: 'imbiss', cuisine: 'Burger', city: 'Nürnberg', lat: 49.4542, lng: 11.0773, hours: FULL_WEEK, status: 'recheck', cert: ['Halal-Zertifikat (Demo, abgelaufen)', 'Demo-Zertifizierungsstelle', 1], alcohol: 0, pork: 0, desc: 'Demo-Datensatz, Zertifikat abgelaufen, erneute Prüfung nötig. Darf in der App nicht erscheinen.' },
  { name: 'Demo Alter Imbiss', cat: 'imbiss', cuisine: 'Türkisch', city: 'Mannheim', lat: 49.4884, lng: 8.4692, hours: FULL_WEEK, status: 'disabled', cert: null, alcohol: null, pork: null, desc: 'Demo-Datensatz, deaktiviert.' },
];

// Schlachtart der Demo-Zeilen (nur Demo, damit Filter und Detailansicht etwas zeigen).
const DEMO_SLAUGHTER = { 'Demo Halal Grillhaus': 'unstunned', 'Demo Metzgerei Helal': 'stunned', 'Demo Syrisches Haus': 'mixed', 'Demo Halal Fleischwelt': 'unstunned', 'Demo Bäckerei Sumeia': 'no_meat', 'Demo Baklava Ecke': 'no_meat', 'Demo Pak Grill': 'unstunned' };

export function seed(db, { demo = true, adminEmail = 'admin@halalmap.local', adminPassword = null, quiet = false } = {}) {
  const log = (...a) => { if (!quiet) console.log(...a); };
  const now = nowIso();
  const catCount = db.prepare('SELECT COUNT(*) AS c FROM categories').get().c;
  if (!catCount) {
    const ins = db.prepare('INSERT INTO categories (key,name_de,name_en,name_ar,icon,color,sort) VALUES (?,?,?,?,?,?,?)');
    for (const c of CATEGORIES) ins.run(c.key, c.name_de, c.name_en, c.name_ar, c.icon, c.color, c.sort);
    log(`Kategorien angelegt: ${CATEGORIES.length}`);
  }
  const cityCount = db.prepare('SELECT COUNT(*) AS c FROM cities').get().c;
  if (!cityCount) {
    const ins = db.prepare('INSERT OR IGNORE INTO cities (name,country,lat,lng) VALUES (?,?,?,?)');
    for (const [name, lat, lng] of CITIES) ins.run(name, 'DE', lat, lng);
    log(`Städte angelegt: ${CITIES.length}`);
  }
  const settings = allSettings(db);
  for (const [k, v] of Object.entries(settings)) setSetting(db, k, v);

  const userCount = db.prepare('SELECT COUNT(*) AS c FROM admin_users').get().c;
  let createdAdmin = null;
  if (!userCount) {
    const pw = adminPassword || crypto.randomBytes(9).toString('base64url');
    db.prepare('INSERT INTO admin_users (email,name,role,password_hash,created_at) VALUES (?,?,?,?,?)')
      .run(adminEmail.toLowerCase(), 'Administrator', 'admin', hashPassword(pw), now);
    createdAdmin = { email: adminEmail.toLowerCase(), password: pw };
    log(`Admin-Konto angelegt: ${adminEmail}`);
    if (!adminPassword) log(`  Einmal-Passwort: ${pw}  (bitte nach dem ersten Login ändern)`);
  }

  const sponsorCount = db.prepare('SELECT COUNT(*) c FROM sponsors').get().c;
  if (demo && !sponsorCount) {
    const sponsors = [
      ['Demo Sponsor Feinkost Öz', 'Herr Öz', 'demo-sponsor@example.com', 'Beispielstraße 1, 10999 Berlin'],
      ['Demo Sponsor Reisebüro Anatolien', 'Frau Yilmaz', 'demo-reise@example.com', 'Beispielweg 2, 50667 Köln'],
      ['Demo Sponsor Meistermetzgerei', 'Herr Demir', 'demo-metzger@example.com', 'Beispielgasse 3, 80331 München'],
    ];
    const insSponsor = db.prepare('INSERT INTO sponsors (name, contact_name, email, phone, notes, active, created_at) VALUES (?,?,?,?,?,1,?)');
    const insBanner = db.prepare('INSERT INTO banners (sponsor_id, title, image_url, target_url, alt_text, active, sort, created_at) VALUES (?,?,?,?,?,1,?,?)');
    const insCampaign = db.prepare('INSERT INTO campaigns (banner_id, name, scope, city, region, country, starts_at, ends_at, rotation_seconds, weight, active, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,1,?)');
    const sponsorIds = sponsors.map(([name, contact, email, street]) => Number(insSponsor.run(name, contact, email, null, `Demo-Datensatz. ${street}`, now).lastInsertRowid));
    const banner1 = Number(insBanner.run(sponsorIds[0], 'Demo-Banner Feinkost Öz', '/uploads/ad-demo-1.png', 'https://example.com/feinkost', 'Demo-Werbung Feinkost Öz', 1, now).lastInsertRowid);
    const banner2 = Number(insBanner.run(sponsorIds[1], 'Demo-Banner Reisebüro', '/uploads/ad-demo-2.png', 'https://example.com/reise', 'Demo-Werbung Reisebüro', 1, now).lastInsertRowid);
    const banner3 = Number(insBanner.run(sponsorIds[2], 'Demo-Banner Meistermetzgerei', '/uploads/ad-demo-3.png', 'https://example.com/metzgerei', 'Demo-Werbung Meistermetzgerei', 1, now).lastInsertRowid);
    insCampaign.run(banner1, 'Demo Berlin', 'city', 'Berlin', null, 'DE', null, null, 8, 1, now);
    insCampaign.run(banner2, 'Demo Köln', 'city', 'Köln', null, 'DE', null, null, 10, 1, now);
    insCampaign.run(banner3, 'Demo Deutschland', 'all', null, null, 'DE', null, null, 12, 1, now);
    log('Demo-Sponsoren, Banner und Kampagnen angelegt (Werbung ist als Demo gekennzeichnet)');
  }

  if (demo) {
    const locCount = db.prepare('SELECT COUNT(*) AS c FROM locations').get().c;
    if (!locCount) {
      const cats = Object.fromEntries(db.prepare('SELECT id,key FROM categories').all().map(r => [r.key, r.id]));
      const insLoc = db.prepare(`INSERT INTO locations
        (name,category_id,cuisine,description,street,postal_code,city,country,lat,lng,phone,website,status,published,
         last_check_at,next_check_at,internal_notes,cert_name,cert_issuer,cert_public,serves_alcohol,serves_pork,is_demo,created_at,updated_at,verified_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
      const insHours = db.prepare('INSERT INTO opening_hours (location_id,weekday,open_min,close_min) VALUES (?,?,?,?)');
      for (const d of DEMO) {
        const published = d.status === 'verified' ? 1 : 0;
        const lastCheck = d.status === 'pending' ? null : '2026-11-15';
        const nextCheck = d.status === 'verified' ? '2027-05-15' : (d.status === 'recheck' ? '2026-12-05' : null);
        const info = insLoc.run(
          d.name, cats[d.cat], d.cuisine, d.desc, null, null, d.city, 'DE', d.lat, d.lng, null, null,
          d.status, published, lastCheck, nextCheck,
          d.status === 'pending' ? 'Neuer Standort, Unterlagen noch nicht geprüft.' : (d.status === 'recheck' ? 'Zertifikat am 2026-11-01 abgelaufen, Nachweis angefordert.' : null),
          d.cert ? d.cert[0] : null, d.cert ? d.cert[1] : null, 1, d.alcohol, d.pork, 1, now, now,
          d.status === 'verified' ? lastCheck : null,
        );
        const id = Number(info.lastInsertRowid);
        for (const r of hoursFromSpec(d.hours)) insHours.run(id, r.weekday, r.open_min, r.close_min);
        // Herkunft der Demo-Zeile: zeigt im Admin und in der App, woher die Angaben stammen.
        const sources = [
          ['OpenStreetMap', 'https://www.openstreetmap.org/'],
          ['Website des Betriebs', null],
          ['Telefonat', null],
          ['Besuch vor Ort', null],
        ];
        const src = sources[id % sources.length];
        db.prepare('UPDATE locations SET source = ?, source_url = ?, cert_checked_by = ? WHERE id = ?')
          .run(src[0], src[1], d.status === 'verified' ? 'Redaktion (Demo)' : null, id);
        if (DEMO_SLAUGHTER[d.name]) db.prepare('UPDATE locations SET slaughter_method = ? WHERE id = ?').run(DEMO_SLAUGHTER[d.name], id);
      }
      log(`Demo-Standorte angelegt: ${DEMO.length}`);
    }
  }
  return createdAdmin;
}

if (process.argv[1] && process.argv[1].endsWith('seed.js')) {
  const file = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'halalmap.db');
  const db = openDb(file);
  const created = seed(db, {
    demo: process.env.SEED_DEMO !== '0',
    adminEmail: process.env.ADMIN_EMAIL || 'admin@halalmap.local',
    adminPassword: process.env.ADMIN_PASSWORD || null,
  });
  if (created) {
    console.log('\nLogin-Daten (nur jetzt sichtbar):');
    console.log(`  E-Mail:   ${created.email}`);
    console.log(`  Passwort: ${created.password}`);
  }
  console.log(`\nDatenbank: ${file}`);
  db.close();
}
