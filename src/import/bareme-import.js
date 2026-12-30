/* Barème out of a file or a pasted text: reading, preview, taking over */
function biFinish(qs, rules = []) {
  qs = qs.filter(q => q.parts.length || q.points);
  qs.forEach((q, i) => {
    q.no = i + 1;
    const ps = pts2(sum(q.parts.map(p => p.points || 0)));
    if (q.parts.length && ps) q.points = ps;
    /* “Loops (12)”: the points of the question are no part of its name */
    q.title = String(q.title || '').replace(/\s*\((\d+(?:[.,]\d+)?)\)$/, (m, n) => (BI_NUM(n) === q.points ? '' : m));
  });
  return { questions: qs, total: pts2(sum(qs.map(q => q.points || 0))), rules: rules.map(biClean).filter(Boolean) };
}

const BAREME_FILES = ['xlsx', 'xls', 'ods', 'csv', 'docx', 'pdf', 'tex', 'md', 'txt'];

/* hint = the points of the test now: helps when a file can be read in two ways */
async function readBaremeFile(file, hint = 0) {
  const ext = extOf(file.name || '');
  if (ext === 'docx') return biBest(await biDocxRows(file), hint);
  if (ext === 'pdf') return biBest(await biPdfRows(file), hint);
  if (['xlsx', 'xls', 'ods', 'csv'].includes(ext)) {
    const sheets = await readTables(file),
      read = sheets.map(sh => biBest(sh.rows, hint)).filter(r => r.questions.length);
    return read.find(r => hint && r.total === hint) || read[0] || biFinish([]);
  }
  return readBaremeText(await blobText(file), hint, ext);
}

function readBaremeText(text, hint = 0, ext = '') {
  if (ext === 'tex' || /\\(exercice|exo|question|part|critere)\b/.test(text)) {
    const r = biParseTex(text);
    return r.questions.length ? r : biBest(biTexRows(text), hint);
  }
  if (ext === 'md' || /^#{2,3}\s|^[a-z]\)\s*\[\d/m.test(text)) {
    const r = biParseMd(text);
    if (r.questions.length) return r;
  }
  const lines = String(text).split(/\r?\n/);
  if (lines.some(l => l.includes('\t'))) return biBest(lines.map(l => l.split('\t')), hint); // prettier-ignore
  return biBest(lines.map(l => (/^\s*\|.*\|\s*$/.test(l) ? l.trim().slice(1, -1).split('|') : [l])).filter(r => !r.every(c => /^\s*:?-+:?\s*$/.test(c))), hint); // prettier-ignore
}

/* LaTeX with ordinary tables: tabular, longtable, tabularx */
function biTexRows(text) {
  const rows = [];
  const SIGNS = { '\\newline': '\ue020', '\\{': '\ue021', '\\}': '\ue022', '\\textbackslash{}': '\ue023', '\\textasciicircum{}': '^', '\\textasciitilde{}': '\ue024', '--': '–', '$\\ge$': '≥', '$\\le$': '≤' }; // prettier-ignore
  const plain = s =>
    biClean(s.replace(/\\newline\b|\\[{}]|\\text(?:backslash|asciicircum|asciitilde)\{\}|--|\$\\[gl]e\$/g, x => SIGNS[x]))
      .replace(/\s*\ue020\s*/g, '\n')
      .replace(/[\ue021-\ue024]/g, x => ({ '\ue021': '{', '\ue022': '}', '\ue023': '\\', '\ue024': '~' })[x]);
  const src = text.replace(/(^|[^\\])%.*$/gm, '$1').replace(/^[\s\S]*\\begin\{document\}/, '');
  for (const m of src.matchAll(
    /(?:\\(?:sub)*section\*?\{|(?:\\textbullet\{\}|\\item\b) )([^{}\n]*?)(?:\}| *\\newline| *\\par|\n)|\\begin\{(tabular|longtable|tabularx)\}([\s\S]*?)\\end\{\2\}/g,
  )) {
    if (m[1] != null) {
      rows.push([plain(m[1])]);
      continue;
    }
    m[3]
      .replace(
        /\\(hline|toprule|midrule|bottomrule|endhead|endfoot|endfirsthead|endlastfoot|cline\{[^}]*\}|rowcolor(\[[^\]]*\])?\{[^}]*\})/g,
        ' ',
      )
      .split(/\\\\(?:\[[^\]]*\])?/)
      .forEach((r, i) => {
        /* the first row still has the description of the columns in front of it: {rlp{4cm}} */
        const row = i ? r : r.replace(/^\s*(\{[^{}]*\})?\s*\{(?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*\}/, '');
        const cells = row.split(/(?<!\\)&/).map(plain);
        if (cells.some(c => c.trim())) rows.push(cells);
      });
  }
  return rows;
}

/* PDF: pieces of text at the same height are one row, a wide gap begins the next cell */
async function biPdfRows(file) {
  const lib = await loadPdfReader(),
    doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false, disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise; // prettier-ignore
  const rows = [];
  try {
    for (let k = 1; k <= Math.min(doc.numPages, 30); k++) {
      const { items } = await (await doc.getPage(k)).getTextContent(),
        lines = [];
      for (const it of items) {
        if (!it.str.trim()) continue;
        const [x, y] = [it.transform[4], it.transform[5]],
          h = Math.abs(it.transform[3]) || it.height || 10;
        let l = lines.find(a => Math.abs(a.y - y) < h * 0.45);
        if (!l) lines.push((l = { y, h, bits: [] }));
        l.bits.push({ x, end: x + it.width, s: it.str, h });
      }
      lines.sort((a, b) => b.y - a.y);
      for (const l of lines) {
        l.bits.sort((a, b) => a.x - b.x);
        const cells = [];
        l.bits.forEach((b, i) => {
          const gap = i ? b.x - l.bits[i - 1].end : 0;
          /* a column with numbers can stand close to the texts */
          if (!i || gap > b.h * 1.1 || (i === 1 && gap > b.h * 0.5 && isPartNo(l.bits[0].s))) cells.push({ x: b.x, s: b.s });
          else cells[cells.length - 1].s += (gap > b.h * 0.15 ? ' ' : '') + b.s;
        });
        rows.push(cells);
      }
    }
  } finally {
    doc.destroy();
  }
  if (!rows.length) throw new Error(t('This PDF is a picture (a scan): its text cannot be read. Type or paste the barème.'));
  return biPdfColumns(rows);
}

/* 1, 1.1, 1a, a) */
const isPartNo = s => /^(\d+(\.\d+|[a-z])?|[a-z])[).:]?$/i.test(s.trim());

/* the cells get columns of their own: the ones that begin at the same place below each other */
function biPdfColumns(rows) {
  const last = rows.map(r => r[r.length - 1]).filter(c => c && biNum(c.s) != null).map(c => c.x), // prettier-ignore
    over = rows.map(r => r[r.length - 1]).find((c, i) => rows[i].length > 1 && BI_HEADS.max.test(c.s.trim())), // the heading “Points”
    edge = over
      ? over.x - 25
      : last.length > 2
        ? Math.min(...last.sort((a, b) => a - b).slice(Math.floor(last.length / 4))) - 25
        : Infinity;
  let text = null; // where the text of the criterion above begins, behind its number
  const out = [];
  rows.forEach(r => {
    const s = r.map(c => c.s.replace(/\s+/g, ' ').trim()).filter(Boolean),
      end = r[r.length - 1],
      above = out[out.length - 1];
    /* a line that begins there goes on with the cell above */
    if (r.length === 1 && text != null && Math.abs(r[0].x - text) < 2) return void (above[1] += '\n' + s[0]);
    text = r.length > 2 && isPartNo(r[0].s) && r[1].x - r[0].x > 6 ? r[1].x : null;
    const head = s.length > 1 && s.slice(0, -1).some(c => BI_HEADS.text.test(c)) && BI_HEADS.max.test(s[s.length - 1]);
    if (head) return void out.push([s.length > 2 ? s[0] : '', s.slice(0, -1).filter(c => BI_CRIT.test(c))[0] || s.slice(0, -1).filter(c => BI_HEADS.text.test(c)).pop(), s[s.length - 1]]); // prettier-ignore
    if (s.length < 2 || !end || end.x < edge || biNum(end.s) == null) return void out.push(['', s.join(' '), '']);
    const no = isPartNo(s[0]) && s.length > 2 ? s.shift() : '';
    out.push([no, s.slice(0, -1).join(' '), s[s.length - 1]]);
  });
  return out;
}

/* ---------- into the planner ---------- */
/* the points of the students that stood in the file: added up like the lines */
const biVals = lines =>
  (lines[0]?.vals || []).map((_, i) => {
    const v = lines.map(c => c.vals?.[i]).filter(x => x != null);
    return v.length ? pts2(sum(v)) : null;
  });

/* the barème rows for the planner at a chosen level; the lines below that level become the rules that give points.
   comps = competences of the class (K1 …); row._vals = points of the students in the file */
function bareme_rows(res, level, word = t('Question'), comps = []) {
  const out = [];
  const ruleOf = r => ({ id: uid(), text: r.text, pts: r.pts });
  const lines = crit =>
    crit.some(c => c.rules?.length)
      ? { rules: crit.flatMap(c => c.rules || []).map(ruleOf), answer: crit.length === 1 ? crit[0].text : '' }
      : crit.length > 1
        ? { rules: crit.filter(c => c.points > 0).map(c => ({ id: uid(), text: c.text, pts: c.points })) }
        : crit[0]?.text
          ? { answer: crit[0].text }
          : {};
  const extra = crit => {
    const comp = [...new Set(crit.map(c => String(c.comp || '').toUpperCase()))],
      vals = biVals(crit);
    return { ...(comp.length === 1 && comps.includes(comp[0]) ? { comp: comp[0] } : {}), ...(vals.length ? { _vals: vals } : {}) };
  };
  const push = (label, max, more, q) => {
    /* the text only once: not as the name and again as the expected answer */
    if (more.answer && biTidy(more.answer) === biTidy(label.replace(/^\S*\d\S*\s/, ''))) delete more.answer;
    if (more.answer && biTidy(more.answer) === biTidy(label)) delete more.answer;
    out.push({ id: uid(), label: label.trim(), max, ...more, ...(q ? { q } : {}) });
  };
  const flat = res.questions.every(q => q.flat);
  res.questions.forEach(q => {
    const head = `${word} ${q.no}${q.title ? ' : ' + q.title : ''}`;
    if (q.flat || level === 'question' || !q.parts.length) {
      const all = q.flat ? [q.flat] : q.parts.flatMap(p => (p.criteria.length ? p.criteria : [p]).map(c => ({ ...c, text: `${/^[a-z]/.test(p.letter) ? p.letter + ') ' : ''}${c.text || ''}`.trim() }))); // prettier-ignore
      const label =
        flat || /^(q|a|f)?\.?\s*\d+$/i.test(q.title)
          ? biShort(q.title, 160)
          : `${t('Q')}${q.no}${q.title ? ' ' + biShort(q.title, 80) : ''}`;
      return push(label, q.points, { ...lines(all), ...extra(all) });
    }
    q.parts.forEach(p => {
      const no = q.no + p.letter;
      if (level === 'criterion' && p.criteria.length)
        return p.criteria.forEach((c, k) =>
          push(`${no}${k ? '+' : ''} ${biShort(c.text, 160)}`, c.points, { answer: c.text, ...extra([c]) }, head),
        );
      const more = p.text ? '' : p.criteria.length > 1 ? ' …' : '';
      push(`${no} ${biShort(p.text || p.criteria[0]?.text || '', 160)}${more}`, p.points, { ...lines(p.criteria), ...extra(p.criteria) }, head); // prettier-ignore
    });
  });
  return out.filter(r => r.max > 0);
}

/* the students of the file whose points can be taken over → [{ sid, name, k }] */
function biStudents(res, classId) {
  const names = res.students || [],
    sts = studentsOf(classId);
  if (!names.length || !sts.length) return [];
  const ids = matchFolders(names, sts);
  return names.map((name, k) => ({ sid: ids[k], name, k })).filter(x => x.sid);
}

/* reads and shows the preview; resolves with { rows, rules, max, marks } or null */
async function bareme_fromFileDialog(file, currentMax, classId, o) {
  let r;
  if (extOf(file.name) === 'pdf') toast(t('Reading…'), { id: 'bareme-read', ms: 20000 });
  try {
    r = await readBaremeFile(file, currentMax);
  } catch (e) {
    toast(t('The file could not be read: {e}', { e: errMsg(e) }));
    return null;
  } finally {
    $$('.toast[data-id="bareme-read"]').forEach(x => x.remove());
  }
  return bareme_preview(r, file.name, currentMax, classId, o);
}

/* o.people = false: only the barème, the points of students are not offered */
function bareme_preview(r, name, currentMax, classId, { people: withPeople = true } = {}) {
  if (!r.questions.length) {
    toast(
      t('No points found in “{f}”. The planner looks for questions or criteria with points: a table with a column for the points, or lines such as “a) … / 4”, “Question 1 (10 points)”, “UML: 5 P.”.', { f: name }), // prettier-ignore
      { ms: 9000 },
    );
    return null;
  }
  const word = (BAREME_WORDS[classLang(classId)] || BAREME_WORDS.en).question, // “Question 1” in the language of the class
    comps = parseCompetences(classOf(classId).competences).map(c => c.k),
    people = withPeople ? biStudents(r, classId) : [],
    differs = Math.abs(r.total - currentMax) > 0.01;
  return new Promise(res => {
    const parts = r.questions.flatMap(q => q.parts),
      hasCrit = parts.some(p => p.criteria.length > 1);
    let level = parts.length ? 'part' : 'question',
      done = false;
    const levels = [
      ['question', t('One per question ({n})', { n: r.questions.length })],
      ...(parts.length ? [['part', t('One per sub-question ({n})', { n: sum(r.questions.map(q => Math.max(1, q.parts.length))) })]] : []),
      ...(hasCrit ? [['criterion', t('One per barème line ({n})', { n: sum(r.questions.map(q => sum(q.parts.map(p => Math.max(1, p.criteria.length))) || 1)) })]] : []), // prettier-ignore
    ];
    const m = modal({
      title: t('Barème from “{f}”', { f: esc(name) }),
      size: 'md',
      body: `<div class="stack gap-12">
      ${levels.length > 1 ? `<div class="seg" data-lv>${levels.map(([k, l]) => `<button type="button" data-k="${k}" class="${k === level ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>` : ''}
      <div data-pv></div>
      ${differs ? `<div class="callout warn">${icon('alert', 'sm')}<div class="grow">${t('The file adds up to {a} points; the test is set to {b}.', { a: ptsText(r.total), b: ptsText(currentMax) })}<div class="mt-8">${bmFitSelect(r.total, currentMax)}</div></div></div>` : ''}
      ${people.length ? `<label class="check-row"><input type="checkbox" data-people> ${t('Also take the points of {n} from the file', { n: plural(people.length, 'student', 'students') })}</label>` : ''}</div>`,
      foot: `<span class="faint" style="margin-right:auto">${t('You can change everything afterwards.')}</span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Use these criteria')}</button>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    const fit = () => $('[data-fitto]', m.root)?.value || 'test';
    const rowsNow = () => {
      const rows = bareme_rows(r, level, word, comps);
      return fit() === 'file' ? scaledBareme(rows, currentMax) : rows;
    };
    const draw = () => {
      const rows = rowsNow(),
        total = pts2(sum(rows.map(x => x.max)));
      let last = null;
      $('[data-pv]', m.root).innerHTML =
        `<div class="table-wrap" style="max-height:340px"><table class="table compact"><thead><tr><th>${t('Criterion')}</th><th class="num">${t('Points')}</th></tr></thead><tbody>${rows
          .map(x => {
            const head = x.q && x.q !== last ? `<tr><th colspan="2">${esc(x.q)}</th></tr>` : '';
            last = x.q || null;
            return `${head}<tr><td>${esc(x.label)}${x.comp ? ` <span class="badge">${esc(x.comp)}</span>` : ''}${(x.rules || []).map(l => `<div class="faint" style="font-size:12px">${signedPts(l.pts)} ${esc(l.text)}</div>`).join('')}</td><td class="num">${ptsText(x.max)}</td></tr>`;
          })
          .join('')}</tbody><tfoot><tr><th>${t('Total')}</th><th class="num">${ptsText(total)}</th></tr></tfoot></table></div>`; // prettier-ignore
    };
    $$('[data-lv] button', m.root).forEach(
      b =>
        (b.onclick = () => {
          level = b.dataset.k;
          $$('[data-lv] button', m.root).forEach(x => x.classList.toggle('on', x === b));
          draw();
        }),
    );
    $('[data-fitto]', m.root)?.addEventListener('change', draw);
    $('[data-ok]', m.root).onclick = () => {
      done = true;
      const rows = rowsNow(),
        marks = $('[data-people]', m.root)?.checked ? people.map(p => ({ sid: p.sid, vals: rows.map(x => x._vals?.[p.k] ?? null) })) : [];
      rows.forEach(x => delete x._vals);
      const max = !differs || fit() === 'file' ? currentMax : fit() === 'test' ? r.total : 0;
      m.close('ok');
      res({ rows, max, rules: r.rules || [], marks });
    };
    draw();
  });
} // prettier-ignore

/* the file has 60 points and the test 30: which one is right? */
const bmFitSelect = (a, b) =>
  `<select data-fitto>${[
    ['test', t('The test gets {n} points', { n: ptsText(a) })],
    ['file', t('Convert the barème to {n} points', { n: ptsText(b) })],
    ['no', t('Change nothing, I will adjust it')],
  ]
    .map(([k, l]) => `<option value="${k}">${esc(l)}</option>`)
    .join('')}</select>`;

/* text copied from Excel, Word, an e-mail … */
function baremePasteDialog(currentMax, classId) {
  return new Promise(res => {
    let next = false;
    const m = modal({
      title: t('Paste a barème'),
      sub: t('From Excel, Word, a PDF or typed: one line per criterion, with its points.'),
      size: 'md',
      body: `<textarea rows="10" class="mono" data-paste placeholder="${esc(`1a) ${t('Class diagram')}\t4\n1b) ${t('Constructor')}\t2,5\n2) ${t('Loop')} (6 P.)`)}"></textarea>`,
      foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Continue')}</button>`,
      onClose: () => {
        if (!next) res(null);
      },
    });
    const box = $('[data-paste]', m.root);
    box.focus();
    $('[data-ok]', m.root).onclick = () => {
      const r = readBaremeText(box.value, currentMax);
      if (!r.questions.length) return void bareme_preview(r, t('Text'), currentMax, classId);
      next = true;
      m.close('ok');
      res(bareme_preview(r, t('Text'), currentMax, classId));
    };
  });
}
