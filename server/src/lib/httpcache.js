import crypto from 'node:crypto';
import zlib from 'node:zlib';

// Öffentliche Lese-Endpunkte, die die App bei jedem Start abfragt. Ihre Antworten
// hängen nur von den Daten und der URL ab und dürfen kurz zwischengespeichert werden.
const CACHEABLE = /^\/api\/v1\/(config|ads|locations(\/\d+)?)$/;

const TTL_MS = 30 * 1000;
const MAX_ENTRIES = 300;
const GZIP_MIN_BYTES = 1400;

/**
 * Kleiner Zwischenspeicher im Arbeitsspeicher für öffentliche GET-Antworten.
 * Jede schreibende Admin-Anfrage leert ihn, damit Änderungen sofort sichtbar sind.
 * Dazu ETag (Antwort 304 ohne Inhalt, wenn die App die Daten schon hat) und gzip.
 */
export class PublicCache {
  constructor({ ttlMs = TTL_MS, maxEntries = MAX_ENTRIES } = {}) {
    this.ttlMs = ttlMs;
    this.maxEntries = maxEntries;
    this.entries = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  static isCacheable(method, pathname) {
    return (method === 'GET' || method === 'HEAD') && CACHEABLE.test(pathname);
  }

  get(key) {
    const entry = this.entries.get(key);
    if (!entry) { this.misses += 1; return null; }
    if (entry.expires <= Date.now()) { this.entries.delete(key); this.misses += 1; return null; }
    this.hits += 1;
    return entry;
  }

  set(key, obj) {
    const body = Buffer.from(JSON.stringify(obj), 'utf8');
    const entry = {
      body,
      gz: body.length >= GZIP_MIN_BYTES ? zlib.gzipSync(body, { level: 6 }) : null,
      etag: `"${crypto.createHash('sha1').update(body).digest('base64url')}"`,
      expires: Date.now() + this.ttlMs,
    };
    if (this.entries.size >= this.maxEntries) this.entries.delete(this.entries.keys().next().value);
    this.entries.set(key, entry);
    return entry;
  }

  invalidate() {
    this.entries.clear();
  }
}

/** Sendet eine zwischengespeicherte JSON-Antwort mit ETag, 304 und gzip. */
export function sendCachedJson(req, res, entry) {
  const headers = {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'public, max-age=60',
    etag: entry.etag,
    vary: 'Accept-Encoding',
  };
  const inm = String(req.headers['if-none-match'] || '');
  if (inm && inm.split(',').some(t => t.trim().replace(/^W\//, '') === entry.etag)) {
    res.writeHead(304, headers);
    res.end();
    return;
  }
  const useGzip = entry.gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''));
  const payload = useGzip ? entry.gz : entry.body;
  if (useGzip) headers['content-encoding'] = 'gzip';
  headers['content-length'] = payload.length;
  res.writeHead(200, headers);
  res.end(req.method === 'HEAD' ? undefined : payload);
}
