// Sehr kleiner PDF-Erzeuger für Tabellenberichte (keine externen Bibliotheken).
// Reicht für Sponsoren-Nachweise: Titel, Zeitraum, Tabelle, Fußzeile, Seitenzahlen.

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 42;

function escText(value) {
  return String(value === null || value === undefined ? '' : value)
    .replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

function widthOf(text, size) {
  return String(text).length * size * 0.5;
}

function fit(text, maxWidth, size) {
  let out = String(text === null || text === undefined ? '' : text);
  while (widthOf(out, size) > maxWidth && out.length > 1) out = out.slice(0, -2) + '…';
  return out.replace(/…/g, '..');
}

export function buildTablePdf({ title, subtitle, columns, rows, footer }) {
  const rowsPerPage = 34;
  const pages = [];
  for (let i = 0; i < Math.max(1, Math.ceil(rows.length / rowsPerPage)); i++) {
    pages.push(rows.slice(i * rowsPerPage, (i + 1) * rowsPerPage));
  }
  const colWidths = columns.map(c => c.width || Math.floor((PAGE_W - 2 * MARGIN) / columns.length));
  const objects = [];
  const contentStreams = [];

  pages.forEach((pageRows, pageIndex) => {
    const lines = [];
    let y = PAGE_H - MARGIN - 18;
    lines.push(`BT /F1 16 Tf ${MARGIN} ${y} Td (${escText(title)}) Tj ET`);
    y -= 16;
    if (subtitle) {
      lines.push(`BT /F2 9.5 Tf ${MARGIN} ${y} Td (${escText(subtitle)}) Tj ET`);
      y -= 18;
    }
    // Kopfzeile
    let x = MARGIN;
    columns.forEach((col, i) => {
      lines.push(`BT /F1 8.5 Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escText(fit(col.label, colWidths[i] - 6, 8.5))}) Tj ET`);
      x += colWidths[i];
    });
    y -= 6;
    lines.push(`${MARGIN} ${y.toFixed(1)} m ${(PAGE_W - MARGIN).toFixed(1)} ${y.toFixed(1)} l S`);
    y -= 12;
    for (const row of pageRows) {
      x = MARGIN;
      columns.forEach((col, i) => {
        lines.push(`BT /F2 8.5 Tf ${x.toFixed(1)} ${y.toFixed(1)} Td (${escText(fit(row[col.key], colWidths[i] - 6, 8.5))}) Tj ET`);
        x += colWidths[i];
      });
      y -= 13;
    }
    lines.push(`BT /F2 8 Tf ${MARGIN} ${(MARGIN).toFixed(1)} Td (${escText(footer || '')}) Tj ET`);
    lines.push(`BT /F2 8 Tf ${(PAGE_W - MARGIN - 40).toFixed(1)} ${MARGIN.toFixed(1)} Td (Seite ${pageIndex + 1} / ${pages.length}) Tj ET`);
    contentStreams.push(lines.join('\n'));
  });

  // Objekte: 1 Katalog, 2 Pages, 3.. Seiten, dann Schriften, dann Inhalte
  const pageCount = pages.length;
  const pageObjStart = 3;
  const fontBoldObj = pageObjStart + pageCount;
  const fontRegularObj = fontBoldObj + 1;
  const contentObjStart = fontRegularObj + 1;

  objects[1] = `<< /Type /Catalog /Pages 2 0 R >>`;
  const kids = Array.from({ length: pageCount }, (_, i) => `${pageObjStart + i} 0 R`).join(' ');
  objects[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pageCount} >>`;
  for (let i = 0; i < pageCount; i++) {
    objects[pageObjStart + i] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] /Resources << /Font << /F1 ${fontBoldObj} 0 R /F2 ${fontRegularObj} 0 R >> >> /Contents ${contentObjStart + i} 0 R >>`;
  }
  objects[fontBoldObj] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>`;
  objects[fontRegularObj] = `<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>`;
  for (let i = 0; i < pageCount; i++) {
    const stream = contentStreams[i];
    objects[contentObjStart + i] = `<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`;
  }

  let pdf = '%PDF-1.4\n';
  const offsets = [];
  for (let i = 1; i < objects.length; i++) {
    if (!objects[i]) continue;
    offsets[i] = Buffer.byteLength(pdf, 'latin1');
    pdf += `${i} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  const total = objects.length;
  pdf += `xref\n0 ${total}\n0000000000 65535 f \n`;
  for (let i = 1; i < total; i++) {
    pdf += `${String(offsets[i] || 0).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${total} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
