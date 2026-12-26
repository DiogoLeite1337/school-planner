/* Form: IFEN / stage entry */
const TR_TYPES = () => [
  ['course', t('Course / session')],
  ['observation', t('Observed lesson')],
  ['visit', t('Visit / meeting with tutor')],
  ['deadline', t('Deadline / document')],
  ['reflection', t('Reflection')],
  ['other', t('Other')],
];

function openTrainingForm(id, preset = {}) {
  const x = id ? S.training.find(k => k.id === id) : null;
  if ((x && x.type === 'observation') || preset.type === 'observation') return openObservationForm(id, preset);
  const v = x
    ? { ...x, files: filesOf('training:' + x.id).map(f => f.id) }
    : {
        type: 'course',
        title: '',
        date: todayISO(),
        start: '',
        end: '',
        hours: '',
        status: 'planned',
        person: S.settings.tutorName || '',
        classId: '',
        focus: '',
        feedback: '',
        strengths: '',
        actions: [],
        notes: '',
        files: [],
        ...preset,
      };
  formModal({
    draftKey: 'training:' + (id || 'new'),
    title: x ? t('Edit entry') : t('New entry'),
    sub: esc(S.settings.trainingLabel || t('Training')),
    size: 'wide',
    fields: [
      { k: 'type', label: t('Type'), type: 'select', opts: () => TR_TYPES().filter(x => x[0] !== 'observation') },
      {
        k: 'status',
        label: t('Status'),
        type: 'select',
        opts: [
          ['planned', t('Planned')],
          ['done', t('Done')],
          ['missed', t('Missed / excused')],
        ],
      },
      { k: 'title', label: t('Title'), req: true, span: true, ph: t('e.g. Module: classroom management') },
      { k: 'date', label: t('Date'), type: 'date' },
      {
        k: 'hours',
        label: t('Hours'),
        type: 'number',
        min: 0,
        step: 0.5,
        hint: t('Counts towards your training hours'),
        show: d => d.type === 'course',
      },
      { k: 'start', label: t('Start'), type: 'time' },
      { k: 'end', label: t('End'), type: 'time' },
      { k: 'person', label: t('Tutor / trainer'), list: [S.settings.tutorName].filter(Boolean) },
      {
        k: 'classId',
        label: t('Class observed'),
        type: 'select',
        opts: () => classOpts(t('—')),
        show: d => d.type === 'observation' || d.type === 'visit',
      },
      {
        k: 'focus',
        label: t('Focus / topic'),
        type: 'textarea',
        rows: 2,
        span: true,
        show: d => ['observation', 'visit', 'course'].includes(d.type),
      },
      {
        k: 'strengths',
        label: t('What went well'),
        type: 'md',
        rows: 3,
        span: true,
        show: d => d.type === 'observation' || d.type === 'visit',
      },
      { k: 'feedback', label: t('Feedback received'), type: 'md', rows: 4, span: true, show: d => d.type !== 'reflection' },
      { k: 'actions', label: t('Action points'), type: 'checklist', span: true, show: d => d.type !== 'course' },
      { k: 'notes', label: t('Notes / reflection'), type: 'md', rows: 4, span: true },
      { k: 'files', label: t('Documents'), type: 'files', span: true },
    ],
    value: v,
    onDelete: x
      ? () => {
          withUndo(t('Entry deleted'), () => {
            S.training = S.training.filter(k => k.id !== x.id);
          });
        }
      : null,
    onSave(d) {
      const { files, ...rest } = d;
      if (rest.type === 'course' && !rest.hours && rest.start && rest.end) rest.hours = round1((mins(rest.end) - mins(rest.start)) / 60);
      let e = x;
      if (!e) {
        e = { id: uid(), created: new Date().toISOString() };
        S.training.push(e);
      }
      Object.assign(e, rest);
      applyAttachments('training:' + e.id, '', files);
      commit();
      toast(t('Saved'));
    },
  });
}
