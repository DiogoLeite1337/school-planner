/* The lesson editor: its fields, and what is carried over from the lesson before */

/* the fields of the three forms: plan, F11, after the lesson */
const lessonFields = v => ({
  plan: [
    { k: 'date', label: t('Date'), type: 'date', req: true },
    { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false, true), req: true },
    { k: 'start', label: t('Start'), type: 'time', req: true },
    { k: 'end', label: t('End'), type: 'time', req: true },
    { k: 'topic', label: t('Topic'), ph: t('e.g. Java — classes and objects') },
    { k: 'subjectId', label: t('Subject'), type: 'select', opts: () => subjectOpts(true) },
    { k: 'status', label: t('Status'), type: 'select', opts: STATUS },
    { k: 'room', label: t('Room'), ph: 'B204' },
    {
      k: 'group',
      label: t('Group'),
      type: 'select',
      opts: () => [['', t('Whole class')], ...[...new Set(['1', '2', ...classGroups(v.classId)])].map(g => [g, groupLabel(g)])],
    },
    {
      k: 'full',
      label: t('Full preparation (observed lesson / F11)'),
      type: 'check',
      span: true,
      hint: t('Adds the F11 tab: objectives with checks, questions, hints, difficulties, argumentation.'),
    },
    { k: 'objectives', label: t('Learning objectives'), type: 'md', span: true, rows: 3, ph: t('Students can…'), show: d => !d.full },
    { k: 'phases', label: t('Lesson phases'), type: 'phases', span: true },
    { k: 'resources', label: t('Materials & resources'), type: 'textarea', rows: 2 },
    { k: 'homework', label: t('Homework'), type: 'textarea', rows: 2 },
    { k: 'activities', label: t('Lesson flow / details'), type: 'md', span: true, rows: 3 },
    { k: 'files', label: t('Attachments'), type: 'files', span: true },
  ],
  f11: [
    {
      k: 'lessonRef',
      label: t('Lesson of the programme'),
      ph: t('e.g. 3.2 The while loop'),
      list: programmeItems(programmeFor(classOf(v.classId))).map(i => `${i.code} ${i.text}`),
      hint: programmeFor(classOf(v.classId)) ? t('Type the code (e.g. 5.1) — it ticks the content in Programmes.') : '',
    },
    { k: 'goal', label: t('Goal said to the students'), ph: t('e.g. Today: write a loop that counts — useful for…') },
    {
      k: 'prereq',
      label: t('Prerequisites'),
      type: 'textarea',
      rows: 2,
      span: true,
      ph: t('What students already know (lessons, notions)'),
    },
    {
      k: 'objList',
      label: t('Objectives (1–3) and how you check them'),
      type: 'rows',
      span: true,
      cols: [
        { k: 'text', label: t('Objective — students can…'), ph: t('write a while loop with a condition'), w: '1.2fr' },
        { k: 'check', label: t('How I check it'), ph: t('exercise 3.2 handed in, question 2'), w: '1fr' },
      ],
      addLabel: t('Objective'),
    },
    {
      k: 'questions',
      label: t('Prepared questions'),
      type: 'rows',
      span: true,
      cols: [
        { k: 'q', label: t('Question'), area: true, w: '1.2fr' },
        { k: 'a', label: t('Expected answer'), area: true, w: '1fr' },
      ],
      addLabel: t('Question'),
    },
    {
      k: 'hints',
      label: t('Graduated hints (small step first)'),
      type: 'rows',
      span: true,
      cols: [{ k: 'text', label: '', ph: t('Hint 1: which variable must change?') }],
      addLabel: t('Hint'),
    },
    { k: 'bis', label: t('Extra task for fast students (same notion)'), type: 'textarea', rows: 2, span: true },
    {
      k: 'difficulties',
      label: t('Expected difficulties (specific to this notion)'),
      type: 'textarea',
      rows: 3,
      span: true,
      ph: t('One per line'),
    },
    {
      k: 'rationale',
      label: t('Argumentation of the teaching choices'),
      type: 'md',
      rows: 4,
      span: true,
      ph: t('Motivation: … · Learning: … · Differentiation: …'),
    },
    { k: 'feedbackUsed', label: t('Tutor feedback taken into account'), type: 'rulepick', span: true },
  ],
  after: [
    { k: 'aWorked', label: t('What worked'), type: 'textarea', rows: 3 },
    { k: 'aChange', label: t('What to change'), type: 'textarea', rows: 3 },
    { k: 'aFollow', label: t('Students to follow'), type: 'textarea', rows: 2 },
    {
      k: 'aReprise',
      label: t('To take up next lesson (reprise)'),
      type: 'textarea',
      rows: 2,
      hint: t('Shown automatically in the next lesson of this class.'),
    },
    { k: 'notes', label: t('Notes & reflection'), type: 'md', span: true, rows: 4 },
  ],
});

/* above the plan: what the last lesson left to do, your open action points */
function carryHtml(prev, openActions, cls) {
  const carry = [];
  if (prev && (prev.after?.reprise || prev.homework))
    carry.push(
      `<div class="callout info mb-12">${icon('reset', 'sm')}<div class="grow"><strong>${t('From the last lesson')} (${fmtShort(prev.date)})</strong>${prev.after?.reprise ? `<div>${t('To take up')}: ${esc(prev.after.reprise)}</div>` : ''}${prev.homework ? `<div>${t('Homework to check')}: ${esc(mdPlain(prev.homework, 160))}</div>` : ''}</div></div>`,
    );
  if (openActions.length && !nonTeaching(cls))
    carry.push(
      `<div class="callout warn mb-12">${icon('target', 'sm')}<div class="grow"><strong>${t('Your open action points')}</strong>${openActions
        .slice(0, 4)
        .map(a => `<div>• ${esc(a.action.text)}</div>`)
        .join('')}</div></div>`,
    );
  return carry.join('');
}
