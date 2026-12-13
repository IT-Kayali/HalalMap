// Erfassung von Werbe- und Standort-Ereignissen.
// Datensparsam: keine Geräte-IDs, keine IP-Speicherung, nur eine Sitzungskennung aus der App.
// Schutz gegen Doppelzählung und gegen künstliche Klicks.

const AD_KINDS = ['impression', 'click'];
const LOCATION_KINDS = ['pin_click', 'detail_view', 'route_click', 'phone_click', 'website_click', 'favorite_add'];
const WINDOW_MINUTES = { impression: 30, click: 1, pin_click: 10, detail_view: 60, route_click: 5, phone_click: 5, website_click: 5, favorite_add: 1440 };

export function ingestEvents(db, { sessionId, events, city, country }) {
  const now = new Date();
  const result = { stored: 0, ignored: 0, errors: [] };
  if (!sessionId || typeof sessionId !== 'string' || sessionId.length < 8 || sessionId.length > 80) {
    return { ...result, errors: ['Sitzungskennung fehlt oder ist ungültig.'] };
  }
  const list = Array.isArray(events) ? events.slice(0, 120) : [];
  if (!list.length) return { ...result, errors: ['Keine Ereignisse übergeben.'] };

  const hourAgo = new Date(now.getTime() - 3600 * 1000).toISOString();
  const perHour = db.prepare('SELECT (SELECT COUNT(*) FROM ad_events WHERE session_id = ? AND occurred_at >= ?) + (SELECT COUNT(*) FROM location_events WHERE session_id = ? AND occurred_at >= ?) AS c')
    .get(sessionId, hourAgo, sessionId, hourAgo).c;
  if (perHour > 600) return { ...result, errors: ['Zu viele Ereignisse in kurzer Zeit.'] };

  for (const raw of list) {
    const type = String(raw.type || '');
    const occurred = new Date(now.getTime());
    try {
      if (type === 'ad_impression' || type === 'ad_click') {
        const kind = type === 'ad_impression' ? 'impression' : 'click';
        const campaignId = Number.parseInt(raw.campaignId, 10);
        const campaign = Number.isFinite(campaignId) ? db.prepare('SELECT id, banner_id FROM campaigns WHERE id = ? AND active = 1').get(campaignId) : null;
        if (!campaign) { result.ignored += 1; continue; }
        const windowStart = new Date(now.getTime() - WINDOW_MINUTES[kind] * 60000).toISOString();
        const dup = db.prepare('SELECT 1 FROM ad_events WHERE campaign_id = ? AND session_id = ? AND kind = ? AND occurred_at >= ?').get(campaignId, sessionId, kind, windowStart);
        if (dup) { result.ignored += 1; continue; }
        db.prepare('INSERT INTO ad_events (campaign_id, banner_id, kind, session_id, city, country, occurred_at) VALUES (?,?,?,?,?,?,?)')
          .run(campaignId, campaign.banner_id, kind, sessionId, city || null, country || null, occurred.toISOString());
        result.stored += 1;
        continue;
      }
      if (LOCATION_KINDS.includes(type)) {
        const locationId = Number.parseInt(raw.locationId, 10);
        if (!Number.isFinite(locationId) || !db.prepare('SELECT id, city, country FROM locations WHERE id = ?').get(locationId)) { result.ignored += 1; continue; }
        const windowStart = new Date(now.getTime() - (WINDOW_MINUTES[type] || 5) * 60000).toISOString();
        const dup = db.prepare('SELECT 1 FROM location_events WHERE location_id = ? AND session_id = ? AND kind = ? AND occurred_at >= ?').get(locationId, sessionId, type, windowStart);
        if (dup) { result.ignored += 1; continue; }
        db.prepare('INSERT INTO location_events (location_id, kind, session_id, city, country, occurred_at) VALUES (?,?,?,?,?,?)')
          .run(locationId, type, sessionId, city || null, country || null, occurred.toISOString());
        result.stored += 1;
        continue;
      }
      result.ignored += 1;
    } catch (e) {
      result.errors.push(String(e.message || e));
    }
  }
  return result;
}
