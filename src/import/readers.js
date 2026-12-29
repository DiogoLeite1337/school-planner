/* Small readers for Excel cells and Word text */
function cellStr(v) {
  if (v == null) return '';
  if (v instanceof Date) return iso(v);
  return String(v).trim();
}

function cellDate(v) {
  if (v instanceof Date && !isNaN(v)) return iso(new Date(v.getFullYear(), v.getMonth(), v.getDate(), 12));
  return parseLooseDate(v);
}

function cellTime(v) {
  if (v instanceof Date) return hm(v.getHours() * 60 + v.getMinutes());
  return parseLooseTime(v);
}

/* An Excel / LibreOffice file: the only place where SheetJS reads one.
   opt goes to SheetJS (cellFormula …); from a formatted but empty sheet with a million rows only the used part is taken */
async function openWorkbook(file, opt = {}) {
  const X = await loadLib('xlsx');
  let wb;
  try {
    wb = X.read(await file.arrayBuffer(), { type: 'array', cellDates: true, dateNF: 'dd/mm/yyyy', ...opt });
  } catch (e) {
    if (/password|encrypt/i.test(errMsg(e)))
      throw new Error(t('This file is protected with a password. Save a copy without it first.'), { cause: e });
    throw e;
  }
  wb.SheetNames.forEach(n => usedPart(X, wb.Sheets[n]));
  return { X, wb };
}

function usedPart(X, ws) {
  if (!ws?.['!ref']) return;
  const r = X.utils.decode_range(ws['!ref']);
  let row = r.s.r,
    col = r.s.c;
  for (const k of Object.keys(ws)) {
    if (k[0] === '!' || (ws[k].v == null && !ws[k].f) || ws[k].v === '') continue;
    const c = X.utils.decode_cell(k);
    if (c.r > row) row = c.r;
    if (c.c > col) col = c.c;
  }
  ws['!ref'] = X.utils.encode_range({ s: r.s, e: { r: Math.min(row, r.e.r), c: Math.min(col, r.e.c) } });
}

const sheetRows = (X, ws, opt = {}) => X.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null, blankrows: true, ...opt });

/* every sheet as rows of cells. down: a cell merged over several rows counts for each of them (“week 38” next to three lessons) */
async function readWorkbook(file, { down = false } = {}) {
  const { X, wb } = await openWorkbook(file);
  return wb.SheetNames.map(name => {
    const ws = wb.Sheets[name];
    if (!ws?.['!ref']) return { name, rows: [] };
    if (down)
      (ws['!merges'] || []).forEach(({ s, e }) => {
        const first = ws[X.utils.encode_cell(s)];
        for (let r = s.r + 1; first && r <= Math.min(e.r, s.r + 60); r++) ws[X.utils.encode_cell({ r, c: s.c })] ||= first;
      });
    return { name, rows: sheetRows(X, ws) };
  });
}

/* a table from any file: Excel, LibreOffice or CSV */
async function readTables(file, opt) {
  const name = file.name || '';
  if (/\.(csv|tsv|txt)$/i.test(name)) return [{ name: name.replace(/\.\w+$/, ''), rows: parseCsv(await blobText(file)) }];
  return readWorkbook(file, opt);
}

/* the sheet of a workbook with the year plan: the one with the most dates */
async function readPlanFile(file) {
  const found = (await readTables(file, { down: true })).map(sh => ({ sh, ...parsePlanRows(sh.rows) }));
  const dates = x => x.items.filter(i => i.date).length;
  return found.sort((a, b) => dates(b) - dates(a) || b.items.length - a.items.length)[0] || { items: [], info: '' };
}

async function docxText(file) {
  const ents = await unzip(await file.arrayBuffer());
  const doc = ents.find(e => e.name === 'word/document.xml');
  if (!doc) return '';
  return xd(
    new TextDecoder()
      .decode(doc.data)
      .replace(/<w:tab\/>/g, '\t')
      .replace(/<w:br\/>/g, '\n')
      .replace(/<\/w:p>/g, '\n')
      .replace(/<[^>]+>/g, ''),
  );
}

const rowText = r => (r || []).map(cellStr).join(' | ');

function findHeader(rows, tests, from = 0) {
  for (let i = from; i < Math.min(rows.length, from + 60); i++) {
    const low = (rows[i] || []).map(c => cellStr(c).toLowerCase());
    if (tests.every(rx => low.some(c => rx.test(c)))) return i;
  }
  return -1;
}

function colOf(head, rx) {
  return head.findIndex(c => rx.test(cellStr(c).toLowerCase()));
}
