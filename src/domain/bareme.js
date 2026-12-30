/* The barème of a test: questions, criteria, what gives or takes points; ready-made ones and scaling

   A criterion of exam.bareme: { id, label, max, comp?, q?, answer?, rules? }
     q       heading of its question; neighbours with the same heading belong together
     answer  what the corrector expects to see
     rules   [{ id, text, pts, dec? }]: pts > 0 gives, < 0 takes, 0 costs nothing, null is still to decide;
             dec = the day it was decided while marking. A decision counts for every student who has it.
   The test itself: baremeRules (general rules, one text each), roundUp (halves in the total go up).
   A result keeps how its points came about: result.ticks = { criterion id: { on: [rule ids], from? } };
   from = points typed by hand, on which the rules are added. */
const baremeTemplateName = k =>
  ({
    practical: 'Pratique informatique',
    programming: 'Programmation',
    spreadsheet: 'Tableur',
    presentation: 'Présentation',
    text: 'Traitement de texte',
    written4: 'Écrit — 4 questions',
    written6: 'Écrit — 6 questions',
  })[k];

const BAREME_TEMPLATES = {
  practical: [
    ['Compréhension du sujet', 10],
    ['Méthode et organisation', 10],
    ['Réalisation technique', 25],
    ['Résultat fonctionnel', 10],
    ['Présentation', 5],
  ],
  programming: [
    ['Analyse / UML', 10],
    ['Syntaxe et compilation', 10],
    ['Logique et algorithmes', 25],
    ['Tests et résultats', 10],
    ['Conventions et lisibilité', 5],
  ],
  spreadsheet: [
    ['Organisation des données', 10],
    ['Formules', 25],
    ['Graphiques', 15],
    ['Interprétation', 10],
  ],
  presentation: [
    ['Structure', 15],
    ['Contenu', 20],
    ['Visuels', 15],
    ['Prestation', 10],
  ],
  text: [
    ['Structure du document', 15],
    ['Mise en forme et styles', 15],
    ['Contenu', 20],
    ['Tableaux / objets', 10],
  ],
  written4: [
    ['Question 1', 15],
    ['Question 2', 15],
    ['Question 3', 15],
    ['Question 4', 15],
  ],
  written6: [
    ['Question 1', 10],
    ['Question 2', 10],
    ['Question 3', 10],
    ['Question 4', 10],
    ['Question 5', 10],
    ['Question 6', 10],
  ],
};

function scaleBareme(parts, maxP) {
  const base = sum(parts.map(p => p[1])) || 1;
  const raw = parts.map(([label, pts]) => ({ label, max: Math.floor((pts / base) * maxP * 2) / 2 }));
  let s = sum(raw.map(r => r.max)),
    i = 0;
  while (Math.abs(s - maxP) > 0.01 && i < 500) {
    const r = raw[i % raw.length];
    if (s < maxP) {
      r.max += 0.5;
      s += 0.5;
    } else if (r.max >= 0.5) {
      r.max -= 0.5;
      s -= 0.5;
    }
    i++;
  }
  return raw.map(r => ({ id: uid(), label: r.label, max: r.max }));
}

/* ---------- questions ---------- */
/* “1a Formula”, “2.1 Title” → [, number, text] */
const ownNumber = label => String(label || '').match(/^(\d+(?:[a-z]\+?|\.\d+))\s+(.*)$/s);

/* → [{ title, max, items: [{ b, no, text }] }]; “1a Formula” has its own number, the others are counted: 2.1, 2.2 … below a
   heading, 3, 4 … when they are questions of their own */
function baremeGroups(list) {
  const groups = [];
  (list || []).forEach(b => {
    const title = b.q || '';
    let g = groups[groups.length - 1];
    if (!g || g.title !== title) groups.push((g = { title, items: [], max: 0 }));
    g.items.push({ b });
    g.max = pts2(g.max + (+b.max || 0));
  });
  let q = 0; // questions so far
  groups.forEach(g => {
    if (g.title) q++;
    g.items.forEach((x, i) => {
      const own = ownNumber(x.b.label);
      x.no = own ? own[1].replace('+', '') : g.title ? `${q}.${i + 1}` : String(++q);
      x.text = own ? own[2] : x.b.label || '';
    });
  });
  return groups;
}

const baremeSum = e => pts2(sum((e.bareme || []).map(b => b.max)));

/* is there more than names and points? */
const baremeHasDetails = e => (e?.bareme || []).some(b => b.answer || b.rules?.length);

/* ---------- points as text ---------- */
const pts2 = n => Math.round(n * 100) / 100;

const ptsText = (n, lang = S.settings.language || 'en') => (lang === 'en' ? String(pts2(n)) : String(pts2(n)).replace('.', ','));

/* +1, −0.5, 0, ? */
const signedPts = (n, lang) => (n == null ? '?' : n > 0 ? '+' + ptsText(n, lang) : n < 0 ? '−' + ptsText(-n, lang) : '0');

/* what somebody typed → number, null = still to decide, undefined = not a number */
function readSignedPts(text) {
  const s = String(text ?? '')
    .trim()
    .replace(',', '.')
    .replace(/[−–]/g, '-')
    .replace(/\s+/g, '');
  if (s === '' || s === '?') return null;
  return /^[+-]?\d*\.?\d+$/.test(s) ? pts2(+s) : undefined;
}

/* ---------- marking with the rules ---------- */
/* What the rules make: starting from the points typed by hand; without them from 0 when one of the rules gives
   points, otherwise from the full points. Never below 0 or above the maximum. */
function rulePoints(b, { on = [], from } = {}) {
  const rules = (b.rules || []).filter(r => on.includes(r.id));
  const start = from ?? (rules.some(r => r.pts > 0) ? 0 : +b.max || 0);
  return clamp(pts2(start + sum(rules.map(r => r.pts))), 0, +b.max || 0);
}

/* how one criterion of a result (or of a code review) stands: null = open, or { on, from? }.
   Points that were changed elsewhere, e.g. pasted, count as typed by hand. */
function critState(b, r) {
  const v = r?.criteria?.[b.id];
  if (v == null || v === '') return null;
  const st = r.ticks?.[b.id];
  if (st) {
    const now = { ...st, on: (st.on || []).filter(id => b.rules?.some(x => x.id === id)) };
    if (Math.abs(rulePoints(b, now) - v) < 0.005) return now;
  }
  return { on: [], from: +v };
}

const ticksOf = (b, r) => critState(b, r)?.on || [];

function setCritState(r, b, st) {
  r.criteria ||= {};
  const ticks = { ...r.ticks };
  if (st) {
    r.criteria[b.id] = rulePoints(b, st);
    ticks[b.id] = st;
  } else {
    delete r.criteria[b.id];
    delete ticks[b.id];
  }
  if (Object.keys(ticks).length) r.ticks = ticks;
  else delete r.ticks;
}

/* a rule is ticked or not any more */
function tickRule(b, st, id) {
  const rule = b.rules.find(x => x.id === id),
    had = st?.on.includes(id),
    on = had ? st.on.filter(x => x !== id) : [...(st?.on || []), id];
  let from = st?.from;
  if (!had && rule.pts > 0 && from >= b.max) from = undefined; // “full” was tapped before: count from 0
  if (from == null) return on.length ? { on } : null;
  return { on, from };
}

/* points typed by hand: the ticked rules stay, 0 clears them */
function typePoints(b, st, n) {
  if (n == null || n === '') return null;
  if (+n === 0) return { on: [], from: 0 };
  const on = st?.on || [];
  if (on.length && Math.abs(rulePoints(b, { on }) - n) < 0.005) return { on };
  return { on, from: pts2(n - sum((b.rules || []).filter(r => on.includes(r.id)).map(r => r.pts))) };
}

/* full points: with the rules that give them, when they add up to the maximum */
function fullPoints(b) {
  const gives = (b.rules || []).filter(r => r.pts > 0);
  return { on: gives.length && Math.abs(sum(gives.map(r => r.pts)) - b.max) < 0.005 ? gives.map(r => r.id) : [] };
}

/* absent or ill: no points, and nothing left of the ones that were there */
function setNotWritten(r, status) {
  Object.assign(r, { status, points: null, criteria: {} });
  delete r.ticks;
}

const examResultsOf = e => S.examResults.filter(r => r.examId === e.id);

/* Change rules or maximum, add or delete questions: everybody who has a rule gets its new points; what was typed by hand
   stays, but never above the new maximum. The code reviews of this test follow.
   Returns the number of students whose points changed. */
function changeBareme(e, fn) {
  const reviews = (S.reviews || [])
    .filter(r => r.examId === e.id)
    .flatMap(r => Object.values(r.projects || {}).map(st => ({ review: r, st })));
  const all = [
    ...examResultsOf(e).map(r => ({ r })),
    ...reviews.map(x => ({ ...x, r: { criteria: { ...x.st.crit }, ticks: x.st.ticks } })),
  ];
  const had = all.flatMap(x => (e.bareme || []).map(b => ({ ...x, id: b.id, max: +b.max, st0: critState(b, x.r) })).filter(y => y.st0));
  fn();
  const now = new Map((e.bareme || []).map(b => [b.id, b])),
    changed = new Set();
  had.forEach(({ r, id, max, st0, review, st }) => {
    const b = now.get(id),
      byHand = !st0.on.length && st0.from != null;
    if (!b || (byHand && +b.max === max)) return;
    const on = st0.on.filter(x => b.rules?.some(y => y.id === x)),
      before = r.criteria[id];
    if (on.length || !st0.on.length || st0.from != null) setCritState(r, b, { ...st0, on });
    if (r.criteria[id] === before) return;
    if (review) setReviewCrit(review, st, b, critState(b, r));
    else changed.add(r.studentId);
  });
  reviews.forEach(({ review, st }) => Object.values(st.crit || {}).some(hasPoints) && sumReview(review, st)); // a question may be gone
  return changed.size;
}

/* rule id → number of students who have it */
function ruleCounts(e) {
  return memo('rules:' + e.id, () => {
    const n = {};
    examResultsOf(e).forEach(r => (e.bareme || []).forEach(b => ticksOf(b, r).forEach(id => (n[id] = (n[id] || 0) + 1))));
    return n;
  });
}

/* cases waiting for a decision: [{ b, rule, n }] */
const openDecisions = e =>
  (e.bareme || []).flatMap(b => (b.rules || []).filter(r => r.pts == null).map(rule => ({ b, rule, n: ruleCounts(e)[rule.id] || 0 })));

/* the barème of another test, as a copy with ids of its own */
function copyBareme(list) {
  return deepClone(list || []).map(b => ({ ...b, id: uid(), ...(b.rules ? { rules: b.rules.map(r => ({ ...r, id: uid() })) } : {}) }));
}
