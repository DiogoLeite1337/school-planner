/* Another maximum for a test: 60 → 30. The barème, its lines and, when wanted, the marks are converted. */

/* shares of a whole: parts · k rounded to the step, so that they still add up to the total (largest remainder) */
function shareOut(parts, total, step = 0.5) {
  const s = sum(parts);
  if (!s) return parts.map(() => 0);
  const whole = n => Math.abs(Math.round(n / step) * step - n) < 1e-6;
  if (!whole(total) || total / step < parts.filter(Boolean).length) step = 0.01; // 0.5 for everybody is not possible
  const raw = parts.map(p => (p * total) / s / step),
    out = raw.map((x, i) => (parts[i] ? Math.max(1, Math.floor(x + 1e-9)) : 0));
  let left = Math.round(total / step) - sum(out);
  const order = raw.map((x, i) => [x - out[i], i]).filter(([, i]) => parts[i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]); // prettier-ignore
  for (let k = 0; left > 0; k = (k + 1) % order.length, left--) out[order[k][1]]++;
  for (let guard = 0; left < 0 && guard < 1000; guard++) {
    const i = out.indexOf(Math.max(...out)); // many small ones were lifted to one step
    out[i]--;
    left++;
  }
  return out.map(x => pts2(x * step));
}

/* the lines of one criterion follow its new maximum */
function scaledRules(b, max, step) {
  if (!b.rules?.length || !+b.max) return b.rules;
  const k = max / b.max,
    gives = b.rules.filter(r => r.pts > 0),
    full = gives.length > 0 && Math.abs(sum(gives.map(r => r.pts)) - b.max) < 0.005,
    shares = full ? shareOut(gives.map(r => r.pts), max, step) : null; // prettier-ignore
  return b.rules.map(r => {
    if (!r.pts) return { ...r };
    const pts = shares && r.pts > 0 ? shares[gives.indexOf(r)] : pts2(r.pts * k);
    return { ...r, pts: pts || Math.sign(r.pts) * 0.01 };
  });
}

/* the same barème for another total; ids stay */
function scaledBareme(list, max, step = +S.settings.pointStep || 0.5) {
  const all = shareOut(
    list.map(b => +b.max || 0),
    max,
    step,
  );
  return list.map((b, i) => ({ ...b, max: all[i], ...(b.rules ? { rules: scaledRules(b, all[i], step) } : {}) }));
}

const examHasMarks = e => examResultsOf(e).some(r => r.status === 'written');

/* Everything to the new maximum. marks: the points of the students too (45/60 → 22.5/30), otherwise they stay as they are, but
   never above the new maximum. exact: no rounding to the step, so that nobody's percent changes. */
function rescaleExam(e, max, { marks = true, exact = false } = {}) {
  const old = +e.maxPoints || G.max(),
    list = e.bareme || [],
    was = new Map(list.map(b => [b.id, b])),
    now = list.length ? scaledBareme(list, max, exact ? 0.01 : undefined) : [];
  const convert = x => {
    /* x = { criteria, ticks, points } of a result */
    for (const b of now) {
      const o = was.get(b.id),
        st = critState(o, x);
      if (!st) continue;
      setCritState(x, b, { ...st, ...(st.from == null ? {} : { from: o.max ? pts2((st.from * b.max) / o.max) : 0 }) });
    }
    if (x.points != null && x.points !== '') x.points = pts2((+x.points * max) / old);
  };
  const cap = x => {
    if (x.points != null && x.points !== '') x.points = Math.min(+x.points, max);
  };
  const reviews = (S.reviews || []).filter(r => r.examId === e.id);
  if (marks) {
    examResultsOf(e).forEach(convert);
    reviews.forEach(r =>
      Object.values(r.projects || {}).forEach(st => {
        const x = { criteria: { ...st.crit }, ticks: st.ticks, points: Object.keys(st.crit || {}).length ? null : st.points },
          plain = hasPoints(x.points) && Number.isFinite(+x.points);
        if (!plain) x.points = null;
        convert(x);
        if (st.crit) st.crit = x.criteria;
        if (x.ticks) st.ticks = x.ticks;
        if (plain) st.points = String(x.points);
      }),
    );
    e.bareme = now;
  } else {
    examResultsOf(e).forEach(cap);
    changeBareme(e, () => (e.bareme = now));
  }
  e.maxPoints = max;
  reviews.forEach(r => Object.values(r.projects || {}).forEach(st => Object.values(st.crit || {}).some(hasPoints) && sumReview(r, st)));
} // prettier-ignore
