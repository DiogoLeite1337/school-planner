/* The steps of a test: write, tutor, print, mark, sample, give back */
const EXAM_STEPS = () => [
  { k: 'draft', label: t('Test, correction key and barème ready'), off: -16 },
  { k: 'review', label: t('Sent to tutor for review'), off: -14, tutor: true },
  { k: 'approved', label: t('Tutor feedback applied'), off: -7, tutor: true },
  { k: 'versionB', label: t('Version B ready'), off: -7, opt: 'versionB' },
  { k: 'print', label: t('Copies printed / files ready'), off: -1 },
  { k: 'held', label: t('Test written'), off: 0 },
  { k: 'rattrapage', label: t('Make-up test for absent students'), off: 14, opt: 'absent' },
  { k: 'marked', label: t('All copies marked'), off: 10 },
  { k: 'remarks', label: t('Remarks written'), off: 11 },
  { k: 'sample', label: t('Sample of marked copies sent to tutor'), off: 12, tutor: true },
  { k: 'returned', label: t('Copies returned to the students'), off: 14 },
  { k: 'analysis', label: t('Analysis done, repetition planned'), off: 15 },
];

/* another day: a test whose trimester was the automatic one moves into the trimester of the new date */
function moveExamTo(e, date) {
  if (e.date && e.period === periodOf(e.date, e.classId)) e.period = periodOf(date, e.classId);
  e.date = date;
}

function examAbsentees(e) {
  return studentsOf(e.classId).filter(s => G.sits(e, s.id) && ['absent', 'ill'].includes(G.peek(e.id, s.id)?.status));
}

function examFlow(e) {
  return memo('fl:' + e.id, () => examFlowRaw(e));
}

function examFlowRaw(e) {
  e.flow ||= { steps: {} };
  e.flow.steps ||= {};
  const st = G.stats(e);
  const today = todayISO();
  const tutor = S.settings.tutorReview !== false && !e.flow.noTutor;
  const autoDone = {
    held: !!e.date && e.date < today, // the day is over: it took place (a postponed test gets a new date)
    marked: st.total > 0 && st.n > 0 && st.pending === 0,
    remarks:
      st.n > 0 &&
      studentsOf(e.classId)
        .filter(s => G.sits(e, s.id) && G.peek(e.id, s.id)?.status === 'written')
        .every(s => (G.peek(e.id, s.id).comment || '').trim()),
    rattrapage: S.exams.some(x => x.parentExamId === e.id),
  };
  return EXAM_STEPS()
    .filter(
      s =>
        (!s.tutor || tutor) &&
        (s.opt !== 'versionB' || e.flow.versionB) &&
        (s.opt !== 'absent' || examAbsentees(e).length || e.flow.steps.rattrapage?.done),
    )
    .map(s => {
      const rec = e.flow.steps[s.k] || {};
      const due = rec.due || (e.date ? addDaysISO(e.date, s.off) : '');
      const created = dayOf(e.created);
      const skipped = s.off < 0 && !rec.done && ((e.date && e.date <= today) || (created && due && due < created));
      const done = !!rec.done || !!autoDone[s.k] || !!skipped || !!e.flow.legacy;
      return { ...s, due, done, auto: !rec.done && (!!autoDone[s.k] || !!skipped || !!e.flow.legacy), doneAt: rec.at || '' };
    });
}

function examNext(e) {
  return examFlow(e).find(s => !s.done) || null;
}

function examProgress(e) {
  const f = examFlow(e);
  return { done: f.filter(s => s.done).length, total: f.length, next: f.find(s => !s.done) || null };
}

function examSample(e) {
  const rows = studentsOf(e.classId)
    .map(s => ({ s, r: G.peek(e.id, s.id) }))
    .filter(x => x.r?.status === 'written' && G.score(e, x.r) != null)
    .map(x => ({ ...x, sc: G.score(e, x.r) }))
    .sort((a, b) => b.sc - a.sc);
  if (rows.length < 4) return rows;
  const mid = Math.floor(rows.length / 2);
  return [rows[0], rows[mid - 1], rows[mid], rows[rows.length - 1]].map((x, i) => ({
    ...x,
    role: [t('good'), t('middle'), t('middle'), t('weak')][i],
  }));
}

/* class rules for tests */
function parseCompetences(str) {
  const out = [];
  String(str || '')
    .split(/[,;]/)
    .forEach(p => {
      const m = p.trim().match(/^([\w.-]+)\s*[:=]\s*(\d+(?:[.,]\d+)?)/);
      if (m) out.push({ k: m[1], pts: parseFloat(m[2].replace(',', '.')) });
    });
  return out;
}

function examRuleChecks(e) {
  const c = classOf(e.classId);
  const out = [];
  if (e.date) {
    const pr = periodRange(e.classId, e.period || periodOf(e.date, e.classId));
    const nw = +c.noTestWeeks || 0;
    if (pr && nw && e.date > addDaysISO(pr.end, -7 * nw))
      out.push({
        ok: false,
        text: t('{c}: no tests in the last {n} weeks of a period (ends {d}).', { c: c.name, n: nw, d: fmtShort(pr.end) }),
      });
    const di = dayInfo(e.date);
    if (!di.school) out.push({ ok: false, text: t('The date is not a school day.') });
    const occ = occurrencesOn(e.date).filter(o => o.classId === e.classId);
    if (!occ.length && di.school)
      out.push({ ok: false, level: 'info', text: t('{c} has no lesson on this day in the timetable.', { c: c.name }) });
  }
  const comp = competencesFor(e.classId, e.period || (e.date ? periodOf(e.date, e.classId) : currentPeriod(e.classId)));
  if (comp.length && (e.bareme || []).length) {
    const got = {};
    e.bareme.forEach(b => {
      if (b.comp) got[b.comp] = (got[b.comp] || 0) + (+b.max || 0);
    });
    const bad = comp.filter(x => Math.abs((got[x.k] || 0) - x.pts) > 0.01);
    out.push({
      ok: !bad.length,
      text: bad.length
        ? t('Points per competence differ from {c}: {d}', {
            c: comp.map(x => `${x.k} ${x.pts}`).join(', '),
            d: comp.map(x => `${x.k} ${got[x.k] || 0}`).join(', '),
          })
        : t('Points per competence match ({c}).', { c: comp.map(x => `${x.k} ${x.pts}`).join(', ') }),
    });
  }
  if (c.mandatoryExams && e.period) {
    const n = S.exams.filter(x => x.classId === e.classId && x.period === e.period && !x.parentExamId && G.thisYear(x)).length;
    out.push({
      ok: n >= c.mandatoryExams,
      level: 'info',
      text: t('{n} of {m} required tests planned in {p}.', { n, m: c.mandatoryExams, p: e.period }),
    });
  }
  return out;
}
