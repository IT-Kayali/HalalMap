// Auswahl der passenden Werbung und faire Rotation.
// Regeln: nur aktive Sponsoren, Banner und Kampagnen; Kampagne muss im Laufzeitfenster liegen;
// Gebiet: Stadt schlägt Region schlägt Land schlägt deutschlandweit.
// Rotation: innerhalb einer Stunde bekommt die Kampagne mit den wenigsten Anzeigen (bezogen auf ihr Gewicht) den Vorzug.

function inWindow(campaign, now) {
  const today = now.toISOString().slice(0, 10);
  if (campaign.starts_at && campaign.starts_at > today) return false;
  if (campaign.ends_at && campaign.ends_at < today) return false;
  return true;
}

function scopeRank(campaign, ctx) {
  const city = (ctx.city || '').trim().toLowerCase();
  const region = (ctx.region || '').trim().toLowerCase();
  const country = (ctx.country || 'DE').trim().toUpperCase();
  if (campaign.scope === 'city') {
    if (!city || (campaign.city || '').trim().toLowerCase() !== city) return null;
    return 0;
  }
  if (campaign.scope === 'region') {
    if (!region || (campaign.region || '').trim().toLowerCase() !== region) return null;
    return 1;
  }
  if (campaign.scope === 'country') {
    if ((campaign.country || 'DE').toUpperCase() !== country) return null;
    return 2;
  }
  return 3;
}

export function resolveRegion(db, city) {
  if (!city) return null;
  const row = db.prepare('SELECT region FROM cities WHERE lower(name) = lower(?) AND region IS NOT NULL').get(city);
  return row ? row.region : null;
}

export function eligibleAds(db, ctx, now = new Date()) {
  const rows = db.prepare(`SELECT c.*, b.title, b.image_url, b.target_url, b.alt_text, s.name AS sponsor_name, s.id AS sponsor_id
    FROM campaigns c
    JOIN banners b ON b.id = c.banner_id
    JOIN sponsors s ON s.id = b.sponsor_id
    WHERE c.active = 1 AND b.active = 1 AND s.active = 1`).all();
  const since = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
  const impressions = new Map();
  for (const row of db.prepare('SELECT campaign_id, COUNT(*) c FROM ad_events WHERE kind = ? AND occurred_at >= ? GROUP BY campaign_id').all('impression', since)) {
    impressions.set(row.campaign_id, row.c);
  }
  const ranked = [];
  for (const campaign of rows) {
    if (!inWindow(campaign, now)) continue;
    const rank = scopeRank(campaign, ctx);
    if (rank === null) continue;
    const shown = impressions.get(campaign.id) || 0;
    ranked.push({
      campaign,
      rank,
      score: shown / Math.max(1, campaign.weight || 1),
    });
  }
  ranked.sort((a, b) => (a.rank - b.rank) || (a.score - b.score) || (a.campaign.id - b.campaign.id));
  return ranked.map(r => r.campaign);
}

export function serializeAd(campaign, rotationSeconds) {
  return {
    campaignId: campaign.id,
    bannerId: campaign.banner_id,
    title: campaign.title,
    imageUrl: campaign.image_url,
    targetUrl: campaign.target_url,
    altText: campaign.alt_text,
    sponsor: campaign.sponsor_name,
    rotationSeconds: campaign.rotation_seconds || rotationSeconds,
    scope: campaign.scope,
    isAd: true,
  };
}
