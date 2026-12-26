/* Matching names of students and classes.

   Smart import: recognises a file by its content (no AI), turns it into a
   "setup fragment" and merges it into the planner without duplicates.
   Name matching (students, classes) is shared by Code review, Scratch, Hand-ins. */
/* ---------- Names ---------- */
const normName = s =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const nameToks = s =>
  normName(s)
    .split(' ')
    .filter(w => w && !/^\d+$/.test(w));

function lev(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const c = [i];
    for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    p = c;
  }
  return p[b.length];
}

const tokEq = (a, b) => a === b || (a.length >= 5 && b.length >= 5 && lev(a, b) <= 1);

function splitStudentName(s) {
  if (s.firstName || s.lastName) return { first: nameToks(s.firstName), last: nameToks(s.lastName) };
  const parts = String(s.name || '')
    .trim()
    .split(/\s+/);
  const caps = parts.filter(p => p.length > 1 && p === p.toUpperCase() && /[A-ZÀ-Þ]/.test(p));
  if (caps.length && caps.length < parts.length)
    return { last: nameToks(caps.join(' ')), first: nameToks(parts.filter(p => !caps.includes(p)).join(' ')) };
  const tk = nameToks(s.name);
  return { first: tk.slice(0, 1), last: tk.slice(1) };
}

/* score 0..1 how well a free string (folder, file name, line) names this student */
function nameScore(cand, st) {
  const ct = Array.isArray(cand) ? cand : nameToks(cand);
  if (!ct.length) return 0;
  const { first, last } = splitStudentName(st);
  if (!first.length && !last.length) return 0;
  const has = w => ct.some(c => c.length > 1 && tokEq(c, w));
  const fHit = first.filter(has).length,
    lHit = last.filter(has).length;
  const joined = ct.join('');
  const fullJoin = [...first, ...last].join(''),
    revJoin = [...last, ...first].join('');
  if (joined.includes(fullJoin) || joined.includes(revJoin)) return 1;
  if (fHit && lHit) return 0.9 + (0.1 * (fHit + lHit)) / (first.length + last.length);
  if (lHit === last.length && last.length && ct.some(c => c.length === 1 && first[0]?.startsWith(c))) return 0.75; // "weber l"
  if (lHit && last.join('').length >= 6) return 0.55; // only the (long) last name
  if (fHit === first.length && first.length && first.join('').length >= 4) return 0.45; // only the first name
  return 0;
}

/* how many words of the student's name are there: “Weber Muller Lea” is Lea Weber Muller and not Lea Weber */
function nameHits(ct, st) {
  const { first, last } = splitStudentName(st);
  return [...first, ...last].filter(w => ct.some(c => tokEq(c, w))).length;
}

/* best student for a string; unique = no other student close, and no second one with the same name */
function matchStudent(cand, students) {
  const ct = nameToks(cand);
  let best = null,
    second = 0,
    twin = false;
  for (const s of students) {
    const sc = nameScore(ct, s),
      hits = sc ? nameHits(ct, s) : 0;
    if (!best || sc > best.score || (sc === best.score && hits > best.hits)) {
      if (best) second = Math.max(second, best.score);
      best = { student: s, score: sc, hits };
      twin = false;
    } else {
      second = Math.max(second, sc);
      if (sc === best.score && hits === best.hits) twin = true;
    }
  }
  if (!best || best.score < 0.45 || twin) return null;
  if (best.score - second < 0.2 && best.score < 0.9) return null; // ambiguous (two students "Weber")
  return best;
}

/* one student id (or '') per hand-in folder. Only a last or first name in common is not enough when the folder has another
   name of its own: “Tom Pinto” is not Inês Pinto. Words that many folders share (the exercise) are no names; a last name
   that two of them have still is one. */
function matchFolders(names, students) {
  const count = new Map(),
    many = Math.max(names.length > 5 ? 3 : 2, names.length / 4);
  names.forEach(n => new Set(nameToks(n)).forEach(w => count.set(w, (count.get(w) || 0) + 1)));
  return names.map(n => {
    const m = matchStudent(n, students);
    if (!m) return '';
    if (m.score >= 0.75) return m.student.id;
    const { first, last } = splitStudentName(m.student);
    const rest = nameToks(n).filter(
      w => w.length > 2 && ![...first, ...last].some(x => tokEq(w, x)) && (names.length < 2 || count.get(w) < many),
    );
    return rest.length ? '' : m.student.id;
  });
}

/* every student of these classes named in a text, with the line it was found on */
function findNamesInText(text, students) {
  const out = new Map();
  const lines = String(text || '').split(/\r?\n|[;,]\s*(?=[A-ZÀ-Þ])/);
  for (const line of lines) {
    const ct = nameToks(line);
    if (!ct.length) continue;
    const hits = students.map(s => ({ s, sc: nameScore(ct, s) })).filter(x => x.sc >= 0.75);
    /* a weak match (last name + initial) is dropped when a full match shares its last name */
    hits
      .filter(
        h =>
          h.sc >= 0.9 ||
          !hits.some(o => o !== h && o.sc >= 0.9 && splitStudentName(o.s).last.join(' ') === splitStudentName(h.s).last.join(' ')),
      )
      .forEach(h => {
        const ex = out.get(h.s.id);
        if (!ex || ex.score < h.sc) out.set(h.s.id, { student: h.s, score: h.sc, line: line.trim().slice(0, 120) });
      });
  }
  return [...out.values()].sort((a, b) => (a.student.order ?? 0) - (b.student.order ?? 0));
}

/* class names: 6CLC8 ↔ 6C8, 2XYZ/R ↔ 2XYZ */
const normClass = s =>
  String(s || '')
    .toUpperCase()
    .replace(/\/.*$/, '')
    .replace(/[^A-Z0-9]/g, '');

function matchClass(name, classes = teachingClasses()) {
  const n = normClass(name);
  if (!n) return null;
  let c = classes.find(x => normClass(x.name) === n);
  if (c) return c;
  c = classes.filter(x => {
    const m = normClass(x.name);
    return m.length >= 3 && (m.startsWith(n) || n.startsWith(m));
  });
  if (c.length === 1) return c[0];
  const sig = s => (s.match(/^\d+[A-Z]/) || [''])[0] + '|' + (s.match(/\d+$/) || [''])[0];
  c = classes.filter(x => sig(normClass(x.name)) === sig(n) && sig(n) !== '|' && /\d$/.test(n));
  return c.length === 1 ? c[0] : null;
}

/* a class name inside a file name, sheet name or heading: “Schülerliste 4GSN2.xlsx”, “Planification 1TPEL”, “# 3GIG – 2026/2027”.
   An existing class wins; otherwise a token that looks like a Luxembourg class (2GIG, 6C8, 5G8…). */
function classInText(text, { known = true } = {}) {
  const s = String(text || '')
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .toUpperCase();
  const toks = s.split(/[^A-Z0-9/]+/).filter(Boolean);
  if (known)
    for (const tk of toks) {
      if (!/\d/.test(tk) || tk.length < 2) continue;
      const c = matchClass(tk);
      if (c && normClass(c.name).length >= 2) return { name: c.name, cls: c };
    }
  const tk = toks.find(x => /^\d{1,2}[A-Z]{1,6}\d{0,2}(\/[A-Z])?$/.test(x) && !/^\d{1,2}(H|MIN|ST|ND|RD|TH|ER|E|P|PT|PKT|S)$/.test(x));
  return tk ? { name: tk, cls: known ? matchClass(tk) : null } : null;
}
