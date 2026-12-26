/* Points, more or less: what a hand-in is about worth, from the results of the checks. Every check counts for something, also the
   ones that are not certainly right; the teacher confirms or changes the points.

   With a barème every line gets its points. Without one the checks share the points of the test (r.outOf, 60 …) equally.
   A line without a check counts like the other lines of the same question and is told apart: only the teacher can judge it. */

/* how much of a check is there: [at least, probably, at most] */
const CK_CREDIT = {
  pass: [1, 1, 1],
  follow: [0.5, 1, 1], // right by itself
  name: [0.5, 1, 1],
  near: [0.5, 0.75, 1],
  repair: [0.5, 0.75, 1],
  start: [0, 0.5, 1],
  always: [0, 0.5, 1],
  random: [0, 0.75, 1],
  hand: [0, 0.5, 1],
  broken: [0, 0.5, 1],
  fail: [0, 0.25, 0.5], // something is there, but it does something else
  crash: [0, 0.25, 0.5],
  loop: [0, 0.25, 0.5],
  call: [0, 0.25, 0.5],
  missing: [0, 0, 0],
};

/* Scratch: these say that nothing at all is there */
const CK_NOTHING = new Set(['noBackdrop', 'cat', 'notPlaced', 'noMove', 'oneCostume', 'sameCostume', 'silent', 'noQuestion', 'sameSize', 'staysHidden', 'staysVisible', 'oneBackdrop', 'sameBackdrop', 'noTurn', 'noVariable', 'noSound', 'noClone', 'noPen', 'nothingHappens', 'noBlock']); // prettier-ignore

const ckMean3 = list => [0, 1, 2].map(i => sum(list.map(x => x[i])) / list.length);

/* one result → [low, mid, high], 0 … 1; three of four calls right are worth more than none */
function ckCredit(res) {
  if (res.st === 'fail' && CK_NOTHING.has(res.got?.[0])) return CK_CREDIT.missing;
  if (res.st !== 'follow' && res.cases?.length > 1) return ckMean3(res.cases.map(c => CK_CREDIT[c.st] || CK_CREDIT.hand));
  return CK_CREDIT[res.st] || CK_CREDIT.hand;
}

/* one line of the barème → { share: [low, mid, high] } or null when no check belongs to it */
function ckLineShare(b, checks, results) {
  const mine = checks.filter(c => c.crit === b.id && results[c.id] && results[c.id].st !== 'sol');
  if (!mine.length) return null;
  const gives = (b.rules || []).filter(r => r.pts > 0),
    byRule = gives.map(r => [r, mine.filter(c => c.rule === r.id)]).filter(x => x[1].length),
    whole = mine.filter(c => !gives.some(r => r.id === c.rule));
  const mean = list => ckMean3(list.map(c => ckCredit(results[c.id])));
  if (!byRule.length) return mean(whole);
  /* “+2 …, +1 …”: every part counts with its points; parts without a check count like the others */
  const pts = sum(byRule.map(([r]) => r.pts)),
    parts = [0, 1, 2].map(i => sum(byRule.map(([r, l]) => r.pts * mean(l)[i])) / pts);
  return whole.length ? ckMean3([parts, mean(whole)]) : parts;
}

/* → { points, low, high, max, open, lines } or null when there is nothing to go by.
   own(b) = points that are already entered; lines: id → { points, low, high, max, from: 'own' | 'checks' | 'like' }
   open = points of the lines that no check looks at */
function ckEstimatePoints({ crit, checks, results, outOf, own = () => null }) {
  const used = checks.filter(c => results[c.id] && results[c.id].st !== 'sol');
  const step = x => Math.max(0, roundStep(x));
  if (!used.length) return null;
  if (!crit.length) {
    const [low, mid, high] = ckMean3(used.map(c => ckCredit(results[c.id]))).map(x => step(x * outOf));
    return { points: mid, low, high, max: outOf, open: 0, lines: new Map() };
  }
  const share = new Map(crit.map(b => [b, ckLineShare(b, checks, results)])),
    known = crit.filter(b => share.get(b)),
    loose = used.filter(c => !crit.some(b => b.id === c.crit));
  /* a line without a check: like its question, otherwise like everything else */
  const like = b => {
    const near = known.filter(x => (x.q || '') && x.q === b.q),
      list = near.length ? near : known;
    if (!list.length) return ckMean3(loose.map(c => ckCredit(results[c.id])))[1];
    const w = sum(list.map(x => +x.max || 0));
    return w ? sum(list.map(x => share.get(x)[1] * (+x.max || 0))) / w : ckMean3(list.map(x => share.get(x)))[1];
  };
  const lines = new Map(
    crit.map(b => {
      const max = +b.max || 0,
        cut = x => Math.min(max, step(x)),
        had = own(b);
      if (hasPoints(had)) return [b.id, { points: +had, low: +had, high: +had, max, from: 'own' }];
      const s = share.get(b);
      if (s) return [b.id, { points: cut(s[1] * max), low: cut(s[0] * max), high: cut(s[2] * max), max, from: 'checks' }];
      const rate = like(b);
      return [b.id, { points: cut(rate * max), low: 0, high: rate ? max : 0, max, from: 'like' }];
    }),
  );
  const all = [...lines.values()],
    add = k => pts2(sum(all.map(x => x[k])));
  return { points: add('points'), low: add('low'), high: add('high'), max: add('max'), open: pts2(sum(all.filter(x => x.from === 'like').map(x => x.max))), lines }; // prettier-ignore
}

/* “≈ 46 / 60” and “between 38 and 52” */
const ckGuessText = x => `≈ ${showMarkOf(x.points, x.max)}`;

const ckRange = x =>
  x.low < x.high ? (inPercent() ? `${pctOf(x.low, x.max)} – ${pctOf(x.high, x.max)} %` : `${ptsText(x.low)} – ${ptsText(x.high)}`) : '';

const ckBetween = x => (x.low === x.high ? '' : t('between {a} and {b}', { a: showMark(x.low, x.max), b: showMark(x.high, x.max) }));

/* ---------- in a code review ---------- */
/* the maximum: of the test, or typed in when the review has no test */
const reviewMax = r => +reviewExam(r)?.maxPoints || +r.outOf || G.max();

/* the estimate for one hand-in; null while the checks are running, and without checks */
function ckEstimate(r, p) {
  const results = ckOn(r) && ckResults(r, p);
  if (!results) return null;
  const st = projState(r, p.name);
  return ckEstimatePoints({ crit: reviewCriteria(r), checks: r.checks, results, outOf: reviewMax(r), own: b => st.crit?.[b.id] });
}

/* are there estimated points that the teacher has not confirmed (“Corrected”) or changed yet? */
const stGuessed = st => !st.done && Object.values(st.auto || {}).includes(2);

/* what of it can be taken over: lines with a check and without points; without a barème the total.
   → [{ p, st, b, points }], b = null for the total */
function ckGuesses(r, projects = CR.projects) {
  const crit = reviewCriteria(r);
  return projects.flatMap(p => {
    const e = ckEstimate(r, p),
      st = projState(r, p.name);
    if (!e) return [];
    if (!crit.length) return hasPoints(st.points) ? [] : [{ p, st, b: null, points: e.points }];
    return crit.filter(b => e.lines.get(b.id).from === 'checks').map(b => ({ p, st, b, points: e.lines.get(b.id).points }));
  });
}

/* points that are only estimated are marked (st.auto = 2), so that everybody sees that nobody has looked at them yet */
function ckTakeGuess(r, { p, st, b, points }) {
  if (!b) {
    st.points = String(points);
    (st.auto ||= {}).total = 2;
    return;
  }
  const sure = ckLine(r, p, b);
  if (sure?.clear && sure.state) return ckTakePoints(r, st, b, sure.state);
  setReviewCrit(r, st, b, typePoints(b, sure?.state, points));
  (st.auto ||= {})[b.id] = 2;
}
