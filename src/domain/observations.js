/* Observed lessons, documents to hand in and their deadlines */
const F11_STATUS = () => [
  ['todo', t('To write')],
  ['draft', t('Draft')],
  ['sent', t('Sent to tutor')],
  ['ok', t('Approved')],
];

function observations() {
  return S.training.filter(x => x.type === 'observation').sort(by('date'));
}

function obsLesson(o) {
  return o.lessonId ? S.lessons.find(l => l.id === o.lessonId) || null : null;
}

function obsF11Due(o) {
  return o.f11Due || (o.date ? addDaysISO(o.date, -(+S.settings.f11DaysBefore || 3)) : '');
}

function obsStage(o) {
  const today = todayISO();
  const hasFeedback = !!((o.strengths || '') + (o.feedback || '') + (o.general || '')).trim();
  const actions = o.actions || [];
  if (!o.date || o.date > today) return o.f11Status === 'sent' || o.f11Status === 'ok' ? 'waiting' : 'f11';
  if (!hasFeedback) return 'feedback';
  if (!actions.length) return 'actions';
  if (actions.some(a => !a.done)) return 'apply';
  return 'done';
}

function linkObservationLesson(o) {
  if (!o.classId || !o.date) return null;
  let l = obsLesson(o);
  if (!l) {
    const occ =
      occurrencesOn(o.date).find(x => x.classId === o.classId && (!o.start || x.start === o.start)) ||
      occurrencesOn(o.date).find(x => x.classId === o.classId);
    if (occ) l = materialize(occ);
    else {
      l = {
        id: uid(),
        classId: o.classId,
        subjectId: S.subjects[0]?.id || '',
        date: o.date,
        start: o.start || '08:00',
        end: o.end || hm(mins(o.start || '08:00') + (+S.settings.period || 50)),
        topic: '',
        status: 'planned',
        phases: [],
        attendance: {},
        objList: [],
        questions: [],
        hints: [],
        feedbackUsed: [],
        checked: [],
        after: {},
        created: new Date().toISOString(),
      };
      S.lessons.push(l);
    }
  }
  l.full = true;
  l.observationId = o.id;
  o.lessonId = l.id;
  return l;
}

/* ---------- Documents to hand in ---------- */
const DOSSIER_STATUS = () => [
  ['todo', t('To do')],
  ['draft', t('In progress')],
  ['sent', t('Handed in')],
  ['ok', t('Validated')],
];

const DOSSIER_SUGGESTIONS = () => [
  t('Validation of the chosen training path'),
  t('Portfolio'),
  t('Interim report / bilan'),
  t('Final report'),
  t('Attendance certificates for training modules'),
  t('Reflection on an observed lesson'),
];

/* ---------- Due items from stage & tests (feeds Today, Tasks, reminders) ---------- */
function stageDueItems(days = 14) {
  return memo('sd:' + days + todayISO(), () => stageDueItemsRaw(days));
}

function stageDueItemsRaw(days) {
  const today = todayISO(),
    lim = addDaysISO(today, days),
    out = [];
  /* one line per test: its earliest open step (steps more than three weeks late are only shown on the test itself) */
  S.exams.forEach(e => {
    if (e.archived) return;
    const from = addDaysISO(today, -21);
    const s = examFlow(e)
      .filter(x => !x.done && x.due && x.due >= from)
      .sort(by('due'))[0];
    if (!s || s.due > lim) return;
    out.push({
      kind: 'examStep',
      id: e.id + '|' + s.k,
      title: `${s.label} — ${e.title}`,
      name: e.title,
      sub: (e.date > today ? t('Test {d}', { d: relDay(e.date) }) + ' · ' : '') + s.label,
      date: s.due,
      classId: e.classId,
      ref: e,
      step: s,
    });
  });
  observations().forEach(o => {
    const d = obsF11Due(o);
    if (o.date >= today && !['sent', 'ok'].includes(o.f11Status) && d && d <= lim)
      out.push({
        kind: 'f11',
        id: o.id,
        title: t('F11 for the observed lesson {c} ({d})', { c: o.classId ? classOf(o.classId).name : o.title, d: fmtShort(o.date) }),
        date: d,
        classId: o.classId,
        ref: o,
      });
    if (o.date < today && obsStage(o) === 'actions')
      out.push({
        kind: 'obsActions',
        id: o.id,
        title: t('Write the concrete actions after the feedback — {t}', { t: o.title }),
        date: addDaysISO(o.date, 3),
        ref: o,
      });
  });
  S.dossier.forEach(d => {
    if (!['sent', 'ok'].includes(d.status) && d.due && d.due <= lim)
      out.push({ kind: 'dossier', id: d.id, title: d.title, date: d.due, ref: d });
  });
  return out.sort(by('date'));
}
