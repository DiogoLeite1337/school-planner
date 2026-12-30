/* A report as HTML and PDF.

   Reports — one report model, many formats.
   A report: { title, subtitle, info: [[label, value]], sections: [{ heading, text, table, pageBreak }], landscape, file, data }
   table: { head: [..], rows: [[..]], num: [bool per column], foot: [..], rowClass: ['fail'|'ok'|''] }
   Formats: PDF (pdfmake, fallback print), Excel, CSV, JSON, LaTeX, Markdown, HTML, print. */
const REPORT_FORMATS = () => [
  ['pdf', 'PDF', 'file'],
  ['xlsx', 'Excel', 'sheet'],
  ['csv', 'CSV', 'list'],
  ['json', 'JSON', 'code'],
  ['tex', 'LaTeX', 'code'],
  ['md', 'Markdown', 'note'],
  ['html', 'HTML', 'ext'],
  ['print', t('Print'), 'print'],
];

const repCell = v => (v == null ? '' : typeof v === 'number' ? numText(v) : String(v));

function repFileName(rep, ext) {
  return (
    (rep.file || rep.title)
      .replace(/[\\/:*?"<>|#%&{}$!'@`=+]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 90) +
    '.' +
    ext
  );
}

function repFooterText() {
  return [S.settings.schoolName, S.settings.teacherName, t('Created {d}', { d: fmtDate(todayISO()) + ' ' + hm(nowMins()) })]
    .filter(Boolean)
    .join(' · ');
}

/* ---------- HTML (preview, print, .html file) ---------- */
const REPORT_CSS = `body{font:12.5px/1.45 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;margin:26px}
.rep h1{font-size:20px;margin:0 0 2px}.rep .sub{color:#555;margin:0 0 10px}.rep h2{font-size:14.5px;margin:20px 0 6px;padding-bottom:3px;border-bottom:1.5px solid #0f766e}
.rep .info{display:flex;flex-wrap:wrap;gap:4px 18px;font-size:12px;color:#333;margin:6px 0 4px}.rep .info b{color:#111}
.rep table{border-collapse:collapse;width:100%;margin:6px 0 4px;font-size:11.5px}.rep th,.rep td{border:1px solid #d4d4d8;padding:4px 6px;text-align:left;vertical-align:top}.rep tbody td{white-space:pre-line}
.rep th{background:#f4f4f5;font-weight:650}.rep td.n,.rep th.n{text-align:right;font-variant-numeric:tabular-nums}.rep tr.fail td{background:#fdecec}.rep tr.fail td:first-child{box-shadow:inset 3px 0 #dc2626}
.rep tr.ok td{background:#ecfdf3}.rep tfoot td{font-weight:650;background:#fafafa}.rep .txt{white-space:pre-wrap;margin:4px 0}.rep .foot{margin-top:22px;color:#888;font-size:10.5px;border-top:1px solid #eee;padding-top:6px}
.rep .pb{break-before:page}@media print{body{margin:12mm}.rep .pb{page-break-before:always}}`;

function reportHtml(rep) {
  const tbl = tb =>
    `<table><thead><tr>${tb.head.map((h, j) => `<th class="${tb.num?.[j] ? 'n' : ''}">${esc(h)}</th>`).join('')}</tr></thead><tbody>${tb.rows.map((r, i) => `<tr class="${tb.rowClass?.[i] || ''}">${r.map((v, j) => `<td class="${tb.num?.[j] ? 'n' : ''}">${esc(repCell(v))}</td>`).join('')}</tr>`).join('')}</tbody>${tb.foot ? `<tfoot><tr>${tb.foot.map((v, j) => `<td class="${tb.num?.[j] ? 'n' : ''}">${esc(repCell(v))}</td>`).join('')}</tr></tfoot>` : ''}</table>`;
  return `<div class="rep"><h1>${esc(rep.title)}</h1>${rep.subtitle ? `<p class="sub">${esc(rep.subtitle)}</p>` : ''}${rep.info?.length ? `<div class="info">${rep.info.map(([k, v]) => `<span>${esc(k)}: <b>${esc(repCell(v))}</b></span>`).join('')}</div>` : ''}
    ${rep.sections.map((s, i) => `<section class="${s.pageBreak && i ? 'pb' : ''}">${s.heading ? `<h2>${esc(s.heading)}</h2>` : ''}${s.info?.length ? `<div class="info">${s.info.map(([k, v]) => `<span>${esc(k)}: <b>${esc(repCell(v))}</b></span>`).join('')}</div>` : ''}${s.text ? `<div class="txt">${esc(s.text)}</div>` : ''}${s.table && s.table.rows.length ? tbl(s.table) : s.table ? `<p style="color:#888">${t('No data')}</p>` : ''}</section>`).join('')}
    <div class="foot">${esc(repFooterText())}</div></div>`;
}

function reportHtmlDoc(rep) {
  return `<!doctype html><html lang="${S.settings.language || 'en'}"><head><meta charset="utf-8"><title>${esc(rep.title)}</title><style>${REPORT_CSS}${rep.landscape ? '@page{size:A4 landscape}' : '@page{size:A4}'}</style></head><body>${reportHtml(rep)}</body></html>`;
}

/* ---------- PDF (pdfmake: real PDF with Unicode fonts; without internet → print dialog) ---------- */
async function reportPdf(rep) {
  let b;
  try {
    b = await reportPdfBlob(rep);
  } catch {
    toast(t('The PDF library could not start — choose “Save as PDF” in the print dialog instead.'), { ms: 6000 });
    return reportPrint(rep);
  }
  await downloadBlob(b, repFileName(rep, 'pdf'));
  toast(t('PDF created'));
}

/* the report as a PDF Blob (also used inside packs) */
/* the PDF font (Roboto) has no ✓ ✗ → ← ⚠ ★ ●: they would print as empty boxes */
const NO_LETTER = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]\uFE0F?|[\uFE0F\u200D]/gu; // 😀 is in no font of a PDF or of LaTeX

const PDF_SUB = {
  '✓': '√',
  '✔': '√',
  '✅': '√',
  '✗': '×',
  '✘': '×',
  '❌': '×',
  '→': '›',
  '⇒': '›',
  '←': '‹',
  '⚠': '!',
  '★': '*',
  '☆': '*',
  '●': '•',
  '■': '•',
  '□': 'o',
  '▪': '•',
  '⚑': '!',
};

const pdfSafe = v =>
  String(v ?? '')
    .replace(/[✓✔✅✗✘❌→⇒←⚠★☆●■□▪⚑]/g, ch => PDF_SUB[ch])
    .replace(NO_LETTER, '');

/* the column that takes the rest of the page: the one with the longest text */
function wideColumn(tb) {
  const long = tb.head.map((h, j) => (tb.num?.[j] ? 0 : Math.max(...[h, ...tb.rows.map(r => r[j])].map(v => repCell(v).length))));
  return tb.wide ?? long.indexOf(Math.max(...long));
}

async function reportPdfBlob(rep) {
  const pm = await loadPdfMake();
  const teal = '#0f766e';
  const content = [{ text: pdfSafe(rep.title), style: 'h1' }];
  if (rep.subtitle) content.push({ text: pdfSafe(rep.subtitle), style: 'sub' });
  const infoBlock = info =>
    info?.length
      ? {
          text: info.flatMap(([k, v], i) => [
            { text: (i ? '     ' : '') + pdfSafe(k) + ': ', color: '#555' },
            { text: pdfSafe(repCell(v)), bold: true },
          ]),
          fontSize: 9,
          margin: [0, 2, 0, 6],
        }
      : null;
  const ib = infoBlock(rep.info);
  if (ib) content.push(ib);
  rep.sections.forEach((s, i) => {
    const block = [];
    if (s.heading) block.push({ text: pdfSafe(s.heading), style: 'h2', pageBreak: s.pageBreak && i ? 'before' : undefined });
    const si = infoBlock(s.info);
    if (si) block.push(si);
    if (s.text) block.push({ text: pdfSafe(s.text), fontSize: 9.5, margin: [0, 2, 0, 6] });
    if (s.table && s.table.rows.length) {
      const tb = s.table,
        cols = tb.head.length,
        fs = cols > 12 ? 6.5 : cols > 8 ? 7.5 : 9;
      const cell = (v, j, extra = {}) => ({ text: pdfSafe(repCell(v)), alignment: tb.num?.[j] ? 'right' : 'left', ...extra });
      const body = [
        tb.head.map((h, j) => cell(h, j, { bold: true, fillColor: '#f1f5f9' })),
        ...tb.rows.map((r, ri) =>
          r.map((v, j) =>
            cell(
              v,
              j,
              tb.rowClass?.[ri] === 'fail'
                ? { fillColor: '#fdecec', color: j === 0 ? '#b91c1c' : undefined }
                : tb.rowClass?.[ri] === 'ok'
                  ? { fillColor: '#ecfdf3' }
                  : {},
            ),
          ),
        ),
      ];
      if (tb.foot) body.push(tb.foot.map((v, j) => cell(v, j, { bold: true, fillColor: '#fafafa' })));
      block.push({
        table: {
          headerRows: 1,
          dontBreakRows: true,
          widths: tb.widths || tb.head.map((_, j) => (j === wideColumn(tb) ? '*' : 'auto')),
          body,
        },
        layout: {
          hLineColor: () => '#d4d4d8',
          vLineColor: () => '#d4d4d8',
          hLineWidth: () => 0.5,
          vLineWidth: () => 0.5,
          paddingLeft: () => 4,
          paddingRight: () => 4,
          paddingTop: () => 2.5,
          paddingBottom: () => 2.5,
        },
        fontSize: fs,
        margin: [0, 2, 0, 8],
      });
    } else if (s.table) block.push({ text: t('No data'), color: '#888', fontSize: 9 });
    if (block[0] && s.pageBreak && i && !s.heading) block[0].pageBreak = 'before';
    content.push(...block);
  });
  const doc = {
    pageSize: 'A4',
    pageOrientation: rep.landscape ? 'landscape' : 'portrait',
    pageMargins: [36, 36, 36, 42],
    content,
    info: {
      title: rep.title,
      author: S.settings.teacherName || '',
      creator: S.settings.teacherName || '',
      producer: S.settings.schoolName || '',
    },
    footer: (p, n) => ({
      columns: [
        { text: repFooterText(), fontSize: 7.5, color: '#888' },
        { text: `${p} / ${n}`, alignment: 'right', fontSize: 7.5, color: '#888' },
      ],
      margin: [36, 12, 36, 0],
    }),
    styles: {
      h1: { fontSize: 17, bold: true, margin: [0, 0, 0, 2] },
      sub: { fontSize: 10, color: '#555', margin: [0, 0, 0, 6] },
      h2: { fontSize: 12, bold: true, color: teal, margin: [0, 10, 0, 4] },
    },
    defaultStyle: { font: 'Roboto', fontSize: 9.5 },
  };
  return new Promise(res => pm.createPdf(doc).getBlob(res));
}

function reportPrint(rep) {
  printHtml(`<style>${REPORT_CSS}</style>${reportHtml(rep)}`, rep.title);
}
