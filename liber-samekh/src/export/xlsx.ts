import type { Cell, Table } from './tables';
import { ByteSink, ZipStream } from './zipstream';

/**
 * Minimal, dependency-free Office Open XML (SpreadsheetML) writer.
 * Inline strings, numeric cells, a bold header row, frozen header pane.
 * Excel's hard limit is 1,048,576 rows x 16,384 columns per worksheet; rows
 * beyond MAX_DATA_ROWS are not written and the sheet says so on its last row.
 */
export const EXCEL_MAX_ROWS = 1048576;
export const MAX_DATA_ROWS = EXCEL_MAX_ROWS - 2; // header + truncation notice

const xmlEsc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!)).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
const colCache: string[] = [];
export function colName(i: number): string {
  if (colCache[i]) return colCache[i];
  let n = i + 1, s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
  return (colCache[i] = s);
}
export const safeSheetName = (s: string) => s.replace(/[\[\]:*?/\\]/g, ' ').slice(0, 31);

function cellXml(v: Cell, ref: string, style = 0): string {
  if (v === null || v === undefined || v === '' || (typeof v === 'number' && !Number.isFinite(v))) return '';
  const st = style ? ` s="${style}"` : '';
  if (typeof v === 'number') return `<c r="${ref}"${st}><v>${v}</v></c>`;
  if (typeof v === 'boolean') return `<c r="${ref}"${st}><v>${v ? 1 : 0}</v></c>`;
  return `<c r="${ref}"${st} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(String(v).slice(0, 32767))}</t></is></c>`;
}
const rowXml = (cells: Cell[], r: number, style = 0) => `<row r="${r}">${cells.map((v, i) => cellXml(v, `${colName(i)}${r}`, style)).join('')}</row>`;

export interface SheetSource { name: string; columns: string[]; rows: AsyncIterable<Cell[]> | Iterable<Cell[]>; note?: string; }
export const tableSource = (t: Table): SheetSource => ({ name: t.name, columns: t.columns, rows: t.rows, note: t.note });

async function* sheetXml(s: SheetSource, stats: { rows: number; truncated: boolean }) {
  yield '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'
    + '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><sheetData>';
  yield rowXml(s.columns, 1, 1);
  let r = 1, buf: string[] = [];
  for await (const row of s.rows as AsyncIterable<Cell[]>) {
    if (r - 1 >= MAX_DATA_ROWS) { stats.truncated = true; continue; }
    r++; buf.push(rowXml(row, r));
    if (buf.length >= 2000) { yield buf.join(''); buf = []; }
  }
  if (buf.length) yield buf.join('');
  stats.rows = r - 1;
  if (stats.truncated) yield rowXml([`TRUNCATED at ${MAX_DATA_ROWS} rows (Excel limit). The complete data are in the research ZIP.`], r + 1);
  else if (s.note) yield rowXml([`Note: ${s.note}`], r + 2);
  yield '</sheetData></worksheet>';
}

export async function writeXlsx(sheets: SheetSource[], sink: ByteSink): Promise<{ sheet: string; rows: number; truncated: boolean }[]> {
  const z = new ZipStream(sink), report: { sheet: string; rows: number; truncated: boolean }[] = [];
  const names = sheets.map((s) => safeSheetName(s.name));
  await z.add('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('') + '</Types>');
  await z.add('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>');
  await z.add('docProps/core.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>Liber Samekh EEG session</dc:title><dc:creator>Liber Samekh (Discovery Science, Inc.)</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`);
  await z.add('xl/workbook.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'
    + names.map((n, i) => `<sheet name="${xmlEsc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('') + '</sheets></workbook>');
  await z.add('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
    + `<Relationship Id="rId${names.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`);
  await z.add('xl/styles.xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>');
  for (let i = 0; i < sheets.length; i++) {
    const st = { rows: 0, truncated: false };
    await z.addStream(`xl/worksheets/sheet${i + 1}.xml`, sheetXml(sheets[i], st));
    report.push({ sheet: names[i], ...st });
  }
  await z.finish();
  return report;
}
