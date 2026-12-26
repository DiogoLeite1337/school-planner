/* Takes a fragment over into the data, without duplicates.
   ctx = { fr, n (counts), cid(key) → class id, stuOf(classKey, last, first, nth) → student, today } */

/* apply a fragment; returns counts */
function applyFrag(fr) {
  const map = resolveClassMap(fr, true);
  const n = { classes: 0, students: 0, exams: 0, marks: 0, events: 0, tasks: 0, dossier: 0, training: 0, ifen: 0, notes: 0, updated: 0 };
  const today = todayISO();
  Object.entries(fr.settings || {}).forEach(([k, v]) => {
    if (v != null && v !== '' && (!S.settings[k] || (k === 'choiceTarget' && S.settings[k] === 24))) S.settings[k] = v;
  });
  const cid = key => {
    const v = map[key];
    if (v === '-') return null;
    return v || (fr._created || {})[key] || null;
  };
  fr._created ||= {};
  const ctx = { fr, n, map, cid, today };
  applyClasses(ctx);
  resolveClassMap(fr, true);
  Object.entries(fr._created).forEach(([k, id]) => {
    if (!fr.userMap[k]) map[k] = id;
  });
  Object.assign(map, fr.classMap);
  const stuOf = (ck, last, first, nth) => {
    const c = cid(ck);
    return c ? studentByName(c, last, first, nth) : null;
  };
  ctx.stuOf = stuOf;
  applyStudents(ctx);
  applyExams(ctx);
  applyAdjustments(ctx);
  applyEvents(ctx);
  applyTasks(ctx);
  applyDossier(ctx);
  applyObservations(ctx);
  applyIfenLessons(ctx);
  applyTraining(ctx);
  reconcileIfenDeadlines();
  if (fr.kind === 'ifen' && fr.ifenLessons.length) S.settings.ifenSyncedAt = new Date().toISOString();
  if (fr.untis) applyUntis(fr, n);
  applyNotes(ctx);
  return n;
}

/* MyIFEN closes some drop boxes earlier than the date printed on O2: use the earlier date and say so */
function reconcileIfenDeadlines() {
  /* one entry per MyIFEN window: duplicates from older imports are merged (done status, notes and files kept) */
  const seen = new Map();
  S.training
    .filter(x => x.type === 'deadline' && String(x.importKey || '').startsWith('ifen-dl:') && x.module)
    .forEach(x => {
      const k = x.module + '|' + x.date;
      const a = seen.get(k);
      if (!a) {
        seen.set(k, x);
        return;
      }
      const keep = /^ifen-dl:\d+$/.test(x.importKey) && !/^ifen-dl:\d+$/.test(a.importKey) ? x : a,
        drop = keep === a ? x : a;
      if (drop.status === 'done') keep.status = 'done';
      if (drop.notes && !keep.notes?.includes(drop.notes)) keep.notes = [keep.notes, drop.notes].filter(Boolean).join('\n\n');
      S.files.forEach(f => {
        if (f.owner === 'training:' + drop.id) f.owner = 'training:' + keep.id;
      });
      S.training = S.training.filter(z => z !== drop);
      seen.set(k, keep);
    });
  /* a document of the Parcours due later than MyIFEN closes the same drop box → the earlier MyIFEN date is used */
  S.training
    .filter(x => x.type === 'deadline' && x.o2Due && x.extra)
    .forEach(x => {
      const p = (x.extra.match(/Praxisaufgabe\s*(\d)/i) || [])[1],
        sub = (x.extra.match(/^(M\d+(?:\.\d+)+)/) || [])[1];
      const rx = p
        ? new RegExp('\\bM3\\b.*(\\bP\\s?' + p + '\\b|Praxisaufgabe\\s*' + p + ')')
        : sub
          ? new RegExp('^' + sub.replace('.', '\\.') + '\\b')
          : null;
      if (!rx) return;
      S.dossier
        .filter(
          d =>
            rx.test(d.title) && !['sent', 'ok'].includes(d.status) && !d.ifenChecked && d.due > x.date && daysBetween(x.date, d.due) <= 10,
        )
        .forEach(d => {
          d.notes =
            (d.notes ? d.notes + '\n\n' : '') +
            t('MyIFEN closes this drop box on {a}; the Parcours (O2) says {b}. The earlier date is used — check on LearningSphere.', {
              a: fmtDate(x.date),
              b: fmtDate(d.due),
            });
          d.dueO2 = d.due;
          d.due = x.date;
          d.ifenChecked = true;
        });
    });
}

function trainingClass() {
  let c = S.classes.find(x => x.training);
  if (!c) {
    c = {
      id: 'c-ifen',
      name: S.settings.trainingLabel || 'IFEN',
      color: '#0f766e',
      periodType: 'trimester',
      training: true,
      info: '',
      room: '',
      level: '',
      language: '',
    };
    S.classes.push(c);
  }
  return c;
}
