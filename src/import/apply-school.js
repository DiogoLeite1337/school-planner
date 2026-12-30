/* Taking over classes, students, tests with marks, events and tasks (see import/apply.js) */
function applyClasses({ fr, n, map }) {
  fr.classes.forEach(c => {
    if (map[c.key] === '-') return;
    let cl = S.classes.find(x => x.id === map[c.key]);
    if (!cl) {
      if (c.onlyMatch) return;
      cl = {
        id: uid(),
        name: c.name,
        color: nextColor(),
        periodType: c.periodType || 'trimester',
        mandatoryExams: c.mandatoryExams || 0,
        language: c.language || '',
        info: '',
        room: '',
        level: '',
      };
      S.classes.push(cl);
      fr._created[c.key] = cl.id;
      n.classes++;
    }
    ['programme', 'subjectName', 'language'].forEach(k => {
      const v = k === 'subjectName' ? c.subject : c[k];
      if (v && !cl[k]) cl[k] = v;
    });
    if (c.periodType && !S.exams.some(e => e.classId === cl.id) && cl.periodType !== c.periodType) cl.periodType = c.periodType;
    if (c.competencesByPeriod) cl.competencesByPeriod = { ...c.competencesByPeriod, ...(cl.competencesByPeriod || {}) };
    if (c.mandatoryExams && !cl.mandatoryExams) cl.mandatoryExams = c.mandatoryExams;
    /* “ATELI1 / ATELI2” is two subjects, not a third one */
    if (c.subject)
      c.subject
        .split(/\s*[/,;+&]\s*/)
        .map(x => x.trim())
        .filter(Boolean)
        .forEach(name => {
          if (!S.subjects.some(s => s.name.toUpperCase() === name.toUpperCase())) S.subjects.push({ id: uid(), name, color: cl.color });
        });
  });
}

function applyStudents({ fr, n, cid }) {
  const byClass = new Map();
  fr.students.forEach(s => {
    const c = cid(s.class);
    if (c) byClass.set(c, [...(byClass.get(c) || []), s]);
  });
  byClass.forEach((list, c) => (n.students += addStudents(c, list)));
}

function applyExams({ fr, n, cid, stuOf }) {
  fr.exams.forEach(e => {
    const c = cid(e.class);
    if (!c) return;
    let ex = S.exams.find(x => x.importKey === e.key && x.classId === c);
    if (!ex) ex = sameExistingExam(c, e, stuOf);
    if (
      !ex &&
      /:avg$/.test(e.key) &&
      S.exams.some(
        x =>
          x.classId === c && x.period === e.period && G.thisYear(x) && S.examResults.some(r => r.examId === x.id && r.status === 'written'),
      )
    ) {
      n.skipped = (n.skipped || 0) + 1;
      return;
    }
    if (!ex) {
      ex = {
        id: uid(),
        classId: c,
        subjectId: '',
        title: e.title,
        date: e.date || '',
        period: e.period,
        maxPoints: e.maxPoints || 60,
        weight: 1,
        bareme: e.bareme || [],
        studentIds: [],
        importKey: e.key,
        imported: true,
        notes: e.note || '',
        flow: { steps: {}, versionB: false, lastLesson: '', legacy: true },
      };
      S.exams.push(ex);
      n.exams++;
    } else n.updated++;
    e.results.forEach(r => {
      const st = stuOf(e.class, r.last, r.first, r.nth);
      if (!st) return;
      const res = G.result(ex.id, st.id);
      if (r.status) setNotWritten(res, r.status);
      else if (r.criteria) {
        Object.entries(r.criteria).forEach(([k, v]) => {
          if (v != null) res.criteria[k] = v;
        });
        res.status = 'written';
      } else if (res.status !== 'written' || Math.abs((G.score(ex, res) ?? -1) - r.points) > 0.01) {
        if (res.status === 'written') n.replaced = (n.replaced || 0) + 1;
        /* another mark than here: it replaces points that were given line by line */
        Object.assign(res, { status: 'written', points: r.points, criteria: {} });
        delete res.ticks;
      }
      n.marks++;
    });
  });
}

function applyAdjustments({ fr, stuOf }) {
  fr.adjustments.forEach(a => {
    const st = stuOf(a.class, a.last, a.first, a.nth);
    if (!st) return;
    const adj = G.adjustment(st.classId, st.id, '', a.period);
    if (a.value != null) adj.value = +a.value || 0; // an empty cell changes nothing
    if (a.conduite) adj.conduite = a.conduite;
  });
}

function applyEvents({ fr, n, cid }) {
  fr.events.forEach(ev => {
    const c = cid(ev.class);
    const name = `${ev.title}${ev.time ? ' · ' + ev.time : ''}${ev.room ? ' · ' + ev.room : ''}`;
    const ex = S.customDays.find(d => d.uid === ev.key);
    if (ex) {
      Object.assign(ex, { name, start: ev.date, end: ev.date, time: ev.time, room: ev.room, classId: c || ex.classId });
      n.updated++;
    } else {
      S.customDays.push({
        id: uid(),
        uid: ev.key,
        name,
        start: ev.date,
        end: ev.date,
        type: 'event',
        kind: ev.kind,
        classId: c || '',
        time: ev.time,
        room: ev.room,
      });
      n.events++;
    }
  });
}

function applyTasks({ fr, n, cid }) {
  fr.tasks.forEach(x => {
    const ex = S.tasks.find(k => k.importKey === x.key);
    const c = x.class ? cid(x.class) : '';
    const data = {
      title: x.title,
      due: x.due || '',
      dueTime: x.dueTime || '',
      notes: x.notes || '',
      category: x.category || 'other',
      priority: x.priority || 'medium',
      classId: c || '',
      group: x.group || '',
    };
    if (ex) {
      if (!ex.done) Object.assign(ex, { due: data.due, dueTime: data.dueTime });
      n.updated++;
    } else {
      S.tasks.push({
        id: uid(),
        importKey: x.key,
        done: !!x.done,
        checklist: [],
        created: new Date().toISOString(),
        ...data,
        notes:
          data.notes +
          (x.done && String(x.key).startsWith('council-grades')
            ? '\n\n' + t('Marked done because the deadline had passed when it was imported.')
            : ''),
      });
      n.tasks++;
    }
  });
}

function applyNotes({ fr, n }) {
  fr.notes.forEach(x => {
    const ex = S.notes.find(k => k.importKey === x.key);
    if (ex) {
      ex.text = x.text;
      ex.updated = new Date().toISOString();
      n.updated++;
    } else {
      S.notes.push({
        id: uid(),
        importKey: x.key,
        title: x.title,
        text: x.text,
        classId: '',
        studentId: '',
        importance: 'medium',
        pinned: false,
        created: new Date().toISOString(),
        updated: new Date().toISOString(),
      });
      n.notes++;
    }
  });
}
