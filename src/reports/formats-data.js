/* A report as Excel, CSV, JSON, LaTeX and Markdown; the export menu */
async function reportXlsx(rep) {
  const tables = rep.sections.filter(s => s.table);
  try {
    const X = await loadLib('xlsx');
    const wb = X.utils.book_new();
    const used = new Set();
    const sheetName = n => {
      let b =
          String(n || 'Sheet')
            .replace(/[\\/?*[\]:]/g, ' ')
            .slice(0, 28) || 'Sheet',
        k = b,
        i = 2;
      while (used.has(k.toLowerCase())) k = b.slice(0, 26) + ' ' + i++;
      used.add(k.toLowerCase());
      return k;
    };
    const cellVal = v => (typeof v === 'number' ? v : repCell(v)); // numbers stay numbers in Excel (no green “stored as text” triangles)
    const head = [[rep.title], ...(rep.subtitle ? [[rep.subtitle]] : []), ...(rep.info || []).map(([k, v]) => [k, cellVal(v)]), []];
    const one = tables.length === 1;
    const add = (aoa, name) => {
      const ws = X.utils.aoa_to_sheet(aoa);
      ws['!cols'] = (aoa.find(r => r.length > 2) || aoa[0] || []).map((_, j) => ({
        wch: Math.min(46, Math.max(6, ...aoa.map(r => String(r[j] ?? '').length + 1))),
      }));
      X.utils.book_append_sheet(wb, ws, sheetName(name));
    };
    if (!tables.length) add([...head, ...rep.sections.map(s => [s.heading || '', s.text || ''])], rep.title);
    tables.forEach(s => {
      const tb = s.table;
      add(
        [
          ...(one ? head : [[s.heading || rep.title], ...(s.info || []).map(([k, v]) => [k, cellVal(v)]), []]),
          tb.head,
          ...tb.rows.map(r => r.map(v => (typeof v === 'number' ? v : (v ?? '')))),
          ...(tb.foot ? [tb.foot] : []),
        ],
        s.heading || rep.title,
      );
    });
    if (!one && tables.length) {
      const ws = X.utils.aoa_to_sheet(head);
      X.utils.book_append_sheet(wb, ws, sheetName(t('Info')));
      wb.SheetNames.unshift(wb.SheetNames.pop());
    }
    await downloadBlob(xlsxBlob(X, wb), repFileName(rep, 'xlsx'));
  } catch (e) {
    toast(t('Excel export could not start — saved as CSV instead.'));
    reportCsv(rep);
  }
}

function reportCsv(rep) {
  const lines = [[rep.title], ...(rep.info || []).map(([k, v]) => [k, v]), []];
  rep.sections
    .filter(s => s.table)
    .forEach(s => {
      if (s.heading) lines.push([s.heading]);
      lines.push(s.table.head, ...s.table.rows);
      if (s.table.foot) lines.push(s.table.foot);
      lines.push([]);
    });
  downloadText(csvText(lines), repFileName(rep, 'csv'), 'text/csv');
}

/* ---------- JSON (machine-readable: rows as objects) ---------- */
function reportJsonObj(rep) {
  return {
    kind: 'school-planner-report',
    report: rep.id || '',
    title: rep.title,
    subtitle: rep.subtitle || '',
    created: new Date().toISOString(),
    school: S.settings.schoolName || '',
    teacher: S.settings.teacherName || '',
    info: Object.fromEntries((rep.info || []).map(([k, v]) => [k, v])),
    sections: rep.sections.map(s => ({
      heading: s.heading || '',
      text: s.text || undefined,
      info: s.info ? Object.fromEntries(s.info) : undefined,
      rows: s.table ? s.table.rows.map(r => Object.fromEntries(s.table.head.map((h, j) => [h || '#', r[j] ?? null]))) : undefined,
      total: s.table?.foot ? Object.fromEntries(s.table.head.map((h, j) => [h || '#', s.table.foot[j] ?? null])) : undefined,
    })),
    data: rep.data,
  };
}

function reportJson(rep) {
  downloadText(JSON.stringify(reportJsonObj(rep), null, 2), repFileName(rep, 'json'), 'application/json');
}

/* ---------- LaTeX ---------- */
const TEX_UNI = {
  '≈': '$\\approx$',
  '≤': '$\\le$',
  '≥': '$\\ge$',
  '×': '$\\times$',
  '→': '$\\rightarrow$',
  '←': '$\\leftarrow$',
  '✓': '$\\checkmark$',
  '✔': '$\\checkmark$',
  '✗': 'x',
  '✘': 'x',
  '⚑': '(!)',
  '•': '\\textbullet{}',
  '·': '\\textperiodcentered{}',
  '…': '\\ldots{}',
  '€': '\\euro{}',
  '“': '``',
  '”': "''",
  '„': ',,',
  '‘': '`',
  '’': "'",
  '°': '\\textdegree{}',
  '½': '1/2',
  '−': '-',
  '\u00a0': '~',
  '\u202f': '~',
};

function texEsc(v) {
  return texEsc0(v)
    .replace(/[^\x00-\u017f]/gu, ch => TEX_UNI[ch] ?? (/[\u0180-\u024f]/.test(ch) ? ch : ch.replace(NO_LETTER, '') && '?'))
    .replace(/[\x00-\x09\x0b\x0c\x0e-\x1f]/g, ' ');
}

function texEsc0(v) {
  return repCell(v)
    .replace(/\\/g, '\\textbackslash{}')
    .replace(/([&%$#_{}])/g, '\\$1')
    .replace(/~/g, '\\textasciitilde{}')
    .replace(/\^/g, '\\textasciicircum{}')
    .replace(/–/g, '--')
    .replace(/—/g, '---')
    .replace(/\n/g, ' \\newline ');
}

/* The columns of a table, as wide as their text. When the page is too narrow every column gets room for its longest word, and what is
   left goes to the others, more to long texts, until they have what they need; a column that got less breaks its lines (wrap) */
function texColumns(tb, landscape) {
  const n = tb.head.length,
    letter = n > 10 ? 1.4 : n > 7 ? 1.65 : 1.95, // mm for one letter in the size of the table
    page = (landscape ? 265 : 178) - n * 4.3;
  const col = tb.head.map((h, j) => {
    const cells = [h, ...tb.rows.map(r => r[j]), tb.foot?.[j]].map(repCell);
    const longest = rx => Math.max(1, ...cells.flatMap(v => v.split(rx).map(x => x.length))) * letter;
    return { lines: cells.some(v => v.includes('\n')), full: longest('\n'), min: Math.min(longest(/[\s\-/]/), 40) };
  });
  col.forEach(c => (c.w = c.full));
  if (sum(col.map(c => c.full)) > page) {
    col.forEach(c => (c.w = c.min));
    let left = page - sum(col.map(c => c.w));
    for (let open = col.filter(c => c.w < c.full); left > 0.5 && open.length; open = col.filter(c => c.w < c.full - 0.01)) {
      const step = left / sum(open.map(c => Math.sqrt(c.full)));
      open.forEach(c => (c.w += Math.min(step * Math.sqrt(c.full), c.full - c.w)));
      left = page - sum(col.map(c => c.w));
    }
  }
  const wrap = col.map(c => c.lines || c.w < c.full - 0.01);
  const spec = col.map((c, j) =>
    wrap[j] ? `>{\\${tb.num?.[j] ? 'raggedleft' : 'raggedright'}\\arraybackslash}p{${Math.ceil(c.w - 0.5)}mm}` : tb.num?.[j] ? 'r' : 'l',
  );
  return { spec: spec.join(''), wrap };
}

function reportTex(rep) {
  const L = [
    '\\documentclass[a4paper,10pt]{article}',
    '\\usepackage[utf8]{inputenc}',
    '\\usepackage[T1]{fontenc}',
    '\\usepackage{lmodern}',
    `\\usepackage[${rep.landscape ? 'landscape,' : ''}margin=16mm]{geometry}`,
    '\\usepackage{longtable,booktabs,array,amssymb,textcomp,eurosym}',
    '\\usepackage[table]{xcolor}',
    '\\usepackage{fancyhdr,lastpage}',
    '\\definecolor{fail}{HTML}{FDECEC}',
    '\\definecolor{okc}{HTML}{ECFDF3}',
    '\\pagestyle{fancy}\\fancyhf{}\\renewcommand{\\headrulewidth}{0pt}',
    `\\lfoot{\\footnotesize ${texEsc(repFooterText())}}`,
    '\\rfoot{\\footnotesize \\thepage\\,/\\,\\pageref{LastPage}}',
    '\\setlength{\\parindent}{0pt}',
    '\\begin{document}',
    `{\\Large\\bfseries ${texEsc(rep.title)}}\\\\[2pt]`,
  ];
  if (rep.subtitle) L.push(`{\\color{gray}${texEsc(rep.subtitle)}}\\\\[4pt]`);
  if (rep.info?.length)
    L.push('{\\small ' + rep.info.map(([k, v]) => `${texEsc(k)}: \\textbf{${texEsc(v)}}`).join(' \\quad ') + '}\\par\\medskip');
  rep.sections.forEach((s, i) => {
    if (s.pageBreak && i) L.push('\\newpage');
    if (s.heading) L.push(`\\section*{${texEsc(s.heading)}}`);
    if (s.info?.length)
      L.push('{\\small ' + s.info.map(([k, v]) => `${texEsc(k)}: \\textbf{${texEsc(v)}}`).join(' \\quad ') + '}\\par\\smallskip');
    if (s.text) L.push(texEsc(s.text) + '\\par\\smallskip');
    if (s.table && s.table.rows.length) {
      const tb = s.table;
      const { spec, wrap } = texColumns(tb, rep.landscape);
      const row = (r, put = x => x) => r.map((v, j) => put(texEsc(wrap[j] ? v : repCell(v).replace(/\n/g, ' ')))).join(' & ').replace(/^([[*])/, '{}$1') + ' \\\\'; // prettier-ignore
      L.push(
        `{\\${tb.head.length > 10 ? 'scriptsize' : tb.head.length > 7 ? 'footnotesize' : 'small'}`,
        `\\begin{longtable}{${spec}}`,
        '\\toprule',
        row(tb.head, h => `\\textbf{${h}}`),
        '\\midrule\\endhead',
      );
      tb.rows.forEach((r, ri) =>
        L.push((tb.rowClass?.[ri] === 'fail' ? '\\rowcolor{fail} ' : tb.rowClass?.[ri] === 'ok' ? '\\rowcolor{okc} ' : '') + row(r)),
      );
      if (tb.foot)
        L.push(
          '\\midrule',
          row(tb.foot, v => `\\textbf{${v}}`),
        );
      L.push('\\bottomrule', '\\end{longtable}}');
    }
  });
  L.push('\\end{document}');
  return L.join('\n');
}

/* ---------- Markdown ---------- */
function reportMd(rep) {
  const c = v => repCell(v).replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const L = [`# ${rep.title}`, ''];
  if (rep.subtitle) L.push(`_${rep.subtitle}_`, '');
  (rep.info || []).forEach(([k, v]) => L.push(`- **${k}:** ${c(v)}`));
  if (rep.info?.length) L.push('');
  rep.sections.forEach(s => {
    if (s.heading) L.push(`## ${s.heading}`, '');
    (s.info || []).forEach(([k, v]) => L.push(`- **${k}:** ${c(v)}`));
    if (s.info?.length) L.push('');
    if (s.text) L.push(s.text, '');
    if (s.table && s.table.rows.length) {
      const tb = s.table;
      L.push(
        '| ' + tb.head.map(c).join(' | ') + ' |',
        '| ' + tb.head.map((_, j) => (tb.num?.[j] ? '---:' : '---')).join(' | ') + ' |',
        ...tb.rows.map(r => '| ' + r.map(c).join(' | ') + ' |'),
        ...(tb.foot ? ['| ' + tb.foot.map(v => `**${c(v)}**`).join(' | ') + ' |'] : []),
        '',
      );
    }
  });
  L.push('---', `_${repFooterText()}_`);
  return L.join('\n');
}

async function exportReport(rep, fmt) {
  if (!rep) return;
  try {
    if (fmt === 'pdf') return await reportPdf(rep);
    if (fmt === 'xlsx') return await reportXlsx(rep);
    if (fmt === 'csv') return reportCsv(rep);
    if (fmt === 'json') return reportJson(rep);
    if (fmt === 'tex') return downloadText(reportTex(rep), repFileName(rep, 'tex'), 'application/x-tex');
    if (fmt === 'md') return downloadText(reportMd(rep), repFileName(rep, 'md'), 'text/markdown');
    if (fmt === 'html') return downloadText(reportHtmlDoc(rep), repFileName(rep, 'html'), 'text/html');
    if (fmt === 'print') return reportPrint(rep);
  } catch (e) {
    console.error(e);
    toast(t('Export failed: {e}', { e: errMsg(e) }));
  }
}

/* save a report straight into Files (e.g. for the tutor or the council folder) */
async function saveReportToFiles(rep, fmt, classId = '') {
  const map = {
    md: ['text/markdown', reportMd],
    tex: ['application/x-tex', reportTex],
    json: ['application/json', r => JSON.stringify(reportJsonObj(r), null, 2)],
    html: ['text/html', reportHtmlDoc],
  };
  const [type, fn] = map[fmt] || map.md;
  const name = repFileName(rep, fmt in map ? fmt : 'md');
  await addFiles([new File([fn(rep)], name, { type })], { classId, folder: t('Reports') });
  toast(t('Saved in Files → Reports'));
}

/* menu with every format — used by the gradebook, exams, councils, students */
function reportMenu(el, build, before = []) {
  popMenu(el, [
    ...before,
    { title: t('Export as') },
    ...REPORT_FORMATS().map(([f, l, ic]) => ({ label: l, icon: ic, act: () => exportReport(build(), f) })),
    '-',
    {
      label: t('Save in Files (Markdown)'),
      icon: 'folder',
      act: () => {
        const r = build();
        saveReportToFiles(r, 'md', r.classId || '');
      },
    },
    { label: t('All reports…'), icon: 'chart', act: () => go('reports') },
  ]);
}
