// Auswertung von Werbe- und Standort-Statistiken.
// Wichtig: erfasst werden Klicks und Aufrufe, keine Besuche. Das steht auch so in den Berichten.

export function resolveRange(query, now = new Date()) {
  const preset = String(query.range || '7d');
  const startOfDay = d => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const iso = d => d.toISOString();
  let from;
  let to = iso(now);
  switch (preset) {
    case 'today':
      from = iso(startOfDay(now));
      break;
    case 'yesterday': {
      const y = new Date(now.getTime() - 86400000);
      from = iso(startOfDay(y));
      to = iso(startOfDay(now));
      break;
    }
    case '7d':
      from = iso(new Date(now.getTime() - 7 * 86400000));
      break;
    case '30d':
      from = iso(new Date(now.getTime() - 30 * 86400000));
      break;
    case 'month':
      from = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
      break;
    case 'lastMonth':
      from = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
      to = iso(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
      break;
    case 'custom': {
      const f = String(query.from || '').slice(0, 10);
      const t = String(query.to || '').slice(0, 10);
      from = f ? `${f}T00:00:00.000Z` : iso(new Date(now.getTime() - 7 * 86400000));
      to = t ? `${t}T23:59:59.999Z` : iso(now);
      break;
    }
    default:
      from = iso(new Date(now.getTime() - 7 * 86400000));
  }
  return { preset, from, to };
}

const ctr = (clicks, impressions) => (impressions > 0 ? Math.round((clicks / impressions) * 10000) / 100 : 0);

export function adStats(db, { from, to }) {
  const totals = db.prepare(`SELECT
      SUM(CASE WHEN kind = 'impression' THEN 1 ELSE 0 END) AS impressions,
      SUM(CASE WHEN kind = 'click' THEN 1 ELSE 0 END) AS clicks
    FROM ad_events WHERE occurred_at >= ? AND occurred_at <= ?`).get(from, to);
  const impressions = totals.impressions || 0;
  const clicks = totals.clicks || 0;
  // Aktive Nutzung: verschiedene anonyme App-Kennungen, die im Zeitraum mindestens
  // eine Anzeige gesehen haben. Kein Personenbezug, keine Geraete-IDs.
  const devices = db.prepare(`SELECT COUNT(DISTINCT session_id) AS c FROM ad_events
      WHERE kind = 'impression' AND occurred_at >= ? AND occurred_at <= ?`).get(from, to).c || 0;
  // Vorschauen im Admin-Panel werden getrennt gezaehlt und sind keine Anzeigen.
  const previews = db.prepare('SELECT COALESCE(SUM(preview_count), 0) AS c FROM campaigns').get().c || 0;
  const byCampaign = db.prepare(`SELECT c.id, c.name, b.title, s.name AS sponsor,
      SUM(CASE WHEN e.kind = 'impression' THEN 1 ELSE 0 END) AS impressions,
      SUM(CASE WHEN e.kind = 'click' THEN 1 ELSE 0 END) AS clicks,
      COUNT(DISTINCT CASE WHEN e.kind = 'impression' THEN e.session_id END) AS devices,
      c.preview_count AS previews
    FROM ad_events e
    JOIN campaigns c ON c.id = e.campaign_id
    JOIN banners b ON b.id = c.banner_id
    JOIN sponsors s ON s.id = b.sponsor_id
    WHERE e.occurred_at >= ? AND e.occurred_at <= ?
    GROUP BY c.id ORDER BY impressions DESC`).all(from, to).map(r => ({ ...r, ctr: ctr(r.clicks || 0, r.impressions || 0) }));
  const byDay = db.prepare(`SELECT substr(occurred_at, 1, 10) AS day,
      SUM(CASE WHEN kind = 'impression' THEN 1 ELSE 0 END) AS impressions,
      SUM(CASE WHEN kind = 'click' THEN 1 ELSE 0 END) AS clicks
    FROM ad_events WHERE occurred_at >= ? AND occurred_at <= ?
    GROUP BY day ORDER BY day`).all(from, to).map(r => ({ ...r, ctr: ctr(r.clicks || 0, r.impressions || 0) }));
  const byCity = db.prepare(`SELECT COALESCE(city, 'unbekannt') AS city,
      SUM(CASE WHEN kind = 'impression' THEN 1 ELSE 0 END) AS impressions,
      SUM(CASE WHEN kind = 'click' THEN 1 ELSE 0 END) AS clicks
    FROM ad_events WHERE occurred_at >= ? AND occurred_at <= ?
    GROUP BY city ORDER BY impressions DESC LIMIT 20`).all(from, to).map(r => ({ ...r, ctr: ctr(r.clicks || 0, r.impressions || 0) }));
  return { range: { from, to }, totals: { impressions, clicks, devices, previews, ctr: ctr(clicks, impressions) }, byCampaign, byDay, byCity };
}

export function locationStats(db, { from, to }) {
  const kinds = ['pin_click', 'detail_view', 'route_click', 'phone_click', 'website_click', 'favorite_add'];
  const totals = {};
  for (const k of kinds) totals[k] = db.prepare('SELECT COUNT(*) c FROM location_events WHERE kind = ? AND occurred_at >= ? AND occurred_at <= ?').get(k, from, to).c;
  const rows = db.prepare(`SELECT l.id, l.name, l.city, l.country,
      SUM(CASE WHEN e.kind = 'pin_click' THEN 1 ELSE 0 END) AS pin_click,
      SUM(CASE WHEN e.kind = 'detail_view' THEN 1 ELSE 0 END) AS detail_view,
      SUM(CASE WHEN e.kind = 'route_click' THEN 1 ELSE 0 END) AS route_click,
      SUM(CASE WHEN e.kind = 'phone_click' THEN 1 ELSE 0 END) AS phone_click,
      SUM(CASE WHEN e.kind = 'website_click' THEN 1 ELSE 0 END) AS website_click,
      SUM(CASE WHEN e.kind = 'favorite_add' THEN 1 ELSE 0 END) AS favorite_add
    FROM location_events e JOIN locations l ON l.id = e.location_id
    WHERE e.occurred_at >= ? AND e.occurred_at <= ?
    GROUP BY l.id ORDER BY detail_view DESC, pin_click DESC LIMIT 200`).all(from, to);
  const byDay = db.prepare(`SELECT substr(occurred_at, 1, 10) AS day,
      SUM(CASE WHEN kind = 'detail_view' THEN 1 ELSE 0 END) AS detail_view,
      SUM(CASE WHEN kind = 'route_click' THEN 1 ELSE 0 END) AS route_click
    FROM location_events WHERE occurred_at >= ? AND occurred_at <= ?
    GROUP BY day ORDER BY day`).all(from, to);
  const byCity = db.prepare(`SELECT COALESCE(city, 'unbekannt') AS city,
      SUM(CASE WHEN kind = 'detail_view' THEN 1 ELSE 0 END) AS detail_view,
      SUM(CASE WHEN kind = 'route_click' THEN 1 ELSE 0 END) AS route_click
    FROM location_events WHERE occurred_at >= ? AND occurred_at <= ?
    GROUP BY city ORDER BY detail_view DESC LIMIT 20`).all(from, to);
  return { range: { from, to }, totals, locations: rows, byDay, byCity };
}

export function pushStats(db, { from, to }) {
  const messages = db.prepare(`SELECT id, title, status, target_count, sent_count, failed_count, sent_at, scheduled_at, scope, city, country
    FROM push_messages WHERE created_at >= ? AND created_at <= ? ORDER BY created_at DESC LIMIT 200`).all(from, to);
  const totals = {
    messages: messages.length,
    sent: messages.reduce((sum, m) => sum + (m.sent_count || 0), 0),
    failed: messages.reduce((sum, m) => sum + (m.failed_count || 0), 0),
    devices: db.prepare('SELECT COUNT(*) c FROM push_devices WHERE enabled = 1').get().c,
  };
  return { range: { from, to }, totals, messages };
}

export function toCsvRows(rows, columns) {
  return rows.map(row => {
    const out = {};
    for (const [key, label] of columns) out[label] = row[key] === null || row[key] === undefined ? '' : row[key];
    return out;
  });
}

export function activeStats(db, { from, to }) {
  const fromDay = String(from).slice(0, 10);
  const toDay = String(to).slice(0, 10);
  const devices = db.prepare('SELECT COUNT(DISTINCT session_id) AS c FROM app_active WHERE day >= ? AND day <= ?').get(fromDay, toDay).c || 0;
  const byDay = db.prepare('SELECT day, COUNT(DISTINCT session_id) AS devices FROM app_active WHERE day >= ? AND day <= ? GROUP BY day ORDER BY day').all(fromDay, toDay);
  const total = db.prepare('SELECT COUNT(*) AS c FROM app_active WHERE day >= ? AND day <= ?').get(fromDay, toDay).c || 0;
  return { range: { from, to }, devices, sessionsPerDay: total, byDay };
}
