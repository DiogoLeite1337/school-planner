/* The lesson editor: the menus “Word”, “…” and “Templates”.
   ed = { base, cls, current(), save(), toLesson(), close() } */

/* what a copy of a lesson must not take along: calendar keys, attendance, the running timer, the group of that day */
const ONE_LESSON_ONLY = [
  'files',
  'icsUid',
  'icsKey',
  'untisKey',
  'importKey',
  'userClassSet',
  'live',
  'taught',
  'participation',
  'movedFrom',
  'planItemId',
  'group',
  'cancelledBy',
  'noMove',
  'updated',
];

function omit(o, keys) {
  const r = { ...o };
  keys.forEach(k => delete r[k]);
  return r;
}

function pick(o, keys) {
  const r = {};
  keys.forEach(k => {
    if (o[k] != null) r[k] = deepClone(o[k]);
  });
  return r;
}

function lessonWordMenu(btn, { current }) {
  const tpls = S.docTemplates.filter(x => x.kind === 'lesson');
  popMenu(
    btn,
    [
      { label: t('Word — built-in layout'), icon: 'file', act: () => exportLessonDocx(current()) },
      ...tpls.map(tp => ({
        label: t('Word — {n}', { n: tp.name }),
        icon: 'file',
        act: () =>
          fillDocxTemplate(tp.fileId, lessonDocCtx(current()), `${classOf(current().classId).name} ${current().date} ${tp.name}`).catch(
            er => toast(errMsg(er)),
          ),
      })),
      ...(tpls.length ? [] : [{ label: t('Use my own F11 template…'), icon: 'upload', act: () => go('settings/templates') }]),
      '-',
      { label: t('Print'), icon: 'print', act: () => printLessonHtml(current()) },
    ],
    { align: 'left' },
  );
}

function lessonMoreMenu(btn, { base, cls, current, save }) {
  popMenu(btn, [
    ...(nonTeaching(cls)
      ? []
      : [
          {
            label: t('Teach mode'),
            icon: 'play',
            act: () => {
              const l = save();
              if (l) startTeach(l.id);
            },
          },
        ]),
    {
      label: t('Duplicate to another date'),
      icon: 'copy',
      act: async () => {
        const dt = await promptBox(t('Copy to date'), addDaysISO(base.date, 7), { type: 'date', ok: t('Duplicate') });
        if (!dt) return;
        const rest = omit(current(), ONE_LESSON_ONLY);
        S.lessons.push({
          ...deepClone(rest),
          id: uid(),
          date: dt,
          slotId: slotsOn(dt).find(sl => sl.classId === rest.classId && sl.start === rest.start)?.id || '',
          status: 'planned',
          attendance: {},
          after: {},
          checked: [],
          observationId: '',
          created: new Date().toISOString(),
        });
        commit();
        toast(t('Lesson duplicated'));
      },
    },
    {
      label: t('Copy to another class or group'),
      icon: 'users',
      act: () => {
        const l = save();
        if (l) openCopyLesson(l, l.id);
      },
    },
    {
      label: t('Does not take place…'),
      icon: 'calendar',
      act: () => cancelLesson(save()),
    },
    {
      label: t('Create hand-in from homework'),
      icon: 'inbox',
      act: () => {
        const d = current();
        if (!d.homework) {
          toast(t('Write the homework first'));
          return;
        }
        openAssignmentForm(null, {
          classId: d.classId,
          title: mdPlain(d.homework, 60),
          description: d.homework,
          assigned: d.date,
          due: addDaysISO(d.date, 7),
        });
      },
    },
    {
      label: t('Save as template'),
      icon: 'layers',
      act: async () => {
        const d = current();
        const name = await promptBox(t('Template name'), d.topic || '');
        if (!name) return;
        S.templates.push({
          id: uid(),
          name,
          ...pick(d, [
            'topic',
            'objectives',
            'phases',
            'activities',
            'resources',
            'homework',
            'objList',
            'questions',
            'hints',
            'bis',
            'difficulties',
            'rationale',
            'goal',
            'prereq',
            'lessonRef',
          ]),
        });
        commit({ render: false });
        toast(t('Template saved'));
      },
    },
  ]);
}

function lessonTemplateMenu(btn, { current, toLesson, close }) {
  popMenu(btn, [
    { title: t('Apply template') },
    ...(S.templates.length
      ? S.templates.map(tp => ({
          label: tp.name,
          act: () => {
            const d = current();
            const merged = { ...d };
            Object.entries(tp).forEach(([k, val]) => {
              if (['id', 'name'].includes(k)) return;
              const cur = merged[k];
              if (cur == null || cur === '' || (Array.isArray(cur) && !cur.length)) merged[k] = deepClone(val);
            });
            if ((tp.objList || []).length || (tp.questions || []).length) merged.full = true;
            const { files, id: _id, ...rest } = merged;
            const l = toLesson();
            Object.assign(l, rest);
            applyAttachments('lesson:' + l.id, l.classId, files);
            close();
            commit();
            openLessonEditor(l.id);
            toast(t('Template applied'));
          },
        }))
      : [{ label: t('No templates yet'), act: () => {} }]),
  ]);
}
