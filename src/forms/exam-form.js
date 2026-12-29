/* Form: test */
function openExamForm(id, preset = {}) {
  const ex = id ? S.exams.find(e => e.id === id) : null;
  if (!teachingClasses().length) {
    toast(t('Create a class first'));
    openClassForm(null);
    return;
  }
  const v = ex
    ? { ...ex, lastLesson: ex.flow?.lastLesson || '', versionB: !!ex.flow?.versionB, files: filesOf('exam:' + ex.id).map(f => f.id) }
    : {
        title: preset.title || '',
        date: preset.date || '',
        start: '',
        end: '',
        classId: preset.classId || teachingClasses()[0].id,
        subjectId: S.subjects[0]?.id || '',
        period: '',
        maxPoints: G.max(),
        weight: 1,
        importance: 'medium',
        bareme: [],
        studentIds: [],
        files: [],
        room: '',
        chapters: '',
      };
  const fields = [
    { k: 'title', label: t('Title'), req: true, ph: t('e.g. Test 2 — loops'), span: true },
    { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true },
    { k: 'subjectId', label: t('Subject'), type: 'select', opts: () => subjectOpts(true) },
    { k: 'date', label: t('Date'), type: 'date' },
    {
      k: 'period',
      label: t('Period'),
      type: 'select',
      opts: d => [['', t('Automatic (from date)')], ...periodKeys(periodTypeOf(d.classId)).map(k => [k, k])],
      hint: t('Trimester / semester the marks count for.'),
    },
    { k: 'start', label: t('Start'), type: 'time' },
    { k: 'end', label: t('End'), type: 'time' },
    {
      k: 'maxPoints',
      label: t('Max points'),
      type: 'number',
      min: 0.25,
      step: 'any',
      req: true,
      hint: `<span class="row wrap gap-4">${[...new Set([G.max(), 60, 30, 20, 15, 10])].map(p => `<button type="button" class="chip xs" data-pts="${p}">${p}</button>`).join('')}</span>`,
    },
    {
      k: 'weight',
      label: t('Coefficient'),
      type: 'number',
      min: 0.1,
      max: 100,
      step: 'any',
      hint: t('Any number, e.g. 0.5, 1, 1.5, 2. Only used when the average is by coefficient.'),
    },
    { k: 'room', label: t('Room') },
    {
      k: 'importance',
      label: t('Importance'),
      type: 'select',
      opts: [
        ['medium', t('Medium')],
        ['critical', t('Critical')],
        ['low', t('Low')],
      ],
    },
    { k: 'lastLesson', label: t('Last lesson taught (range of the test)'), ph: t('e.g. 3.2 The while loop') },
    { k: 'versionB', label: t('Version B (neighbours get other data)'), type: 'check' },
    { k: 'chapters', label: t('Content / chapters'), type: 'textarea', rows: 2, span: true, ph: t('What the test covers') },
    { k: 'bareme', label: t('Barème (marking scheme)'), type: 'bareme', span: true },
    { k: 'studentIds', label: t('Who sits this test'), type: 'students', span: true },
    { k: 'files', label: t('Test paper, correction key…'), type: 'files', span: true },
  ];
  formModal({
    draftKey: 'exam:' + (id || 'new'),
    title: ex ? t('Edit test') : t('New test'),
    size: 'wide',
    fields,
    value: v,
    onDelete: ex
      ? async () => {
          if (!(await confirmBox(t('Delete this test and all its marks?')))) return false;
          withUndo(t('Test deleted'), () => {
            S.exams = S.exams.filter(x => x.id !== ex.id);
            S.examResults = S.examResults.filter(r => r.examId !== ex.id);
          });
        }
      : null,
    onSave(d, m) {
      if (d.start && d.end && mins(d.end) <= mins(d.start)) {
        toast(t('End time must be after start time.'));
        return false;
      }
      if ($('[data-field=studentIds]', m.root)?._none?.()) {
        toast(t('Tick at least one student who sits this test.'));
        return false;
      }
      const { files, lastLesson, versionB, ...rest } = d;
      const rules = $('[data-field=bareme]', m.root)?._rules?.(); // general rules of an imported barème
      rest.maxPoints = Math.round((+String(rest.maxPoints).replace(',', '.') || G.max()) * 100) / 100;
      rest.weight = clamp(Math.round((+String(rest.weight).replace(',', '.') || 1) * 100) / 100, 0.1, 100);
      const bsum = pts2(sum((rest.bareme || []).map(b => b.max))),
        was = +ex?.maxPoints;
      /* 60 → 30 while there are marks or a barème of 60: the test keeps 60 until it is clear what happens to them */
      const to = ex && rest.maxPoints !== was && (rest.bareme.length ? Math.abs(bsum - was) < 0.01 : examHasMarks(ex)) ? rest.maxPoints : 0;
      if (to) rest.maxPoints = was;
      if (rest.bareme.length && Math.abs(bsum - rest.maxPoints) > 0.01) {
        rest.maxPoints = bsum;
        toast(t('Max points set to the barème total ({n})', { n: ptsText(bsum) }));
      }
      if (ex?.date && rest.date && rest.date !== ex.date && rest.period === ex.period && ex.period === periodOf(ex.date, ex.classId))
        rest.period = ''; // moved to another trimester: count it there
      if (!rest.period) rest.period = rest.date ? periodOf(rest.date, rest.classId) : currentPeriod(rest.classId);
      let e = ex;
      if (!e) {
        e = { id: uid(), created: new Date().toISOString(), roundUp: !!S.settings.examRoundUp };
        S.exams.push(e);
      }
      if (e === ex) changeBareme(e, () => Object.assign(e, rest));
      else Object.assign(e, rest);
      if (rules?.length) e.baremeRules = rules;
      e.flow ||= { steps: {} };
      e.flow.lastLesson = lastLesson;
      e.flow.versionB = !!versionB;
      applyAttachments('exam:' + e.id, e.classId, files);
      commit();
      if (to)
        setTimeout(() => openRescale(e, to), 0); // this form closes first
      else toast(t('Test saved'));
      preset.onSaved?.(e);
    },
  });
}
