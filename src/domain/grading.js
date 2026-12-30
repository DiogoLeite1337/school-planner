/* Marks: averages, bulletin, statistics (G) */
/* marks are rounded to the points step from the settings (0.5 by default, any step possible) */
function roundStep(x) {
  const st = +S.settings.pointStep > 0 ? +S.settings.pointStep : 0.5;
  return Math.round(Math.round(x / st) * st * 1000) / 1000;
}

function bulletinRound(x) {
  const m = S.settings.bulletinRound || 'whole';
  return m === 'none' ? round1(x) : m === 'half' ? Math.round(x * 2 + 1e-9) / 2 : Math.round(x + 1e-9);
}

/* Marks are always stored as points. They are shown as points or as percent, as the user likes (settings.markView). */
const inPercent = () => S.settings.markView === 'percent';
const pctOf = (n, max) => Math.round((n / (+max || G.max())) * 100);

/* a number as the language writes it: 45,5 */
const numText = n => (typeof n === 'number' ? ptsText(n) : n);
/* a mark without its maximum, for a cell: 45 or 75 % */
const showMark = (n, max) => (n == null || isNaN(n) ? '—' : inPercent() ? `${pctOf(n, max)} %` : ptsText(n));
/* … and with it: 45 / 60 or 75 % */
const showMarkOf = (n, max) => (inPercent() || n == null ? showMark(n, max) : `${ptsText(n)} / ${ptsText(+max || G.max())}`);
/* an average on the scale of the school */
const showAvg = v => (v == null || isNaN(v) ? '—' : inPercent() ? `${numText(round1((v / G.max()) * 100))} %` : G.fmt(v));
const markUnit = max => (inPercent() ? '%' : `/ ${ptsText(+max || G.max())}`);

const G = {
  max: () => +S.settings.gradeMax || 60,
  passMark(max) {
    const n = +max || 0;
    return Math.round(n * (+S.settings.passRatio || 0.5) * 2) / 2;
  },
  result(examId, studentId) {
    let r = resultIndex().get(examId + '|' + studentId);
    if (!r) {
      r = { examId, studentId, points: null, status: 'pending', criteria: {}, comment: '' };
      S.examResults.push(r);
      CACHE.memo.clear();
    }
    r.criteria ||= {};
    return r;
  },
  peek(examId, studentId) {
    return resultIndex().get(examId + '|' + studentId) || null;
  },
  bareme(ex) {
    return ex && Array.isArray(ex.bareme) && ex.bareme.length
      ? ex.bareme
      : [{ id: 'total', label: t('Total'), max: +ex?.maxPoints || G.max() }];
  },
  usesBareme(ex) {
    return Array.isArray(ex?.bareme) && ex.bareme.length > 1;
  },
  score(ex, r) {
    const n = G.exactScore(ex, r);
    return n != null && ex.roundUp ? Math.min(Math.ceil(n - 1e-9), Math.max(n, +ex.maxPoints || n)) : n;
  },
  /* before the total is rounded up */
  exactScore(ex, r) {
    if (!ex || !r) return null;
    const crit = r.criteria || {};
    if (Array.isArray(ex.bareme) && ex.bareme.length) {
      let s = 0,
        any = false;
      ex.bareme.forEach(b => {
        const v = crit[b.id];
        if (v !== '' && v != null && !isNaN(+v)) {
          s += +v;
          any = true;
        }
      });
      if (any) return pts2(Math.min(s, +ex.maxPoints || s));
    }
    if (r.points == null || r.points === '') return null;
    return +r.points;
  },
  sits(ex, sid) {
    return !ex?.studentIds?.length || ex.studentIds.includes(sid);
  },
  weight(ex) {
    const w = +ex?.weight;
    return w > 0 ? w : 1;
  },
  contribution(ex, sid) {
    if (!G.sits(ex, sid)) return null;
    const r = G.peek(ex.id, sid);
    const max = +ex.maxPoints || 0;
    if (!max || !r) return null;
    if (r.status === 'absent') return { earned: 0, max, ratio: 0, weight: G.weight(ex) };
    if (r.status !== 'written') return null;
    const sc = G.score(ex, r);
    if (sc == null || isNaN(sc)) return null;
    const earned = clamp(+sc, 0, max);
    return { earned, max, ratio: earned / max, weight: G.weight(ex) };
  },
  /* returns percentage 0–100 */
  average(contribs, mode = S.settings.gradeAverage) {
    const list = contribs.filter(Boolean);
    if (!list.length) return null;
    if (mode === 'points') {
      const p = sum(list.map(c => c.max));
      return p ? (sum(list.map(c => c.earned)) / p) * 100 : null;
    }
    if (mode === 'coefficient') {
      const w = sum(list.map(c => c.weight));
      return w ? (sum(list.map(c => c.ratio * c.weight)) / w) * 100 : null;
    }
    return (sum(list.map(c => c.ratio)) / list.length) * 100;
  },
  adjustment(classId, studentId, subjectId, period) {
    let a = G.peekAdj(classId, studentId, subjectId, period);
    if (!a) {
      a = { classId, studentId, subjectId: subjectId || '', period, value: 0, application: '', conduite: '' };
      if (!G.thisYear(a)) a.year = S.settings.activeYear; // looking at an old year
      S.adjustments.push(a);
      CACHE.memo.clear();
    }
    return a;
  },
  peekAdj(classId, studentId, subjectId, period) {
    return (
      S.adjustments.find(
        x =>
          x.classId === classId &&
          x.studentId === studentId &&
          (x.subjectId || '') === (subjectId || '') &&
          x.period === period &&
          G.thisYear(x),
      ) || null
    );
  },
  examsFor(classId, subjectId, period) {
    return S.exams
      .filter(
        e =>
          e.classId === classId &&
          (!subjectId || (e.subjectId || '') === subjectId) &&
          (!period || period === 'ALL' || e.period === period) &&
          G.thisYear(e),
      )
      .sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  },
  /* A class that stays together for a second year has a T1 in both. Starting the new year marks the marks of the old one (year); what has
     no mark belongs to the newest year. x = a test or an adjustment */
  thisYear(x) {
    const old = memo(
        'oy:' + x.classId,
        () => new Set([...S.exams, ...S.adjustments].filter(e => e.year && e.classId === x.classId).map(e => e.year)),
      ),
      active = S.settings.activeYear;
    return x.year ? x.year === active : !old.has(active);
  },
  /* final grade on the configured scale */
  periodGrade(classId, studentId, subjectId, period) {
    const exams = G.examsFor(classId, subjectId, period);
    const pct = G.average(exams.map(e => G.contribution(e, studentId)));
    if (pct == null) return null;
    const adj = period && period !== 'ALL' ? +G.peekAdj(classId, studentId, subjectId, period)?.value || 0 : 0;
    const scale = G.max();
    const raw = Math.round((pct / 100) * scale * 1e6) / 1e6; // 19, not 18.999999999999996
    const final = clamp(raw + adj, 0, scale),
      bulletin = bulletinRound(final);
    /* what stands in the bulletin decides: 29.6 becomes 30 there and is enough */
    return { pct, raw, final, adj, pass: bulletin >= G.passMark(scale), bulletin };
  },
  fmt(v) {
    if (v == null || isNaN(v)) return '—';
    return numText(G.rounded(v));
  },
  /* the same as a number, for tables that are calculated with */
  rounded: v => +(+v).toFixed(+S.settings.gradeDecimals || 0),
  stats(ex) {
    return memo('st:' + ex.id, () => G.statsRaw(ex));
  },
  statsRaw(ex) {
    const sts = studentsOf(ex.classId).filter(s => G.sits(ex, s.id));
    const scores = [];
    let absent = 0,
      ill = 0,
      pending = 0;
    sts.forEach(s => {
      const r = G.peek(ex.id, s.id);
      const st = r?.status || 'pending';
      if (st === 'written') {
        const sc = G.score(ex, r);
        if (sc != null) scores.push(sc);
        else pending++;
      } else if (st === 'absent') absent++;
      else if (st === 'ill') ill++;
      else pending++;
    });
    const max = +ex.maxPoints || G.max();
    const sorted = [...scores].sort((a, b) => a - b);
    const mean = scores.length ? sum(scores) / scores.length : null;
    const median = sorted.length
      ? sorted.length % 2
        ? sorted[(sorted.length - 1) / 2]
        : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : null;
    const pm = G.passMark(max);
    const buckets = Array(10).fill(0);
    scores.forEach(s => buckets[Math.min(9, Math.floor((s / max) * 10))]++);
    const crit = (ex.bareme || []).map(b => {
      const vals = sts
        .map(s => G.peek(ex.id, s.id))
        .filter(r => r && r.status === 'written' && r.criteria[b.id] !== '' && r.criteria[b.id] != null)
        .map(r => +r.criteria[b.id]);
      return {
        ...b,
        avg: vals.length ? sum(vals) / vals.length : null,
        pct: vals.length && b.max ? (sum(vals) / vals.length / b.max) * 100 : null,
        n: vals.length,
      };
    });
    return {
      total: sts.length,
      n: scores.length,
      absent,
      ill,
      pending,
      mean,
      median,
      min: sorted[0] ?? null,
      max: sorted[sorted.length - 1] ?? null,
      outOf: max,
      pass: scores.filter(s => s >= pm).length,
      passMark: pm,
      buckets,
      crit,
    };
  },
};
