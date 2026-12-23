// Writes an Excel workbook (.xlsx) without any library: Office Open XML in a stored zip.
import { epochDay, day } from './rules.js';
const crcT = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = b => { let c = ~0; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (~c) >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for (const f of files) {
    const n = enc.encode(f.name), d = enc.encode(f.data), c = crc32(d);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(12, 0x21, true);
    h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
    parts.push(h, n, d);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(14, 0x21, true);
    ch.setUint32(16, c, true); ch.setUint32(20, d.length, true); ch.setUint32(24, d.length, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
    central.push(ch, n); off += 30 + n.length + d.length;
  }
  const size = central.reduce((a, x) => a + x.byteLength, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, size, true); e.setUint32(16, off, true);
  return [...parts, ...central, e];
}
const xesc = s => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const colName = i => { let s = ''; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const serial = d => epochDay(d) + 25569;
function sheetXml(cols, rows) {
  const cell = (v, r, c) => { const ref = colName(c) + r; if (v == null || v === '') return ''; if (v.day) return `<c r="${ref}" s="1"><v>${Math.round(serial(v.day))}</v></c>`; if (typeof v === 'number') return `<c r="${ref}" s="3"><v>${v}</v></c>`; const s = String(v); return `<c r="${ref}" t="inlineStr" s="3"><is><t xml:space="preserve">${xesc(s)}</t></is></c>`; };
  const head = `<row r="1">${cols.map((c, i) => `<c r="${colName(i)}1" t="inlineStr" s="2"><is><t>${xesc(c[0])}</t></is></c>`).join('')}</row>`;
  const body = rows.map((r, ri) => `<row r="${ri + 2}">${r.map((v, ci) => cell(v, ri + 2, ci)).join('')}</row>`).join('');
  const last = colName(cols.length - 1) + (rows.length + 1);
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols.map((c, i) => `<col min="${i + 1}" max="${i + 1}" width="${c[1]}" customWidth="1"/>`).join('')}</cols><sheetData>${head}${body}</sheetData>${rows.length ? `<autoFilter ref="A1:${last}"/>` : ''}</worksheet>`;
}

const NS = 'http://schemas.openxmlformats.org/', HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="${NS}spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy-mm-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF4B3FB5"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
/** sheets: [name, [[column, width]], rows][]. A cell is a text, a number or {day: 'yyyy-mm-dd'}. */
export function workbook(sheets) {
  const type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.', rel = `${NS}officeDocument/2006/relationships`;
  return new Blob(zip([
    { name: '[Content_Types].xml', data: `${HEAD}<Types xmlns="${NS}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${type}worksheet+xml"/>`).join('')}</Types>` },
    { name: '_rels/.rels', data: `${HEAD}<Relationships xmlns="${NS}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>` },
    { name: 'xl/workbook.xml', data: `${HEAD}<workbook xmlns="${NS}spreadsheetml/2006/main" xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${xesc(s[0])}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>` },
    { name: 'xl/_rels/workbook.xml.rels', data: `${HEAD}<Relationships xmlns="${NS}package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>` },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((s, i) => ({ name: `xl/worksheets/sheet${i + 1}.xml`, data: sheetXml(s[1], s[2]) })),
  ]), { type: type + 'sheet' });
}
const wd = d => day(d).toLocaleDateString('en-GB', { weekday: 'short' }), hours = m => Math.round(m / 60 * 100) / 100, pick = (a, f) => a.reduce((x, y) => x + (f(y) || 0), 0);
const hm = ms => new Date(ms).toTimeString().slice(0, 5), dms = ms => { const d = new Date(ms); return new Date(ms - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
/** The daily work log, a summary per day, and the time and missions recorded automatically. */
export function workLogBook(D, label) {
  const title = id => D.tasks.find(t => String(t.id) === String(id))?.title || '', by = (...f) => (a, b) => { for (const g of f) { const x = g(a), y = g(b); if (x !== y) return x < y ? -1 : 1; } return 0; };
  const log = [...D.workLog].sort(by(w => w.date, w => !w.startTime, w => w.startTime, w => w.updatedAt)), done = D.tasks.filter(t => t.status === 'DONE' && t.completedAt).sort(by(t => t.completedAt)), focus = [...D.focus].sort(by(f => f.date, f => f.startedAt));
  const days = [...new Set([...log.map(w => w.date), ...focus.map(f => f.date), ...done.map(t => dms(t.completedAt))])].sort(), mode = { pomodoro: 'Pomodoro', manual: 'Added on mission', academy: 'Academy study' };
  return workbook([
    ['Work Log', [['Date', 12], ['Day', 6], ['Start Time', 10], ['End Time', 10], ['Duration (min)', 10], ['Duration (hours)', 10], ['Activity Type', 24], ['Thesis Chapter / Area', 22], ['What I Worked On', 36], ['Details / Description', 50], ['Output / Deliverable', 32], ['Words Written', 9], ['Papers Read', 9], ['Status', 12], ['Problems / Blockers', 32], ['Next Steps', 32], ['Focus (1-5)', 8], ['Linked Mission', 30], ['Entry Saved At', 17]],
      log.map(w => [{ day: w.date }, wd(w.date), w.startTime, w.endTime, w.minutes, hours(w.minutes), w.activity, w.area, w.title, w.details, w.output, w.words || '', w.papers || '', w.status, w.problems, w.nextSteps, w.focus || '', title(w.taskId), `${dms(w.updatedAt)} ${hm(w.updatedAt)}`])],
    ['Daily Summary', [['Date', 12], ['Day', 6], ['Log Entries', 9], ['Logged Time (min)', 11], ['Logged Time (hours)', 11], ['Timer Time (min)', 11], ['Words Written', 9], ['Papers Read', 9], ['Missions Completed', 10], ['Activities', 50]],
      days.map(d => { const e = log.filter(w => w.date === d), m = pick(e, w => w.minutes); return [{ day: d }, wd(d), e.length, m, hours(m), pick(focus.filter(f => f.date === d), f => f.minutes), pick(e, w => w.words), pick(e, w => w.papers), done.filter(t => dms(t.completedAt) === d).length, [...new Set(e.map(w => w.activity).filter(Boolean))].join(', ')]; })],
    ['Timer Sessions', [['Date', 12], ['Start Time', 10], ['End Time', 10], ['Minutes', 9], ['Mode', 11], ['Mission', 36], ['What I Achieved', 50]], focus.map(f => [{ day: f.date }, hm(f.startedAt), hm(f.endedAt), f.minutes, mode[f.mode] || 'Focus timer', title(f.taskId), f.achieved])],
    ['Missions Completed', [['Completed On', 12], ['Mission', 44], ['Category', 22], ['Estimated (min)', 10], ['Time Spent (min)', 10], ['Deliverable', 44]], done.map(t => [{ day: dms(t.completedAt) }, t.title, label(t.category), t.estimateMin, t.spentMin, t.actualDeliverable])],
  ]);
}
