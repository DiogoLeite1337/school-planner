/* IFEN & stage: forms */
function openObservationForm(id, preset = {}) {
  const o = id ? S.training.find(x => x.id === id) : null;
  const n = observations().length + 1;
  const v = o
    ? { ...o, files: filesOf('training:' + o.id).map(f => f.id) }
    : {
        type: 'observation',
        lsNo: n,
        title: '',
        classId: teachingClasses()[0]?.id || '',
        date: '',
        start: '',
        end: '',
        person: S.settings.tutorName || '',
        focus: '',
        f11Status: 'todo',
        f11Due: '',
        f11SentAt: '',
        strengths: '',
        feedback: '',
        general: '',
        actions: [],
        notes: '',
        files: [],
        ...preset,
      };
  formModal({
    draftKey: 'obs:' + (id || 'new'),
    title: o ? esc(o.title || t('Observed lesson')) : t('New observed lesson'),
    sub: t('Leçon suivie: plan → F11 → lesson → feedback → concrete actions.'),
    size: 'wide',
    fields: [
      { k: 'lsNo', label: t('Number'), type: 'number', min: 1, step: 1 },
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true },
      { k: 'date', label: t('Date'), type: 'date', req: true },
      { k: 'start', label: t('Start'), type: 'time', hint: t('Empty = the class’s timetable lesson that day') },
      { k: 'person', label: t('Tutor / observer'), list: [S.settings.tutorName].filter(Boolean) },
      { k: 'focus', label: t('Focus asked for'), ph: t('e.g. instructions and differentiation') },
      { k: 'h1', type: 'heading', label: 'F11' },
      { k: 'f11Status', label: t('F11 status'), type: 'select', opts: F11_STATUS },
      { k: 'f11Due', label: t('F11 due'), type: 'date', hint: t('Empty = {n} days before the lesson', { n: S.settings.f11DaysBefore }) },
      { k: 'f11SentAt', label: t('Sent on'), type: 'date' },
      { k: 'h2', type: 'heading', label: t('Feedback after the lesson') },
      { k: 'strengths', label: t('Tops (what went well)'), type: 'md', rows: 3, span: true },
      { k: 'feedback', label: t('Tips (one per line)'), type: 'md', rows: 4, span: true },
      { k: 'general', label: t('General remarks'), type: 'md', rows: 3, span: true },
      {
        k: 'actions',
        label: t('Concrete actions planned after the feedback'),
        type: 'checklist',
        span: true,
        hint: t(
          'One short action per tip, starting with a verb (Plan, Prepare, Show…). They appear in every lesson you plan until ticked.',
        ),
      },
      { k: 'notes', label: t('Notes / reflection'), type: 'md', rows: 3, span: true },
      { k: 'files', label: t('Documents (F11, feedback sheet…)'), type: 'files', span: true },
    ],
    value: v,
    onDelete: o
      ? () => {
          withUndo(t('Entry deleted'), () => {
            S.training = S.training.filter(k => k.id !== o.id);
            S.lessons.forEach(l => {
              if (l.observationId === o.id) l.observationId = '';
            });
          });
        }
      : null,
    onSave(d) {
      const { files, h1, h2, ...rest } = d;
      let x = o;
      if (!x) {
        x = { id: uid(), type: 'observation', status: 'planned', created: new Date().toISOString() };
        S.training.push(x);
      }
      Object.assign(x, rest);
      x.lsNo = +x.lsNo || '';
      x.title = `${t('Observed lesson')} ${x.lsNo || ''} — ${classOf(x.classId).name}`.replace(/\s+—/, ' —');
      x.status = x.date && x.date < todayISO() ? 'done' : 'planned';
      if (x.f11SentAt && x.f11Status === 'todo') x.f11Status = 'sent';
      applyAttachments('training:' + x.id, x.classId, files);
      const l = linkObservationLesson(x);
      if (l && d.start) {
        l.start = d.start;
      }
      commit();
      toast(t('Saved'));
    },
  });
}

function openDossierForm(id, preset = {}) {
  const d0 = id ? S.dossier.find(x => x.id === id) : null;
  formModal({
    draftKey: 'dossier:' + (id || 'new'),
    title: d0 ? t('Edit document') : t('Document to hand in'),
    fields: [
      { k: 'title', label: t('Title'), req: true, span: true },
      { k: 'due', label: t('Deadline'), type: 'date' },
      { k: 'status', label: t('Status'), type: 'select', opts: DOSSIER_STATUS },
      { k: 'to', label: t('Hand in to'), list: [S.settings.tutorName, 'IFEN', t('Director')].filter(Boolean) },
      { k: 'sentAt', label: t('Handed in on'), type: 'date' },
      { k: 'notes', label: t('Notes / requirements'), type: 'md', rows: 4, span: true },
      { k: 'files', label: t('Files'), type: 'files', span: true },
    ],
    value: d0
      ? { ...d0, files: filesOf('dossier:' + d0.id).map(f => f.id) }
      : { title: '', due: '', status: 'todo', to: S.settings.tutorName || '', sentAt: '', notes: '', files: [], ...preset },
    onDelete: d0
      ? () =>
          withUndo(t('Deleted'), () => {
            S.dossier = S.dossier.filter(x => x.id !== d0.id);
          })
      : null,
    onSave(d) {
      const { files, ...rest } = d;
      let x = d0;
      if (!x) {
        x = { id: uid(), created: new Date().toISOString() };
        S.dossier.push(x);
      }
      Object.assign(x, rest);
      if (['sent', 'ok'].includes(x.status) && !x.sentAt) x.sentAt = todayISO();
      applyAttachments('dossier:' + x.id, '', files);
      commit();
    },
  });
}

function openRuleForm(id) {
  const r = id ? S.feedbackRules.find(x => x.id === id) : null;
  formModal({
    title: r ? t('Edit rule') : t('New feedback rule'),
    fields: [
      { k: 'text', label: t('Rule'), type: 'textarea', rows: 3, req: true, span: true },
      { k: 'cat', label: t('Category'), type: 'select', opts: RULE_CATS },
      { k: 'source', label: t('Source'), ph: 'LS3' },
      { k: 'active', label: t('Active'), type: 'check' },
    ],
    value: r ? { ...r, text: ruleText(r) } : { text: '', cat: 'lesson', source: '', active: true },
    onDelete: r
      ? () =>
          withUndo(t('Deleted'), () => {
            S.feedbackRules = S.feedbackRules.filter(x => x.id !== r.id);
          })
      : null,
    onSave(d) {
      if (r) {
        if (r.key && d.text === t(r.key)) d.text = '';
        Object.assign(r, d);
      } else S.feedbackRules.push({ id: uid(), ...d });
      commit();
    },
  });
}
