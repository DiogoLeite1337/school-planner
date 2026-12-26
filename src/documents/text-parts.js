/* The texts of a file, piece by piece, and changing them without touching the look.

   openParts(blob, name) → null for a file without readable text (PDF, picture …), otherwise
     { kind, parts: [{ text, where, code }], set(i, text, changes?), blob() }
   changes = [{ at, len, text }] when several stretches of a part change: what stands between them keeps its look.
   One part = a paragraph (Word), a cell (Excel), a line (text, code, LaTeX; also inside .umz, .sb3 and .zip).
   only: the project of Scratch, where nothing but {{values}} may be changed. */
const PART_TEXT = /\.(tex|sty|md|markdown|txt|csv|tsv|java|py|js|ts|css|html?|sql|xml|json|c|cpp|h|cs|php|ini)$/i;
const PART_ZIP = /\.(umz|zip|sb3)$/i;
const PART_CODE = /\.(java|py|js|ts|css|sql|c|cpp|h|cs|php|json)$/i; // numbers with a point

const hasParts = name => PART_TEXT.test(name) || PART_ZIP.test(name) || /\.(docx|xlsx)$/i.test(name);

async function openParts(blob, name) {
  try {
    if (/\.docx$/i.test(name)) return await docxParts(blob);
    if (/\.xlsx$/i.test(name)) return await xlsxParts(blob);
    if (PART_ZIP.test(name)) return await zipParts(blob);
    if (PART_TEXT.test(name)) return textParts(new Uint8Array(await blob.arrayBuffer()), name, blob.type);
  } catch (e) {
    console.warn('no texts in', name, e);
  }
  return null;
}

/* what changed between two texts: one stretch → { at, len, text } */
function textChange(was, now) {
  let a = 0,
    z = 0;
  while (a < was.length && a < now.length && was[a] === now[a]) a++;
  while (z < was.length - a && z < now.length - a && was[was.length - 1 - z] === now[now.length - 1 - z]) z++;
  return { at: a, len: was.length - a - z, text: now.slice(a, now.length - z) };
}

/* ---------- text, code, LaTeX ---------- */
function textParts(u8, name, type = '') {
  const parts = [];
  const file = addTextFile(parts, u8, name, '');
  return {
    kind: 'text',
    parts,
    set: (i, text) => (parts[i].text = text),
    blob: () => new Blob([file.text()], { type: type || guessMime(name) }),
  };
}

function addTextFile(parts, u8, name, where) {
  const src = decodeText(u8),
    nl = /\r\n/.test(src) ? '\r\n' : '\n',
    mine = src
      .split(/\r?\n/)
      .map(text => ({ text, where, code: PART_CODE.test(name), tex: /\.tex$/i.test(name), only: /(^|\/)project\.json$/.test(name) }));
  mine.forEach(p => parts.push(p));
  return { text: () => mine.map(p => p.text).join(nl), changed: () => mine.map(p => p.text).join(nl) !== src };
}

async function zipParts(blob) {
  const files = await unzip(await blob.arrayBuffer()),
    parts = [],
    texts = [];
  for (const f of files)
    if (PART_TEXT.test(f.name) && !/(^|\/)(nbproject|build|dist|META-INF|\.git)\//.test(f.name) && f.data.length < 4e6)
      texts.push([f, addTextFile(parts, f.data, f.name, f.name.split('/').pop())]);
  if (!texts.length) return null;
  return {
    kind: 'zip',
    parts,
    set: (i, text) => (parts[i].text = text),
    blob() {
      for (const [f, x] of texts) if (x.changed()) f.data = enc8(x.text());
      return zipPack(files, blob.type || 'application/zip');
    },
  };
}

/* ---------- Word ---------- */
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

/* XML that was read with DOMParser, written again with the line every Office file begins with */
const xmlOut = doc =>
  '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n' +
  new XMLSerializer().serializeToString(doc).replace(/^<\?xml[^>]*\?>\s*/, '');

const readXml = data => {
  const doc = new DOMParser().parseFromString(new TextDecoder().decode(data), 'application/xml');
  if (doc.getElementsByTagName('parsererror').length) throw new Error('XML');
  return doc;
};

async function docxParts(blob) {
  const files = await unzip(await blob.arrayBuffer()),
    parts = [],
    docs = [];
  const order = n => (/document\.xml$/.test(n) ? 0 : /header/.test(n) ? 1 : 2);
  const texts = files
    .filter(f => /^word\/(document|header\d*|footer\d*|footnotes)\.xml$/.test(f.name))
    .sort((a, b) => order(a.name) - order(b.name) || a.name.localeCompare(b.name));
  for (const f of texts) {
    const doc = readXml(f.data),
      rec = { f, doc, dirty: false };
    docs.push(rec);
    const where = /header/.test(f.name) ? t('Header') : /footer/.test(f.name) ? t('Footer') : /footnotes/.test(f.name) ? t('Notes') : '';
    for (const p of [...doc.getElementsByTagNameNS(W_NS, 'p')]) {
      if (up(p, 'Fallback')) continue; // the same text box again, for old programs
      const text = docxParaText(p);
      if (text.trim()) parts.push({ text, where, table: !!up(p, 'tc'), head: isHeading(p), el: p, rec });
    }
  }
  return {
    kind: 'docx',
    parts,
    set(i, text, changes) {
      const x = parts[i];
      if (x.text === text) return;
      const each = p => (changes || [textChange(x.text, text)]).slice().sort((a, b) => b.at - a.at).forEach(c => docxChange(p, c)); // prettier-ignore
      each(x.el);
      /* the copy of a text box for old programs */
      const box = up(x.el, 'AlternateContent');
      if (box) for (const p of [...box.getElementsByTagNameNS(W_NS, 'p')]) if (up(p, 'Fallback') && docxParaText(p) === x.text) each(p);
      x.text = text;
      x.rec.dirty = true;
    },
    blob() {
      for (const d of docs) if (d.dirty) d.f.data = enc8(xmlOut(d.doc));
      return zipPack(files, guessMime('x.docx'));
    },
  };
}

/* the next element above with this name (without its prefix) */
function up(el, name) {
  for (let x = el.parentNode; x && x.nodeType === 1; x = x.parentNode) if (x.localName === name) return x;
  return null;
}

const isHeading = p => /^(heading|title|titre|berschrift|ueberschrift)/i.test($w(p, 'pStyle')?.getAttributeNS(W_NS, 'val') || '');
const $w = (el, name) => el.getElementsByTagNameNS(W_NS, name)[0];

/* the pieces of a paragraph: texts, tabs and line breaks, not those of a text box inside it */
function docxPieces(p) {
  const out = [];
  const walk = el => {
    for (const x of el.childNodes) {
      if (x.nodeType !== 1 || x.localName === 'p' || x.localName === 'del' || /^(txbxContent|AlternateContent|pict|drawing|object)$/.test(x.localName)) continue; // prettier-ignore
      if (x.namespaceURI === W_NS && x.localName === 't') out.push({ el: x, text: x.textContent });
      else if (x.namespaceURI === W_NS && x.localName === 'tab' && x.parentNode.localName === 'r') out.push({ el: x, text: '\t', fixed: true });
      else if (x.namespaceURI === W_NS && x.localName === 'br' && !/page|column/.test(x.getAttributeNS(W_NS, 'type') || '')) out.push({ el: x, text: '\n', fixed: true }); // prettier-ignore
      else walk(x);
    }
  };
  walk(p);
  return out;
} // prettier-ignore

const docxParaText = p =>
  docxPieces(p)
    .map(x => x.text)
    .join('');

/* The new letters take the look of the text they stand in */
function docxChange(p, { at, len, text }) {
  const pieces = docxPieces(p),
    end = at + len;
  let pos = 0,
    host = null;
  /* where they go: the piece in which the change begins; without letters taken away, the one before it */
  for (const x of pieces) {
    x.from = pos;
    pos += x.text.length;
    x.to = pos;
    if (!x.fixed && (len ? x.from <= at && at < x.to : x.from <= at && at <= x.to) && (!host || len)) host = x;
  }
  host ||= pieces.filter(x => !x.fixed && x.from >= at)[0] || pieces.filter(x => !x.fixed).pop();
  if (!host) return;
  for (const x of pieces) {
    const a = Math.max(at, x.from) - x.from,
      z = Math.min(end, x.to) - x.from;
    const cut = z > a;
    if (x.fixed) {
      if (cut) x.el.remove();
      continue;
    }
    let now = cut ? x.text.slice(0, a) + x.text.slice(z) : x.text;
    if (x === host) {
      const i = clamp(at - x.from, 0, now.length);
      now = now.slice(0, i) + text + now.slice(i);
    }
    if (now !== x.text) docxWrite(x.el, now);
  }
}

function docxWrite(el, text) {
  const doc = el.ownerDocument,
    prefix = el.prefix ? el.prefix + ':' : '';
  let at = el;
  text.split('\n').forEach((line, i) => {
    if (i) {
      const br = doc.createElementNS(W_NS, prefix + 'br'),
        t2 = doc.createElementNS(W_NS, prefix + 't');
      at.after(br, t2);
      at = t2;
    }
    at.textContent = line.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); // Word refuses a file with control characters
    at.setAttribute('xml:space', 'preserve');
  });
}

/* ---------- Excel ---------- */
async function xlsxParts(blob) {
  const files = await unzip(await blob.arrayBuffer()),
    get = n => files.find(f => f.name === n),
    read = n => (get(n) ? readXml(get(n).data) : null),
    all = (el, n) => [...el.getElementsByTagNameNS('*', n)];
  const shared = read('xl/sharedStrings.xml'),
    texts = shared ? all(shared, 'si').map(si => all(si, 't').filter(x => !up(x, 'rPh')).map(x => x.textContent).join('')) : [], // prettier-ignore
    styles = read('xl/styles.xml'),
    book = read('xl/workbook.xml'),
    rels = read('xl/_rels/workbook.xml.rels');
  /* cells that are shown as a date: their number means nothing to anybody */
  const custom = new Map(styles ? all(styles, 'numFmt').map(x => [x.getAttribute('numFmtId'), x.getAttribute('formatCode') || '']) : []),
    xfs = styles && all(styles, 'cellXfs')[0] ? all(all(styles, 'cellXfs')[0], 'xf').map(x => x.getAttribute('numFmtId')) : [];
  const isDate = s => {
    const id = xfs[+s || 0];
    return (
      (id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyhs]/i.test((custom.get(id) || '').replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))
    );
  };
  const parts = [],
    sheets = [];
  for (const s of all(book, 'sheet')) {
    const rid = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id');
    const target =
      all(rels, 'Relationship')
        .find(r => r.getAttribute('Id') === rid)
        ?.getAttribute('Target') || '';
    const f = get(target.startsWith('/') ? target.slice(1) : 'xl/' + target.replace(/^\.\//, ''));
    if (!f) continue;
    const doc = readXml(f.data),
      rec = { f, doc, edits: new Map() };
    sheets.push(rec);
    for (const c of all(doc, 'c')) {
      if (all(c, 'f').length) continue; // formulas count by themselves
      const kind = c.getAttribute('t') || 'n',
        v = all(c, 'v')[0]?.textContent;
      const text = kind === 's' ? texts[+v] : kind === 'inlineStr' ? all(c, 't').map(x => x.textContent).join('') : kind === 'n' && !isDate(c.getAttribute('s')) ? v : kind === 'str' ? v : ''; // prettier-ignore
      if (!text?.trim()) continue;
      parts.push({ text: kind === 'n' ? String(+text) : text, num: kind === 'n', where: `${s.getAttribute('name')} ${c.getAttribute('r')}`, ref: c.getAttribute('r'), rec }); // prettier-ignore
    }
  }
  return {
    kind: 'xlsx',
    parts,
    set(i, text) {
      const x = parts[i];
      if (x.text === text) return;
      const n = text.trim().replace(',', '.'),
        num = x.num || /^\{\{[^{}]*\}\}$/.test(x.text.trim()); // a cell with nothing but a value
      x.text = text;
      x.rec.edits.set(x.ref, num && n !== '' && Number.isFinite(+n) ? +n : text);
    },
    async blob() {
      const changed = sheets.filter(s => s.edits.size);
      if (!changed.length) return blob;
      for (const s of changed) {
        let xml = new TextDecoder().decode(s.f.data);
        for (const [ref, value] of s.edits) {
          const r = xlsxSetCell(xml, ref, value);
          if (r.done) xml = r.xml;
        }
        s.f.data = enc8(xml);
      }
      /* old results of formulas would be wrong now */
      for (const s of sheets) s.f.data = enc8(new TextDecoder().decode(s.f.data).replace(/(<f\b[^>]*\/>|<\/f>)<v>[^<]*<\/v>/g, '$1'));
      /* the formulas are worked out again when the file is opened */
      const w = get('xl/workbook.xml');
      w.data = enc8(xlsxRecalc(new TextDecoder().decode(w.data)));
      const first = files.filter(f => f.name === '[Content_Types].xml');
      return zipPack([...first, ...files.filter(f => !first.includes(f))], guessMime('x.xlsx'));
    },
  };
}
