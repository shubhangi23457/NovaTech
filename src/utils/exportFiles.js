// Browser-compatible CSV, Excel (.xlsx), and PDF generation + CSV/XLSX parsing.
// Zero external dependencies; uses standard browser Blob / TextEncoder / DecompressionStream APIs.

const FORMULA_START = /^[=+\-@\t\r]/;

export function safeCell(value) {
  const text = value == null ? '' : String(value);
  return FORMULA_START.test(text) ? `'${text}` : text;
}

export function csvCell(value) {
  const text = safeCell(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function buildCsvText(headers, rows) {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function downloadCsv(filename, headers, rows) {
  const text = buildCsvText(headers, rows);
  downloadBlob(filename, new Blob(['\uFEFF', text], { type: 'text/csv;charset=utf-8' }));
}

// ---------- Pure-JS ZIP (Method 0 STORE) + OOXML .xlsx Generator ----------
const xmlEscape = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function concatUint8(chunks) {
  const total = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.length; }
  return out;
}

function buildZipBytes(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const data = entry.data instanceof Uint8Array ? entry.data : encoder.encode(entry.data);
    const nameBytes = encoder.encode(entry.name);
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(8, 0, true); // STORE (method 0)
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);

    localParts.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(10, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);

    centralParts.push(central);
    offset += local.length + data.length;
  }

  const centralAll = concatUint8(centralParts);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralAll.length, true);
  ev.setUint32(16, offset, true);

  return concatUint8([...localParts, centralAll, eocd]);
}

function colRef(index) {
  let s = '';
  let n = index + 1;
  while (n > 0) {
    const r = (n - 1) % 26;
    s = String.fromCharCode(65 + r) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

export function buildXlsxBytes(sheetName, headers, rows) {
  const safeSheet = xmlEscape(String(sheetName || 'Report').slice(0, 31));
  const allRows = [headers, ...rows];
  const sheetRows = allRows.map((r, rIdx) => {
    const cells = r.map((val, cIdx) => {
      const ref = `${colRef(cIdx)}${rIdx + 1}`;
      if (typeof val === 'number' && Number.isFinite(val)) {
        return `<c r="${ref}" t="n"><v>${val}</v></c>`;
      }
      return `<c r="${ref}" t="inlineStr"><is><t>${xmlEscape(safeCell(val))}</t></is></c>`;
    }).join('');
    return `<row r="${rIdx + 1}">${cells}</row>`;
  }).join('');

  return buildZipBytes([
    {
      name: '[Content_Types].xml',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    },
    {
      name: '_rels/.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${safeSheet}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      data: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
    },
  ]);
}

export function downloadXlsx(filename, sheetName, headers, rows) {
  const bytes = buildXlsxBytes(sheetName, headers, rows);
  downloadBlob(filename, new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
}

// ---------- Pure-JS PDF 1.4 Generator ----------
const pdfEscape = (s) => String(s ?? '')
  .replace(/₹/g, 'Rs.')
  .replace(/[^\x20-\x7E]/g, ' ')
  .replace(/\\/g, '\\\\')
  .replace(/\(/g, '\\(')
  .replace(/\)/g, '\\)');

export function buildPdfBytes(title, subtitle, headers, rows) {
  const colWidths = headers.map((h, i) => {
    const maxLen = Math.max(String(h).length, ...rows.slice(0, 60).map((r) => String(r[i] ?? '').length));
    return Math.min(24, Math.max(8, maxLen + 2));
  });
  const formatLine = (vals) => vals.map((v, i) => {
    const s = String(v ?? '').replace(/₹/g, 'Rs.');
    const w = colWidths[i];
    return s.length >= w ? `${s.slice(0, w - 2)}..` : s.padEnd(w, ' ');
  }).join(' ');

  const linesPerPage = 44;
  const headerLine = formatLine(headers);
  const divider = '-'.repeat(Math.min(96, headerLine.length));
  const dataLines = rows.map(formatLine);
  const pages = [];
  for (let i = 0; i < Math.max(1, dataLines.length); i += linesPerPage) {
    pages.push(dataLines.slice(i, i + linesPerPage));
  }

  const objects = [];
  const addObj = (body) => { objects.push(body); return objects.length; };
  const fontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>');
  const boldFontId = addObj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>');
  const pageIds = [];

  for (let p = 0; p < pages.length; p += 1) {
    const ops = [
      'BT',
      `/F2 14 Tf 36 756 Td (${pdfEscape(title)}) Tj`,
      `/F1 9 Tf 0 -16 Td (${pdfEscape(subtitle)}  |  Page ${p + 1}/${pages.length}) Tj`,
      `0 -18 Td (${pdfEscape(headerLine)}) Tj`,
      `0 -12 Td (${pdfEscape(divider)}) Tj`,
    ];
    for (const line of pages[p]) ops.push(`0 -13 Td (${pdfEscape(line)}) Tj`);
    if (pages[p].length === 0) ops.push('0 -16 Td (No rows match the selected filters.) Tj');
    ops.push('ET');
    const stream = ops.join('\n');
    const contentId = addObj(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
    const pageId = addObj(`<< /Type /Page /Parent {{PAGES_ID}} 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontId} 0 R /F2 ${boldFontId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    pageIds.push(pageId);
  }

  const pagesId = addObj(`<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageIds.length} >>`);
  const catalogId = addObj(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`);

  const finalObjects = objects.map((o) => o.replace('{{PAGES_ID}}', String(pagesId)));
  const chunks = ['%PDF-1.4\n'];
  const offsets = [0];
  let pos = chunks[0].length;

  for (let i = 0; i < finalObjects.length; i += 1) {
    const chunk = `${i + 1} 0 obj\n${finalObjects[i]}\nendobj\n`;
    offsets.push(pos);
    chunks.push(chunk);
    pos += chunk.length;
  }

  const xrefPos = pos;
  const xref = [`xref\n0 ${finalObjects.length + 1}\n0000000000 65535 f \n`];
  for (let i = 1; i < offsets.length; i += 1) xref.push(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  const trailer = `trailer\n<< /Size ${finalObjects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  chunks.push(...xref, trailer);

  const text = chunks.join('');
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}

export function downloadPdf(filename, title, subtitle, headers, rows) {
  const bytes = buildPdfBytes(title, subtitle, headers, rows);
  downloadBlob(filename, new Blob([bytes], { type: 'application/pdf' }));
}

// ---------- Browser CSV & XLSX Parsing (for Bulk Product Upload) ----------
export function parseCsvText(text) {
  const clean = String(text || '').replace(/^\uFEFF/, '');
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') { cell += '"'; i += 1; }
      else if (ch === '"') inQuotes = false;
      else cell += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\r' && clean[i + 1] === '\n') {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
      i += 1;
    } else if (ch === '\n' || ch === '\r') {
      row.push(cell.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some(Boolean)) rows.push(row);
  if (rows.length === 0) return [];
  const headers = rows[0].map((h) => h.trim());
  return rows.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
}

async function readZipEntries(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(arrayBuffer);
  const decoder = new TextDecoder();
  const entries = new Map();

  let offset = 0;
  while (offset + 30 <= bytes.length) {
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const name = decoder.decode(bytes.slice(offset + 30, offset + 30 + nameLen));
    const dataStart = offset + 30 + nameLen + extraLen;
    const raw = bytes.slice(dataStart, dataStart + compSize);

    if (method === 0) {
      entries.set(name, decoder.decode(raw));
    } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
      try {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([raw]).stream().pipeThrough(ds);
        const text = await new Response(stream).text();
        entries.set(name, text);
      } catch { /* ignore unreadable entry */ }
    }
    offset = dataStart + compSize;
  }
  return entries;
}

function colIndexFromRef(ref) {
  const letters = String(ref || '').replace(/\d+/g, '');
  let idx = 0;
  for (let i = 0; i < letters.length; i += 1) idx = idx * 26 + (letters.charCodeAt(i) - 64);
  return Math.max(0, idx - 1);
}

export async function parseSpreadsheetFile(file) {
  const lower = String(file?.name || '').toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    return parseCsvText(await file.text());
  }
  if (lower.endsWith('.xlsx')) {
    const buf = await file.arrayBuffer();
    const entries = await readZipEntries(buf);
    const sheetXml = entries.get('xl/worksheets/sheet1.xml');
    if (!sheetXml) throw new Error('Could not read worksheet 1 from the .xlsx file. Try exporting from Excel as CSV or standard XLSX.');
    const doc = new DOMParser().parseFromString(sheetXml, 'application/xml');
    const sharedXml = entries.get('xl/sharedStrings.xml');
    const shared = [];
    if (sharedXml) {
      const sDoc = new DOMParser().parseFromString(sharedXml, 'application/xml');
      sDoc.querySelectorAll('si').forEach((si) => shared.push(si.textContent || ''));
    }
    const rowNodes = [...doc.querySelectorAll('sheetData > row')];
    const grid = rowNodes.map((rNode) => {
      const cells = [];
      rNode.querySelectorAll('c').forEach((c) => {
        const idx = colIndexFromRef(c.getAttribute('r'));
        const type = c.getAttribute('t');
        let val = '';
        if (type === 's') val = shared[Number(c.querySelector('v')?.textContent || 0)] || '';
        else if (type === 'inlineStr') val = c.querySelector('is t')?.textContent || '';
        else val = c.querySelector('v')?.textContent || '';
        cells[idx] = val.trim();
      });
      return cells;
    }).filter((r) => r.some(Boolean));

    if (!grid.length) return [];
    const headers = grid[0].map((h) => String(h || '').trim());
    return grid.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, r[i] ?? ''])));
  }
  throw new Error('Unsupported file format. Upload a .csv or .xlsx spreadsheet.');
}
