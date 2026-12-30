/* Barème out of a table or a list in any layout: Excel, Word tables, PDF, a pasted text.

   1. biColumns()   which column is the criterion, which one the points (by the headings, otherwise by what stands in them)
   2. biItems()     every row becomes { kind: 'head' | 'item', no, text, ans, max, comp, vals }; totals and rules are left out
   3. biParents()   “Question 1 | 14” above a) 4, b) 10 is a heading and not 14 more points
   4. biAssemble()  → questions, as in bareme-parsers.js */
const BI_HEADS = {
  text: /^(crit[èe]res?|kriteri(um|en)|criteri(on|a)|questions?|fragen?|aufgaben?(teile?|stellung)?|exercices?|exercises?|t[âa]ches?|tasks?|th[èe]mes?|them(a|en)|sujets?|topics?|descriptions?|beschreibung(en)?|inhalte?|contenus?|[ée]l[ée]ments?( [ée]valu[ée]s?)?|items?|aspekte?|anforderung(en)?|attendus?|intitul[ée]s?|libell[ée]s?|titres?|titel|title|bezeichnung|leistung(en)?|objectifs?|lernziele?|travail|arbeit|was)\s*:?$/i,
  max: /^((nb|nbre|nombre|anzahl|total|erreichbare|m[öo]gliche|max(imum|imale?)?)[\s.]*(de |der )?)?(max(imum)?\.?|points?|pts?\.?|punkt(e|zahl)?|pkt\.?|p\.?|be|bar[èe]me|notes?|scores?|pond[ée]ration|gewicht(ung)?)([\s.]*(max(imum|imale?)?\.?|possibles?|m[öo]glich|erreichbar))?(\s*[(/]?\s*\d+([.,]\d+)?\s*\)?)?$|^\/\s*\d+([.,]\d+)?$/i,
  got: /obten|erreichte|erzielt|[ée]l[èe]ve|sch[üu]ler|student|got\b/i,
  no: /^(n[°ºo]\.?|num[ée]ro|nummer|no\.?|nr\.?|partie|teil|part|#)$/i,
  q: /^(q|question|frage|aufgabe|exercice|exercise|partie|teil)\.?$/i,
  ans: /r[ée]ponse|antwort|answer|attendu|erwart|expected|l[öo]sung|solution|corrig/i,
  comp: /^(comp(\.|[ée]tences?)?|kompetenz(en)?|k)$/i,
};

const BI_TOTAL =
  /^(sous-?total|total|gesamt(punktzahl|punkte)?|zwischensumme|summe|somme|sum|note( finale)?|r[ée]sultat|ergebnis)(?![\p{L}])/iu;
/* “Total”, “Total question 1”, “Summe der Punkte”, but not “Somme des deux colonnes”, which is a criterion */
const BI_TOTAL_OF =
  /^[\s:.…=–—-]*($|\d|[(/[]|(g[ée]n[ée]rale?|finale?|max|obten|erreicht|sur|von|out of|of)(?![\p{Ll}]*\s+\p{L}{3})|((des|der|de la|du|de|of the|the)\s+|de l['’])?(points?|pts|punkte|question|frage|aufgabe|exercice|exercise|partie|teil|part|page|seite|test|devoir|note|q\d)(?![\p{L}]))/iu;
const biTotal = s => BI_TOTAL.test(s) && BI_TOTAL_OF.test(s.replace(BI_TOTAL, ''));
const BI_NOT_TITLE =
  /^(bar[èe]me|bewertung|grille|correction|corrig[ée]|nom|name|pr[ée]nom|classe|klasse|date|datum|[ée]l[èe]ve|sch[üu]ler)/i;
const BI_UNIT = String.raw`(?:points?|pts?\.?|punkte?|pkt\.?|p\.?|be)`;
const BI_ANY = String.raw`(\d+(?:[.,]\d+)?)`;

/* “4”, 4.5, “4,5 P.”, “/4”, “(4)”, “… / 4” → the number, otherwise null */
const BI_CELL = new RegExp(String.raw`^[_.…\s]*[(\[/]*\s*${BI_ANY}\s*${BI_UNIT}?\s*[)\]]*$`, 'i');
function biNum(c) {
  if (typeof c === 'number') return c >= 0 && c < 1000 ? pts2(c) : null;
  const m = cellStr(c).trim().match(BI_CELL);
  return m && BI_NUM(m[1]) < 1000 ? BI_NUM(m[1]) : null;
}

/* Excel makes a date of “1.2”: it was the second part of the first question */
const noText = c => (c instanceof Date && !isNaN(c) ? `${c.getDate()}.${c.getMonth() + 1}` : cellStr(c).trim());

/* ---------- 0. what gives and takes points, inside a cell ---------- */
/* “+1 : Formel”, “−0,5 Einheit fehlt”, “noch zu entscheiden : …” */
const BI_RULE =
  /^([+−–-]\s?\d+(?:[.,]\d+)?|0(?=\s*:)|[àa] d[ée]cider|noch zu entscheiden|to decide)\s*(?:p\.?|pts?\.?|punkte?)?\s*[:=]?\s+(\S.*?)\s*\*?$/i;

function biRule(line) {
  const m = line.trim().match(BI_RULE);
  return m && { text: m[2], pts: readSignedPts(m[1]) ?? null };
}

/* A cell with several lines: the first is the criterion, “+1 : …” below it are its rules, anything else the expected answer.
   row.rules and row.answer carry them; the table itself is then read as if it had one line per cell */
function biRules(rows) {
  const filled = row => (row || []).filter(c => cellStr(c).trim()).length;
  const some = rows.some(row =>
    (row || []).some(c => typeof c === 'string' && (/[\r\n]/.test(c) || filled(row) > 2) && c.split(/\r?\n|\r/).some(biRule)),
  );
  return rows.map(row => {
    const rules = [],
      answer = [];
    const out = (row || []).map(c => {
      if (typeof c !== 'string' || !/[\r\n]|^\s*[+−–-]\s?\d/.test(c)) return c;
      const lines = c.split(/\r?\n|\r/).map(l => l.trim()).filter(Boolean), // prettier-ignore
        found = lines.map(biRule);
      if (!some || (lines.length === 1 && filled(row) < 2)) return lines.join(' ');
      rules.push(...found.filter(Boolean));
      const rest = lines.filter((_, i) => !found[i]);
      if (found[0]) return rest.join(' '); // the column “Points given or taken”
      answer.push(...rest.slice(1));
      return rest[0];
    });
    return rules.length || answer.length ? Object.assign(out, { rules, answer: answer.join(' ') }) : out;
  });
}

/* ---------- 1. the columns ---------- */
function biColumns(rows, hint = 0) {
  const width = tableWidth(rows),
    str = (r, i) => cellStr(rows[r]?.[i]).trim();
  if (width < 2) return null;
  const named = (r, rx) => [...Array(width).keys()].filter(i => rx.test(str(r, i)));
  const maxOf = r => named(r, BI_HEADS.max).filter(i => !BI_HEADS.got.test(str(r, i)) && !(BI_HEADS.no.test(str(r, i)) && /^p/i.test(str(r, i))));
  let from = rows.findIndex((_, r) => r < 60 && maxOf(r).length && named(r, BI_HEADS.text).some(i => !maxOf(r).includes(i)));
  const below = i => rows.slice(from + 1).map(r => r?.[i]).filter(c => cellStr(c).trim() !== ''); // prettier-ignore
  const long = i => {
    const l = below(i).map(c => (biNum(c) == null ? cellStr(c).length : 0));
    return l.length ? sum(l) / l.length : 0;
  };
  const cols = {};
  /* a column in front of the texts with 1, 1a, a), 2.1 … */
  const shortNo = c => biTotal(cellStr(c).trim()) || /^(q\s*)?\d*\s*[.)]?\s*[a-z]?\d*[.):]?$/i.test(noText(c));
  const numbered = () => [...Array(width).keys()].find(i => i < cols.text && i !== cols.max && below(i).filter(shortNo).length >= Math.max(2, below(i).length * 0.7)) ?? -1; // prettier-ignore
  if (from >= 0) {
    const max = maxOf(from);
    cols.max = max.find(i => /max|possib|m[öo]glich|erreichbar|\//i.test(str(from, i))) ?? max[0];
    const texts = named(from, BI_HEADS.text).filter(i => i !== cols.max);
    cols.text = texts.filter(i => BI_CRIT.test(str(from, i)))[0] ?? texts.sort((a, b) => long(b) - long(a))[0];
    const other = rx => named(from, rx).find(i => i !== cols.text && i !== cols.max) ?? -1;
    cols.no = other(BI_HEADS.no);
    if (cols.no < 0) cols.no = numbered();
    cols.q = named(from, BI_HEADS.q).find(i => ![cols.text, cols.max, cols.no].includes(i)) ?? -1;
    cols.ans = other(BI_HEADS.ans);
    cols.comp = other(BI_HEADS.comp);
    if (!below(cols.max).some(c => biNum(c) != null)) return null;
    /* the points of the students stand to the right, below their names */
    cols.names = [...Array(width).keys()].filter(i => {
      const h = str(from, i);
      return i > cols.max && /\p{L}{2}/u.test(h) && !Object.entries(BI_HEADS).some(([k, rx]) => k !== 'got' && rx.test(h)) && !biTotal(h) && !/remar|bemerk|comment|average|moyenne|schnitt/i.test(h);
    });
    cols.heads = cols.names.map(i => str(from, i));
  } else {
    /* no headings: the longest texts, and next to them the column with numbers that fits a total */
    const all = [...Array(width).keys()],
      numbers = i => below(i).map(biNum).filter(n => n != null);
    cols.text = all.sort((a, b) => long(b) - long(a))[0];
    if (long(cols.text) < 3) return null;
    const total = rows.find(r => (r || []).some(c => biTotal(cellStr(c).trim())));
    const fits = i => {
      const n = numbers(i),
        t = total ? biNum(total[i]) : null;
      return (t != null && Math.abs(sum(n) - 2 * t) < 0.01 ? 4 : 0) + (hint && Math.abs(sum(n) - (t ?? 0) - hint) < 0.01 ? 3 : 0) + (i > cols.text ? 1 : 0);
    };
    const counted = i => numbers(i).every((n, k) => n === k + 1); // 1, 2, 3 … is the number of the row
    const ok = [...Array(width).keys()].filter(i => i !== cols.text && numbers(i).length >= 2 && numbers(i).length >= below(i).length * 0.6 && !(i < cols.text && counted(i)));
    cols.max = ok.sort((a, b) => fits(b) - fits(a) || a - b)[0];
    if (cols.max == null) return null;
    cols.no = numbered();
    cols.q = cols.ans = cols.comp = -1;
    cols.names = [];
  }
  return { ...cols, from };
} // prettier-ignore

/* ---------- 2. the rows ---------- */
function biItems(rows, cols) {
  const items = [],
    rules = [],
    head = cols.from >= 0 ? rows[cols.from].map(c => cellStr(c).trim()).join('|') : '';
  let inRules = false,
    declared = null;
  /* above the first table: general rules, and “Aufgabe 1: Der Vogel” */
  let above = '';
  rows.slice(0, Math.max(0, cols.from)).forEach(row => {
    const full = (row || []).map(c => cellStr(c).trim()).filter(Boolean),
      s = full.join(' ');
    if (!s) return;
    if (BI_RULES.test(s)) return void (inRules = true);
    if (BAREME_NAMES.test(s) && full.length === 1) return void (inRules = false);
    if (BI_QRX.test(s)) {
      inRules = false;
      if (full.length === 1) above = s;
    } else if (inRules) rules.push(s.replace(/^[-•–]\s*/, ''));
  });
  inRules = false;
  if (above) items.push({ kind: 'head', text: biBare(above), word: true, alone: true });
  rows.slice(cols.from + 1).forEach(row => {
    const at = i => (i < 0 ? '' : cellStr(row?.[i]).trim()),
      full = (row || []).map(c => cellStr(c).trim()).filter(Boolean),
      first = full[0] || '';
    if (!first || (head && (row || []).map(c => cellStr(c).trim()).join('|') === head)) return; // the heading again on the next page
    if (BI_RULES.test(first)) return void (inRules = true);
    if (inRules && full.length === 1 && BI_QRX.test(first)) inRules = false;
    if (inRules && full.length === 1 && BAREME_NAMES.test(first) && first.length < 60) return void (inRules = false);
    if (inRules) return void rules.push(first.replace(/^[-•–]\s*/, ''));
    const text = at(cols.text),
      max = biNum(row?.[cols.max]);
    const sumOf = (biTotal(first) ? first : biTotal(text) ? text : '').replace(/^\D*?(total|gesamt|summe|somme)\S*\s*/i, '');
    const no = cols.no < 0 ? '' : noText(row?.[cols.no]);
    if (biTotal(first) || (biTotal(text) && !/^\d*[a-z]?[.):]?$/i.test(no || '–'))) {
      /* “Total question 1 : Title” names the question that has just ended */
      if (/^(question|frage|aufgabe|exercice)/i.test(sumOf)) items.push({ kind: 'end', text: biBare(sumOf.replace(/\s*:?$/, '')) });
      else if (max != null) declared = max;
      return;
    }
    const own = full.length === 1 && biRule(first),
      last = items[items.length - 1];
    if (own && last?.kind === 'item') return void (last.rules ||= []).push(own); // a PDF: below its criterion
    if (max == null || !text) {
      const h = full.length === 1 || !text ? first : text;
      if (/\p{L}{2}/u.test(h) || BI_QRX.test(h)) items.push({ kind: 'head', text: biBare(h) || h, word: BI_QRX.test(h), alone: full.length === 1 });
      return;
    }
    items.push({
      kind: 'item',
      no: no || (cols.no < 0 && text.match(/^(\d+(?:\.\d+|[a-z])?|[a-z])\s*[).:]\s+(?=\S)/i)?.[1]) || '',
      mark: cols.q === cols.text ? '' : at(cols.q),
      text,
      ans: at(cols.ans) || row.answer || '',
      rules: row.rules,
      comp: at(cols.comp),
      max,
      vals: (cols.names || []).map(i => (cellStr(row?.[i]).trim() === '' ? null : biNum(row[i]))),
    });
  });
  return { items, rules, declared };
} // prettier-ignore

/* “Question 1 : UML (4 points)” → “UML” */
const biBare = s =>
  String(s)
    .replace(/^(?:question|frage|aufgabe|exercice|exercise|übung|teil|partie)\s*\d+\s*[:.–—-]?\s*/i, '')
    .replace(new RegExp(String.raw`\s*[(\[]\s*\d+([.,]\d+)?\s*${BI_UNIT}\s*[)\]]$`, 'i'), '');

/* ---------- 3. a row with the sum of the rows below it ---------- */
function biParents(items, total) {
  const real = items.filter(x => x.kind === 'item');
  const kids = i => {
    let s = 0;
    for (let k = i + 1; k < items.length && !(items[k].kind !== 'item' && (items[k].word || items[k].kind === 'end')); k++) {
      if (items[k].kind !== 'item') continue; // a sentence between two sub-questions
      s = pts2(s + items[k].max);
      if (s >= items[i].max) return s === items[i].max ? items.slice(i + 1, k + 1).filter(x => x.kind === 'item') : null;
    }
    return null;
  };
  const inside = (p, c) => {
    const a = p.no.replace(/[).:]$/, ''),
      b = c.no.replace(/[).:]$/, '');
    if (/^[a-z]$/i.test(b)) return !/^[a-z]$/i.test(a);
    return !!a && b !== a && b.toLowerCase().startsWith(a.toLowerCase()) && /^[.a-z]/i.test(b.slice(a.length));
  };
  const sure = [],
    maybe = [];
  items.forEach((x, i) => {
    const list = x.kind === 'item' ? kids(i) : null;
    if (!list) return;
    if (list.every(c => inside(x, c)) || (BI_QRX.test(x.text) && list.every(c => !BI_QRX.test(c.text)))) sure.push(x);
    else if (list.length > 1) maybe.push([x, list]);
  });
  const left = pts2(sum(real.filter(x => !sure.includes(x)).map(x => x.max)));
  if (total && left !== total) {
    /* only when the sum of the test is right without them */
    const taken = new Set(),
      more = [];
    maybe.forEach(([x, list]) => {
      if (taken.has(x) || sure.includes(x)) return;
      more.push(x);
      list.forEach(c => taken.add(c));
    });
    if (pts2(left - sum(more.map(x => x.max))) === total) sure.push(...more);
  }
  sure.forEach(x => Object.assign(x, { kind: 'head', text: biBare(x.text) || x.text, word: true }));
}

/* ---------- 4. questions ---------- */
function biAssemble({ items, rules, declared }, hint, heads = []) {
  biParents(items, declared || hint);
  const qs = [];
  const group = no => no.match(/^q?\s*(\d+)\s*(?=[.a-z]\S*)/i)?.[1] || '';
  const hasSub = items.some(x => x.kind === 'item' && group(x.no));
  let q = null;
  const open = title => qs.push((q = { no: qs.length + 1, title: biTidy(title), points: 0, parts: [], named: !!title }));
  const isTitle = s => s.length <= 90 && /^[\p{Lu}\d]/u.test(s) && !/[.;,!?]$/.test(s);
  const next = i => items.slice(i + 1).find(x => x.kind !== 'end');
  /* a) 2, (nothing) 3, b) 4: a line without a letter between lettered ones is one more line of a) */
  const lettered = x => x?.kind === 'item' && /[a-z][).:]?$/i.test(x.no);
  const goesOn = items.some((x, i) => {
    if (x.kind !== 'item' || x.no || !lettered(items[i - 1])) return false;
    const after = items.slice(i + 1),
      end = after.findIndex(y => y.kind !== 'item');
    return after.slice(0, end < 0 ? undefined : end).some(lettered);
  });
  items.forEach((x, i) => {
    if (x.kind === 'end') {
      if (q && !q.title) q.title = biTidy(x.text);
      if (q) q.closed = true;
      return;
    }
    if (x.kind === 'head') {
      const n = next(i);
      if (x.word || (x.alone && n?.kind === 'item' && isTitle(x.text) && !(BI_NOT_TITLE.test(x.text) && !qs.length))) open(x.text);
      return;
    }
    const mark = x.mark || group(x.no) || (hasSub && x.no.match(/^q?\s*(\d+)/i)?.[1]) || ''; // 1a, 1b, 2
    if (!q || q.closed || (mark && q.mark && mark !== q.mark)) open('');
    if (mark) q.mark = mark;
    const letter = (x.no.match(/[a-z](?=[).:]?$)|\.\d+$/i) || [''])[0].toLowerCase(),
      text = cleanNo(x.text, x.no),
      last = q.parts[q.parts.length - 1],
      line = { points: x.max, vals: x.vals, comp: x.comp, rules: x.rules };
    if (last && (letter ? last.letter === letter : goesOn && !x.no && /^[a-z]$/.test(last.letter))) {
      last.criteria.push({ text, ...line });
      last.points = pts2(last.points + x.max);
    } else q.parts.push({ letter: letter || '.' + (q.parts.length + 1), text, points: x.max, criteria: [{ text: x.ans || text, ...line }] });
  });
  /* a question with one line and no letter is that line */
  qs.forEach(q => {
    const [p] = q.parts;
    if (q.parts.length === 1 && !q.title && p.letter.startsWith('.') && p.criteria.length === 1) Object.assign(q, { title: p.text, points: p.points, parts: [], flat: p.criteria[0] });
  });
  /* a simple list without questions: every line stands for itself */
  const flat = qs.length === 1 && qs[0].parts.length > 1 && !qs[0].title && !qs[0].mark && qs[0].parts.every(p => p.criteria.length === 1);
  const list = flat ? qs[0].parts.map((p, i) => ({ no: i + 1, title: p.text, points: p.points, parts: [], flat: p.criteria[0] })) : qs;
  return { ...biFinish(list, rules), declared, students: heads };
} // prettier-ignore

/* “a) Formula” when a) is the number already */
const cleanNo = (text, no) =>
  no && text.startsWith(no) && !/^[\p{L}\d]/u.test(text.slice(no.length))
    ? text.slice(no.length).replace(/^\s*[).:]\s*/, '') || text
    : text;

function biParseSheet(rows, hint) {
  const across = biAcross(rows);
  if (across) return across;
  const cols = biColumns(rows, hint);
  return cols && biAssemble(biItems(rows, cols), hint, cols.heads);
}

/* the other way round: Q1a | Q1b | Q2 in one row, their points in the row below, then the students */
function biAcross(rows) {
  const label = c => /^(q(uestion)?|a(ufgabe)?|f(rage)?|ex(ercice)?)?\.?\s*\d+\s*([.\s]?\d+|[.\s]?[a-z])?\)?$/i.test(cellStr(c).trim());
  const r = rows.findIndex((row, i) => i < 30 && (row || []).filter(label).length >= 3 && (row || []).filter(c => biNum(c) == null && label(c)).length >= 3);
  if (r < 0) return null;
  const at = rows[r].map((c, i) => [c, i]).filter(([c]) => biNum(c) == null && label(c)).map(x => x[1]),
    m = [r + 1, r - 1, r + 2].find(k => at.every(i => biNum(rows[k]?.[i]) != null));
  if (m == null) return null;
  const items = at.map(i => {
    const [, n, l] = cellStr(rows[r][i]).trim().match(/(\d+)\s*[.\s]?\s*(\d+|[a-z])?\)?$/i);
    return { kind: 'item', no: n + (l ? (/\d/.test(l) ? '.' : '') + l : ''), mark: n, text: l ? '' : cellStr(rows[r][i]).trim(), ans: '', comp: '', max: biNum(rows[m][i]) };
  });
  const people = rows.slice(Math.max(r, m) + 1).filter(row => /\p{L}{2}/u.test(cellStr(row?.[0])) && at.some(i => biNum(row[i]) != null) && !/^(moyenne|average|durchschnitt|schnitt|min|max|total|summe|nombre|anzahl)/i.test(cellStr(row[0])));
  items.forEach((x, k) => (x.vals = people.map(row => (cellStr(row[at[k]]).trim() === '' ? null : biNum(row[at[k]])))));
  return biAssemble({ items, rules: [], declared: null }, 0, people.map(row => cellStr(row[0]).trim()));
} // prettier-ignore

/* ---------- lines of text with their points somewhere ---------- */
function biParseLoose(rows, hint) {
  const before = new RegExp(String.raw`^[(\[]?\s*${BI_ANY}\s*${BI_UNIT}\s*[)\]]?\s*[:–—-]?\s+(\p{L}.*)$`, 'iu'),
    after = new RegExp(String.raw`^(.*?\p{L}.*?)[\s:.…_–—-]*(?:[(\[]\s*(?:/\s*)?${BI_ANY}\s*${BI_UNIT}?\s*[)\]]|/\s*${BI_ANY}\s*${BI_UNIT}?|(?<=[\s:.…_–—-])${BI_ANY}\s*${BI_UNIT})$`, 'iu'),
    bare = new RegExp(String.raw`^(.*?\p{L}.*?)\s*(?:[:=;|\t]|[.…_]{2,}|\s[–—-]|\s{2,})\s*${BI_ANY}$`, 'iu');
  const lines = rows.map(r => (r || []).map(c => cellStr(c).trim()).filter(Boolean).join('  ')).filter(Boolean),
    plain = lines.filter(l => bare.test(l)).length;
  const items = [],
    rules = [];
  let declared = null,
    inRules = false;
  lines.forEach(l => {
    if (BI_RULES.test(l)) return void (inRules = true);
    const s = l.replace(/^[-•*–]\s+/, '');
    let m = s.match(after),
      text = m?.[1],
      n = m && (m[2] ?? m[3] ?? m[4]);
    if (!m && (m = s.match(before))) [, n, text] = m;
    if (!m && plain >= 2 && plain >= lines.length * 0.5 && (m = s.match(bare))) [, text, n] = m;
    if (inRules && !m) return void rules.push(s);
    inRules = false;
    if (biTotal(s) || /^(nom|name|pr[ée]nom|classe|klasse)\s*([:_.…]|$)/i.test(s)) return void (m && (declared = BI_NUM(n)));
    if (!m) return void (s.length < 90 && items.push({ kind: 'head', text: biBare(s.replace(/\s*:$/, '')) || s, word: BI_QRX.test(s), alone: true }));
    const no = text.match(/^(\d+(?:\.\d+|[a-z])?|[a-z])\s*[).:]\s+(?=\S)/i)?.[1] || '';
    items.push({ kind: 'item', no, mark: '', text: text.trim(), ans: '', comp: '', max: BI_NUM(n) });
  });
  return items.some(x => x.kind === 'item') ? biAssemble({ items, rules, declared }, hint) : null;
} // prettier-ignore

/* ---------- which reading is the right one? ---------- */
/* “Note : ____ / 60”, “Total: 60 points” anywhere in the file */
function biSays(rows) {
  const rx =
    /(?:^|[^\p{L}])(?:note|total|gesamt\p{L}*|r[ée]sultat|ergebnis|punkte|points)\s*:?[\s_.…]*(?:\/|sur|von|:)\s*(\d+(?:[.,]\d+)?)(?!\S)/iu;
  for (const row of rows) {
    const m = (row || []).map(c => cellStr(c).trim()).filter(Boolean).join(' ').match(rx); // prettier-ignore
    if (m) return BI_NUM(m[1]);
  }
  return null;
}

/* hint = the points the test has now. The reading whose sum is what the file says itself, then the one that fits the test */
function biBest(rows, hint = 0) {
  rows = biRules(rows.slice(0, 5000).map(r => (r || []).map(c => (typeof c === 'string' ? c.slice(0, LINE_MAX) : c))));
  const safe = f => {
    try {
      return f(rows, hint);
    } catch (e) {
      console.error(e);
      return null;
    }
  };
  const list = [biParseSheet, r => biParseLines(r.map(x => (x || []).map(cellStr))), biParseLoose].map(safe).filter(x => x?.questions.length); // prettier-ignore
  const says = list.map(x => x.declared).find(Boolean) || biSays(rows);
  return list.find(x => says && Math.abs(x.total - says) < 0.01) || list.find(x => hint && Math.abs(x.total - hint) < 0.01) || list[0] || biFinish([]); // prettier-ignore
}
