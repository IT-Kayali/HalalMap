'use strict';
const state = { user: null, settings: null, categories: [], cities: [], dash: null, map: null, marker: null, dirty: false };
const $ = sel => document.querySelector(sel);
const STATUS_LABEL = { pending: 'Prüfung ausstehend', verified: 'Geprüft', recheck: 'Erneute Prüfung', disabled: 'Deaktiviert' };
const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const WEEKDAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

function esc(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
/* ---------------- Farben ---------------- */
// Vorgaben mit gut lesbarem Kontrast auf Weiß und auf dunklem Grund.
const COLOR_PRESETS = [
  { hex: '#0E7C5A', name: 'Grün (Standard)' },
  { hex: '#0B6E4F', name: 'Dunkelgrün' },
  { hex: '#1D4ED8', name: 'Blau' },
  { hex: '#7C3AED', name: 'Violett' },
  { hex: '#B45309', name: 'Bernstein' },
  { hex: '#9D174D', name: 'Beere' },
  { hex: '#0F766E', name: 'Petrol' },
];

function hexToRgb(hex) {
  const v = String(hex || '').replace('#', '');
  if (v.length !== 6) return null;
  return { r: parseInt(v.slice(0, 2), 16), g: parseInt(v.slice(2, 4), 16), b: parseInt(v.slice(4, 6), 16) };
}
function rgbToHex({ r, g, b }) {
  const c = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}
function mixHex(hex, target, amount) {
  const a = hexToRgb(hex); const b = hexToRgb(target);
  if (!a || !b) return hex;
  return rgbToHex({ r: a.r + (b.r - a.r) * amount, g: a.g + (b.g - a.g) * amount, b: a.b + (b.b - a.b) * amount });
}
function relLuminance(hex) {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const ch = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * ch(rgb.r) + 0.7152 * ch(rgb.g) + 0.0722 * ch(rgb.b);
}
function contrastRatio(a, b) {
  const l1 = relLuminance(a); const l2 = relLuminance(b);
  const [hi, lo] = l1 > l2 ? [l1, l2] : [l2, l1];
  return Math.round(((hi + 0.05) / (lo + 0.05)) * 100) / 100;
}
function readableOn(hex) {
  return contrastRatio(hex, '#ffffff') >= contrastRatio(hex, '#111814') ? '#ffffff' : '#111814';
}
function isValidHex(value) { return /^#[0-9a-fA-F]{6}$/.test(String(value || '')); }

/// Setzt die Farbvariablen des Admin-Panels, hell und dunkel getrennt.
function applyAdminColor(hex) {
  const color = isValidHex(hex) ? hex : '#0E7C5A';
  const onColor = readableOn(color);
  const dark = mixHex(color, '#000000', 0.22);
  const soft = mixHex(color, '#ffffff', 0.9);
  const lightForDarkMode = relLuminance(color) < 0.18 ? mixHex(color, '#ffffff', 0.4) : color;
  const softDark = mixHex(lightForDarkMode, '#0c1210', 0.82);
  let el = document.getElementById('brand-style');
  if (!el) {
    el = document.createElement('style');
    el.id = 'brand-style';
    document.head.appendChild(el);
  }
  el.textContent = `
    :root { --green: ${color}; --green-dark: ${dark}; --green-soft: ${soft}; --on-green: ${onColor}; }
    @media (prefers-color-scheme: dark) {
      :root { --green: ${lightForDarkMode}; --green-dark: ${mixHex(lightForDarkMode, '#ffffff', 0.18)}; --green-soft: ${softDark}; --on-green: ${readableOn(lightForDarkMode)}; }
    }`;
}

function colorHint(hex) {
  if (!isValidHex(hex)) return '<span class="form-error">Bitte als #RRGGBB angeben.</span>';
  const onWhite = contrastRatio(hex, '#ffffff');
  const onDark = contrastRatio(hex, '#0c1210');
  const text = readableOn(hex);
  const best = Math.max(onWhite, onDark);
  const warning = best < 4.5
    ? `<div class="form-error small">Kontrast nur ${best}:1 – Text auf dieser Farbe ist schwer lesbar. Bitte dunkler oder heller wählen.</div>`
    : '';
  return `<span class="color-preview" style="background:${hex};color:${text}">Aa</span>
    <span class="muted small">Kontrast ${onWhite}:1 auf Weiß, ${onDark}:1 auf dunklem Grund. Textfarbe wird automatisch ${text === '#ffffff' ? 'weiß' : 'dunkel'}.</span>${warning}`;
}

function fmtDate(value) {
  if (!value) return '–';
  const d = new Date(String(value).length <= 10 ? `${value}T00:00:00` : value);
  if (Number.isNaN(d.getTime())) return esc(value);
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
function fmtDateTime(value) {
  if (!value) return '–';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return esc(value);
  return d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
}
function badge(status) {
  return `<span class="badge badge-${esc(status)}">${esc(STATUS_LABEL[status] || status)}</span>`;
}
let toastTimer = null;
function toast(message, isError) {
  const el = $('#toast');
  el.textContent = message;
  el.className = `toast${isError ? ' error' : ''}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), 3800);
}

async function api(path, opts = {}) {
  const init = { method: opts.method || 'GET', headers: {}, credentials: 'same-origin' };
  if (opts.body !== undefined) { init.headers['content-type'] = 'application/json'; init.body = JSON.stringify(opts.body); }
  if (init.method !== 'GET') init.headers['x-requested-with'] = 'halalmap-admin';
  const res = await fetch(path, init);
  if (res.status === 401 && !path.endsWith('/login')) { showLogin(); throw new Error('Bitte anmelden.'); }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.message) || `Fehler ${res.status}`);
    err.data = data; err.status = res.status;
    throw err;
  }
  return data;
}

function confirmDialog({ title, text, confirmLabel = 'Bestätigen', danger = false, withNote = false, noteLabel = 'Notiz' }) {
  return new Promise(resolve => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal">
      <h2>${esc(title)}</h2>
      ${text ? `<p class="muted">${esc(text)}</p>` : ''}
      ${withNote ? `<label>${esc(noteLabel)}<textarea id="modal-note" rows="3" placeholder="Pflichtfeld"></textarea></label>` : ''}
      <div class="modal-actions">
        <button class="btn" data-modal="cancel">Abbrechen</button>
        <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-modal="ok">${esc(confirmLabel)}</button>
      </div></div></div>`;
    const close = value => { root.innerHTML = ''; resolve(value); };
    root.querySelector('[data-modal=cancel]').addEventListener('click', () => close(null));
    root.querySelector('[data-modal=ok]').addEventListener('click', () => {
      if (withNote) close({ note: root.querySelector('#modal-note').value.trim() });
      else close(true);
    });
    root.querySelector('.modal-backdrop').addEventListener('click', e => { if (e.target.classList.contains('modal-backdrop')) close(null); });
  });
}

function showLogin() {
  state.user = null;
  $('#app').classList.add('hidden');
  $('#login-screen').classList.remove('hidden');
}
function showApp() {
  $('#login-screen').classList.add('hidden');
  $('#app').classList.remove('hidden');
  $('#who').innerHTML = `${esc(state.user.name || state.user.email)}<br><span class="badge badge-verified">${esc(state.user.role)}</span>`;
  document.querySelectorAll('[data-admin-only]').forEach(el => el.classList.toggle('hidden', state.user.role !== 'admin'));
  $('#brand-name').textContent = (state.settings && state.settings.app_name) || 'HalalMap';
}

function setTitle(title, actionsHtml = '') {
  $('#page-title').textContent = title;
  $('#page-actions').innerHTML = actionsHtml;
}
function activeNav(view) {
  document.querySelectorAll('#nav a').forEach(a => a.classList.toggle('active', a.dataset.view === view));
}

async function loadBasics() {
  const [cats, cities] = await Promise.all([api('/api/v1/admin/categories'), api('/api/v1/admin/cities')]);
  state.categories = cats.categories;
  state.cities = cities.cities;
}

/* ---------------- dashboard ---------------- */
async function renderDashboard() {
  activeNav('dashboard');
  setTitle('Dashboard', `<a class="btn btn-primary" href="#/locations/new">+ Standort anlegen</a>`);
  const d = await api('/api/v1/admin/dashboard');
  state.dash = d;
  const t = d.totals;
  const maxCity = Math.max(1, ...d.byCity.map(c => c.c));
  const maxCat = Math.max(1, ...d.byCategory.map(c => c.c));
  $('#view').innerHTML = `
    <div class="grid grid-4">
      <div class="stat accent"><div class="label">Veröffentlichte Standorte</div><div class="value">${t.published}</div><div class="hint">nur geprüfte Standorte sind in der App sichtbar</div></div>
      <div class="stat"><div class="label">Prüfung ausstehend</div><div class="value">${t.pending}</div><div class="hint"><a href="#/locations?status=pending">jetzt prüfen</a></div></div>
      <div class="stat"><div class="label">Erneute Prüfung fällig</div><div class="value">${t.dueRechecks}</div><div class="hint"><a href="#/checks">Prüfliste öffnen</a></div></div>
      <div class="stat"><div class="label">Offene Meldungen</div><div class="value">${t.openReports}</div><div class="hint"><a href="#/reports">Meldungen ansehen</a></div></div>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <div class="card-head"><h2>Standorte pro Stadt</h2><span class="muted small">${t.cities} Städte</span></div>
        <div class="bars">${d.byCity.length ? d.byCity.map(c => `
          <div class="bar-row"><span>${esc(c.city)}</span><span class="bar" style="width:${Math.round((c.c / maxCity) * 100)}%"></span><span class="mono">${c.c}</span></div>`).join('') : '<p class="muted">Noch keine veröffentlichten Standorte.</p>'}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Standorte pro Kategorie</h2></div>
        <div class="bars">${d.byCategory.length ? d.byCategory.map(c => `
          <div class="bar-row"><span>${esc(c.name)}</span><span class="bar" style="width:${Math.round((c.c / maxCat) * 100)}%"></span><span class="mono">${c.c}</span></div>`).join('') : '<p class="muted">Noch keine Daten.</p>'}
        </div>
      </div>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <div class="card-head"><h2>Nächste Prüfungen</h2></div>
        ${d.upcoming.length ? `<div class="table-wrap"><table><thead><tr><th>Standort</th><th>Stadt</th><th>Fällig</th><th></th></tr></thead><tbody>
          ${d.upcoming.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.city)}</td><td class="mono">${fmtDate(u.next_check_at)}</td><td class="actions"><a class="btn btn-sm" href="#/locations/${u.id}">Öffnen</a></td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">Keine Prüfungen in den nächsten 30 Tagen fällig.</p>'}
      </div>
      <div class="card">
        <div class="card-head"><h2>Statusverteilung</h2></div>
        <div class="bars">
          ${Object.entries(d.byStatus).map(([k, v]) => `<div class="bar-row"><span>${esc(STATUS_LABEL[k])}</span><span class="bar" style="width:${Math.round((v / Math.max(1, t.locations)) * 100)}%;background:var(--${k === 'verified' ? 'green' : k === 'pending' ? 'amber' : k === 'recheck' ? 'red' : 'muted'})"></span><span class="mono">${v}</span></div>`).join('')}
        </div>
        <p class="muted small" style="margin-top:14px">Stand: ${fmtDateTime(d.generatedAt)} · Stufe 1: Standorte, Prüfstatus, Öffnungszeiten, CSV, Rollen. Werbung, Push und Statistiken folgen in Stufe 2.</p>
      </div>
    </div>`;
}

/* ---------------- locations list ---------------- */
function listFiltersFrom(params) {
  return {
    q: params.get('q') || '',
    city: params.get('city') || '',
    category: params.get('category') || '',
    status: params.get('status') || '',
    page: params.get('page') || '1',
  };
}

async function renderLocations(params) {
  activeNav('locations');
  setTitle('Standorte', `
    <button class="btn" id="xlsx-export">Excel exportieren</button>
    <button class="btn" id="xlsx-import">Excel importieren</button>
    <button class="btn btn-ghost" id="csv-export">CSV exportieren</button>
    <button class="btn btn-ghost" id="csv-import">CSV importieren</button>
    <a class="btn btn-primary" href="#/locations/new">+ Standort</a>`);
  const f = listFiltersFrom(params);
  const query = new URLSearchParams({ q: f.q, city: f.city, category: f.category, status: f.status, page: f.page, perPage: '25' });
  const data = await api(`/api/v1/admin/locations?${query}`);
  const pages = Math.max(1, Math.ceil(data.total / data.perPage));
  $('#view').innerHTML = `
    <div class="card">
      <div class="toolbar">
        <label class="grow">Suche<input id="f-q" placeholder="Name, Stadt, PLZ, Straße" value="${esc(f.q)}"></label>
        <label>Stadt<select id="f-city"><option value="">Alle Städte</option>${[...new Set(state.cities.map(c => c.name))].map(n => `<option ${n === f.city ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>
        <label>Kategorie<select id="f-category"><option value="">Alle</option>${state.categories.map(c => `<option value="${esc(c.key)}" ${c.key === f.category ? 'selected' : ''}>${esc(c.name_de)}</option>`).join('')}</select></label>
        <label>Prüfstatus<select id="f-status"><option value="">Alle</option>${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}" ${k === f.status ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>
        <button class="btn" id="f-apply">Filtern</button>
        <button class="btn btn-ghost" id="f-reset">Zurücksetzen</button>
      </div>
    </div>
    <div class="card" style="padding:0;overflow:hidden">
      <div class="card-head" style="padding:14px 16px 0"><h2>${data.total} Standorte</h2><span class="muted small">Seite ${data.page} von ${pages}</span></div>
      <div id="bulk-bar" class="toolbar hidden" style="padding:12px 16px">
        <strong id="bulk-count" class="small"></strong>
        <label>Status setzen<select id="bulk-status"><option value="">–</option>${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Nächste Prüfung<input type="date" id="bulk-next"></label>
        <label>Kategorie<select id="bulk-cat"><option value="">–</option>${state.categories.map(c => `<option value="${c.id}">${esc(c.name_de)}</option>`).join('')}</select></label>
        <button class="btn btn-primary btn-sm" id="bulk-apply">Auf Auswahl anwenden</button>
      </div>
      <div class="table-wrap" style="border:0;border-radius:0">
        <table>
          <thead><tr><th style="width:34px"><input type="checkbox" id="check-all"></th><th>Name</th><th>Stadt</th><th>Kategorie</th><th>Prüfstatus</th><th>Letzte Prüfung</th><th>Nächste Prüfung</th><th></th></tr></thead>
          <tbody>
            ${data.items.map(l => `<tr class="clickable" data-id="${l.id}">
              <td><input type="checkbox" class="row-check" value="${l.id}"></td>
              <td><strong>${esc(l.name)}</strong>${l.isDemo ? ' <span class="badge badge-demo">Demo</span>' : ''}<div class="muted small">${esc(l.street || '')}</div></td>
              <td>${esc(l.city)}</td>
              <td>${esc(l.categoryName)}</td>
              <td>${badge(l.status)}</td>
              <td class="mono">${fmtDate(l.lastCheckAt)}</td>
              <td class="mono">${fmtDate(l.nextCheckAt)}</td>
              <td class="actions"><a class="btn btn-sm" href="#/locations/${l.id}">Bearbeiten</a></td>
            </tr>`).join('') || '<tr><td colspan="8" class="muted" style="padding:24px">Keine Standorte gefunden.</td></tr>'}
          </tbody>
        </table>
      </div>
      <div class="toolbar" style="padding:12px 16px;justify-content:flex-end">
        <button class="btn btn-sm" id="prev-page" ${data.page <= 1 ? 'disabled' : ''}>Zurück</button>
        <button class="btn btn-sm" id="next-page" ${data.page >= pages ? 'disabled' : ''}>Weiter</button>
      </div>
    </div>`;

  const apply = () => {
    const q = new URLSearchParams({
      q: $('#f-q').value, city: $('#f-city').value, category: $('#f-category').value,
      status: $('#f-status').value, page: '1',
    });
    location.hash = `#/locations?${q}`;
  };
  $('#f-apply').addEventListener('click', apply);
  $('#f-q').addEventListener('keydown', e => { if (e.key === 'Enter') apply(); });
  ['#f-city', '#f-category', '#f-status'].forEach(s => $(s).addEventListener('change', apply));
  $('#f-reset').addEventListener('click', () => { location.hash = '#/locations'; });
  $('#prev-page').addEventListener('click', () => { const q = new URLSearchParams({ ...f, page: String(data.page - 1) }); location.hash = `#/locations?${q}`; });
  $('#next-page').addEventListener('click', () => { const q = new URLSearchParams({ ...f, page: String(data.page + 1) }); location.hash = `#/locations?${q}`; });

  const updateBulk = () => {
    const ids = [...document.querySelectorAll('.row-check:checked')].map(c => c.value);
    $('#bulk-bar').classList.toggle('hidden', ids.length === 0);
    $('#bulk-count').textContent = `${ids.length} ausgewählt`;
  };
  document.querySelectorAll('.row-check').forEach(c => c.addEventListener('change', updateBulk));
  $('#check-all').addEventListener('change', e => {
    document.querySelectorAll('.row-check').forEach(c => { c.checked = e.target.checked; });
    updateBulk();
  });
  document.querySelectorAll('tr.clickable').forEach(tr => tr.addEventListener('click', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'A' || e.target.tagName === 'BUTTON') return;
    location.hash = `#/locations/${tr.dataset.id}`;
  }));
  $('#bulk-apply').addEventListener('click', async () => {
    const ids = [...document.querySelectorAll('.row-check:checked')].map(c => Number(c.value));
    const patch = {};
    if ($('#bulk-status').value) patch.status = $('#bulk-status').value;
    if ($('#bulk-next').value) patch.nextCheckAt = $('#bulk-next').value;
    if ($('#bulk-cat').value) patch.categoryId = Number($('#bulk-cat').value);
    if (!Object.keys(patch).length) { toast('Bitte zuerst eine Änderung auswählen.', true); return; }
    if (patch.status && !['verified', 'pending', 'disabled'].includes(patch.status)) { toast('Freigaben bitte einzeln mit Prüfnotiz erteilen.', true); return; }
    const ok = await confirmDialog({ title: `${ids.length} Standorte ändern?`, text: 'Die Änderung wird sofort gespeichert und protokolliert.' });
    if (!ok) return;
    try {
      await api('/api/v1/admin/locations/bulk', { method: 'POST', body: { ids, patch } });
      toast(`${ids.length} Standorte aktualisiert.`);
      renderLocations(params);
    } catch (e) { toast(e.message, true); }
  });

  $('#csv-export').addEventListener('click', () => {
    const q = new URLSearchParams({ q: f.q, city: f.city, category: f.category, status: f.status });
    window.location.href = `/api/v1/admin/locations/export.csv?${q}`;
  });
  $('#csv-import').addEventListener('click', () => openImportDialog(params));
  $('#xlsx-export').addEventListener('click', () => {
    const q = new URLSearchParams({ q: f.q, city: f.city, category: f.category, status: f.status, type: 'locations' });
    window.location.href = `/api/v1/admin/export.xlsx?${q}`;
  });
  $('#xlsx-import').addEventListener('click', () => openExcelImportDialog(params));
}

function openImportDialog(params) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal">
    <h2>CSV-Import</h2>
    <p class="muted small">Spalten: Nr, Name, Kategorie, Stadt, Land, Strasse, PLZ, Breitengrad, Laengengrad, Pruefstatus, Letzte_Pruefung, Naechste_Pruefung, Alkohol, Schweinefleisch, Zertifikat, Zertifizierer, Zertifikat_Nr, Zertifikat_gueltig_bis, Zertifikat_geprueft_von, Quelle, Quelle_URL, Oeffnungszeiten, Interne_Notizen. Trennzeichen Semikolon oder Komma.
      Zuordnung: Standort-ID in der Spalte Nr, sonst Strasse + Hausnummer und Stadt/PLZ, sonst Name + Stadt ohne Adressabweichung. Mehrdeutige Treffer werden als Konflikt gemeldet und nicht geschrieben.</p>
    <input type="file" id="csv-file" accept=".csv,text/csv">
    <div id="import-result" class="small"></div>
    <div class="modal-actions"><button class="btn" id="import-cancel">Schließen</button><button class="btn btn-primary" id="import-run" disabled>Importieren</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; };
  let csvText = '';
  root.querySelector('#import-cancel').addEventListener('click', close);
  root.querySelector('#csv-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    csvText = await file.text();
    try {
      const preview = await api('/api/v1/admin/locations/import', { method: 'POST', body: { csv: csvText, dryRun: true } });
      root.querySelector('#import-result').innerHTML = importSummaryHtml(preview);
      root.querySelector('#import-run').disabled = false;
    } catch (err) {
      root.querySelector('#import-result').innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    }
  });
  root.querySelector('#import-run').addEventListener('click', async () => {
    try {
      const res = await api('/api/v1/admin/locations/import', { method: 'POST', body: { csv: csvText } });
      root.querySelector('#import-result').innerHTML = `<p><strong>Import abgeschlossen.</strong></p>` + importSummaryHtml(res);
      root.querySelector('#import-run').disabled = true;
      toast(`Import fertig: ${res.created} neu, ${res.updated} aktualisiert, ${res.conflictCount || 0} Konflikte.`, (res.conflictCount || 0) > 0);
      renderLocations(params);
    } catch (err) { toast(err.message, true); }
  });
}

/* ---------------- checks ---------------- */
async function renderChecks() {
  activeNav('checks');
  setTitle('Prüfungen', '');
  const data = await api('/api/v1/admin/locations?due=1&perPage=100');
  $('#view').innerHTML = `
    <div class="card">
      <div class="card-head"><h2>Fällige und anstehende Prüfungen</h2><span class="muted small">${data.total} Standorte</span></div>
      <p class="muted small">Die Liste zeigt geprüfte Standorte, deren nächste Prüfung erreicht oder überschritten ist, sowie Standorte mit Status „erneute Prüfung“.</p>
      <div class="table-wrap">
        <table><thead><tr><th>Standort</th><th>Stadt</th><th>Status</th><th>Letzte Prüfung</th><th>Fällig</th><th></th></tr></thead><tbody>
          ${data.items.map(l => `<tr><td><strong>${esc(l.name)}</strong></td><td>${esc(l.city)}</td><td>${badge(l.status)}</td><td class="mono">${fmtDate(l.lastCheckAt)}</td><td class="mono">${fmtDate(l.nextCheckAt)}</td>
            <td class="actions"><a class="btn btn-sm" href="#/locations/${l.id}">Prüfen</a></td></tr>`).join('') || '<tr><td colspan="6" class="muted" style="padding:24px">Nichts fällig. Alle Prüfungen sind aktuell.</td></tr>'}
        </tbody></table>
      </div>
    </div>`;
}

/* ---------------- location editor ---------------- */
let hoursState = [];
let pickMap = null;
let pickMarker = null;

function triValue(v) { return v === null || v === undefined ? '' : (v ? 'true' : 'false'); }

function fieldInput(label, fieldName, value, opts = {}) {
  const type = opts.type || 'text';
  if (type === 'select') {
    return `<label>${esc(label)}<select data-field="${fieldName}">${opts.options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(value ?? '') ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select></label>`;
  }
  if (type === 'textarea') return `<label class="full">${esc(label)}<textarea data-field="${fieldName}" rows="${opts.rows || 3}">${esc(value ?? '')}</textarea></label>`;
  return `<label>${esc(label)}<input type="${type}" data-field="${fieldName}" value="${esc(value ?? '')}" ${opts.placeholder ? `placeholder="${esc(opts.placeholder)}"` : ''} ${opts.step ? `step="${opts.step}"` : ''}></label>`;
}

function renderHours() {
  const box = $('#hours-box');
  if (!box) return;
  box.innerHTML = WEEKDAY_ORDER.map(day => {
    const rows = hoursState.filter(h => h.weekday === day);
    return `<div class="hours-row"><span class="day">${WEEKDAYS[day]}</span>
      ${rows.length ? rows.map((h, i) => `<span class="range">
        <input type="time" value="${esc(h.open)}" data-hours-day="${day}" data-hours-idx="${hoursState.indexOf(h)}" data-hours-key="open">
        <span>–</span>
        <input type="time" value="${esc(h.close)}" data-hours-day="${day}" data-hours-idx="${hoursState.indexOf(h)}" data-hours-key="close">
        <button type="button" class="btn btn-sm btn-ghost" data-hours-remove="${hoursState.indexOf(h)}">×</button></span>`).join('')
      : '<span class="muted small">geschlossen</span>'}
      <button type="button" class="btn btn-sm" data-hours-add="${day}">+ Zeit</button></div>`;
  }).join('');
  box.querySelectorAll('[data-hours-add]').forEach(b => b.addEventListener('click', () => {
    hoursState.push({ weekday: Number(b.dataset.hoursAdd), open: '11:00', close: '22:00' });
    renderHours();
  }));
  box.querySelectorAll('[data-hours-remove]').forEach(b => b.addEventListener('click', () => {
    hoursState.splice(Number(b.dataset.hoursRemove), 1);
    renderHours();
  }));
  box.querySelectorAll('[data-hours-key]').forEach(inp => inp.addEventListener('change', () => {
    const idx = Number(inp.dataset.hoursIdx);
    if (hoursState[idx]) hoursState[idx][inp.dataset.hoursKey] = inp.value;
  }));
}

function initPickMap(lat, lng) {
  const el = $('#pickmap');
  if (!el || !window.L) return;
  if (pickMap) { pickMap.remove(); pickMap = null; }
  pickMap = L.map(el, { center: [lat, lng], zoom: 15, scrollWheelZoom: true });
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap-Mitwirkende' }).addTo(pickMap);
  pickMarker = L.marker([lat, lng], { draggable: true }).addTo(pickMap);
  const sync = (la, ln) => {
    document.querySelector('[data-field=lat]').value = la.toFixed(6);
    document.querySelector('[data-field=lng]').value = ln.toFixed(6);
  };
  pickMarker.on('dragend', () => { const p = pickMarker.getLatLng(); sync(p.lat, p.lng); });
  pickMap.on('click', e => { pickMarker.setLatLng(e.latlng); sync(e.latlng.lat, e.latlng.lng); });
  setTimeout(() => pickMap.invalidateSize(), 120);
}

async function renderLocationEditor(id) {
  activeNav('locations');
  const isNew = id === 'new';
  const data = isNew ? null : await api(`/api/v1/admin/locations/${id}`);
  const l = data ? data.location : {
    name: '', categoryId: state.categories[0] ? state.categories[0].id : null, cuisine: '', description: '', street: '', postalCode: '',
    city: '', country: 'DE', lat: 52.52, lng: 13.405, phone: '', website: '', instagram: '', facebook: '', tiktok: '',
    status: 'pending', lastCheckAt: '', nextCheckAt: '', internalNotes: '', certName: '', certIssuer: '', certNumber: '',
    certValidUntil: '', certCheckedBy: '', certPublic: true, servesAlcohol: null, servesPork: null, slaughterMethod: '', priceRange: '', isDemo: false,
    source: '', sourceUrl: '', openingHours: [], images: [], photoCount: 0, openTickets: 0,
  };
  hoursState = (l.openingHours || []).map(h => ({ weekday: h.weekday, open: h.open, close: h.close }));
  setTitle(isNew ? 'Neuer Standort' : l.name, isNew ? '<button class="btn btn-primary" id="btn-save">Standort anlegen</button>' : `
    <button class="btn" id="btn-recheck">Erneute Prüfung</button>
    <button class="btn" id="btn-disable">Deaktivieren</button>
    <button class="btn btn-primary" id="btn-verify">Prüfen &amp; freigeben</button>
    <button class="btn btn-primary" id="btn-save">Speichern</button>`);

  $('#view').innerHTML = `
    <div class="grid grid-2" style="grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)">
      <div class="grid">
        <div class="card">
          <div class="card-head"><h2>Basisdaten</h2>${isNew ? '<span class="badge badge-pending">Neu, noch nicht freigegeben</span>' : badge(l.status)}</div>
          <div class="form-grid">
            ${fieldInput('Name *', 'name', l.name)}
            ${fieldInput('Kategorie *', 'categoryId', l.categoryId, { type: 'select', options: state.categories.map(c => ({ value: c.id, label: c.name_de })) })}
            ${fieldInput('Küchenrichtung', 'cuisine', l.cuisine)}
            ${fieldInput('Preisniveau', 'priceRange', l.priceRange, { type: 'select', options: [{ value: '', label: 'unbekannt' }, { value: '€', label: '€ günstig' }, { value: '€€', label: '€€ mittel' }, { value: '€€€', label: '€€€ gehoben' }] })}
            ${fieldInput('Beschreibung', 'description', l.description, { type: 'textarea', rows: 3 })}
            ${fieldInput('Quelle der Angaben', 'source', l.source, { type: 'select', options: [
              { value: '', label: 'nicht angegeben' },
              { value: 'OpenStreetMap', label: 'OpenStreetMap' },
              { value: 'Website des Betriebs', label: 'Website des Betriebs' },
              { value: 'Telefonat', label: 'Telefonat' },
              { value: 'Besuch vor Ort', label: 'Besuch vor Ort' },
              { value: 'Betreiber bestätigt', label: 'Betreiber bestätigt' },
              { value: 'App-Meldung', label: 'App-Meldung' },
            ] })}
            ${fieldInput('Quelle-Link (optional)', 'sourceUrl', l.sourceUrl, { placeholder: 'https://…' })}
          </div>
          <p class="muted small" style="margin-top:10px">Die Quelle steht im Admin und in der App unter den Angaben. Sie ist der Nachweis, woher Name, Adresse und Zeiten stammen.</p>
        </div>
        <div class="card">
          <div class="card-head"><h2>Adresse und Position</h2><span class="muted small">Klick in die Karte setzt den Pin</span></div>
          <div class="form-grid">
            ${fieldInput('Straße und Hausnummer', 'street', l.street)}
            ${fieldInput('PLZ', 'postalCode', l.postalCode)}
            ${fieldInput('Stadt *', 'city', l.city)}
            ${fieldInput('Land', 'country', l.country || 'DE')}
            ${fieldInput('Breitengrad *', 'lat', l.lat, { step: '0.000001' })}
            ${fieldInput('Längengrad *', 'lng', l.lng, { step: '0.000001' })}
            <label class="full">Adresse suchen (OpenStreetMap)
              <span class="range"><input id="geo-q" placeholder="z. B. Sonnenallee 1, Berlin"><button type="button" class="btn" id="geo-go">Suchen</button></span>
            </label>
          </div>
          <div id="pickmap" style="margin-top:12px"></div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Öffnungszeiten</h2><span class="muted small">Zeiten über Mitternacht: Ende kleiner als Beginn eintragen</span></div>
          <div id="hours-box"></div>
        </div>
        <div class="card">
          <div class="card-head"><h2>Kontakt und Links</h2></div>
          <div class="form-grid">
            ${fieldInput('Telefon', 'phone', l.phone)}
            ${fieldInput('Website', 'website', l.website)}
            ${fieldInput('Instagram', 'instagram', l.instagram)}
            ${fieldInput('Facebook', 'facebook', l.facebook)}
            ${fieldInput('TikTok', 'tiktok', l.tiktok)}
          </div>
        </div>
        ${isNew ? '' : `<div class="card">
          <div class="card-head"><h2>Bilder</h2><span class="muted small">JPG, PNG, WEBP, GIF bis 4 MB</span></div>
          <div class="thumbs" id="thumbs">
            ${l.logoUrl ? `<div class="thumb"><img src="${esc(l.logoUrl)}" alt="Logo"><button data-logo-del="1">×</button></div>` : ''}
            ${(l.images || []).map(img => `<div class="thumb"><img src="${esc(img.url)}" alt="Bild"><button data-img-del="${img.id}">×</button></div>`).join('')}
          </div>
          <div class="toolbar" style="margin-top:12px">
            <label class="grow">Bild hinzufügen<input type="file" id="img-file" accept="image/png,image/jpeg,image/webp,image/gif"></label>
            <label style="align-self:center">als Logo<input type="checkbox" id="img-as-logo" style="width:auto"></label>
          </div>
        </div>`}
      </div>
      <div class="grid">
        <div class="card">
          <div class="card-head"><h2>Halal-Prüfung</h2></div>
          <div class="form-grid">
            ${fieldInput('Status', 'statusView', l.status, { type: 'select', options: Object.entries(STATUS_LABEL).map(([v, lb]) => ({ value: v, label: lb })) })}
            ${fieldInput('Letzte Prüfung', 'lastCheckAt', l.lastCheckAt, { type: 'date' })}
            ${fieldInput('Nächste Prüfung', 'nextCheckAt', l.nextCheckAt, { type: 'date' })}
            ${fieldInput('Zertifikat (Name)', 'certName', l.certName)}
            ${fieldInput('Zertifizierer', 'certIssuer', l.certIssuer)}
            ${fieldInput('Zertifikat-Nr.', 'certNumber', l.certNumber)}
            ${fieldInput('Gültig bis', 'certValidUntil', l.certValidUntil, { type: 'date' })}
            ${fieldInput('Zertifikat geprüft von', 'certCheckedBy', l.certCheckedBy, { placeholder: 'Name oder Stelle' })}
            ${fieldInput('Zertifikat öffentlich zeigen', 'certPublic', triValue(l.certPublic), { type: 'select', options: [{ value: 'true', label: 'ja' }, { value: 'false', label: 'nein' }] })}
            ${fieldInput('Alkohol im Angebot', 'servesAlcohol', triValue(l.servesAlcohol), { type: 'select', options: [{ value: '', label: 'unbekannt' }, { value: 'false', label: 'nein' }, { value: 'true', label: 'ja' }] })}
            ${fieldInput('Schweinefleisch im Angebot', 'servesPork', triValue(l.servesPork), { type: 'select', options: [{ value: '', label: 'unbekannt' }, { value: 'false', label: 'nein' }, { value: 'true', label: 'ja' }] })}
            ${fieldInput('Schlachtung (Fleisch)', 'slaughterMethod', l.slaughterMethod || '', { type: 'select', options: [{ value: '', label: 'unbekannt' }, { value: 'unstunned', label: 'ohne Betäubung' }, { value: 'stunned', label: 'mit Betäubung' }, { value: 'mixed', label: 'beides im Angebot' }, { value: 'no_meat', label: 'kein Fleisch' }] })}
            ${fieldInput('Demo-Datensatz', 'isDemo', triValue(!!l.isDemo), { type: 'select', options: [{ value: 'false', label: 'nein' }, { value: 'true', label: 'ja' }] })}
            ${fieldInput('Interne Notizen (nicht öffentlich)', 'internalNotes', l.internalNotes, { type: 'textarea', rows: 6 })}
          </div>
          <p class="muted small" style="margin-top:10px">Der Prüfstatus wird über die Knöpfe oben geändert und dabei mit Notiz protokolliert. Nur „Geprüft“ erscheint in der App.</p>
        </div>
        ${isNew ? '' : `<div class="card">
          <div class="card-head"><h2>Verlauf</h2></div>
          <div class="small">${(data.history || []).map(h => `<div style="padding:6px 0;border-bottom:1px solid var(--line)"><strong>${esc(h.action)}</strong> · ${fmtDateTime(h.created_at)}<div class="muted">${esc(h.user_email || 'System')}${h.detail ? ' · ' + esc(h.detail) : ''}</div></div>`).join('') || '<span class="muted">Noch keine Einträge.</span>'}</div>
        </div>`}
      </div>
    </div>`;

  renderHours();
  initPickMap(Number(l.lat), Number(l.lng));
  $('#geo-go').addEventListener('click', async () => {
    const q = $('#geo-q').value.trim();
    if (!q) return;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=de,at,ch&q=${encodeURIComponent(q)}`);
      const arr = await res.json();
      if (!arr.length) { toast('Adresse nicht gefunden.', true); return; }
      const lat = Number(arr[0].lat); const lng = Number(arr[0].lon);
      document.querySelector('[data-field=lat]').value = lat.toFixed(6);
      document.querySelector('[data-field=lng]').value = lng.toFixed(6);
      if (pickMap) { pickMap.setView([lat, lng], 16); pickMarker.setLatLng([lat, lng]); }
      toast('Position übernommen.');
    } catch { toast('Adresssuche nicht erreichbar.', true); }
  });

  if (!isNew) {
    const delImage = async url => {
      const img = (l.images || []).find(i => i.url === url);
      if (!img) return;
      await api(`/api/v1/admin/locations/${l.id}/images/${img.id}`, { method: 'DELETE' });
      renderLocationEditor(l.id);
    };
    document.querySelectorAll('[data-img-del]').forEach(b => b.addEventListener('click', () => delImage(b.closest('.thumb').querySelector('img').src)));
    const logoDel = document.querySelector('[data-logo-del]');
    if (logoDel) logoDel.addEventListener('click', async () => {
      await api(`/api/v1/admin/locations/${l.id}`, { method: 'PATCH', body: { logoUrl: '' } });
      renderLocationEditor(l.id);
    });
    const imgFile = $('#img-file');
    if (imgFile) imgFile.addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      if (file.size > 4 * 1024 * 1024) { toast('Bild größer als 4 MB.', true); return; }
      const dataBase64 = await new Promise(resolve => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.readAsDataURL(file); });
      try {
        await api(`/api/v1/admin/locations/${l.id}/images`, { method: 'POST', body: { filename: file.name, dataBase64, asLogo: $('#img-as-logo').checked } });
        toast('Bild hochgeladen.');
        renderLocationEditor(l.id);
      } catch (err) { toast(err.message, true); }
    });
  }
  $('#btn-save').addEventListener('click', () => saveLocation(l.id, isNew));
  if (!isNew) {
    $('#btn-verify').addEventListener('click', () => changeStatus(l.id, 'verified'));
    $('#btn-recheck').addEventListener('click', () => changeStatus(l.id, 'recheck'));
    $('#btn-disable').addEventListener('click', () => changeStatus(l.id, 'disabled'));
  }
}

function collectLocation() {
  const get = k => { const el = document.querySelector(`[data-field="${k}"]`); return el ? el.value : ''; };
  const tri = v => (v === 'true' ? true : v === 'false' ? false : null);
  return {
    name: get('name'), categoryId: Number(get('categoryId')), cuisine: get('cuisine'), description: get('description'),
    priceRange: get('priceRange'), street: get('street'), postalCode: get('postalCode'), city: get('city'),
    country: get('country'), lat: Number(get('lat')), lng: Number(get('lng')), phone: get('phone'), website: get('website'),
    instagram: get('instagram'), facebook: get('facebook'), tiktok: get('tiktok'),
    lastCheckAt: get('lastCheckAt'), nextCheckAt: get('nextCheckAt'),
    certName: get('certName'), certIssuer: get('certIssuer'), certNumber: get('certNumber'),
    certValidUntil: get('certValidUntil'), certPublic: get('certPublic') === 'true',
    certCheckedBy: get('certCheckedBy'), source: get('source'), sourceUrl: get('sourceUrl'),
    servesAlcohol: tri(get('servesAlcohol')), servesPork: tri(get('servesPork')), slaughterMethod: get('slaughterMethod') || null,
    isDemo: get('isDemo') === 'true', internalNotes: get('internalNotes'),
    openingHours: hoursState.map(h => ({ weekday: h.weekday, open: h.open, close: h.close })),
  };
}

async function saveLocation(id, isNew) {
  const body = collectLocation();
  try {
    if (isNew) {
      const res = await api('/api/v1/admin/locations', { method: 'POST', body });
      toast('Standort angelegt. Jetzt prüfen und freigeben.');
      location.hash = `#/locations/${res.location.id}`;
    } else {
      await api(`/api/v1/admin/locations/${id}`, { method: 'PATCH', body });
      toast('Gespeichert.');
      renderLocationEditor(String(id));
    }
  } catch (e) {
    const fields = (e.data && e.data.fields) || {};
    document.querySelectorAll('.field-error').forEach(el => el.classList.remove('field-error'));
    Object.keys(fields).forEach(k => {
      const el = document.querySelector(`[data-field="${k}"]`);
      if (el) el.classList.add('field-error');
    });
    toast(Object.keys(fields).length ? `${e.message} ${Object.values(fields).join(' ')}` : e.message, true);
  }
}

async function changeStatus(id, status) {
  const labels = { verified: 'Prüfen & freigeben', recheck: 'Erneute Prüfung anfordern', disabled: 'Standort deaktivieren' };
  const res = await confirmDialog({
    title: labels[status],
    text: status === 'verified' ? 'Der Standort wird sofort in der App sichtbar. Die Prüfnotiz wird intern gespeichert.' : 'Der Standort wird aus der App genommen. Die Notiz wird intern gespeichert.',
    confirmLabel: labels[status], danger: status === 'disabled', withNote: true, noteLabel: 'Prüfnotiz (Pflicht)',
  });
  if (!res) return;
  if (!res.note) { toast('Bitte eine Prüfnotiz eintragen.', true); return; }
  try {
    await api(`/api/v1/admin/locations/${id}/status`, { method: 'POST', body: { status, note: res.note } });
    toast('Prüfstatus aktualisiert.');
    renderLocationEditor(String(id));
  } catch (e) { toast(e.message, true); }
}

/* ---------------- Übersicht aller Geschäfte ---------------- */
const TICKET_KIND = { closed: 'geschlossen', change: 'Änderung', new: 'neu eröffnet', add: 'hinzufügen' };
const TICKET_STATUS = { new: 'neu', in_progress: 'in Arbeit', done: 'erledigt', rejected: 'abgelehnt' };

async function renderShops() {
  activeNav('shops');
  setTitle('Alle Geschäfte', `
    <button class="btn" id="shops-xlsx">Excel exportieren</button>
    <button class="btn" id="shops-import">Excel importieren</button>
    <button class="btn" id="shops-photos">Fotos als ZIP</button>
    <a class="btn btn-primary" href="#/locations/new">+ Standort</a>`);
  const data = await api('/api/v1/admin/overview');
  const s = data.summary;
  const rows = data.locations;
  $('#view').innerHTML = `
    <div class="grid grid-4">
      <div class="stat accent"><div class="label">Geschäfte gesamt</div><div class="value">${s.total}</div><div class="hint">${s.published} in der App sichtbar</div></div>
      <div class="stat"><div class="label">Prüfung ausstehend</div><div class="value">${s.pending}</div><div class="hint">${s.recheck} zur Nachprüfung</div></div>
      <div class="stat"><div class="label">Mit Fotos</div><div class="value">${s.withPhotos}</div><div class="hint">${s.total - s.withPhotos} ohne Bild</div></div>
      <div class="stat"><div class="label">Offene Meldungen</div><div class="value">${s.openTickets}</div><div class="hint"><a href="#/reports">Meldungen ansehen</a></div></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Alle Geschäfte</h2><span class="muted small">${s.withSource} mit Quelle · ${s.withCertificate} mit Zertifikat</span></div>
      <div class="toolbar">
        <label class="grow">Suche<input id="shops-q" placeholder="Name, Stadt, Quelle"></label>
        <label>Status<select id="shops-status"><option value="">Alle</option>${Object.entries(STATUS_LABEL).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Quelle<select id="shops-source"><option value="">Alle</option>${[...new Set(rows.map(r => r.source).filter(Boolean))].map(v => `<option>${esc(v)}</option>`).join('')}<option value="__none">nicht angegeben</option></select></label>
        <span class="muted small" id="shops-count"></span>
      </div>
      <div class="table-wrap" style="border:0">
        <table>
          <thead><tr><th>Geschäft</th><th>Stadt</th><th>Kategorie</th><th>Prüfstatus</th><th>Quelle</th><th>Zertifikat</th><th>Fotos</th><th>Meldungen</th><th title="Öffnen der Kurzansicht über den Pin, nur mit Einwilligung gezählt">Schnellansicht</th><th>Letzte Prüfung</th><th></th></tr></thead>
          <tbody id="shops-body"></tbody>
        </table>
      </div>
      <p class="muted small" style="padding:0 16px 14px">Schnellansicht: wie oft die Kurzansicht eines Standorts geöffnet wurde (Tippen auf den Pin auf der Karte).
        Sie wird an einer Stelle in der App gezählt, nur wenn die Nutzer den Nutzungszahlen zugestimmt haben, und ist nicht öffentlich.
        Dieselbe Zahl steht in der Statistik, dort für den gewählten Zeitraum.</p>
    </div>`;

  const body = $('#shops-body');
  const paint = () => {
    const q = $('#shops-q').value.trim().toLowerCase();
    const status = $('#shops-status').value;
    const source = $('#shops-source').value;
    const filtered = rows.filter(r => {
      if (status && r.status !== status) return false;
      if (source === '__none' && r.source) return false;
      if (source && source !== '__none' && r.source !== source) return false;
      if (!q) return true;
      return [r.name, r.city, r.street, r.source, r.category_name, r.cert_name].some(v => String(v || '').toLowerCase().includes(q));
    });
    $('#shops-count').textContent = `${filtered.length} von ${rows.length}`;
    body.innerHTML = filtered.map(r => `<tr>
      <td><strong>${esc(r.name)}</strong>${r.is_demo ? ' <span class="badge badge-demo">Demo</span>' : ''}<div class="muted small">${esc(r.street || '')}</div></td>
      <td>${esc(r.city)}</td>
      <td>${esc(r.category_name)}</td>
      <td>${badge(r.status)}</td>
      <td>${r.source ? esc(r.source) : '<span class="muted">–</span>'}${r.source_url ? ` <a href="${esc(r.source_url)}" target="_blank" rel="noopener">Link</a>` : ''}</td>
      <td>${r.cert_name ? `${esc(r.cert_name)}<div class="muted small">${r.cert_valid_until ? 'bis ' + esc(r.cert_valid_until) : 'ohne Datum'}${r.cert_checked_by ? ' · geprüft von ' + esc(r.cert_checked_by) : ''}</div>` : '<span class="muted">–</span>'}</td>
      <td class="mono">${r.photo_count}</td>
      <td>${r.open_tickets > 0 ? `<a href="#/reports">${r.open_tickets} offen</a>` : '<span class="muted">0</span>'}</td>
      <td class="mono">${r.preview_total || 0}${r.preview_30d ? `<div class="muted small">30 T.: ${r.preview_30d}</div>` : ''}</td>
      <td class="mono">${fmtDate(r.last_check_at)}</td>
      <td class="actions"><a class="btn btn-sm" href="#/locations/${r.id}">Bearbeiten</a></td>
    </tr>`).join('') || '<tr><td colspan="11" class="muted" style="padding:24px">Keine Geschäfte gefunden.</td></tr>';
  };
  ['#shops-q', '#shops-status', '#shops-source'].forEach(sel => $(sel).addEventListener('input', paint));
  paint();
  $('#shops-xlsx').addEventListener('click', () => { window.location.href = '/api/v1/admin/export.xlsx?type=locations'; });
  $('#shops-import').addEventListener('click', () => openExcelImportDialog(null, () => renderShops()));
  $('#shops-photos').addEventListener('click', () => openPhotoImportDialog(() => renderShops()));
}

/// Einheitliche Zusammenfassung für Import-Vorschau und Ergebnis, inklusive Konflikten.
function importSummaryHtml(res) {
  const conflicts = res.conflicts || [];
  return `<p>${res.dryRun ? 'Vorschau' : 'Ergebnis'}: <strong>${res.created}</strong> neu, <strong>${res.updated}</strong> aktualisiert,
      <strong>${res.skipped}</strong> übersprungen, <strong>${res.conflictCount || conflicts.length}</strong> Konflikte (nicht geschrieben).</p>
    ${conflicts.length ? `<p class="small"><strong>Konflikte:</strong></p><ul class="small" style="max-height:220px;overflow:auto">${conflicts.slice(0, 40).map(c => `<li>Zeile ${c.row}${c.name ? ' · ' + esc(c.name) + (c.city ? ', ' + esc(c.city) : '') : ''}: ${esc(c.reason)}</li>`).join('')}</ul>` : ''}
    ${res.errors && res.errors.length ? `<ul class="small">${res.errors.slice(0, 10).map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
}

/* ---------------- Excel-Import ---------------- */
function openExcelImportDialog(params, after) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal">
    <h2>Excel-Import</h2>
    <p class="muted small">Datei mit dem Blatt „Standorte“ (so wie beim Export). Pflicht sind die Spalten <strong>Name</strong> und <strong>Stadt</strong>.
      Optional: Kategorie, Land, Strasse, PLZ, Breitengrad, Laengengrad, Telefon, Website, Kueche, Beschreibung, Pruefstatus,
      Quelle, Quelle_URL, Zertifikat, Zertifizierer, Zertifikat_Nr, Zertifikat_gueltig_bis, Zertifikat_geprueft_von, Oeffnungszeiten, Interne_Notizen.</p>
    <p class="muted small">Zuordnung: Steht in der Spalte <strong>Nr</strong> eine Standort-ID, zählt nur diese. Ohne Nr entscheidet die Adresse
      (Strasse + Hausnummer und Stadt oder PLZ). Nur wenn die Adresse fehlt, wird über Name und Stadt zugeordnet – und nur, solange die
      gespeicherte Adresse nicht abweicht. Mehrdeutige Treffer und abweichende Adressen werden als Konflikt gelistet und <strong>nicht</strong> geschrieben.</p>
    <input type="file" id="xlsx-file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet">
    <div id="xlsx-result" class="small"></div>
    <div class="modal-actions"><button class="btn" id="xlsx-cancel">Schließen</button><button class="btn btn-primary" id="xlsx-run" disabled>Importieren</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; };
  let base64 = '';
  root.querySelector('#xlsx-cancel').addEventListener('click', close);
  root.querySelector('#xlsx-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    base64 = await new Promise(resolve => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result).replace(/^data:[^;]+;base64,/, '')); fr.readAsDataURL(file); });
    try {
      const preview = await api('/api/v1/admin/locations/import.xlsx', { method: 'POST', body: { dataBase64: base64, dryRun: true } });
      root.querySelector('#xlsx-result').innerHTML = importSummaryHtml(preview);
      root.querySelector('#xlsx-run').disabled = false;
    } catch (err) {
      root.querySelector('#xlsx-result').innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    }
  });
  root.querySelector('#xlsx-run').addEventListener('click', async () => {
    try {
      const res = await api('/api/v1/admin/locations/import.xlsx', { method: 'POST', body: { dataBase64: base64 } });
      root.querySelector('#xlsx-result').innerHTML = `<p><strong>Import abgeschlossen.</strong></p>` + importSummaryHtml(res);
      root.querySelector('#xlsx-run').disabled = true;
      toast(`Import fertig: ${res.created} neu, ${res.updated} aktualisiert, ${res.conflictCount || 0} Konflikte.`, (res.conflictCount || 0) > 0);
      if (after) after(); else renderLocations(params || new URLSearchParams());
    } catch (err) { toast(err.message, true); }
  });
}

/* ---------------- Fotos als ZIP ---------------- */
const PHOTO_STATUS_LABEL = { added: 'hinzugefügt', replaced: 'ersetzt', skipped: 'übersprungen', info: 'gelesen' };

function openPhotoImportDialog(after) {
  const root = $('#modal-root');
  root.innerHTML = `<div class="modal-backdrop"><div class="modal" style="max-width:760px">
    <h2>Fotos als ZIP</h2>
    <p class="muted small">ZIP mit Bildern. Formate: JPG, PNG, WEBP, GIF, BMP, je bis 4 MB. Andere Formate (HEIC, AVIF, TIFF, PDF, SVG) werden nicht übernommen und einzeln mit Grund gemeldet.</p>
    <p class="muted small">Zuordnung: Tabelle <code>fotos.xlsx</code> oder <code>fotos.csv</code> mit den Spalten <strong>Datei</strong> und <strong>Standort</strong> (Nummer oder Name oder Name|Stadt),
      sonst die Standort-Nummer am Anfang des Dateinamens (<code>12-foto.jpg</code>), sonst der Dateiname als Name des Ladens. Ist der Name mehrdeutig, wird nichts zugeordnet.</p>
    <div class="form-grid" style="margin:12px 0">
      <label>Was soll mit vorhandenen Fotos passieren?
        <select id="zip-mode">
          <option value="append">Hinzufügen – vorhandene Fotos bleiben</option>
          <option value="replace">Ersetzen – vorhandene Fotos des Ladens werden gelöscht</option>
        </select>
      </label>
    </div>
    <input type="file" id="zip-file" accept=".zip,application/zip">
    <div id="zip-result" class="small"></div>
    <div class="modal-actions"><button class="btn" id="zip-cancel">Schließen</button><button class="btn btn-primary" id="zip-run" disabled>Importieren</button></div>
  </div></div>`;
  const close = () => { root.innerHTML = ''; };
  let base64 = '';
  const resultBox = () => root.querySelector('#zip-result');
  const mode = () => root.querySelector('#zip-mode').value;

  const runPreview = async () => {
    if (!base64) return;
    resultBox().innerHTML = '<p class="muted">Vorschau wird berechnet …</p>';
    try {
      const res = await api('/api/v1/admin/photos/import', { method: 'POST', body: { dataBase64: base64, mode: mode(), dryRun: true } });
      const skipped = (res.report || []).filter(r => r.status === 'skipped');
      const blocked = (res.locations || []).filter(l => l.blocked);
      const pv = res.preview;
      const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
      resultBox().innerHTML = `
        <p><strong>Vorschau:</strong> ${plural(pv.locationsAffected, 'Laden', 'Läden')} mit Bildern,
          ${plural(pv.filesToAdd, 'neues Foto', 'neue Fotos')},
          ${pv.photosToReplace ? `${plural(pv.photosToReplace, 'vorhandenes Foto', 'vorhandene Fotos')} würden ersetzt, ` : ''}
          ${plural(pv.filesSkipped, 'Datei', 'Dateien')} nicht übernommen${pv.locationsBlocked ? `, ${plural(pv.locationsBlocked, 'Laden bleibt', 'Läden bleiben')} unverändert` : ''}.</p>
        ${mode() === 'replace' && pv.photosToReplace > 0 ? `<p class="form-error small">Beim Import werden ${plural(pv.photosToReplace, 'vorhandenes Foto', 'vorhandene Fotos')} gelöscht. Ein Laden bleibt unverändert, wenn eine seiner Dateien nicht übernommen werden kann.</p>` : ''}
        ${(res.locations || []).filter(l => l.filesToAdd > 0).length ? `<details open><summary class="small">Betroffene Läden</summary>
          <ul class="small" style="max-height:160px;overflow:auto">${(res.locations || []).filter(l => l.filesToAdd > 0).map(l => `<li>${esc(l.name)}${l.city ? ', ' + esc(l.city) : ''}: ${l.filesToAdd} neu${l.photosToReplace ? `, ${l.photosToReplace} würden ersetzt` : ''}${l.blocked ? ' – wird nicht angefasst: ' + esc(l.blockedReason || '') : ''}</li>`).join('')}</ul></details>` : ''}
        ${blocked.length ? `<p class="form-error small">${plural(blocked.length, 'Laden bleibt', 'Läden bleiben')} unverändert, weil eine Datei nicht übernommen werden kann.</p>` : ''}
        ${skipped.length ? `<p><strong>Nicht übernommen:</strong></p>
          <div class="table-wrap" style="max-height:200px;overflow:auto;border:1px solid var(--line);border-radius:10px">
            <table><thead><tr><th>Datei</th><th>Grund</th></tr></thead><tbody>
              ${skipped.map(r => `<tr><td>${esc(r.file)}</td><td>${esc(r.reason || '')}</td></tr>`).join('')}
            </tbody></table>
          </div>` : ''}`;
      root.querySelector('#zip-run').disabled = res.preview.filesToAdd === 0;
    } catch (err) {
      resultBox().innerHTML = `<p class="form-error">${esc(err.message)}</p>`;
    }
  };

  root.querySelector('#zip-cancel').addEventListener('click', close);
  root.querySelector('#zip-mode').addEventListener('change', runPreview);
  root.querySelector('#zip-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    base64 = await new Promise(resolve => { const fr = new FileReader(); fr.onload = () => resolve(String(fr.result).replace(/^data:[^;]+;base64,/, '')); fr.readAsDataURL(file); });
    resultBox().innerHTML = `<p>${esc(file.name)} ausgewählt (${Math.round(file.size / 1024)} KB).</p>`;
    await runPreview();
  });
  root.querySelector('#zip-run').addEventListener('click', async () => {
    try {
      const res = await api('/api/v1/admin/photos/import', { method: 'POST', body: { dataBase64: base64, mode: mode() } });
      const skipped = (res.report || []).filter(r => r.status === 'skipped');
      resultBox().innerHTML = `
        <p><strong>Import abgeschlossen:</strong> ${res.added} Fotos hinzugefügt, ${res.replaced} Läden ersetzt, ${res.skipped} Dateien nicht übernommen.</p>
        ${skipped.length ? `<div class="table-wrap" style="max-height:200px;overflow:auto;border:1px solid var(--line);border-radius:10px">
            <table><thead><tr><th>Datei</th><th>Grund</th></tr></thead><tbody>
              ${skipped.map(r => `<tr><td>${esc(r.file)}</td><td>${esc(r.reason || '')}</td></tr>`).join('')}
            </tbody></table></div>` : ''}
        ${(res.report || []).some(r => r.status === 'added' || r.status === 'replaced') ? `<details style="margin-top:10px"><summary class="small">Zugeordnete Dateien anzeigen</summary>
          <ul class="small" style="max-height:200px;overflow:auto">${(res.report || []).filter(r => r.status === 'added' || r.status === 'replaced').map(r => `<li>${esc(r.file)} → ${esc(r.locationName || '')}${r.city ? ', ' + esc(r.city) : ''} (${PHOTO_STATUS_LABEL[r.status] || r.status})</li>`).join('')}</ul></details>` : ''}`;
      root.querySelector('#zip-run').disabled = true;
      toast(`${res.added} hinzugefügt, ${res.replaced} Läden ersetzt, ${res.skipped} nicht übernommen.`, res.skipped > 0);
      if (after) after();
    } catch (err) { toast(err.message, true); }
  });
}

/* ---------------- Meldungen und Tickets ---------------- */
async function renderReports() {
  activeNav('reports');
  setTitle('Meldungen und Tickets', `<button class="btn" id="tickets-xlsx">Excel exportieren</button>`);
  const data = await api('/api/v1/admin/tickets');
  const counts = data.counts || {};
  const tickets = data.tickets;
  $('#view').innerHTML = `
    <div class="grid grid-4">
      <div class="stat accent"><div class="label">Neu</div><div class="value">${counts.new || 0}</div><div class="hint">noch nicht angesehen</div></div>
      <div class="stat"><div class="label">In Arbeit</div><div class="value">${counts.in_progress || 0}</div><div class="hint">zur Prüfung übernommen</div></div>
      <div class="stat"><div class="label">Erledigt</div><div class="value">${counts.done || 0}</div><div class="hint">abgeschlossen</div></div>
      <div class="stat"><div class="label">Abgelehnt</div><div class="value">${counts.rejected || 0}</div><div class="hint">kein Fehler gefunden</div></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Meldungen aus der App</h2><span class="muted small">neue zuerst</span></div>
      <div class="toolbar">
        <label>Art<select id="t-kind"><option value="">Alle</option>${Object.entries(TICKET_KIND).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <label>Status<select id="t-status"><option value="">Alle</option>${Object.entries(TICKET_STATUS).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label>
        <span class="muted small" id="t-count"></span>
      </div>
      <div class="table-wrap" style="border:0"><table>
        <thead><tr><th>Eingegangen</th><th>Art</th><th>Standort / Vorschlag</th><th>Meldung</th><th>Kontakt</th><th>Status</th><th>Notiz</th><th></th></tr></thead>
        <tbody id="t-body"></tbody>
      </table></div>
    </div>`;

  const paint = () => {
    const kind = $('#t-kind').value;
    const status = $('#t-status').value;
    const list = tickets.filter(t => (!kind || t.kind === kind) && (!status || t.status === status));
    $('#t-count').textContent = `${list.length} von ${tickets.length}`;
    $('#t-body').innerHTML = list.map(t => {
      const place = t.location_id
        ? `<a href="#/locations/${t.location_id}">${esc(t.location_name || 'Standort ' + t.location_id)}</a><div class="muted small">${esc(t.location_city || '')}</div>`
        : `${esc(t.name || 'ohne Namen')}<div class="muted small">${esc([t.address, t.city].filter(Boolean).join(', '))}</div>`;
      const canCreate = (t.kind === 'add' || t.kind === 'new') && !t.location_id;
      return `<tr>
        <td class="mono small">${fmtDateTime(t.created_at)}</td>
        <td>${esc(TICKET_KIND[t.kind] || t.kind)}</td>
        <td>${place}</td>
        <td style="max-width:380px">${esc(t.message)}${t.admin_note ? `<div class="muted small">Notiz: ${esc(t.admin_note)}</div>` : ''}</td>
        <td>${esc(t.contact || '–')}</td>
        <td><select data-ticket="${t.id}">${Object.entries(TICKET_STATUS).map(([k, v]) => `<option value="${k}" ${t.status === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></td>
        <td><button class="btn btn-sm" data-ticket-note="${t.id}">Notiz</button></td>
        <td class="actions">${canCreate ? `<button class="btn btn-sm btn-primary" data-ticket-create="${t.id}">Standort anlegen</button>` : ''}</td>
      </tr>`;
    }).join('') || '<tr><td colspan="8" class="muted" style="padding:24px">Keine Meldungen.</td></tr>';

    document.querySelectorAll('[data-ticket]').forEach(sel => sel.addEventListener('change', async () => {
      await api(`/api/v1/admin/tickets/${sel.dataset.ticket}`, { method: 'PATCH', body: { status: sel.value } });
      toast('Status gespeichert.');
    }));
    document.querySelectorAll('[data-ticket-note]').forEach(btn => btn.addEventListener('click', async () => {
      const res = await confirmDialog({ title: 'Notiz zur Meldung', text: 'Die Notiz ist nur intern sichtbar.', confirmLabel: 'Speichern', withNote: true, noteLabel: 'Notiz' });
      if (!res) return;
      await api(`/api/v1/admin/tickets/${btn.dataset.ticketNote}`, { method: 'PATCH', body: { adminNote: res.note } });
      toast('Notiz gespeichert.');
      renderReports();
    }));
    document.querySelectorAll('[data-ticket-create]').forEach(btn => btn.addEventListener('click', async () => {
      try {
        const res = await api(`/api/v1/admin/tickets/${btn.dataset.ticketCreate}/location`, { method: 'POST', body: {} });
        toast('Standort-Entwurf angelegt.');
        location.hash = `#/locations/${res.locationId}`;
      } catch (err) { toast(err.message, true); }
    }));
  };
  ['#t-kind', '#t-status'].forEach(sel => $(sel).addEventListener('change', paint));
  paint();
  $('#tickets-xlsx').addEventListener('click', () => { window.location.href = '/api/v1/admin/export.xlsx?type=tickets'; });
}

/* ---------------- categories ---------------- */
async function renderCategories() {
  activeNav('categories');
  setTitle('Kategorien', `<button class="btn btn-primary" id="add-cat">+ Kategorie</button>`);
  const data = await api('/api/v1/admin/categories');
  $('#view').innerHTML = `
    <div class="card">
      <div class="table-wrap"><table><thead><tr><th>Schlüssel</th><th>Deutsch</th><th>Englisch</th><th>Arabisch</th><th>Farbe</th><th>Sortierung</th><th>Aktiv</th><th></th></tr></thead><tbody>
        ${data.categories.map(c => `<tr>
          <td><code>${esc(c.key)}</code><div class="muted small">${c.location_count} Standorte</div></td>
          <td><input data-cat="${c.id}" data-k="nameDe" value="${esc(c.name_de)}"></td>
          <td><input data-cat="${c.id}" data-k="nameEn" value="${esc(c.name_en)}"></td>
          <td><input data-cat="${c.id}" data-k="nameAr" value="${esc(c.name_ar)}" dir="rtl"></td>
          <td><input type="color" data-cat="${c.id}" data-k="color" value="${esc(c.color)}" style="width:56px;padding:2px"></td>
          <td><input type="number" data-cat="${c.id}" data-k="sort" value="${c.sort}" style="width:70px"></td>
          <td><input type="checkbox" data-cat="${c.id}" data-k="active" ${c.active ? 'checked' : ''} style="width:auto"></td>
          <td class="actions"><button class="btn btn-sm" data-cat-save="${c.id}">Speichern</button></td></tr>`).join('')}
      </tbody></table></div>
    </div>`;
  document.querySelectorAll('[data-cat-save]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.catSave;
    const body = {};
    document.querySelectorAll(`[data-cat="${id}"]`).forEach(inp => {
      body[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : inp.value;
    });
    await api(`/api/v1/admin/categories/${id}`, { method: 'PATCH', body });
    toast('Kategorie gespeichert.');
    loadBasics();
  }));
  $('#add-cat').addEventListener('click', async () => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Neue Kategorie</h2>
      <label>Schlüssel (a-z)<input id="nc-key"></label>
      <label>Deutsch<input id="nc-de"></label>
      <label>Englisch<input id="nc-en"></label>
      <label>Arabisch<input id="nc-ar" dir="rtl"></label>
      <div class="modal-actions"><button class="btn" id="nc-cancel">Abbrechen</button><button class="btn btn-primary" id="nc-save">Anlegen</button></div></div></div>`;
    root.querySelector('#nc-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    root.querySelector('#nc-save').addEventListener('click', async () => {
      try {
        await api('/api/v1/admin/categories', { method: 'POST', body: { key: root.querySelector('#nc-key').value, nameDe: root.querySelector('#nc-de').value, nameEn: root.querySelector('#nc-en').value, nameAr: root.querySelector('#nc-ar').value } });
        root.innerHTML = '';
        toast('Kategorie angelegt.');
        await loadBasics();
        renderCategories();
      } catch (e) { toast(e.message, true); }
    });
  });
}

/* ---------------- cities ---------------- */
async function renderCities() {
  activeNav('cities');
  setTitle('Städte', `<button class="btn btn-primary" id="add-city">+ Stadt</button>`);
  const data = await api('/api/v1/admin/cities');
  $('#view').innerHTML = `
    <div class="card">
      <p class="muted small">Städte dienen der manuellen Auswahl in der App, wenn der Standort nicht freigegeben ist. Standorte können auch ohne Eintrag hier existieren.</p>
      <div class="table-wrap"><table><thead><tr><th>Stadt</th><th>Land</th><th>Breite</th><th>Länge</th><th>Standorte</th><th>Aktiv</th><th></th></tr></thead><tbody>
        ${data.cities.map(c => `<tr>
          <td><input data-city="${c.id}" data-k="name" value="${esc(c.name)}"></td>
          <td>${esc(c.country)}</td>
          <td><input data-city="${c.id}" data-k="lat" value="${c.lat}" style="width:110px"></td>
          <td><input data-city="${c.id}" data-k="lng" value="${c.lng}" style="width:110px"></td>
          <td>${c.location_count}</td>
          <td><input type="checkbox" data-city="${c.id}" data-k="active" ${c.active ? 'checked' : ''} style="width:auto"></td>
          <td class="actions"><button class="btn btn-sm" data-city-save="${c.id}">Speichern</button></td></tr>`).join('')}
      </tbody></table></div>
    </div>`;
  document.querySelectorAll('[data-city-save]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.citySave;
    const body = {};
    document.querySelectorAll(`[data-city="${id}"]`).forEach(inp => { body[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : inp.value; });
    await api(`/api/v1/admin/cities/${id}`, { method: 'PATCH', body });
    toast('Stadt gespeichert.');
    loadBasics();
  }));
  $('#add-city').addEventListener('click', async () => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Neue Stadt</h2>
      <label>Name<input id="nci-name"></label>
      <label>Land (2 Buchstaben)<input id="nci-country" value="DE"></label>
      <label>Breitengrad<input id="nci-lat"></label>
      <label>Längengrad<input id="nci-lng"></label>
      <div class="modal-actions"><button class="btn" id="nci-cancel">Abbrechen</button><button class="btn btn-primary" id="nci-save">Anlegen</button></div></div></div>`;
    root.querySelector('#nci-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    root.querySelector('#nci-save').addEventListener('click', async () => {
      try {
        await api('/api/v1/admin/cities', { method: 'POST', body: { name: root.querySelector('#nci-name').value, country: root.querySelector('#nci-country').value, lat: root.querySelector('#nci-lat').value, lng: root.querySelector('#nci-lng').value } });
        root.innerHTML = '';
        toast('Stadt angelegt.');
        await loadBasics();
        renderCities();
      } catch (e) { toast(e.message, true); }
    });
  });
}

/* ---------------- users ---------------- */
async function renderUsers() {
  activeNav('users');
  setTitle('Benutzer und Rollen', `<button class="btn btn-primary" id="add-user">+ Benutzer</button>`);
  const data = await api('/api/v1/admin/users');
  $('#view').innerHTML = `
    <div class="card">
      <p class="muted small">Rollen: <strong>Admin</strong> darf alles · <strong>Redakteur</strong> pflegt Standorte und Prüfstatus · <strong>Nur-Leser</strong> sieht alles, ändert nichts.</p>
      <div class="table-wrap"><table><thead><tr><th>E-Mail</th><th>Name</th><th>Rolle</th><th>Aktiv</th><th>Letzter Login</th><th></th></tr></thead><tbody>
        ${data.users.map(u => `<tr>
          <td>${esc(u.email)}</td>
          <td><input data-user="${u.id}" data-k="name" value="${esc(u.name)}"></td>
          <td><select data-user="${u.id}" data-k="role">
            ${['admin', 'editor', 'viewer'].map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r === 'admin' ? 'Admin' : r === 'editor' ? 'Redakteur' : 'Nur-Leser'}</option>`).join('')}
          </select></td>
          <td><input type="checkbox" data-user="${u.id}" data-k="active" ${u.active ? 'checked' : ''} style="width:auto"></td>
          <td class="mono">${fmtDateTime(u.lastLoginAt)}</td>
          <td class="actions"><button class="btn btn-sm" data-user-save="${u.id}">Speichern</button><button class="btn btn-sm" data-user-pw="${u.id}">Passwort</button></td></tr>`).join('')}
      </tbody></table></div>
    </div>`;
  document.querySelectorAll('[data-user-save]').forEach(b => b.addEventListener('click', async () => {
    const id = b.dataset.userSave;
    const body = {};
    document.querySelectorAll(`[data-user="${id}"]`).forEach(inp => { body[inp.dataset.k] = inp.type === 'checkbox' ? inp.checked : inp.value; });
    try { await api(`/api/v1/admin/users/${id}`, { method: 'PATCH', body }); toast('Benutzer gespeichert.'); }
    catch (e) { toast(e.message, true); }
  }));
  document.querySelectorAll('[data-user-pw]').forEach(b => b.addEventListener('click', async () => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Neues Passwort</h2>
      <label>Passwort (mind. 10 Zeichen)<input id="np-pw" type="text"></label>
      <div class="modal-actions"><button class="btn" id="np-cancel">Abbrechen</button><button class="btn btn-primary" id="np-save">Setzen</button></div></div></div>`;
    root.querySelector('#np-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    root.querySelector('#np-save').addEventListener('click', async () => {
      try {
        await api(`/api/v1/admin/users/${b.dataset.userPw}`, { method: 'PATCH', body: { password: root.querySelector('#np-pw').value } });
        root.innerHTML = '';
        toast('Passwort gesetzt. Der Benutzer muss sich neu anmelden.');
      } catch (e) { toast(e.message, true); }
    });
  }));
  $('#add-user').addEventListener('click', async () => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Neuer Benutzer</h2>
      <label>E-Mail<input id="nu-email" type="email"></label>
      <label>Name<input id="nu-name"></label>
      <label>Rolle<select id="nu-role"><option value="editor">Redakteur</option><option value="viewer">Nur-Leser</option><option value="admin">Admin</option></select></label>
      <label>Passwort (mind. 10 Zeichen)<input id="nu-pw" type="text"></label>
      <div class="modal-actions"><button class="btn" id="nu-cancel">Abbrechen</button><button class="btn btn-primary" id="nu-save">Anlegen</button></div></div></div>`;
    root.querySelector('#nu-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    root.querySelector('#nu-save').addEventListener('click', async () => {
      try {
        await api('/api/v1/admin/users', { method: 'POST', body: { email: root.querySelector('#nu-email').value, name: root.querySelector('#nu-name').value, role: root.querySelector('#nu-role').value, password: root.querySelector('#nu-pw').value } });
        root.innerHTML = '';
        toast('Benutzer angelegt.');
        renderUsers();
      } catch (e) { toast(e.message, true); }
    });
  });
}

/* ---------------- audit ---------------- */
async function renderAudit() {
  activeNav('audit');
  setTitle('Protokoll', '');
  const data = await api('/api/v1/admin/audit?limit=200');
  $('#view').innerHTML = `
    <div class="card">
      <div class="table-wrap"><table><thead><tr><th>Zeit</th><th>Benutzer</th><th>Aktion</th><th>Objekt</th><th>Detail</th></tr></thead><tbody>
        ${data.entries.map(e => `<tr><td class="mono">${fmtDateTime(e.created_at)}</td><td>${esc(e.user_email || 'System')}</td><td>${esc(e.action)}</td><td>${esc(e.entity || '')} ${esc(e.entity_id || '')}</td><td class="muted">${esc(e.detail || '')}</td></tr>`).join('')}
      </tbody></table></div>
    </div>`;
}

/* ---------------- settings ---------------- */
async function renderSettings() {
  activeNav('settings');
  setTitle('Einstellungen', '<button class="btn btn-primary" id="save-settings">Speichern</button>');
  const s = (await api('/api/v1/admin/settings')).settings;
  state.settings = s;
  $('#view').innerHTML = `
    <div class="grid grid-2">
      <div class="card">
        <div class="card-head"><h2>App und Kontakt</h2></div>
        <div class="form-grid">
          <label>App-Name<input data-s="app_name" value="${esc(s.app_name)}"></label>
          <label>Kontakt-E-Mail<input data-s="contact_email" value="${esc(s.contact_email)}"></label>
          <label>Kontakt-Telefon<input data-s="contact_phone" value="${esc(s.contact_phone)}"></label>
          <label>Standardsprache<select data-s="default_language">${['ar', 'de', 'en', 'fr'].map(l => `<option value="${l}" ${s.default_language === l ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
          <label>Zeitzone<input data-s="timezone" value="${esc(s.timezone)}"></label>
          <label>Länder (Komma)<input data-s="supported_countries" value="${esc(s.supported_countries)}"></label>
          <label>Karten-Kachel-URL<input data-s="tile_url" value="${esc(s.tile_url)}"></label>
          <label>Karten-Attribution<input data-s="tile_attribution" value="${esc(s.tile_attribution)}"></label>
          <label>Routendienst<select data-s="route_provider"><option value="osrm" ${s.route_provider !== 'openrouteservice' ? 'selected' : ''}>OSRM (eigener Server, kein Schlüssel)</option><option value="openrouteservice" ${s.route_provider === 'openrouteservice' ? 'selected' : ''}>OpenRouteService (Schlüssel nötig)</option></select></label>
          <label>Routendienst: Adresse<input data-s="route_service_url" value="${esc(s.route_service_url || '')}" placeholder="https://router.example.org"></label>
          <label>Routendienst: Schlüssel (nur Server)<input type="password" data-s="route_api_key" value="" placeholder="${s.route_api_key ? 'gespeichert, wird nicht angezeigt' : 'leer'}"><span class="muted small">Der Schlüssel wird nur auf dem Server gespeichert, nie an die App ausgeliefert und ist aus Sicherungen ausgenommen.</span></label>
          <label class="full"><span class="muted small">Die App fragt immer den eigenen Server; der Server fragt den Anbieter. So bleibt der Schlüssel serverseitig und der Anbieter sieht die Server-IP statt der Geräte-IP. Ohne Adresse zeigt die App nur die Luftlinie, ohne erfundene Fahrzeiten.</span></label>
          <label class="full"><span class="muted small"><strong>Hinweis zu OpenRouteService:</strong> Dessen Nutzungsbedingungen untersagen die Übertragung personenbezogener Daten; ob die Koordinaten eines Nutzers darunter fallen, beantwortet der Anbieter ausdrücklich nicht. Ergebnisse stehen unter CC-BY-SA 4.0 und verlangen die Nennung "© openrouteservice by HeiGIT | Data from OpenStreetMap". Für Routen ab dem Standort eines Nutzers ist deshalb ein eigener OSRM-Server die saubere Wahl.</span></label>
          <label>Werbe-Popup in der App<select data-s="ad_popup_enabled"><option value="0" ${s.ad_popup_enabled !== '1' ? 'selected' : ''}>aus (Standard)</option><option value="1" ${s.ad_popup_enabled === '1' ? 'selected' : ''}>an</option></select></label>
          <label>Popup: jeder wievielte App-Start<input type="number" min="1" max="50" data-s="ad_popup_every_n_starts" value="${esc(s.ad_popup_every_n_starts || '3')}"></label>
          <label>Popup: Pause in Stunden<input type="number" min="0" max="720" data-s="ad_popup_cooldown_hours" value="${esc(s.ad_popup_cooldown_hours || '24')}"></label>
          <label class="full"><span class="muted small">Das Popup zeigt die erste passende Kampagne, ist als Anzeige gekennzeichnet, zählt als echte Anzeige und lässt sich in der App dauerhaft abschalten. Standard ist aus.</span></label>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Wartung und Hinweise</h2></div>
        <div class="form-grid">
          <label>Wartungsmodus<select data-s="maintenance_mode"><option value="0" ${s.maintenance_mode !== '1' ? 'selected' : ''}>aus</option><option value="1" ${s.maintenance_mode === '1' ? 'selected' : ''}>an</option></select></label>
          <label class="full">Hinweistext bei Wartung<textarea data-s="maintenance_text" rows="3">${esc(s.maintenance_text)}</textarea></label>
          <label>Prüfungs-Erinnerung (Tage vorher)<input data-s="recheck_warn_days" value="${esc(s.recheck_warn_days)}"></label>
        </div>
        <div class="card-head" style="margin-top:18px"><h2>Sicherung</h2></div>
        <p class="muted small">Die Sicherung enthält alle Standorte, Bilder-Metadaten, Kategorien, Städte und Einstellungen als JSON. Bilder selbst liegen im Ordner data/uploads und sollten zusätzlich gesichert werden.</p>
        <div class="toolbar"><button class="btn" id="backup-download">Sicherung herunterladen</button><label class="btn" style="cursor:pointer">Sicherung einspielen<input type="file" id="backup-file" accept=".json" style="display:none"></label></div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Farben</h2></div>
        <p class="muted small">Farbe der App und des Admin-Panels. Die Textfarbe auf der Farbe wird automatisch so gewählt, dass sie lesbar bleibt; bei zu wenig Kontrast erscheint ein Hinweis. Gilt in der App hell und dunkel.</p>
        <div class="form-grid">
          <label>Farbe der App<input data-s="brand_color" id="brand-color" value="${esc(s.brand_color || '#0E7C5A')}" placeholder="#0E7C5A"><span id="brand-hint">${colorHint(s.brand_color || '#0E7C5A')}</span></label>
          <label>Farbe im Admin-Panel<input data-s="admin_color" id="admin-color" value="${esc(s.admin_color || '#0E7C5A')}" placeholder="#0E7C5A"><span id="admin-hint">${colorHint(s.admin_color || '#0E7C5A')}</span></label>
          <label class="full">Vorgaben
            <span class="range" style="flex-wrap:wrap;gap:8px">${COLOR_PRESETS.map(p => `<button type="button" class="btn btn-sm" data-preset="${p.hex}" title="${esc(p.name)}"><span style="display:inline-block;width:12px;height:12px;border-radius:3px;background:${p.hex};margin-right:6px"></span>${esc(p.name)}</button>`).join('')}</span>
            <span class="muted small">Ein Klick setzt beide Farben. Danach speichern.</span>
          </label>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Rechtliches</h2></div>
        <div class="form-grid">
          <label class="full">Impressum<textarea data-s="imprint" rows="8">${esc(s.imprint)}</textarea></label>
          <label class="full">Datenschutzerklärung<textarea data-s="privacy" rows="12">${esc(s.privacy)}</textarea></label>
        </div>
      </div>
      <div class="card">
        <div class="card-head"><h2>Eigenes Passwort ändern</h2></div>
        <div class="form-grid">
          <label>Aktuelles Passwort<input type="password" id="pw-current"></label>
          <label>Neues Passwort (mind. 10 Zeichen)<input type="password" id="pw-new"></label>
        </div>
        <button class="btn" id="pw-save" style="margin-top:12px">Passwort ändern</button>
      </div>
    </div>`;
  const updateHint = (input, hintId) => {
    const box = document.getElementById(hintId);
    if (box) box.innerHTML = colorHint(input.value.trim());
  };
  const brandInput = $('#brand-color');
  const adminInput = $('#admin-color');
  brandInput.addEventListener('input', () => updateHint(brandInput, 'brand-hint'));
  adminInput.addEventListener('input', () => {
    updateHint(adminInput, 'admin-hint');
    if (isValidHex(adminInput.value.trim())) applyAdminColor(adminInput.value.trim());
  });
  document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
    brandInput.value = b.dataset.preset;
    adminInput.value = b.dataset.preset;
    updateHint(brandInput, 'brand-hint');
    updateHint(adminInput, 'admin-hint');
    applyAdminColor(b.dataset.preset);
  }));
  $('#save-settings').addEventListener('click', async () => {
    const body = {};
    document.querySelectorAll('[data-s]').forEach(el => { body[el.dataset.s] = el.value; });
    try {
      const res = await api('/api/v1/admin/settings', { method: 'PUT', body });
      state.settings = res.settings;
      applyAdminColor(res.settings.admin_color);
      showApp();
      toast('Einstellungen gespeichert.');
    } catch (e) { toast(e.message, true); }
  });
  $('#pw-save').addEventListener('click', async () => {
    try {
      await api('/api/v1/admin/me/password', { method: 'POST', body: { currentPassword: $('#pw-current').value, newPassword: $('#pw-new').value } });
      toast('Passwort geändert.');
      $('#pw-current').value = ''; $('#pw-new').value = '';
    } catch (e) { toast(e.message, true); }
  });
  $('#backup-download').addEventListener('click', async () => {
    const dump = await api('/api/v1/admin/backup');
    const blob = new Blob([JSON.stringify(dump, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `halalmap-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
  $('#backup-file').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    const ok = await confirmDialog({ title: 'Sicherung einspielen?', text: 'Alle aktuellen Daten werden durch den Inhalt der Datei ersetzt. Das lässt sich nicht rückgängig machen.', confirmLabel: 'Einspielen', danger: true });
    if (!ok) return;
    try {
      const dump = JSON.parse(await file.text());
      await api('/api/v1/admin/restore', { method: 'POST', body: dump });
      toast('Sicherung eingespielt.');
      await loadBasics();
      route();
    } catch (err) { toast(err.message, true); }
  });
}

/* ---------------- router ---------------- */
function parseHash() {
  const raw = location.hash.replace(/^#\/?/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = pathPart.split('/').filter(Boolean);
  return { view: parts[0] || 'dashboard', id: parts[1] || null, params: new URLSearchParams(queryPart || '') };
}

async function route() {
  if (!state.user) return;
  const { view, id, params } = parseHash();
  try {
    if (view === 'locations' && id) await renderLocationEditor(id);
    else if (view === 'locations') await renderLocations(params);
    else if (view === 'shops') await renderShops();
    else if (view === 'checks') await renderChecks();
    else if (view === 'reports') await renderReports();
    else if (view === 'ads') await renderAds();
    else if (view === 'stats') await renderStats(params);
    else if (view === 'push') await renderPush();
    else if (view === 'categories') await renderCategories();
    else if (view === 'cities') await renderCities();
    else if (view === 'users') await renderUsers();
    else if (view === 'audit') await renderAudit();
    else if (view === 'settings') await renderSettings();
    else await renderDashboard();
  } catch (e) {
    $('#view').innerHTML = `<div class="card"><p class="form-error">${esc(e.message)}</p></div>`;
  }
}

async function boot() {
  $('#login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const form = e.target;
    const errBox = $('#login-error');
    errBox.classList.add('hidden');
    try {
      const res = await api('/api/v1/admin/login', { method: 'POST', body: { email: form.email.value, password: form.password.value } });
      state.user = res.user;
      await loadBasics();
      state.settings = (await api('/api/v1/admin/me')).settings;
      applyAdminColor(state.settings.admin_color);
      showApp();
      if (!location.hash || location.hash === '#') location.hash = '#/dashboard';
      await route();
    } catch (err) {
      errBox.textContent = err.message;
      errBox.classList.remove('hidden');
    }
  });
  $('#logout').addEventListener('click', async () => {
    try { await api('/api/v1/admin/logout', { method: 'POST' }); } catch { /* ignore */ }
    showLogin();
  });
  $('#menu-toggle').addEventListener('click', () => $('.sidebar').classList.toggle('open'));
  window.addEventListener('hashchange', () => { $('.sidebar').classList.remove('open'); route(); });
  try {
    const me = await api('/api/v1/admin/me');
    state.user = me.user;
    state.settings = me.settings;
    applyAdminColor(me.settings.admin_color);
    await loadBasics();
    showApp();
    if (!location.hash || location.hash === '#') location.hash = '#/dashboard';
    await route();
  } catch {
    showLogin();
  }
}
document.addEventListener('DOMContentLoaded', boot);

/* ---------------- Werbung und Sponsoren ---------------- */
async function renderAds() {
  activeNav('ads');
  const data = await api('/api/v1/admin/sponsors');
  const settings = (await api('/api/v1/admin/settings')).settings;
  setTitle('Werbung und Sponsoren', `<button class="btn" id="ad-settings">Einstellungen</button><button class="btn btn-primary" id="add-sponsor">+ Sponsor</button>`);
  const today = new Date().toISOString().slice(0, 10);
  $('#view').innerHTML = `
    <div class="grid grid-4">
      <div class="stat accent"><div class="label">Aktive Kampagnen</div><div class="value">${data.campaigns.filter(c => c.active).length}</div><div class="hint">${data.banners.length} Banner, ${data.sponsors.length} Sponsoren</div></div>
      <div class="stat"><div class="label">Werbung in der App</div><div class="value">${settings.ads_enabled === '1' ? 'an' : 'aus'}</div><div class="hint">Rotation alle ${settings.ads_rotation_seconds} Sekunden</div></div>
      <div class="stat"><div class="label">Anzeigen gesamt</div><div class="value">${data.campaigns.reduce((s, c) => s + c.impressions, 0)}</div><div class="hint">alle Zeiträume</div></div>
      <div class="stat"><div class="label">Vorschau im Panel</div><div class="value">${data.campaigns.reduce((s, c) => s + (c.preview_count || 0), 0)}</div><div class="hint">zählt nicht als Anzeige</div></div>
      <div class="stat"><div class="label">Klicks gesamt</div><div class="value">${data.campaigns.reduce((s, c) => s + c.clicks, 0)}</div><div class="hint">Klicks, keine Besuche</div></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Sponsoren</h2></div>
      ${data.sponsors.length ? `<div class="table-wrap"><table><thead><tr><th>Name</th><th>Kontakt</th><th>Banner</th><th>Aktive Kampagnen</th><th>Status</th><th></th></tr></thead><tbody>
        ${data.sponsors.map(s => `<tr>
          <td><strong>${esc(s.name)}</strong>${s.notes ? `<div class="muted small">${esc(s.notes)}</div>` : ''}</td>
          <td>${esc(s.contact_name || '–')}<div class="muted small">${esc(s.email || '')}</div></td>
          <td>${s.banner_count}</td><td>${s.active_campaigns}</td>
          <td>${s.active ? '<span class="badge badge-verified">aktiv</span>' : '<span class="badge badge-disabled">inaktiv</span>'}</td>
          <td class="actions"><button class="btn btn-sm" data-sponsor-toggle="${s.id}" data-active="${s.active}">${s.active ? 'pausieren' : 'aktivieren'}</button></td>
        </tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Noch keine Sponsoren angelegt.</p>'}
    </div>
    <div class="card">
      <div class="card-head"><h2>Banner</h2><span class="muted small">Bild plus Ziellink, mindestens ein Banner je Kampagne</span></div>
      ${data.banners.length ? `<div class="table-wrap"><table><thead><tr><th>Vorschau</th><th>Titel</th><th>Sponsor</th><th>Ziellink</th><th>Status</th><th></th></tr></thead><tbody>
        ${data.banners.map(b => `<tr>
          <td><img src="${esc(b.image_url)}" alt="" style="width:140px;height:47px;object-fit:cover;border-radius:6px"></td>
          <td><strong>${esc(b.title)}</strong><div class="muted small">${b.campaign_count} Kampagnen</div></td>
          <td>${esc(b.sponsor_name)}</td>
          <td class="small"><a href="${esc(b.target_url)}" target="_blank" rel="noopener">${esc(b.target_url)}</a></td>
          <td>${b.active ? '<span class="badge badge-verified">aktiv</span>' : '<span class="badge badge-disabled">inaktiv</span>'}</td>
          <td class="actions"><button class="btn btn-sm" data-banner-toggle="${b.id}" data-active="${b.active}">${b.active ? 'pausieren' : 'aktivieren'}</button></td>
        </tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Noch keine Banner.</p>'}
      <div class="toolbar" style="margin-top:14px">
        <label>Sponsor<select id="banner-sponsor">${data.sponsors.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label>
        <label>Titel<input id="banner-title" placeholder="z. B. Feinkost Öz"></label>
        <label>Ziellink<input id="banner-url" placeholder="https://…"></label>
        <label class="grow">Bild<input type="file" id="banner-file" accept="image/png,image/jpeg,image/webp,image/gif"></label>
        <button class="btn btn-primary" id="banner-create" ${data.sponsors.length ? '' : 'disabled'}>Banner anlegen</button>
      </div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Kampagnen</h2><span class="muted small">Gebiet, Laufzeit, Rotation</span></div>
      ${data.campaigns.length ? `<div class="table-wrap"><table><thead><tr><th>Kampagne</th><th>Banner / Sponsor</th><th>Gebiet</th><th>Laufzeit</th><th>Rotation</th><th>Anzeigen</th><th>Klicks</th><th>Geräte</th><th>Vorschau</th><th>Status</th><th></th></tr></thead><tbody>
        ${data.campaigns.map(c => `<tr>
          <td><strong>${esc(c.name)}</strong></td>
          <td>${esc(c.banner_title)}<div class="muted small">${esc(c.sponsor_name)}</div></td>
          <td>${esc(c.scope === 'city' ? `Stadt ${c.city}` : c.scope === 'region' ? `Region ${c.region}` : c.scope === 'country' ? `Land ${c.country}` : 'deutschlandweit')}</td>
          <td class="small">${c.starts_at || 'ab sofort'}${c.ends_at ? ` bis ${c.ends_at}` : ''}${c.ends_at && c.ends_at < today ? '<div class="badge badge-recheck">abgelaufen</div>' : ''}</td>
          <td>${c.rotation_seconds}s</td>
          <td class="mono">${c.impressions}</td>
          <td class="mono">${c.clicks}</td>
          <td class="mono">${c.devices || 0}</td>
          <td class="mono">${c.preview_count || 0}</td>
          <td>${c.active ? '<span class="badge badge-verified">aktiv</span>' : '<span class="badge badge-disabled">pausiert</span>'}</td>
          <td class="actions"><button class="btn btn-sm" data-campaign-preview="${c.id}">Vorschau</button><button class="btn btn-sm" data-campaign-toggle="${c.id}" data-active="${c.active}">${c.active ? 'pausieren' : 'starten'}</button></td>
        </tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Noch keine Kampagnen.</p>'}
      <div class="toolbar" style="margin-top:14px">
        <label>Banner<select id="camp-banner">${data.banners.map(b => `<option value="${b.id}">${esc(b.title)}</option>`).join('')}</select></label>
        <label>Name<input id="camp-name" placeholder="z. B. Berlin März"></label>
        <label>Gebiet<select id="camp-scope"><option value="city">Stadt</option><option value="region">Region</option><option value="country">Land</option><option value="all">deutschlandweit</option></select></label>
        <label>Stadt / Region<input id="camp-city" placeholder="z. B. Berlin"></label>
        <label>Start<input type="date" id="camp-start"></label>
        <label>Ende<input type="date" id="camp-end"></label>
        <label>Rotation (s)<input type="number" id="camp-rotation" value="8" min="3" max="60" style="width:90px"></label>
        <button class="btn btn-primary" id="camp-create" ${data.banners.length ? '' : 'disabled'}>Kampagne anlegen</button>
      </div>
      <p class="muted small" style="margin-top:10px">Rotation: Innerhalb einer Stunde bekommt die Kampagne mit den wenigsten Anzeigen den Vorzug, bezogen auf ihr Gewicht. Abgelaufene, pausierte oder fehlende Kampagnen blenden den Werbebereich in der App vollständig aus.</p>
      <p class="muted small">Anzeigen sind Banner, die die App wirklich ausgeliefert hat. Geräte sind verschiedene App-Kennungen (pseudonym) mit mindestens einer Anzeige, keine Personen. Die Vorschau zeigt die Anzeige so, wie sie in der App erscheint, und wird getrennt gezählt.</p>
    </div>`;

  const refresh = () => renderAds();
  document.querySelectorAll('[data-sponsor-toggle]').forEach(b => b.addEventListener('click', async () => {
    await api(`/api/v1/admin/sponsors/${b.dataset.sponsorToggle}`, { method: 'PATCH', body: { active: b.dataset.active !== '1' && b.dataset.active !== 'true' } });
    refresh();
  }));
  document.querySelectorAll('[data-banner-toggle]').forEach(b => b.addEventListener('click', async () => {
    await api(`/api/v1/admin/banners/${b.dataset.bannerToggle}`, { method: 'PATCH', body: { active: b.dataset.active !== '1' && b.dataset.active !== 'true' } });
    refresh();
  }));
  document.querySelectorAll('[data-campaign-toggle]').forEach(b => b.addEventListener('click', async () => {
    await api(`/api/v1/admin/campaigns/${b.dataset.campaignToggle}`, { method: 'PATCH', body: { active: b.dataset.active !== '1' && b.dataset.active !== 'true' } });
    refresh();
  }));
  document.querySelectorAll('[data-campaign-preview]').forEach(b => b.addEventListener('click', async () => {
    try {
      const res = await api(`/api/v1/admin/campaigns/${b.dataset.campaignPreview}/preview`, { method: 'POST' });
      const ad = res.ad || {};
      const root = $('#modal-root');
      root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Vorschau in der App</h2>
        <div style="border:1px solid var(--line);border-radius:14px;overflow:hidden;background:var(--surface-2,#f6f4ef)">
          ${ad.imageUrl ? `<img src="${esc(ad.imageUrl)}" alt="${esc(ad.altText || '')}" style="width:100%;display:block">` : '<div class="muted small" style="padding:18px">Kein Bild hinterlegt.</div>'}
          <div style="padding:10px 12px"><div class="muted small">Anzeige</div><strong>${esc(ad.title || '')}</strong><div class="muted small">${esc(ad.sponsor || '')}</div></div>
        </div>
        <p class="muted small">So erscheint der Banner in der App. Diese Vorschau zählt als Vorschau, nicht als Anzeige. Bisher ${res.previews} Vorschauen.</p>
        <div class="modal-actions"><button class="btn btn-primary" id="preview-close">Schließen</button></div></div></div>`;
      root.querySelector('#preview-close').addEventListener('click', () => { root.innerHTML = ''; refresh(); });
    } catch (e) { toast(e.message, true); }
  }));
  $('#add-sponsor').addEventListener('click', async () => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Neuer Sponsor</h2>
      <label>Name<input id="ns-name"></label><label>Ansprechpartner<input id="ns-contact"></label>
      <label>E-Mail<input id="ns-email" type="email"></label><label>Telefon<input id="ns-phone"></label>
      <label>Notizen<textarea id="ns-notes" rows="3"></textarea></label>
      <div class="modal-actions"><button class="btn" id="ns-cancel">Abbrechen</button><button class="btn btn-primary" id="ns-save">Anlegen</button></div></div></div>`;
    root.querySelector('#ns-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    root.querySelector('#ns-save').addEventListener('click', async () => {
      try {
        await api('/api/v1/admin/sponsors', { method: 'POST', body: {
          name: root.querySelector('#ns-name').value, contactName: root.querySelector('#ns-contact').value,
          email: root.querySelector('#ns-email').value, phone: root.querySelector('#ns-phone').value,
          notes: root.querySelector('#ns-notes').value,
        } });
        root.innerHTML = ''; toast('Sponsor angelegt.'); refresh();
      } catch (e) { toast(e.message, true); }
    });
  });
  $('#banner-create').addEventListener('click', async () => {
    const file = $('#banner-file').files[0];
    const title = $('#banner-title').value.trim();
    const targetUrl = $('#banner-url').value.trim();
    const sponsorId = Number($('#banner-sponsor').value);
    if (!file) { toast('Bitte ein Bild auswählen.', true); return; }
    if (!title || !targetUrl) { toast('Titel und Ziellink sind erforderlich.', true); return; }
    try {
      const dataBase64 = await new Promise(resolve => { const fr = new FileReader(); fr.onload = () => resolve(fr.result); fr.readAsDataURL(file); });
      const upload = await api('/api/v1/admin/banners/image', { method: 'POST', body: { dataBase64 } });
      await api('/api/v1/admin/banners', { method: 'POST', body: { sponsorId, title, targetUrl, imageUrl: upload.url } });
      toast('Banner angelegt.');
      refresh();
    } catch (e) { toast(e.message, true); }
  });
  $('#camp-create').addEventListener('click', async () => {
    const scope = $('#camp-scope').value;
    const cityOrRegion = $('#camp-city').value.trim();
    try {
      await api('/api/v1/admin/campaigns', { method: 'POST', body: {
        bannerId: Number($('#camp-banner').value), name: $('#camp-name').value.trim() || 'Kampagne',
        scope, city: scope === 'city' ? cityOrRegion : undefined, region: scope === 'region' ? cityOrRegion : undefined,
        startsAt: $('#camp-start').value || undefined, endsAt: $('#camp-end').value || undefined,
        rotationSeconds: Number($('#camp-rotation').value) || 8,
      } });
      toast('Kampagne angelegt.');
      refresh();
    } catch (e) { toast(e.message, true); }
  });
  $('#ad-settings').addEventListener('click', async () => {
    const root = $('#modal-root');
    root.innerHTML = `<div class="modal-backdrop"><div class="modal"><h2>Werbe-Einstellungen</h2>
      <label>Werbung in der App<select id="as-enabled"><option value="1" ${settings.ads_enabled === '1' ? 'selected' : ''}>an</option><option value="0" ${settings.ads_enabled !== '1' ? 'selected' : ''}>aus</option></select></label>
      <label>Rotationsintervall in Sekunden<input type="number" id="as-rotation" min="3" max="60" value="${esc(settings.ads_rotation_seconds)}"></label>
      <div class="modal-actions"><button class="btn" id="as-cancel">Abbrechen</button><button class="btn btn-primary" id="as-save">Speichern</button></div></div></div>`;
    root.querySelector('#as-cancel').addEventListener('click', () => { root.innerHTML = ''; });
    root.querySelector('#as-save').addEventListener('click', async () => {
      await api('/api/v1/admin/settings', { method: 'PUT', body: { ads_enabled: root.querySelector('#as-enabled').value, ads_rotation_seconds: root.querySelector('#as-rotation').value } });
      root.innerHTML = ''; toast('Gespeichert.'); refresh();
    });
  });
}

/* ---------------- Statistiken ---------------- */
const RANGES = [
  ['today', 'Heute'], ['yesterday', 'Gestern'], ['7d', 'Letzte 7 Tage'], ['30d', 'Letzte 30 Tage'],
  ['month', 'Aktueller Monat'], ['lastMonth', 'Voriger Monat'], ['custom', 'Eigener Zeitraum'],
];

function rangeQuery(params) {
  const range = params.get('range') || '7d';
  const q = new URLSearchParams({ range });
  if (range === 'custom') {
    if (params.get('from')) q.set('from', params.get('from'));
    if (params.get('to')) q.set('to', params.get('to'));
  }
  return q;
}

async function renderStats(params) {
  activeNav('stats');
  setTitle('Statistiken', '');
  const q = rangeQuery(params);
  const [ads, locs, active] = await Promise.all([
    api(`/api/v1/admin/stats/ads?${q}`),
    api(`/api/v1/admin/stats/locations?${q}`),
    api(`/api/v1/admin/stats/active?${q}`),
  ]);
  const range = ads.range;
  const maxDay = Math.max(1, ...ads.byDay.map(d => d.impressions || 0));
  const maxLocDay = Math.max(1, ...locs.byDay.map(d => d.detail_view || 0));
  const rangeLabel = `${fmtDate(range.from)} – ${fmtDate(range.to)}`;
  const maxClicks = Math.max(1, ...locs.locations.map(l => l.detail_view || 0));

  $('#view').innerHTML = `
    <div class="card">
      <div class="toolbar">
        <label>Zeitraum<select id="stats-range">${RANGES.map(([v, label]) => `<option value="${v}" ${q.get('range') === v ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
        <label>Von<input type="date" id="stats-from" value="${esc(params.get('from') || '')}" ${q.get('range') === 'custom' ? '' : 'disabled'}></label>
        <label>Bis<input type="date" id="stats-to" value="${esc(params.get('to') || '')}" ${q.get('range') === 'custom' ? '' : 'disabled'}></label>
        <button class="btn" id="stats-apply">Anzeigen</button>
        <span class="muted small" style="align-self:center">${esc(rangeLabel)}</span>
      </div>
    </div>

    <h2 style="margin-top:6px">Werbung</h2>
    <div class="grid grid-4">
      <div class="stat accent"><div class="label">Anzeigen (Impressions)</div><div class="value">${ads.totals.impressions}</div><div class="hint">ausgelieferte Banner</div></div>
      <div class="stat"><div class="label">Klicks</div><div class="value">${ads.totals.clicks}</div><div class="hint">Klicks, keine Besuche</div></div>
      <div class="stat"><div class="label">Klickrate</div><div class="value">${ads.totals.ctr} %</div><div class="hint">Klicks je Anzeige</div></div>
      <div class="stat"><div class="label">Aktive Geräte</div><div class="value">${ads.totals.devices || 0}</div><div class="hint">App-Kennungen (pseudonym) mit Anzeige</div></div>
      <div class="stat"><div class="label">Vorschau im Panel</div><div class="value">${ads.totals.previews || 0}</div><div class="hint">keine Anzeigen</div></div>
      <div class="stat"><div class="label">Kampagnen mit Daten</div><div class="value">${ads.byCampaign.length}</div><div class="hint">im gewählten Zeitraum</div></div>
    </div>
    <div class="grid grid-2">
      <div class="card">
        <div class="card-head"><h2>Aktive Nutzung</h2></div>
        <div class="stat accent"><div class="label">Aktive Geräte</div><div class="value">${active.devices || 0}</div><div class="hint">verschiedene App-Kennungen, die die App im Zeitraum an mindestens einem Tag geöffnet haben. Nur mit Zustimmung, ohne Standort.</div></div>
        <p class="muted small">Definition: eine Zeile je App-Kennung und Tag, höchstens eine pro Tag. "Aktive Geräte" ist die Anzahl verschiedener Kennungen im Zeitraum. Die zweite Zahl sind Kennung-Tage im Zeitraum (${active.sessionsPerDay || 0}); das ist ausdrücklich nicht die Zahl der App-Öffnungen, weil Mehrfachöffnungen am selben Tag nicht gezählt werden. Keine Werbe-Anzeigen, keine Personen.</p>
        ${active.byDay && active.byDay.length ? `<div class="table-wrap"><table><thead><tr><th>Tag</th><th>Geräte</th></tr></thead><tbody>${active.byDay.map(d => `<tr><td>${esc(d.day)}</td><td class="mono">${d.devices}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Keine Daten im Zeitraum. Ohne Zustimmung in der App wird nichts gezählt.</p>'}
      </div>
      <div class="card">
        <div class="card-head"><h2>Anzeigen pro Tag</h2></div>
        ${ads.byDay.length ? `<div class="bars">${ads.byDay.map(d => `<div class="bar-row"><span class="small">${esc(d.day)}</span><span class="bar" style="width:${Math.round(((d.impressions || 0) / maxDay) * 100)}%"></span><span class="mono">${d.impressions}</span></div>`).join('')}</div>` : '<p class="muted">Keine Daten im Zeitraum.</p>'}
      </div>
      <div class="card">
        <div class="card-head"><h2>Nach Kampagne</h2><div class="page-actions"><a class="btn btn-sm" href="/api/v1/admin/stats/ads/export.csv?${q}">CSV</a><a class="btn btn-sm" href="/api/v1/admin/stats/ads/export.pdf?${q}">PDF</a></div></div>
        ${ads.byCampaign.length ? `<div class="table-wrap"><table><thead><tr><th>Kampagne</th><th>Sponsor</th><th>Anzeigen</th><th>Klicks</th><th>Klickrate</th><th>Geräte</th><th>Vorschau</th></tr></thead><tbody>
          ${ads.byCampaign.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.sponsor)}</td><td class="mono">${c.impressions}</td><td class="mono">${c.clicks}</td><td class="mono">${c.ctr} %</td><td class="mono">${c.devices || 0}</td><td class="mono">${c.previews || 0}</td></tr>`).join('')}
        </tbody></table></div>` : '<p class="muted">Keine Daten im Zeitraum.</p>'}
      </div>
    </div>
    ${ads.byCity.length ? `<div class="card"><div class="card-head"><h2>Nach Stadt</h2></div><div class="table-wrap"><table><thead><tr><th>Stadt</th><th>Anzeigen</th><th>Klicks</th><th>Klickrate</th></tr></thead><tbody>
      ${ads.byCity.map(c => `<tr><td>${esc(c.city)}</td><td class="mono">${c.impressions}</td><td class="mono">${c.clicks}</td><td class="mono">${c.ctr} %</td></tr>`).join('')}
    </tbody></table></div></div>` : ''}

    <h2 style="margin-top:10px">Restaurants und Standorte</h2>
    <div class="grid grid-4">
      <div class="stat"><div class="label">Schnellansichten</div><div class="value">${locs.totals.pin_click}</div><div class="hint">Kurzansicht über den Pin geöffnet, nur mit Einwilligung</div></div>
      <div class="stat"><div class="label">Detailaufrufe</div><div class="value">${locs.totals.detail_view}</div></div>
      <div class="stat"><div class="label">Routen-Klicks</div><div class="value">${locs.totals.route_click}</div></div>
      <div class="stat"><div class="label">Telefon / Website</div><div class="value">${locs.totals.phone_click} / ${locs.totals.website_click}</div><div class="hint">${locs.totals.favorite_add} Favoriten gespeichert</div></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Je Standort</h2><div class="page-actions"><a class="btn btn-sm" href="/api/v1/admin/stats/locations/export.csv?${q}">CSV</a><a class="btn btn-sm" href="/api/v1/admin/stats/locations/export.pdf?${q}">PDF</a></div></div>
      <p class="muted small">Erfasst werden Klicks und Aufrufe in der App. Das sind keine Besuche im Laden und keine Reservierungen. "Schnellansicht" zählt, wie oft die Kurzansicht eines Standorts geöffnet wurde (Tippen auf den Pin auf der Karte). Sie wird an einer Stelle in der App gezählt, nur mit Einwilligung, und ist nicht öffentlich sichtbar.</p>
      ${locs.locations.length ? `<div class="table-wrap"><table><thead><tr><th>Standort</th><th>Stadt</th><th>Schnellansicht</th><th>Detailaufrufe</th><th>Route</th><th>Telefon</th><th>Website</th><th>Favoriten</th></tr></thead><tbody>
        ${locs.locations.map(l => `<tr><td><a href="#/locations/${l.id}">${esc(l.name)}</a><div class="bar" style="width:${Math.round(((l.detail_view || 0) / maxClicks) * 100)}%;margin-top:4px"></div></td><td>${esc(l.city)}</td>
          <td class="mono">${l.pin_click}</td><td class="mono">${l.detail_view}</td><td class="mono">${l.route_click}</td>
          <td class="mono">${l.phone_click}</td><td class="mono">${l.website_click}</td><td class="mono">${l.favorite_add}</td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Keine Daten im Zeitraum.</p>'}
    </div>
    <div class="card">
      <div class="card-head"><h2>Aufrufe pro Tag</h2></div>
      ${locs.byDay.length ? `<div class="bars">${locs.byDay.map(d => `<div class="bar-row"><span class="small">${esc(d.day)}</span><span class="bar" style="width:${Math.round(((d.detail_view || 0) / maxLocDay) * 100)}%"></span><span class="mono">${d.detail_view}</span></div>`).join('')}</div>` : '<p class="muted">Keine Daten im Zeitraum.</p>'}
    </div>`;

  const go = () => {
    const range = $('#stats-range').value;
    const q2 = new URLSearchParams({ range });
    if (range === 'custom') {
      if ($('#stats-from').value) q2.set('from', $('#stats-from').value);
      if ($('#stats-to').value) q2.set('to', $('#stats-to').value);
    }
    location.hash = `#/stats?${q2}`;
  };
  $('#stats-apply').addEventListener('click', go);
  $('#stats-range').addEventListener('change', () => {
    const custom = $('#stats-range').value === 'custom';
    $('#stats-from').disabled = !custom;
    $('#stats-to').disabled = !custom;
    if (!custom) go();
  });
}

/* ---------------- Push ---------------- */
async function renderPush() {
  activeNav('push');
  const [status, messages, devices] = await Promise.all([
    api('/api/v1/admin/push/status'),
    api('/api/v1/admin/push/messages'),
    api('/api/v1/admin/push/devices'),
  ]);
  setTitle('Push-Benachrichtigungen', '');
  const statusBadge = status.configured
    ? `<span class="badge badge-verified">Firebase verbunden (${esc(status.projectId || '')})</span>`
    : '<span class="badge badge-recheck">Firebase nicht eingerichtet</span>';
  $('#view').innerHTML = `
    <div class="grid grid-4">
      <div class="stat accent"><div class="label">Registrierte Geräte</div><div class="value">${devices.enabled}</div><div class="hint">${devices.total} insgesamt</div></div>
      <div class="stat"><div class="label">Versand</div><div class="value">${status.configured ? 'bereit' : 'aus'}</div><div class="hint">${statusBadge}</div></div>
      <div class="stat"><div class="label">Automatik</div><div class="value">${status.autoNewLocation ? 'an' : 'aus'}</div><div class="hint">neue geprüfte Standorte</div></div>
      <div class="stat"><div class="label">Standard-Radius</div><div class="value">${status.defaultRadiusKm} km</div><div class="hint">Vorgabe für Geräte</div></div>
    </div>
    ${status.configured ? '' : `<div class="card"><div class="card-head"><h2>Einrichtung nötig</h2></div>
      <p class="muted">Ohne Firebase-Projekt wird nichts gesendet. Die Anleitung steht in <code>docs/PUSH-SETUP.md</code>: Firebase-Projekt anlegen, Service-Konto-Schlüssel als JSON herunterladen und hier unter Einstellungen einfügen. Bis dahin bleibt der Versand gesperrt, statt Erfolg zu melden.</p></div>`}
    <div class="card">
      <div class="card-head"><h2>Neue Nachricht</h2></div>
      <div class="form-grid">
        <label>Titel (Deutsch)<input id="pm-title" placeholder="Neu in Berlin: …"></label>
        <label>Text (Deutsch)<textarea id="pm-body" rows="2"></textarea></label>
        <label>Titel (Englisch, optional)<input id="pm-title-en"></label>
        <label>Text (Englisch, optional)<textarea id="pm-body-en" rows="2"></textarea></label>
        <label>Titel (Arabisch, optional)<input id="pm-title-ar" dir="rtl"></label>
        <label>Text (Arabisch, optional)<textarea id="pm-body-ar" rows="2" dir="rtl"></textarea></label>
        <label>Gebiet<select id="pm-scope"><option value="all">deutschlandweit</option><option value="city">Stadt</option><option value="region">Region</option><option value="country">Land</option></select></label>
        <label>Stadt / Region<input id="pm-city"></label>
        <label>Zeitpunkt (leer = sofort als Entwurf)<input type="datetime-local" id="pm-when"></label>
      </div>
      <p class="muted small">Die Nachricht geht in der Sprache des jeweiligen Geräts raus, wenn die Übersetzungen ausgefüllt sind. Ein Klick auf die Benachrichtigung öffnet den Standort, wenn eine Standort-ID gesetzt ist.</p>
      <button class="btn btn-primary" id="pm-create" style="margin-top:12px">Nachricht anlegen</button>
    </div>
    <div class="card">
      <div class="card-head"><h2>Nachrichten</h2><span class="muted small">${messages.messages.length} Einträge</span></div>
      ${messages.messages.length ? `<div class="table-wrap"><table><thead><tr><th>Titel</th><th>Gebiet</th><th>Status</th><th>Zeitpunkt</th><th>Versand</th><th></th></tr></thead><tbody>
        ${messages.messages.map(m => `<tr>
          <td><strong>${esc(m.title)}</strong><div class="muted small">${esc((m.body || '').slice(0, 90))}</div>${m.location_name ? `<div class="muted small">Standort: ${esc(m.location_name)}</div>` : ''}</td>
          <td>${esc(m.scope === 'city' ? m.city || '' : m.scope === 'region' ? m.region || '' : m.scope === 'country' ? m.country || '' : 'deutschlandweit')}</td>
          <td>${badgePush(m.status)}${m.error ? `<div class="muted small">${esc(m.error)}</div>` : ''}</td>
          <td class="small">${m.scheduled_at ? fmtDateTime(m.scheduled_at) : '–'}<div class="muted small">${m.sent_at ? 'gesendet ' + fmtDateTime(m.sent_at) : ''}</div></td>
          <td class="mono">${m.sent_count} / ${m.target_count}${m.failed_count ? ` <span class="badge badge-recheck">${m.failed_count} Fehler</span>` : ''}</td>
          <td class="actions">
            ${m.status === 'sent' ? '' : `<button class="btn btn-sm btn-primary" data-push-send="${m.id}" ${status.configured ? '' : 'disabled title="Firebase nicht eingerichtet"'}>Senden</button>`}
            <button class="btn btn-sm" data-push-del="${m.id}">Löschen</button>
          </td>
        </tr>`).join('')}
      </tbody></table></div>` : '<p class="muted">Noch keine Nachrichten.</p>'}
    </div>
    <div class="grid grid-2">
      <div class="card"><div class="card-head"><h2>Geräte nach Stadt</h2></div>
        ${devices.byCity.length ? `<div class="bars">${devices.byCity.map(c => `<div class="bar-row"><span>${esc(c.city)}</span><span class="bar" style="width:${Math.round((c.c / Math.max(1, devices.enabled)) * 100)}%"></span><span class="mono">${c.c}</span></div>`).join('')}</div>` : '<p class="muted">Noch keine Geräte registriert.</p>'}
      </div>
      <div class="card"><div class="card-head"><h2>Geräte nach Sprache</h2></div>
        ${devices.byLanguage.length ? `<div class="bars">${devices.byLanguage.map(c => `<div class="bar-row"><span>${esc(c.language)}</span><span class="bar" style="width:${Math.round((c.c / Math.max(1, devices.enabled)) * 100)}%"></span><span class="mono">${c.c}</span></div>`).join('')}</div>` : '<p class="muted">Noch keine Geräte registriert.</p>'}
      </div>
    </div>`;

  $('#pm-create').addEventListener('click', async () => {
    const scope = $('#pm-scope').value;
    const cityOrRegion = $('#pm-city').value.trim();
    try {
      await api('/api/v1/admin/push/messages', { method: 'POST', body: {
        title: $('#pm-title').value, body: $('#pm-body').value,
        titleEn: $('#pm-title-en').value || undefined, bodyEn: $('#pm-body-en').value || undefined,
        titleAr: $('#pm-title-ar').value || undefined, bodyAr: $('#pm-body-ar').value || undefined,
        scope, city: scope === 'city' ? cityOrRegion : undefined, region: scope === 'region' ? cityOrRegion : undefined,
        scheduledAt: $('#pm-when').value ? new Date($('#pm-when').value).toISOString() : undefined,
      } });
      toast('Nachricht angelegt.');
      renderPush();
    } catch (e) { toast(e.message, true); }
  });
  document.querySelectorAll('[data-push-send]').forEach(b => b.addEventListener('click', async () => {
    const ok = await confirmDialog({ title: 'Jetzt senden?', text: 'Die Nachricht geht sofort an alle passenden Geräte.', confirmLabel: 'Senden' });
    if (!ok) return;
    try {
      const res = await api(`/api/v1/admin/push/messages/${b.dataset.pushSend}/send`, { method: 'POST' });
      toast(`${res.sent} gesendet, ${res.failed} fehlgeschlagen.`);
      renderPush();
    } catch (e) { toast(e.message, true); }
  }));
  document.querySelectorAll('[data-push-del]').forEach(b => b.addEventListener('click', async () => {
    await api(`/api/v1/admin/push/messages/${b.dataset.pushDel}`, { method: 'DELETE' });
    renderPush();
  }));
}

function badgePush(status) {
  const map = { draft: ['badge-pending', 'Entwurf'], scheduled: ['badge-demo', 'geplant'], sending: ['badge-pending', 'läuft'], sent: ['badge-verified', 'gesendet'], failed: ['badge-recheck', 'fehlgeschlagen'] };
  const [cls, label] = map[status] || ['badge-disabled', status];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}
