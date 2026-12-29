/* The values for Word templates; one line per test for lists and reports */
function lessonDocCtx(l) {
  const c = classOf(l.classId);
  const de = classLang(l.classId) === 'de';
  const times = phaseTimes(l);
  const soc = Object.fromEntries(SOCIAL());
  const objs = (l.objList || []).filter(o => o.text?.trim());
  const objText = objs.length ? objs.map(o => o.text).join('\n') : String(l.objectives || '');
  const rules = (l.feedbackUsed || []).map(id => S.feedbackRules.find(r => r.id === id)).filter(Boolean);
  return {
    de,
    ecole: S.settings.schoolName || '',
    enseignant: S.settings.teacherName || '',
    tuteur: S.settings.tutorName || '',
    classe: c.name,
    matiere: subjectOf(l.subjectId).name || '',
    date: fmtDate(l.date, { day: '2-digit', month: '2-digit', year: 'numeric' }),
    jour: fmtDate(l.date, { weekday: 'long' }),
    heure_debut: l.start,
    heure_fin: l.end,
    duree: lessonMinutes(l) + ' min',
    salle: l.room || c.room || '',
    titre: l.topic || '',
    lecon: l.lessonRef || l.topic || '',
    but: l.goal || '',
    prerequis: l.prereq || '',
    materiel: l.resources || '',
    devoirs: l.homework || '',
    objectifs: objText,
    objectifs_verification: objs.map(o => `${o.text}${o.check ? ' — ' + o.check : ''}`).join('\n'),
    phases: (l.phases || [])
      .map((p, i) => ({ ...p, time: times[i] }))
      .filter(p => p.title || p.min)
      .map(p => ({
        heure: `${p.time?.from}–${p.time?.to}`,
        duree: p.min ? p.min + ' min' : '',
        titre: p.title || '',
        enseignant: p.teacher || p.activity || '',
        eleves: p.students || '',
        forme: soc[p.social] || '',
        support: p.support || '',
      })),
    questions: (l.questions || [])
      .filter(q => q.q?.trim())
      .map((q, i) => `${i + 1}. ${q.q}${q.a ? ' → ' + q.a : ''}`)
      .join('\n'),
    indices: (l.hints || [])
      .filter(h => h.text?.trim())
      .map((h, i) => `${i + 1}. ${h.text}`)
      .join('\n'),
    tache_bis: l.bis || '',
    difficultes: l.difficulties || '',
    argumentation: l.rationale || '',
    feedback: rules.map(r => `${r.source ? r.source + ' : ' : ''}${ruleText(r)}`).join('\n'),
    apres_marche: l.after?.worked || '',
    apres_changer: l.after?.change || '',
    apres_eleves: l.after?.follow || '',
    a_reprendre: l.after?.reprise || '',
    notes: l.notes || '',
  };
}

function obsDocCtx(o) {
  const l = obsLesson(o);
  const c = classOf(o.classId);
  return {
    ecole: S.settings.schoolName || '',
    enseignant: S.settings.teacherName || '',
    tuteur: o.person || S.settings.tutorName || '',
    classe: c.name,
    date: o.date ? fmtDate(o.date, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
    titre: o.title || '',
    lecon: l?.topic || '',
    numero: o.lsNo || '',
    focus: o.focus || '',
    tops: o.strengths || '',
    tipps: o.feedback || '',
    remarques: o.general || '',
    actions: (o.actions || []).map(a => a.text).join('\n'),
  };
}

/* ---------- Tests overview (Tests page and the “Tests overview” report) ---------- */
/* the group a test is for when only one half of the class sits it */
function examGroup(e) {
  if (!e.studentIds?.length) return '';
  const sits = S.students.filter(s => e.studentIds.includes(s.id));
  for (const g of classGroups(e.classId)) if (sits.length && sits.every(s => String(s.group || '') === g)) return g;
  return '';
}

function examState(e) {
  const st = G.stats(e);
  const today = todayISO();
  if (!e.date || e.date > today) return { k: 'planned', label: t('Planned'), st };
  if (st.n && !st.pending) return { k: examNext(e) ? 'marked' : 'done', label: examNext(e) ? t('Marked') : t('Done'), st };
  if (st.n) return { k: 'marking', label: t('Marked {a} / {b}', { a: st.n, b: st.n + st.pending }), st };
  return { k: 'written', label: t('To mark'), st };
}

/* exams in a date range (and class), oldest first; tests without a date at the end */
function examsInRange({ classId = '', from = '', to = '' } = {}) {
  return S.exams
    .filter(
      e =>
        (!classId || e.classId === classId) &&
        !classOf(e.classId).archived &&
        (!e.date || ((!from || e.date >= from) && (!to || e.date <= to))),
    )
    .sort(
      (a, b) =>
        (a.date || '9999').localeCompare(b.date || '9999') ||
        (a.start || '').localeCompare(b.start || '') ||
        classOf(a.classId).name.localeCompare(classOf(b.classId).name),
    );
}

function examLine(e) {
  const c = classOf(e.classId);
  const g = examGroup(e);
  const x = examState(e);
  const st = x.st;
  const max = +e.maxPoints || G.max();
  return {
    e,
    date: e.date || '',
    day: e.date ? weekdayName(weekdayOf(e.date)) : '',
    time: e.start ? e.start + (e.end ? '–' + e.end : '') : '',
    cls: c.name + (g ? ' · ' + groupShort(g) : ''),
    title: e.title + (e.parentExamId ? ' (' + t('make-up') + ')' : ''),
    period: e.period || (e.date ? periodOf(e.date, e.classId) : ''),
    room: e.room || '',
    max,
    state: x,
    students: st.total,
    written: st.n,
    mean: st.mean != null ? round1(st.mean) : null,
    pct: st.mean != null ? Math.round((st.mean / max) * 100) : null,
    below: st.n ? st.n - st.pass : null,
    absent: (st.absent || 0) + (st.ill || 0),
  };
}
