/* The barème and the correction grid as files: Excel, Word, PDF … in the language of the class */
const BAREME_WORDS = {
  fr: {
    title: 'Barème et corrigé modèle',
    rules: 'Règles générales',
    question: 'Question',
    no: 'N°',
    criterion: 'Critère',
    answer: 'Réponse attendue',
    points: 'Points',
    lines: 'Points donnés ou retirés',
    decisions: 'Décisions pendant la correction',
    open: 'à décider',
    total: 'Total question {n}',
    all: 'Total',
    grid: 'Correction',
    sheet: 'Barème',
    remark: 'Remarque',
    check: 'À vérifier',
    absent: 'absent',
    ill: 'excusé',
  },
  de: {
    title: 'Bewertungsschema und Musterlösung',
    rules: 'Allgemeine Regeln',
    question: 'Frage',
    no: 'Nr.',
    criterion: 'Kriterium',
    answer: 'Erwartete Antwort',
    points: 'Punkte',
    lines: 'Punkte dazu oder weg',
    decisions: 'Entscheidungen bei der Korrektur',
    open: 'noch zu entscheiden',
    total: 'Total Frage {n}',
    all: 'Total',
    grid: 'Korrektur',
    sheet: 'Bewertungsschema',
    remark: 'Bemerkung',
    check: 'Zu prüfen',
    absent: 'abwesend',
    ill: 'entschuldigt',
  },
  en: {
    title: 'Marking scheme and model answers',
    rules: 'General rules',
    question: 'Question',
    no: 'No.',
    criterion: 'Criterion',
    answer: 'Expected answer',
    points: 'Points',
    lines: 'Points given or taken',
    decisions: 'Decisions while marking',
    open: 'to decide',
    total: 'Total question {n}',
    all: 'Total',
    grid: 'Marking',
    sheet: 'Marking scheme',
    remark: 'Remark',
    check: 'To check',
    absent: 'absent',
    ill: 'excused',
  },
};

/* what a barème usually starts with; the teacher changes or deletes lines */
const BAREME_RULES = {
  fr: ['Seul ce barème compte.', 'Une bonne idée avec une petite faute donne une partie des points.', 'La même faute compte une seule fois.', 'Un cas nouveau est décidé pareil pour tout le monde.'],
  de: ['Es zählt nur dieses Schema.', 'Eine gute Idee mit einem kleinen Fehler gibt einen Teil der Punkte.', 'Der gleiche Fehler zählt nur einmal.', 'Ein neuer Fall wird für alle gleich entschieden.'],
  en: ['Only this marking scheme counts.', 'A good idea with a small mistake gives a part of the points.', 'The same mistake counts once.', 'A new case is decided the same for everybody.'],
}; // prettier-ignore

/* of a test, or of a template that is for several classes */
const baremeLang = e => (e.classId ? classLang(e.classId) : libLang(e));
const baremeClass = e => (e.classId ? classOf(e.classId).name : libClasses(e).map(c => c.name).join(', ')); // prettier-ignore
const baremeWords = e => BAREME_WORDS[baremeLang(e)] || BAREME_WORDS.en;

/* the lines of a criterion, e.g. “+2 : formula”, “−0,5 : typo”; those decided while marking are marked with * */
function ruleLines(b, e) {
  const lang = baremeLang(e),
    W = baremeWords(e);
  return (b.rules || []).map(r => `${r.pts == null ? W.open : signedPts(r.pts, lang)} : ${r.text}${r.dec ? ' *' : ''}`);
}

const baremeFileName = (e, what) => safeName([what, baremeClass(e), e.title].join(' '));

/* one report for PDF, print, LaTeX, Markdown, HTML … */
function baremeReport(e) {
  const W = baremeWords(e),
    lang = baremeLang(e);
  const groups = baremeGroups(e.bareme),
    decided = (e.bareme || []).some(b => b.rules?.some(r => r.dec));
  const cell = x => [x.text, x.b.answer && x.b.answer !== x.text ? x.b.answer : '', ...ruleLines(x.b, e)].filter(Boolean).join('\n');
  return {
    id: 'bareme',
    classId: e.classId,
    title: e.title,
    subtitle: [W.title, baremeClass(e)].filter(Boolean).join(' · '),
    file: baremeFileName(e, W.sheet),
    info: [[W.all, `${ptsText(baremeSum(e), lang)}`]],
    sections: [
      ...(e.baremeRules?.length ? [{ heading: W.rules, text: e.baremeRules.map(r => '• ' + r).join('\n') }] : []),
      ...groups.map((g, i) => ({
        heading: g.title || (groups.length > 1 ? `${W.question} ${i + 1}` : W.sheet),
        table: {
          head: [W.no, W.criterion, W.points],
          num: [false, false, true],
          rows: g.items.map(x => [x.no, cell(x), ptsText(x.b.max, lang)]),
          foot: ['', W.all, ptsText(g.max, lang)],
        },
      })),
      ...(decided ? [{ heading: '', text: `* ${W.decisions}` }] : []),
    ],
    data: {
      test: e.title,
      class: baremeClass(e),
      max: baremeSum(e),
      rules: e.baremeRules || [],
      questions: groups.map(g => ({
        title: g.title,
        points: g.max,
        criteria: g.items.map(({ b, no, text }) => ({ no, text, points: b.max, answer: b.answer || '', rules: b.rules || [] })),
      })),
    },
  };
}

async function baremeDocx(e) {
  const W = baremeWords(e),
    lang = baremeLang(e);
  const groups = baremeGroups(e.bareme);
  const raw = { raw: true }; // =B4*C4 is not italic
  const body = [
    D.h1(W.title),
    D.p([e.title, baremeClass(e)].filter(Boolean).join(' · '), raw),
    e.baremeRules?.length ? D.h2(W.rules) + D.bullets(e.baremeRules, raw) : '',
    ...groups.map(
      (g, i) =>
        D.h2(`${g.title || `${W.question} ${i + 1}`} (${ptsText(g.max, lang)})`) +
        D.table({
          head: [W.no, W.criterion, W.points],
          widths: [10, 76, 14],
          raw: true,
          rows: g.items.map(x => [
            x.no,
            [x.text, x.b.answer && x.b.answer !== x.text ? x.b.answer : '', ...ruleLines(x.b, e)].filter(Boolean).join('\n'),
            ptsText(x.b.max, lang),
          ]),
        }),
    ),
    D.p(`**${W.all} : ${ptsText(baremeSum(e), lang)}**`, { align: 'right' }),
    (e.bareme || []).some(b => b.rules?.some(r => r.dec)) ? D.p('* ' + W.decisions, raw) : '',
  ].join('');
  await saveDocx(body, baremeFileName(e, W.sheet));
}

/* ---------- Excel ---------- */
const XL_BOX = { border: 1 },
  XL_BOLD = { border: 1, b: 1 },
  XL_SUM = { border: 1, b: 1, fill: 'EEEEEE' };

/* lines that a text needs in a column of this width, to give the row its height */
const xlLines = (text, width) =>
  String(text || '')
    .split('\n')
    .reduce((n, l) => n + Math.max(1, Math.ceil(l.length / (width * 1.08))), 0);

const xlHeight = (...cells) => Math.max(15, 13 * Math.max(...cells.map(([text, w]) => xlLines(text, w))) + 3);

/* the barème as one simple sheet */
function baremeXlsx(e) {
  const W = baremeWords(e);
  const wrap = { ...XL_BOX, wrap: 1, valign: 'top' },
    mid = { ...XL_BOX, align: 'center', valign: 'top' },
    cols = [7, 44, 40, 44, 9];
  const rows = [
    [{ v: [e.title, baremeClass(e)].filter(Boolean).join(' · '), s: { b: 1, size: 12 } }],
    [],
    {
      h: 20,
      cells: [W.no, W.criterion, W.answer, W.lines, W.points].map((v, i) => ({ v, s: { ...XL_BOLD, align: i % 4 ? 'left' : 'center' } })),
    },
  ];
  const sums = [],
    merges = []; // the text of a sum goes over the columns in front of it
  baremeGroups(e.bareme).forEach((g, gi, all) => {
    if (g.title || all.length > 1) {
      rows.push([
        { v: g.title || `${W.question} ${gi + 1}`, s: XL_SUM },
        { s: XL_SUM },
        { s: XL_SUM },
        { s: XL_SUM },
        { f: `SUM(E${rows.length + 2}:E${rows.length + 1 + g.items.length})`, v: g.max, s: { ...XL_SUM, align: 'center' } },
      ]);
      merges.push(`A${rows.length}:D${rows.length}`);
      sums.push(`E${rows.length}`);
    } else sums.push(`SUM(E${rows.length + 1}:E${rows.length + g.items.length})`);
    g.items.forEach(({ b, no, text }) => {
      const answer = b.answer === text ? '' : b.answer || '',
        lines = ruleLines(b, e).join('\n');
      rows.push({
        h: xlHeight([text, cols[1]], [answer, cols[2]], [lines, cols[3]]),
        cells: [
          { v: no, s: mid },
          { v: text, s: wrap },
          { v: answer, s: wrap },
          { v: lines, s: wrap },
          { v: +b.max || 0, s: mid },
        ],
      });
    });
  });
  rows.push([
    { v: W.all.toUpperCase(), s: XL_SUM },
    { s: XL_SUM },
    { s: XL_SUM },
    { s: XL_SUM },
    { f: sums.join('+') || '0', v: baremeSum(e), s: { ...XL_SUM, align: 'center' } },
  ]);
  merges.push(`A${rows.length}:D${rows.length}`);
  if ((e.bareme || []).some(b => b.rules?.some(r => r.dec))) rows.push([{ v: '* ' + W.decisions, s: { i: 1 } }]);
  if (e.baremeRules?.length) {
    rows.push([], [{ v: W.rules, s: { b: 1 } }]);
    e.baremeRules.forEach(r => {
      rows.push({ h: xlHeight([r, sum(cols)]), cells: [{ v: r, s: { wrap: 1, valign: 'top' } }] });
      merges.push(`A${rows.length}:E${rows.length}`);
    });
  }
  return buildXlsx([{ name: W.sheet, cols, rows, merges, freeze: 'A4', landscape: true, repeat: [3, 3] }], e.title);
}

/* the correction grid: one row per criterion, one column per student, sums as formulas */
function gridXlsx(e) {
  const W = baremeWords(e);
  const sts = studentsOf(e.classId).filter(s => G.sits(e, s.id)); // in the order of the class list
  const res = sts.map(s => G.peek(e.id, s.id));
  const mid = { ...XL_BOX, align: 'center' },
    head = { ...XL_BOLD, align: 'center', wrap: 1 };
  const N = 4; // the first student is in column E
  const toCheck = sts.map((s, i) =>
    (e.bareme || [])
      .flatMap(b => {
        const on = ticksOf(b, res[i]);
        return (b.rules || []).filter(r => r.pts == null && on.includes(r.id)).map(r => r.text);
      })
      .join('\n'),
  );
  const rows = [
    [{ v: `${e.title} · ${classOf(e.classId).name}`, s: { b: 1, size: 12 } }],
    [],
    { h: 30, cells: ['Q', W.no, W.criterion, 'Max', ...sts.map(s => s.name)].map(v => ({ v, s: head })) },
  ];
  const groups = baremeGroups(e.bareme?.length ? e.bareme : [{ id: 'total', label: W.all, max: +e.maxPoints || G.max() }]);
  const single = !e.bareme?.length;
  const sums = [],
    ranges = [], // the rows with the points of a question
    merges = [];
  const sumOf = list => (list.some(v => v != null) ? pts2(sum(list)) : ''); // nothing written: empty, not 0
  const labelRow = () => merges.push(`A${rows.length}:C${rows.length}`);
  const pointsOf = (i, b) => {
    const r = res[i];
    if (r?.status !== 'written') return null;
    const v = single ? G.exactScore(e, r) : r.criteria?.[b.id];
    return v == null || v === '' ? null : +v;
  };
  groups.forEach((g, gi) => {
    const from = rows.length + 1;
    g.items.forEach(({ b, no, text }) =>
      rows.push({
        h: xlHeight([text, 46]),
        cells: [
          { v: gi + 1, s: mid },
          { v: no, s: mid },
          { v: text, s: { ...XL_BOX, wrap: 1 } },
          { v: +b.max || 0, s: mid },
          ...sts.map((_, i) => ({ v: pointsOf(i, b), s: mid })),
        ],
      }),
    );
    const to = rows.length;
    const title = g.title.replace(/^(question|frage)\s*\d+\s*:?\s*/i, '');
    rows.push([
      { v: `${W.total.replace('{n}', gi + 1)}${title ? ' : ' + title : ''}`, s: XL_SUM },
      { s: XL_SUM },
      { s: XL_SUM },
      ...[g.max, ...sts.map((_, i) => sumOf(g.items.map(({ b }) => pointsOf(i, b))))].map((v, j) => {
        const range = `${xlCol(N - 1 + j)}${from}:${xlCol(N - 1 + j)}${to}`;
        return { f: `IF(COUNT(${range})=0,"",SUM(${range}))`, v, s: { ...XL_SUM, align: 'center' } };
      }),
    ]);
    ranges.push([from, to]);
    labelRow();
    sums.push(rows.length);
  });
  /* the same as G.score(): never above the maximum of the test, halves go up when the test says so */
  const max = +e.maxPoints || G.max(),
    total = j => `SUM(${sums.map(r => xlCol(j) + r).join(',')})`,
    score = j => {
      let f = total(j);
      if (sum(groups.map(g => g.max)) > max) f = `MIN(${f},${max})`;
      if (e.roundUp) f = `MIN(ROUNDUP(ROUND(${f},2),0),${max})`;
      return `IF(COUNT(${ranges.map(([a, z]) => `${xlCol(j)}${a}:${xlCol(j)}${z}`).join(',')})=0,"",${f})`;
    };
  rows.push({
    h: 20,
    cells: [
      { v: `${W.all.toUpperCase()} / ${ptsText(e.maxPoints || G.max(), 'en')}`, s: XL_BOLD },
      { s: XL_BOLD },
      { s: XL_BOLD },
      { f: total(N - 1), v: sum(groups.map(g => g.max)), s: head },
      ...sts.map((_, i) => {
        const r = res[i];
        const s = toCheck[i] ? { ...head, fill: 'FCE4D6' } : head;
        if (r?.status === 'absent' || r?.status === 'ill') return { v: W[r.status], s };
        const v = r?.status === 'written' ? (G.score(e, r) ?? '') : '';
        /* only the total was typed: there is nothing to add up */
        if (v !== '' && !groups.some(g => g.items.some(({ b }) => pointsOf(i, b) != null))) return { v, s };
        return { f: score(N + i), v, s };
      }),
    ],
  });
  labelRow();
  const notes = (label, list) => {
    rows.push({
      h: Math.min(400, Math.max(30, xlHeight(...list.map(x => [x, 15])))),
      cells: [
        { v: label, s: XL_BOLD },
        { s: XL_BOLD },
        { s: XL_BOLD },
        { s: XL_BOLD },
        ...list.map(v => ({ v, s: { ...XL_BOX, wrap: 1, valign: 'top' } })),
      ],
    });
    labelRow();
  };
  notes(
    W.remark,
    res.map(r => r?.comment || ''),
  );
  if (toCheck.some(Boolean)) notes(W.check, toCheck);
  return buildXlsx(
    [{ name: W.grid, cols: [4, 5, 46, 5, ...sts.map(() => 15)], rows, merges, freeze: 'E4', landscape: true, repeat: [3, 3] }],
    e.title,
  );
}

const saveBaremeXlsx = e => downloadBlob(baremeXlsx(e), baremeFileName(e, baremeWords(e).sheet) + '.xlsx');
const saveGridXlsx = e => downloadBlob(gridXlsx(e), baremeFileName(e, baremeWords(e).grid) + '.xlsx');

/* menu “Export” of the barème */
function baremeExportMenu(el, e) {
  const as = f => () => exportReport(baremeReport(e), f);
  popMenu(el, [
    { title: t('Barème') },
    { label: 'Excel', icon: 'sheet', act: () => saveBaremeXlsx(e) },
    { label: 'Word', icon: 'file', act: () => baremeDocx(e) },
    { label: 'PDF', icon: 'file', act: as('pdf') },
    { label: 'LaTeX', icon: 'code', act: as('tex') },
    { label: t('Print'), icon: 'print', act: as('print') },
    ...(e.classId
      ? ['-', { title: t('Correction grid') }, { label: t('Excel, one column per student'), icon: 'sheet', act: () => saveGridXlsx(e) }]
      : []),
  ]);
}
