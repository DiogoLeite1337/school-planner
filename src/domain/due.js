/* What is due, to correct, not prepared; absences */
function dueItems(days = S.settings.reminderDays ?? 3) {
  return memo('du:' + days + todayISO(), () => dueItemsRaw(days));
}

function dueItemsRaw(days) {
  const today = todayISO(),
    lim = addDaysISO(today, days),
    out = [];
  S.tasks
    .filter(x => !x.done && x.due && x.due <= lim)
    .forEach(x =>
      out.push({
        kind: 'task',
        id: x.id,
        title: x.title,
        date: x.due,
        time: x.dueTime || '',
        classId: x.classId,
        prio: x.priority,
        ref: x,
      }),
    );
  S.assignments
    .filter(a => a.due && a.due >= addDaysISO(today, -1) && a.due <= lim && !a.closed)
    .forEach(a => out.push({ kind: 'assign', id: a.id, title: a.title, date: a.due, classId: a.classId, ref: a }));
  S.exams
    .filter(e => e.date && e.date >= today && e.date <= addDaysISO(today, Math.max(days, 7)))
    .forEach(e => out.push({ kind: 'exam', id: e.id, title: e.title, date: e.date, time: e.start || '', classId: e.classId, ref: e }));
  S.training
    .filter(
      x =>
        x.date &&
        x.status !== 'done' &&
        x.date >= addDaysISO(today, -7) &&
        x.date <= lim &&
        ['deadline', 'observation', 'visit'].includes(x.type),
    )
    .forEach(x => out.push({ kind: 'training', id: x.id, title: x.title, date: x.date, time: x.start || '', ref: x }));
  const steps = stageDueItems(days).filter(x => x.date <= lim && !(x.kind === 'examStep' && x.ref.date === today));
  /* a test that is still ahead is named by its next step (with the date of the test); on its day the test itself is shown */
  const withStep = new Set(steps.filter(x => x.kind === 'examStep' && x.ref.date > today).map(x => x.ref.id));
  return [...out.filter(x => x.kind !== 'exam' || !withStep.has(x.id)), ...steps].sort((a, b) =>
    (a.date + (a.time || '99')).localeCompare(b.date + (b.time || '99')),
  );
}

function correctionQueue() {
  return memo('cq:' + todayISO(), correctionQueueRaw);
}

function correctionQueueRaw() {
  const today = todayISO(),
    out = [];
  S.exams
    .filter(e => e.date && e.date <= today && !e.archived)
    .forEach(e => {
      const st = G.stats(e);
      if (st.pending > 0) out.push({ kind: 'exam', ref: e, missing: st.pending, total: st.total });
    });
  S.assignments
    .filter(a => a.due && a.due < today && !a.closed)
    .forEach(a => {
      const sts = studentsOf(a.classId);
      const open = sts.filter(s => !a.submissions[s.id]?.status).length;
      if (open > 0) out.push({ kind: 'assign', ref: a, missing: open, total: sts.length });
    });
  return out;
}

function unpreparedLessons(days = 7) {
  const out = [];
  const today = todayISO();
  for (let i = 0; i <= days; i++) {
    const d = addDaysISO(today, i);
    occurrencesOn(d, { includeTraining: false }).forEach(o => {
      if (i === 0 && mins(o.end) < nowMins()) return;
      if (o.virtual || (o.status === 'planned' && !o.topic)) out.push(o);
    });
  }
  return out;
}

function openActionPoints() {
  const out = [];
  S.training.forEach(x =>
    (x.actions || []).forEach(a => {
      if (!a.done) out.push({ item: x, action: a });
    }),
  );
  return out;
}

function counts() {
  return memo('ct:' + todayISO(), countsRaw);
}

function countsRaw() {
  const today = todayISO();
  return {
    overdue: S.tasks.filter(x => !x.done && x.due && x.due < today).length,
    tasksOpen: S.tasks.filter(x => !x.done).length,
    due: dueItems().length,
    correction: correctionQueue().length,
  };
}

/* ---------- Attendance ---------- */
function absenceCount(studentId, from = '', to = '9999') {
  let absent = 0,
    late = 0,
    excused = 0;
  S.lessons.forEach(l => {
    if (l.date < from || l.date > to) return;
    const v = l.attendance?.[studentId];
    if (v === 'absent') absent++;
    else if (v === 'late') late++;
    else if (v === 'excused') excused++;
  });
  return { absent, late, excused };
}
