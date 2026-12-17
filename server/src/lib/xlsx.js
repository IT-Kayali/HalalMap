import { createZip, readZip } from './zip.js';

// XLSX schreiben und lesen ohne Abhängigkeiten.
// Geschrieben werden Inline-Strings, gelesen werden die üblichen Excel-Varianten
// (Inline-Strings, Shared Strings, Zahlen, Formel-Ergebnisse).

function xmlEscape(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/\r?\n/g, '&#10;');
}

function colName(index) {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function safeSheetName(name, fallback) {
  const cleaned = String(name || fallback || 'Tabelle').replace(/[\[\]:*?/\\]/g, ' ').trim().slice(0, 31);
  return cleaned || fallback || 'Tabelle';
}

function cellXml(value, ref) {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) return `<c r="${ref}"><v>${value}</v></c>`;
  if (typeof value === 'boolean') return `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`;
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlEscape(value)}</t></is></c>`;
}

/// sheets: [{ name, rows: [[...]] }]
export function buildXlsx(sheets) {
  const list = (sheets || []).filter(s => s && Array.isArray(s.rows));
  if (!list.length) throw new Error('Keine Tabellen zum Schreiben.');
  const files = [];
  const sheetEntries = list.map((sheet, i) => ({
    name: safeSheetName(sheet.name, `Tabelle${i + 1}`),
    path: `xl/worksheets/sheet${i + 1}.xml`,
    rows: sheet.rows,
    cols: sheet.columnWidths || null,
  }));

  files.push({
    name: '[Content_Types].xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheetEntries.map((s, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('\n')}
</Types>`,
  });

  files.push({
    name: '_rels/.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`,
  });

  files.push({
    name: 'xl/workbook.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>${sheetEntries.map((s, i) => `<sheet name="${xmlEscape(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>
</workbook>`,
  });

  files.push({
    name: 'xl/_rels/workbook.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${sheetEntries.map((s, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('\n')}
<Relationship Id="rId${sheetEntries.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`,
  });

  files.push({
    name: 'xl/styles.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`,
  });

  for (const sheet of sheetEntries) {
    const rowsXml = sheet.rows.map((row, r) => {
      const cells = row.map((value, c) => cellXml(value, `${colName(c)}${r + 1}`)).join('');
      return `<row r="${r + 1}">${cells}</row>`;
    }).join('');
    const widths = sheet.cols
      ? `<cols>${sheet.cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>`
      : '';
    const firstRow = sheet.rows.length ? '<sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView>' : '<sheetView workbookViewId="0"/>';
    files.push({
      name: sheet.path,
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetViews>${firstRow}</sheetViews>
${widths}
<sheetData>${rowsXml}</sheetData>
</worksheet>`,
    });
  }

  return createZip(files);
}

function decodeXml(text) {
  return String(text)
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function columnIndex(ref) {
  const letters = String(ref || '').replace(/[^A-Z]/gi, '').toUpperCase();
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function textOfRuns(xml) {
  const parts = [...String(xml).matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(m => decodeXml(m[1]));
  return parts.join('');
}

function parseSharedStrings(xml) {
  if (!xml) return [];
  const out = [];
  for (const m of String(xml).matchAll(/<si>([\s\S]*?)<\/si>/g)) out.push(textOfRuns(m[1]));
  return out;
}

function parseSheet(xml, shared) {
  const rows = [];
  if (!xml) return rows;
  for (const rowMatch of String(xml).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells = [];
    for (const cellMatch of rowMatch[1].matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cellMatch[1] || '';
      const inner = cellMatch[2] || '';
      const refMatch = attrs.match(/r="([A-Z]+\d+)"/i);
      const typeMatch = attrs.match(/t="([^"]+)"/);
      const type = typeMatch ? typeMatch[1] : 'n';
      const idx = refMatch ? columnIndex(refMatch[1]) : cells.length;
      let value = '';
      if (type === 's') {
        const v = inner.match(/<v>([\s\S]*?)<\/v>/);
        value = v ? (shared[Number.parseInt(decodeXml(v[1]), 10)] ?? '') : '';
      } else if (type === 'inlineStr') {
        value = textOfRuns(inner);
      } else if (type === 'str' || type === 'e') {
        const v = inner.match(/<v>([\s\S]*?)<\/v>/);
        value = v ? decodeXml(v[1]) : '';
      } else if (type === 'b') {
        const v = inner.match(/<v>([\s\S]*?)<\/v>/);
        value = v && decodeXml(v[1]) === '1' ? 'true' : 'false';
      } else {
        const v = inner.match(/<v>([\s\S]*?)<\/v>/);
        value = v ? decodeXml(v[1]) : '';
      }
      while (cells.length < idx) cells.push('');
      cells[idx] = value;
    }
    rows.push(cells);
  }
  return rows;
}

/// Liest eine XLSX-Datei. Rückgabe: [{ name, rows }]
export function parseXlsx(buf) {
  const entries = new Map(readZip(buf).map(e => [e.name.replace(/^\/+/, ''), e.data]));
  const shared = parseSharedStrings(entries.get('xl/sharedStrings.xml')?.toString('utf8'));
  const workbook = entries.get('xl/workbook.xml')?.toString('utf8') || '';
  const relsXml = entries.get('xl/_rels/workbook.xml.rels')?.toString('utf8') || '';
  const rels = new Map();
  for (const rel of relsXml.matchAll(/<Relationship\b[^>]*>/g)) {
    const tag = rel[0];
    const id = tag.match(/Id="([^"]+)"/);
    const target = tag.match(/Target="([^"]+)"/);
    if (id && target) rels.set(id[1], target[1]);
  }
  const sheets = [];
  for (const sheet of workbook.matchAll(/<sheet\b[^>]*>/g)) {
    const tag = sheet[0];
    const name = tag.match(/name="([^"]*)"/);
    const rid = tag.match(/r:id="([^"]+)"/) || tag.match(/relationshipId="([^"]+)"/);
    let path = rid ? rels.get(rid[1]) : null;
    if (!path) continue;
    path = path.replace(/^\/+/, '');
    if (!path.startsWith('xl/')) path = `xl/${path}`;
    const data = entries.get(path);
    if (!data) continue;
    sheets.push({ name: decodeXml(name ? name[1] : path), rows: parseSheet(data.toString('utf8'), shared) });
  }
  if (!sheets.length) {
    // Fallback: erstes Arbeitsblatt direkt lesen.
    const first = [...entries.keys()].filter(n => n.startsWith('xl/worksheets/') && n.endsWith('.xml')).sort()[0];
    if (first) sheets.push({ name: 'Tabelle1', rows: parseSheet(entries.get(first).toString('utf8'), shared) });
  }
  return sheets;
}
