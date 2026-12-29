/* Points of a code review: per question of the linked test, and into the gradebook */

/* the test this review belongs to */
const reviewExam = r => (r.examId && S.exams.find(e => e.id === r.examId)) || null;

/* the questions with points; a test without barème has one box for all */
const reviewCriteria = r => {
  const b = reviewExam(r)?.bareme;
  return Array.isArray(b) ? b : [];
};

const hasPoints = v => v !== '' && v != null;

/* the points of a hand-in, written like a result of the gradebook */
const asResult = st => ({ criteria: st.crit || {}, ticks: st.ticks });

/* one question changed: the total follows */
function setReviewCrit(r, st, b, state) {
  const x = { criteria: { ...st.crit }, ticks: st.ticks };
  setCritState(x, b, state);
  st.crit = x.criteria;
  if (x.ticks) st.ticks = x.ticks;
  else delete st.ticks;
  sumReview(r, st);
}

function sumReview(r, st) {
  const vals = reviewCriteria(r)
    .map(b => st.crit?.[b.id])
    .filter(hasPoints);
  st.points = vals.length ? String(Math.round(sum(vals.map(Number)) * 1000) / 1000) : '';
}

/* another test was chosen: points of questions that it does not have are gone, the total stays when it has no questions at all */
function onlyOwnCriteria(r) {
  const ids = new Set(reviewCriteria(r).map(b => b.id));
  for (const st of Object.values(r.projects)) {
    const lost = Object.keys(st.crit || {}).filter(id => !ids.has(id));
    if (!lost.length) continue;
    for (const part of ['crit', 'ticks', 'auto']) {
      lost.forEach(id => delete st[part]?.[id]);
      if (st[part] && !Object.keys(st[part]).length) delete st[part];
    }
    if (ids.size) sumReview(r, st);
  }
}

/* An estimated total only fits the maximum and the questions it was made for */
function dropGuessedTotals(r) {
  for (const st of Object.values(r.projects))
    if (st.auto?.total) {
      st.points = '';
      ckOwnPoints(st, { id: 'total' });
    }
}

/* “Points: 14 / 20 (UML 4/5 · Code 10/15)” for the printed copy and the remarks */
function pointsText(r, st) {
  if (!hasPoints(st.points)) return '';
  const e = reviewExam(r),
    crit = reviewCriteria(r).filter(b => hasPoints(st.crit?.[b.id]));
  const max = e ? e.maxPoints : r.outOf;
  const total = numText(st.points) + (max && !String(st.points).includes('/') ? ' / ' + numText(max) : '');
  return (
    (stGuessed(st) ? '≈ ' : '') +
    total +
    (crit.length > 1 ? ` (${crit.map(b => `${b.label} ${numText(st.crit[b.id])}/${numText(b.max)}`).join(' · ')})` : '')
  );
}

/* what this review has for the gradebook: one row per hand-in with points */
function reviewMarks(r) {
  const e = reviewExam(r);
  if (!e) return [];
  const ids = new Set(reviewCriteria(r).map(b => b.id));
  return CR.projects.flatMap(p => {
    const st = projState(r, p.name);
    const criteria = Object.fromEntries(Object.entries(st.crit || {}).filter(([k, v]) => ids.has(k) && hasPoints(v)));
    const x = parseScoreInput(st.points ?? '', +e.maxPoints || G.max());
    if (!Object.keys(criteria).length && (!x || x.status === 'pending')) return [];
    const mark = Object.keys(criteria).length
      ? { status: 'written', criteria, ticks: st.ticks }
      : { ...x, criteria: {}, over: markNumber(String(st.points)) > +e.maxPoints && '/' + e.maxPoints };
    return [{ sid: st.studentId, name: st.studentId ? '' : p.name, mark, comment: (st.remark || '').trim(), guess: stGuessed(st) }];
  });
}
