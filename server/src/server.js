import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, getSetting } from './db.js';
import { matchRoute, HttpError, routes } from './router.js';
import { registerPublicRoutes } from './api/public.js';
import { registerAdminRoutes } from './api/admin.js';
import { sha256 } from './auth.js';
import { seed } from './seed.js';
import { sendMessage } from './lib/push.js';
import { sendJson, nowIso } from './lib/util.js';
import { PublicCache, sendCachedJson } from './lib/httpcache.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, '..');
const PUBLIC_DIR = path.join(ROOT, 'public');
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');
const DB_FILE = process.env.DB_PATH || path.join(DATA_DIR, 'halalmap.db');
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || '127.0.0.1';
const MAX_BODY = 12 * 1024 * 1024;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const db = openDb(DB_FILE);
{
  const count = db.prepare('SELECT COUNT(*) c FROM admin_users').get().c;
  if (!count) {
    console.log('[startup] Leere Datenbank – lege Kategorien, Städte, Admin-Konto und Demo-Daten an.');
    seed(db, {
      demo: process.env.SEED_DEMO !== '0',
      adminEmail: process.env.ADMIN_EMAIL || 'admin@halalmap.local',
      adminPassword: process.env.ADMIN_PASSWORD || null,
    });
  }
}

registerPublicRoutes(db);
registerAdminRoutes(db, { uploadDir: UPLOAD_DIR });

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json',
};

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(new HttpError(413, 'too_large', 'Anfrage zu groß (max. 12 MB).')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const loginAttempts = new Map();
function rateLimitLogin(ip) {
  const now = Date.now();
  const rec = loginAttempts.get(ip) || { count: 0, first: now };
  if (now - rec.first > 10 * 60 * 1000) { rec.count = 0; rec.first = now; }
  rec.count += 1;
  loginAttempts.set(ip, rec);
  return rec.count <= 10;
}

function serveStatic(req, res, urlPath) {
  let rel = urlPath;
  let base = PUBLIC_DIR;
  if (rel.startsWith('/uploads/')) {
    base = UPLOAD_DIR;
    rel = rel.slice('/uploads'.length);
    res.setHeader('access-control-allow-origin', '*');
  }
  else if (rel === '/admin' || rel === '/admin/') rel = '/index.html';
  else if (rel.startsWith('/admin/')) rel = rel.slice('/admin'.length);
  else if (rel === '/') { res.writeHead(302, { location: '/admin/' }); res.end(); return true; }
  else return false;

  const clean = path.normalize(rel).replace(/^(\.\.[/\\])+/, '');
  const file = path.join(base, clean);
  if (!file.startsWith(base)) { res.writeHead(403); res.end('Forbidden'); return true; }
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) return false;
  const ext = path.extname(file).toLowerCase();
  const body = fs.readFileSync(file);
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'content-length': body.length,
    // Hochgeladene Bilder bekommen eindeutige Dateinamen und ändern sich nie: lange zwischenspeichern.
    'cache-control': ext === '.html' ? 'no-cache' : (base === UPLOAD_DIR ? 'public, max-age=2592000, immutable' : 'public, max-age=300'),
  };
  if (ext === '.html') {
    headers['content-security-policy'] = [
      "default-src 'self'", "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org https://*.basemaps.cartocdn.com",
      "style-src 'self' 'unsafe-inline'", "script-src 'self'", "connect-src 'self' https://nominatim.openstreetmap.org",
      "font-src 'self' data:", "frame-ancestors 'none'", "base-uri 'self'",
    ].join('; ');
  }
  res.writeHead(200, headers);
  res.end(body);
  return true;
}

// Kurzzeit-Zwischenspeicher für /config und /locations, damit viele App-Starts kaum Datenbankarbeit erzeugen.
const publicCache = new PublicCache();

const server = http.createServer(async (req, res) => {
  const started = Date.now();
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = decodeURIComponent(url.pathname);
  const ip = (req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket.remoteAddress || '';
  const secure = String(req.headers['x-forwarded-proto'] || '').includes('https');

  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('x-frame-options', 'DENY');

  if (pathname.startsWith('/api/')) {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
    res.setHeader('access-control-allow-headers', 'content-type,x-requested-with,if-none-match');
    res.setHeader('access-control-expose-headers', 'etag');
    if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  }

  if ((req.method === 'GET' || req.method === 'HEAD') && !pathname.startsWith('/api/')) {
    if (serveStatic(req, res, pathname)) return;
  }

  const match = matchRoute(req.method, pathname);
  if (!match) {
    if (pathname.startsWith('/api/')) sendJson(res, 404, { error: 'not_found', message: 'Unbekannter Endpunkt.' });
    else { res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }); res.end('Nicht gefunden'); }
    return;
  }

  const cacheKey = PublicCache.isCacheable(req.method, pathname) ? `${pathname}${url.search}` : null;
  if (cacheKey) {
    const hit = publicCache.get(cacheKey);
    if (hit) { sendCachedJson(req, res, hit); return; }
  }
  // Jede schreibende Admin-Anfrage kann öffentliche Daten ändern: danach Zwischenspeicher leeren.
  const adminWrite = req.method !== 'GET' && req.method !== 'HEAD' && pathname.startsWith('/api/v1/admin/');

  const cookies = parseCookies(req.headers.cookie);
  let user = null;
  let sessionHash = null;
  if (cookies.hm_session) {
    sessionHash = sha256(cookies.hm_session);
    const row = db.prepare('SELECT s.*, u.id AS uid, u.email, u.name, u.role, u.active FROM sessions s JOIN admin_users u ON u.id = s.user_id WHERE s.token_hash = ?').get(sessionHash);
    if (row && row.active && new Date(row.expires_at) > new Date()) {
      user = { id: row.uid, email: row.email, name: row.name, role: row.role, active: row.active, password_hash: '' };
    }
  }

  try {
    let body = null;
    if (['POST', 'PATCH', 'PUT', 'DELETE'].includes(req.method)) {
      const raw = await readBody(req);
      if (pathname === '/api/v1/admin/login' && !rateLimitLogin(ip)) throw new HttpError(429, 'rate_limited', 'Zu viele Login-Versuche. Bitte in 10 Minuten erneut.');
      if (raw) {
        try { body = JSON.parse(raw); } catch { throw new HttpError(400, 'bad_json', 'Ungültiges JSON.'); }
      } else body = {};
      if (pathname.startsWith('/api/v1/admin/') && pathname !== '/api/v1/admin/login') {
        const marker = String(req.headers['x-requested-with'] || '');
        const origin = String(req.headers.origin || '');
        const sameOrigin = !origin || origin.includes(req.headers.host || 'localhost');
        if (marker !== 'halalmap-admin' || !sameOrigin) throw new HttpError(403, 'csrf', 'Anfrage blockiert (CSRF-Schutz).');
      }
    }
    const ctx = {
      req, res, db, user, body, ip, secure, sessionHash,
      params: match.params,
      query: Object.fromEntries(url.searchParams.entries()),
      setCookie: v => res.appendHeader ? res.appendHeader('set-cookie', v) : res.setHeader('set-cookie', v),
    };
    const result = await match.route.handler(ctx);
    if (adminWrite) publicCache.invalidate();
    if (res.headersSent) return;
    if (result && result.__raw !== undefined) {
      const buf = Buffer.isBuffer(result.__raw) ? result.__raw : Buffer.from(result.__raw, 'utf8');
      res.writeHead(200, {
        'content-type': result.__contentType || 'text/plain; charset=utf-8',
        'content-length': buf.length,
        'content-disposition': `attachment; filename="${result.__filename || 'export.csv'}"`,
      });
      res.end(buf);
      return;
    }
    if (cacheKey && result !== undefined) { sendCachedJson(req, res, publicCache.set(cacheKey, result)); return; }
    sendJson(res, 200, result === undefined ? { ok: true } : result);
  } catch (err) {
    if (adminWrite) publicCache.invalidate();
    if (err instanceof HttpError) {
      sendJson(res, err.status, { error: err.code, message: err.message, ...(err.extra || {}) });
    } else {
      console.error(`[error] ${req.method} ${pathname}:`, err);
      sendJson(res, 500, { error: 'server_error', message: 'Interner Fehler. Bitte später erneut versuchen.' });
    }
  } finally {
    if (process.env.LOG_REQUESTS === '1') console.log(`${req.method} ${pathname} ${res.statusCode} ${Date.now() - started}ms`);
  }
});

// Geplante Push-Nachrichten: jede Minute prüfen, ob ein Versand fällig ist.
const scheduler = setInterval(async () => {
  try {
    const due = db.prepare("SELECT id FROM push_messages WHERE status = 'scheduled' AND scheduled_at <= ? LIMIT 20").all(new Date().toISOString());
    for (const row of due) {
      const result = await sendMessage(db, row.id);
      console.log(`[push] Nachricht ${row.id}: ${result.sent} gesendet, ${result.failed} fehlgeschlagen`);
    }
  } catch (e) {
    console.error('[push] Scheduler-Fehler:', e.message);
  }
}, 60 * 1000);
scheduler.unref();

server.listen(PORT, HOST, () => {
  console.log(`HalalMap Server läuft: http://${HOST}:${PORT}`);
  console.log(`Admin-Panel:           http://${HOST}:${PORT}/admin/`);
  console.log(`API:                   http://${HOST}:${PORT}/api/v1/config`);
  console.log(`Datenbank:             ${DB_FILE}`);
});

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => { server.close(() => { try { db.close(); } catch {} process.exit(0); }); });
}
