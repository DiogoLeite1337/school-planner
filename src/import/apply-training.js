/* Taking over the stage: documents to hand in, observed lessons, IFEN sessions and trainings (see import/apply.js) */
function applyDossier({ fr, n }) {
  fr.dossier.forEach(d => {
    const ex = S.dossier.find(k => k.importKey === d.key);
    if (ex) {
      if (!['sent', 'ok'].includes(ex.status)) ex.due = d.due;
      n.updated++;
    } else {
      S.dossier.push({
        id: uid(),
        importKey: d.key,
        title: d.title,
        due: d.due,
        status: d.status || 'todo',
        notes: d.notes || '',
        sentAt: ['sent', 'ok'].includes(d.status) ? d.due : '',
        created: new Date().toISOString(),
      });
      n.dossier++;
    }
  });
}

function applyObservations({ fr, n }) {
  fr.observations.forEach(o => {
    const ex = S.training.find(k => k.importKey === o.key) || S.training.find(k => k.type === 'observation' && k.date === o.date);
    if (ex) {
      ex.importKey ||= o.key;
      ex.person ||= o.person;
      n.updated++;
      return;
    }
    S.training.push({
      id: uid(),
      importKey: o.key,
      type: 'observation',
      title: o.title,
      date: o.date,
      start: '',
      end: '',
      person: o.person || S.settings.codiName || '',
      classId: '',
      focus: o.focus || '',
      f11Status: 'todo',
      f11Due: o.f11Due || '',
      strengths: '',
      feedback: '',
      general: '',
      actions: [],
      notes: o.approx ? t('Approximate date — change it as soon as the CoDi confirms.') : '',
      status: 'planned',
      created: new Date().toISOString(),
    });
    n.training++;
  });
}

function applyIfenLessons({ fr, n, today }) {
  const trCls = trainingClass();
  fr.ifenLessons.forEach(x => {
    const l = S.lessons.find(k => (x.uid && k.icsUid === x.uid) || k.icsKey === x.key);
    const data = {
      date: x.date,
      start: x.start,
      end: x.end,
      topic: x.title,
      room: x.location || '',
      icsKey: x.key,
      ifenCode: x.code,
      ifenModule: x.module,
      tentative: !!x.tentative,
    };
    if (l) {
      if (l.status === 'done' && l.date < today && x.date >= today) l.status = 'planned'; // postponed
      if (l.status === 'cancelled' && l.cancelledBy === 'ifen') {
        l.status = x.date < today ? 'done' : 'planned';
        delete l.cancelledBy;
      }
      Object.assign(l, data);
      if (x.uid) l.icsUid = x.uid;
      n.updated++;
    } else {
      S.lessons.push({
        id: uid(),
        icsUid: x.uid || '',
        classId: trCls.id,
        subjectId: '',
        ...data,
        activities: x.description || '',
        status: x.date < today ? 'done' : 'planned',
        attendance: {},
        phases: [],
        notes: '',
        created: new Date().toISOString(),
        imported: fr.source || 'MyIFEN',
      });
      n.ifen++;
    }
    // a session already entered from the stage timeline is replaced by the real one
    S.training = S.training.filter(
      k => !(k.fromTimeline && k.date === x.date && (!k.module || !x.module || k.module.startsWith(x.module))),
    );
  });
  /* a coming session that MyIFEN no longer has: it stays in the calendar, marked as cancelled */
  const seen = fr.ifenSeen;
  if (!seen?.from) return;
  S.lessons
    .filter(
      l => l.icsUid && l.classId === trCls.id && l.date >= today && l.date >= seen.from && l.date <= seen.to && l.status === 'planned',
    )
    .forEach(l => {
      if (seen.uids.has(l.icsUid)) return;
      l.status = 'cancelled';
      l.cancelledBy = 'ifen';
      n.gone = (n.gone || 0) + 1;
    });
}

function applyTraining({ fr, n }) {
  fr.training.forEach(x => {
    if (
      x.fromTimeline &&
      S.lessons.some(
        l => classOf(l.classId).training && l.date === x.date && (!l.ifenModule || !x.module || x.module.startsWith(l.ifenModule)),
      )
    )
      return;
    /* same MyIFEN window seen before without its UID (older file / snapshot) → same entry, new key */
    let ex = S.training.find(k => k.importKey === x.key);
    if (!ex && String(x.key).startsWith('ifen-dl:')) {
      ex = S.training.find(
        k =>
          k.type === 'deadline' &&
          String(k.importKey || '').startsWith('ifen-dl:') &&
          k.module === x.module &&
          k.date === x.date &&
          !fr.training.some(o => o !== x && o.key === k.importKey),
      );
      if (ex) ex.importKey = x.key;
    }
    const data = {
      type: x.type,
      title: x.title,
      date: x.date,
      start: x.start || '',
      end: x.end || '',
      hours: x.hours ?? '',
      notes: x.notes || '',
      choice: !!x.choice,
      code: x.code || '',
      module: x.module || '',
      fromTimeline: !!x.fromTimeline,
      ...(x.extra != null ? { extra: x.extra } : {}),
      ...(x.o2Due ? { o2Due: x.o2Due } : {}),
    };
    if (ex) {
      Object.assign(ex, {
        ...data,
        status: ex.status === 'done' ? 'done' : x.status,
        notes: ex.notes && !/^Open from|^Offen vom|^Ouvert du/.test(ex.notes) ? ex.notes : data.notes,
      });
      n.updated++;
    } else {
      S.training.push({
        id: uid(),
        importKey: x.key,
        status: x.status || 'planned',
        person: '',
        classId: '',
        focus: '',
        feedback: '',
        strengths: '',
        actions: [],
        created: new Date().toISOString(),
        ...data,
      });
      n.training++;
    }
  });
}
