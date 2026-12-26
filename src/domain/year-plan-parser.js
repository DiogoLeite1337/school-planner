/* Year plans from Markdown, CSV or Excel rows.
   Every table goes through parsePlanRows(), whatever file it comes from; lines such as “15.09.2026 – Loops” through planLine(). */
const KIND_RX = {
  /* no \b before é / ü: JavaScript does not count them as letters, “Übung” and “Évaluation” were never found */
  test: /(?:^|[^\p{L}\d])(tests?|devoirs?|examens?|exams?|klassenarbeit(en)?|contr[ôo]les?|interro(gation)?s?|[ée]valuations?|pr[üu]fung(en)?|quiz)(?![\p{L}\d])/iu,
  testAbbr: /\b(DE|DS|DC|KA)\b/,
  project: /(?:^|[^\p{L}\d])(projets?|projects?|projekte?)(?![\p{L}\d])/iu,
  revision: /(?:^|[^\p{L}\d])(r[ée]visions?|wiederholung(en)?|r[ée]p[ée]titions?|[üu]bung(en)?)(?![\p{L}\d])/iu,
};

function detectKind(topic) {
  return KIND_RX.test.test(topic) || KIND_RX.testAbbr.test(topic)
    ? 'test'
    : KIND_RX.project.test(topic)
      ? 'project'
      : KIND_RX.revision.test(topic)
        ? 'revision'
        : 'lesson';
}

/* a day without a lesson: “Herbstferien”, “Vacances de Noël”, “Pas de cours”. “Wiederholung vor den Ferien” is a lesson */
function isDayOff(topic) {
  const s = String(topic || '').trim(),
    words = s.split(/\s+/);
  if (/^(pas de cours|cours annul|no (class|lesson|school)|kein(e)? (unterricht|schule|stunde)|schulfrei|unterrichtsfrei)/i.test(s))
    return true;
  if (/^(ferien|vacances|cong[ée]s?|jours? f[ée]ri[ée]s?|f[ée]ri[ée]|feiertag|holidays?$)/i.test(s)) return words.length <= 8;
  return words.length <= 3 && (/^\p{L}+(ferien|feiertag)\b/iu.test(s) || /^\p{L}+ (holidays?|break|ferien|vacances)$/iu.test(s));
}

/* a cell that only says “done” */
const isDoneMark = v =>
  v === true ||
  /^(✓|✔️?|✅|☑️?|\[x\]|x|1|100 ?%|done|fait(e?s?)|vu|termin[ée]e?|erledigt|behandelt|abgeschlossen|oui|yes|ja|ok)\s*[.!]?$/i.test(
    String(v ?? '').trim(),
  );

function cleanTopic(s) {
  return String(s || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]\uFE0F?/gu, '')
    .replace(/\*\*|__|`/g, '')
    .replace(/^[\s:—–\-|]+|[\s:—–\-|]+$/g, '')
    .trim();
}

const planItem = (date, topic, more = {}) => ({
  id: uid(),
  date: date || '',
  topic: topic || t('Lesson'),
  kind: detectKind(topic),
  hours: '',
  done: false,
  section: '',
  notes: '',
  ...more,
});

/* ---------- dates ---------- */
const WEEKDAY_RX = '(?:(?:mo|di|mi|do|fr|sa|so|lu|ma|me|je|ve|sam|dim|tu|we|th|su)\\p{L}*\\.?,?\\s+)';

/* “15.09.”, “Mo 7.9.”, “22/09”: the year comes from the school year. loose = the column says that it is a date */
function planDate(v, loose = false) {
  const full = parseLooseDate(v);
  if (full || typeof v !== 'string') return full;
  const m = v.trim().match(new RegExp(`^(${WEEKDAY_RX})?(\\d{1,2})[./](\\d{1,2})\\.?(?:\\s*[-–—].*)?$`, 'iu'));
  if (!m || !(loose || m[1] || (m[2].length === 2 && m[3].length === 2))) return null;
  const y = getActiveYear();
  for (const year of [+y.start.slice(0, 4), +y.end.slice(0, 4)]) {
    const d = realDate(year, +m[3], +m[2]);
    if (d && d >= addDaysISO(y.start, -31) && d <= addDaysISO(y.end, 31)) return d;
  }
  return null;
}

/* ---------- text ---------- */
const LINE_MAX = 1500; // a longer line is no line of a plan or a barème, and would take very long to search

/* “- [x] 15.09.2026: Loops” → an item, or null */
function planLine(line) {
  const FULL = '\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}(?:er|\\.)?\\s+\\p{L}{3,9}\\.?\\s+\\d{4}';
  const m =
    line.match(new RegExp(`(${FULL})\\s*[)\\]:—–-]*\\s*(.*)$`, 'u')) ||
    /* without a year only at the beginning of the line */
    line.match(
      new RegExp(`^(?:[-*•+]\\s+)?(?:\\[[ xX]\\]\\s*)?(${WEEKDAY_RX}?\\d{1,2}[./]\\d{1,2}\\.?)(?=[\\s:—–-])\\s*[)\\]:—–-]*\\s*(.*)$`, 'iu'),
    );
  const date = m && planDate(m[1]);
  if (!date) return null;
  const range = m[2].match(new RegExp(`^(?:${FULL})\\s*[)\\]:—–-]*\\s*(.*)$`, 'u')); // “14.09.2026 – 18.09.2026: Loops”
  const topic = cleanTopic((range ? range[1] : m[2]).replace(/^\[[ xX]\]\s*/, ''));
  if (isDayOff(topic)) return null;
  return planItem(date, topic, { done: /\[[xX]\]/.test(line) || /✅/.test(line) });
}

const tableCells = line => line.replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.replace(/\\\|/g, '|').trim()); // prettier-ignore

function parsePlanText(md) {
  const items = [];
  let section = '',
    table = [];
  const endTable = () => {
    if (table.length) {
      const found = parsePlanRows(table).items;
      /* a table without a single date is something else (hours, competences …) */
      if (found.some(i => i.date)) items.push(...found.map(i => ({ ...i, section })));
    }
    table = [];
  };
  for (const raw of String(md || '').split(/\r\n?|\n/)) {
    const line = raw.trim().slice(0, LINE_MAX);
    if (line.includes('|') && line.split('|').length >= 3) {
      if (!/^\|?\s*:?-{2,}/.test(line)) table.push(tableCells(line));
      continue;
    }
    endTable();
    const h = line.match(/^#{1,6}\s+(.*)$/);
    if (h) section = cleanTopic(h[1]);
    else {
      const it = line && planLine(line);
      if (it) items.push({ ...it, section });
    }
  }
  endTable();
  return items.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
}

/* ---------- tables ---------- */
/* the columns by their heading: first what is written exactly so, then what contains the word */
const PLAN_COLS = {
  exact: {
    date: /^(dates?|datum|jours?|tag|day)$/i,
    topic: /^(th[eè]mes?|themen?|topics?|inhalte?|contenus?|sujets?|chapitres?|kapitel|chapters?|content|stoff|mati[èe]res?)$/i,
    hours: /^(h|hrs?|hours?|heures?|stunden?|std\.?|dur[ée]e|dauer|lessons?|le[çc]ons?|lektionen?)$/i,
    done: /^(done|fait|erledigt|status|statut|stand|✓|✔)$/i,
    week: /^(weeks?|semaines?|wochen?|kw|sem\.?|s\.?|w\.?)$/i,
    kind: /^(types?|art|kind|cat[ée]gorie)$/i,
    notes: /^(notes?|notizen?|bemerkung(en)?|remarques?|comments?|commentaires?|kommentare?|remarks?)$/i,
  },
  loose: {
    date: /(\bdates?\b|datum)/i,
    topic: /(th[eè]me|topic|inhalt|contenu|sujet|chapitre|chapter|lesson|le[çc]on|mati[èe]re|content|thema|stoff|activit|unterricht)/i,
    hours: /(\bstd\b|stunden|heures|hours)/i,
    done: /(erledigt|\bfait\b|\bdone\b|statu[ts])/i,
    week: /(week|semaine|woche|\bkw)$/i,
    notes: /(bemerkung|remarque|comment|notiz)/i,
  },
};

function planHeader(row) {
  const cells = row.map(c => String(c ?? '').trim()),
    map = {},
    used = new Set();
  for (const step of [PLAN_COLS.exact, PLAN_COLS.loose])
    for (const [k, rx] of Object.entries(step)) {
      if (map[k] != null) continue;
      const j = cells.findIndex((c, i) => !used.has(i) && c && c.length <= 40 && rx.test(c));
      if (j < 0) continue;
      map[k] = j;
      used.add(j);
    }
  const n = Object.keys(map).length;
  const only = cells.filter(Boolean).length === 1;
  return (map.topic != null || map.date != null) && (n > 1 || (only && Object.values(PLAN_COLS.exact).some(rx => rx.test(cells.find(Boolean))))) ? { map, n } : null; // prettier-ignore
}

const tableWidth = rows => rows.reduce((n, r) => Math.max(n, r?.length || 0), 0);

/* the column in which most cells pass */
function bestColumn(rows, ncol, skip, score) {
  let best = -1,
    top = 0;
  for (let j = 0; j < ncol; j++) {
    if (skip.includes(j)) continue;
    const n = sum(rows.map(r => score(r[j])));
    if (n > top) {
      top = n;
      best = j;
    }
  }
  return { best, top };
}

/* rows = array of arrays (from SheetJS, CSV or a Markdown table) */
function parsePlanRows(rows) {
  rows = rows.filter(r => r && r.some(c => c !== '' && c != null));
  if (!rows.length) return { items: [], info: '' };
  let head = -1,
    found = null;
  rows.slice(0, 20).forEach((r, i) => {
    const h = planHeader(r);
    if (h && (!found || h.n > found.n)) {
      found = h;
      head = i;
    }
  });
  const map = found?.map || {};
  const body = rows.slice(head + 1);
  const ncol = tableWidth(body);
  if (map.date == null) {
    const { best, top } = bestColumn(body, ncol, [map.topic], v => (planDate(v) ? 1 : 0));
    if (top >= Math.min(2, body.length)) map.date = best;
    if (map.week === map.date) delete map.week; // “Woche: 14.09.–18.09.2026”
  }
  if (map.topic == null) {
    const { best } = bestColumn(body, ncol, [map.date, map.done, map.week, map.kind, map.notes], v =>
      typeof v === 'string' && !planDate(v) && !isDoneMark(v) && !/^\d+([.,]\d+)?\s*(h|std\.?)?$/i.test(v.trim()) ? v.length : 0,
    );
    if (best >= 0) map.topic = best;
    if (map.hours === map.topic) delete map.hours;
  }
  if (!found) {
    /* no headings at all: hours are written as “2 h”, done as ✓ or x */
    const free = () => [map.date, map.topic, map.hours].filter(x => x != null);
    const h = bestColumn(body, ncol, free(), v => (/^\d+([.,]\d+)?\s*(h|std\.?)$/i.test(String(v ?? '').trim()) ? 1 : 0));
    if (h.best >= 0) map.hours = h.best;
    const d = bestColumn(body, ncol, free(), v => (typeof v === 'string' && isDoneMark(v) && v.trim() !== '1' ? 1 : 0));
    if (d.best >= 0) map.done = d.best;
  }
  const at = (r, k) => (map[k] != null ? r[map[k]] : null);
  const items = [];
  body.forEach(r => {
    const topic = cleanTopic(at(r, 'topic') ?? ''),
      date = planDate(at(r, 'date'), true);
    if ((!topic && !date) || isDayOff(topic)) return;
    if (!date && /^(total|summe|somme|gesamt)\b/i.test(topic)) return;
    const again = found && planHeader(r);
    if (again && again.n === found.n && again.map.topic === map.topic) return; // the headings again on the next page
    const kind = String(at(r, 'kind') ?? '').trim(),
      hours = parseFloat(String(at(r, 'hours') ?? '').replace(',', '.'));
    items.push(
      planItem(date, topic, {
        kind: KINDS().find(k => k[1].toLowerCase() === kind.toLowerCase())?.[0] || detectKind(kind + ' ' + topic),
        hours: hours >= 0 ? hours : '',
        done: isDoneMark(at(r, 'done')),
        notes: String(at(r, 'notes') ?? '').trim(),
      }),
    );
  });
  return {
    items,
    info: t('Detected columns: {c}', {
      c: Object.entries(map)
        .map(([k, v]) => `${t(k)} → ${colLetter(v)}`)
        .join(', '),
    }),
  };
}
