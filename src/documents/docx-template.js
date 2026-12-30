/* Fills the user’s own Word templates.
   {{date}} is replaced where it stands and keeps the look of its place: labels in bold, tabs, pictures and boxes to tick around it stay.
   A table row (or a paragraph) with {{phases.titre}} is repeated for every phase. */
const HOLE = /\{\{\s*([^{}]+?)\s*\}\}/g;

const wAll = (el, name) => [...el.getElementsByTagNameNS(W_NS, name)];
const holesOf = text => [...text.matchAll(HOLE)].map(m => ({ at: m.index, len: m[0].length, key: m[1] }));
const wordParts = files => files.filter(f => /^word\/(document|header\d*|footer\d*|footnotes)\.xml$/.test(f.name));

/* Markdown of the planner as plain text; a list becomes lines */
const templateText = v =>
  String(v ?? '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, '    ');

function ctxVal(ctx, k) {
  const v = ctx[k];
  if (v == null) return '';
  return Array.isArray(v) ? v.map(x => (typeof x === 'object' ? Object.values(x).filter(Boolean).join(' — ') : x)).join('\n') : v;
}

function fillParagraph(p, value) {
  holesOf(docxParaText(p))
    .reverse()
    .forEach(h => docxChange(p, { at: h.at, len: h.len, text: templateText(value(h.key)) }));
}

/* → true when something was filled in */
function fillTemplateDoc(doc, ctx) {
  let filled = false;
  const general = k => ctxVal(ctx, k),
    listOf = p => holesOf(docxParaText(p)).map(h => h.key.match(/^(\w+)\.\w+$/)?.[1]).find(k => Array.isArray(ctx[k])); // prettier-ignore
  const repeat = (el, list) => {
    const paragraphs = x => (x.localName === 'p' ? [x] : wAll(x, 'p'));
    const fill = (x, item) => paragraphs(x).forEach(p => fillParagraph(p, k => (k.startsWith(list + '.') ? (item[k.slice(list.length + 1)] ?? '') : general(k)))); // prettier-ignore
    ctx[list].forEach(item => {
      const copy = el.cloneNode(true);
      el.before(copy);
      fill(copy, item);
    });
    if (ctx[list].length) el.remove();
    else fill(el, {}); // no phases: the row stays, empty
    filled = true;
  };
  for (const p of wAll(doc, 'p')) {
    if (!p.isConnected) continue; // was in a row that has been repeated
    const list = listOf(p);
    if (list) repeat(up(p, 'tr') || p, list);
  }
  for (const p of wAll(doc, 'p'))
    if (holesOf(docxParaText(p)).length) {
      fillParagraph(p, general);
      filled = true;
    }
  return filled;
}

async function fillDocxTemplate(templateFileId, ctx, outName, { download = true } = {}) {
  const blob = await getBlob(templateFileId);
  if (!blob) throw new Error(t('Template file not found'));
  const files = await unzip(await blob.arrayBuffer());
  for (const f of wordParts(files)) {
    const doc = readXml(f.data);
    if (fillTemplateDoc(doc, ctx)) f.data = enc8(xmlOut(doc));
  }
  const out = await zipPack(files, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  if (download) await downloadBlob(out, safeName(outName) + '.docx');
  return out;
}

/* the names of all {{placeholders}} in a template */
async function templatePlaceholders(fid) {
  const files = await unzip(await (await getBlob(fid)).arrayBuffer());
  return [...new Set(wordParts(files).flatMap(f => wAll(readXml(f.data), 'p').flatMap(p => holesOf(docxParaText(p)).map(h => h.key))))];
}
