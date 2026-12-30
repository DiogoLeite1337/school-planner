/* What can be done with several entries at once, for each kind of entry (the bar at the bottom, app/select-many.js) */
const PICK_ACTS = {
  task: ids => {
    const list = S.tasks.filter(x => ids.has(x.id)),
      open = list.filter(x => !x.done);
    return [
      open.length && {
        label: t('Done'),
        icon: 'check',
        act: () => withUndo(t('{n} tasks completed', { n: open.length }), () => open.forEach(x => flipTask(x.id))),
      },
      open.length && pickPostpone(open),
      open.length && {
        label: t('Priority'),
        icon: 'flag',
        stay: true,
        act: () => chooseMenu(t('Priority'), TASK_PRIOS(), null, v => pickSet(open, x => (x.priority = v))),
      },
      {
        label: t('Delete'),
        icon: 'trash',
        danger: true,
        act: () =>
          withUndo(t('{n} tasks deleted', { n: list.length }), () => {
            S.tasks = S.tasks.filter(x => !ids.has(x.id));
          }),
      },
    ];
  },
  file: ids => {
    const list = S.files.filter(x => ids.has(x.id));
    return [
      { label: t('Move'), icon: 'folder', stay: true, act: () => moveFiles(list) },
      { label: t('Download'), icon: 'download', act: () => downloadFiles(list) },
      {
        label: t('Delete'),
        icon: 'trash',
        danger: true,
        act: () =>
          withUndo(t('{n} files deleted', { n: list.length }), () => {
            S.files = S.files.filter(x => !ids.has(x.id));
          }),
      },
    ];
  },

  note: ids => {
    const list = pickedOf('note', ids),
      pin = list.some(n => !n.pinned);
    return [
      { label: pin ? t('Pin to top') : t('Unpin'), icon: 'pin', act: () => pickSet(list, n => (n.pinned = pin)) },
      { label: t('Class'), icon: 'users', stay: true, act: () => chooseMenu(t('Class'), classOpts(t('No class'), true), null, v => pickSet(list, n => Object.assign(n, { classId: v, studentId: '' }))) },
      { label: t('Delete'), icon: 'trash', danger: true, act: () => deleteNotes(list) },
    ]; // prettier-ignore
  },

  assign: ids => {
    const list = pickedOf('assign', ids),
      open = list.filter(a => !a.closed);
    return [
      open.length && { label: t('Close'), icon: 'check', act: () => pickSet(open, a => (a.closed = true)) },
      !open.length && { label: t('Reopen'), icon: 'refresh', act: () => pickSet(list, a => (a.closed = false)) },
      open.length && pickPostpone(open),
      { label: t('Delete'), icon: 'trash', danger: true, act: () => deleteAssignments(list) },
    ];
  },

  student: ids => {
    const list = pickedOf('student', ids),
      mails = list.map(s => s.email).filter(Boolean);
    return [
      { label: t('Group'), icon: 'users', stay: true, act: () => chooseGroup(list) },
      { label: t('Copy names'), icon: 'copy', act: () => copyText(list.map(s => s.name).join('\n')) },
      mails.length && { label: t('E-mail'), icon: 'mail', act: () => copyText(mails.join('; ')) },
      { label: t('Delete'), icon: 'trash', danger: true, act: () => deleteStudents(list) },
    ];
  },

  /* lessons that are not written yet can be called off or done; only written ones can be deleted */
  lesson: ids => {
    const list = [...ids].map(findOccurrence).filter(Boolean),
      today = todayISO(),
      live = list.filter(o => !['done', 'cancelled'].includes(o.status)),
      past = live.filter(o => o.date <= today),
      real = list.filter(o => !o.virtual);
    const each = (l, fn) => () =>
      withUndo(t('{n} lessons changed', { n: l.length }), () => l.forEach(o => fn(o.virtual ? materialize(o) : o)));
    return [
      past.length && { label: t('Done'), icon: 'check', act: each(past, l => (l.status = 'done')) },
      real.length && {
        label: t('Delete'),
        icon: 'trash',
        danger: true,
        act: async () => {
          if (!(await confirmBox(t('Delete {n} lessons with everything written in them? The slots of the timetable stay.', { n: real.length })))) return;
          const gone = new Set(real.map(l => l.id));
          withUndo(t('{n} lessons deleted', { n: real.length }), () => {
            S.lessons = S.lessons.filter(l => !gone.has(l.id));
          });
        },
      },
    ]; // prettier-ignore
  },

  plan: ids => {
    const plan = S.plans.find(p => (p.items || []).some(i => ids.has(i.id)));
    if (!plan) return [];
    const list = plan.items.filter(i => ids.has(i.id)),
      open = list.some(i => !i.done);
    return [
      { label: open ? t('Done') : t('Not done'), icon: open ? 'check' : 'refresh', act: () => pickSet(list, i => (i.done = open)) },
      { label: t('Type'), icon: 'flag', stay: true, act: () => chooseMenu(t('Type'), KINDS(), null, v => pickSet(list, i => (i.kind = v))) },
      { label: t('Delete'), icon: 'trash', danger: true, act: () => deletePlanItems(plan, [...ids]) },
    ]; // prettier-ignore
  },

  doc: ids => {
    const list = pickedOf('doc', ids);
    return [
      { label: t('Status'), icon: 'checkcircle', stay: true, act: () => chooseMenu(t('Status'), DOSSIER_STATUS(), null, v => (setDocStatus(list, v), pickEnd())) },
      pickPostpone(list),
      { label: t('Delete'), icon: 'trash', danger: true, act: () => deleteDocs(list) },
    ]; // prettier-ignore
  },

  day: ids => [{ label: t('Delete'), icon: 'trash', danger: true, act: () => deleteDays(pickedOf('day', ids)) }],
  review: ids => [{ label: t('Delete'), icon: 'trash', danger: true, act: () => deleteReviews(pickedOf('review', ids)) }],
  snap: ids => [{ label: t('Delete'), icon: 'trash', danger: true, act: () => deleteVersions([...ids]) }],
};

/* where the entries of a kind are; lessons, topics and versions are not simply a list of the data */
const PICK_THERE = {
  task: () => S.tasks,
  file: () => S.files,
  note: () => S.notes,
  assign: () => S.assignments,
  student: () => S.students,
  doc: () => S.dossier,
  day: () => S.customDays,
  review: () => S.reviews,
};

const pickedOf = (kind, ids) => PICK_THERE[kind]().filter(x => ids.has(x.id));

/* changes all of them in one step, and the selection is over */
function pickSet(list, fn) {
  withUndo(t('{n} changed', { n: list.length }), () => list.forEach(fn));
  pickEnd();
}

const pickPostpone = list => ({
  label: t('Postpone'),
  icon: 'clock',
  stay: true,
  act: () =>
    postponeMenu(t('{n} selected', { n: list.length }), d => {
      list.forEach(x => (x.due = d));
      pickEnd();
    }),
});

/* what is left empty stays as it is */
function moveFiles(list) {
  const same = '=';
  formModal({
    title: t('Move {n} files', { n: list.length }),
    size: 'sm',
    fields: [
      { k: 'classId', label: t('Class'), type: 'select', opts: () => [[same, t('Leave as it is')], ...classOpts(t('No class'), true)] },
      {
        k: 'folder',
        label: t('Folder'),
        type: 'select',
        opts: () => [
          [same, t('Leave as it is')],
          ['', t('No folder')],
          ...[...new Set([...S.folders, ...S.files.map(f => f.folder).filter(Boolean)])].sort().map(f => [f, t(f)]),
        ],
      },
    ],
    value: { classId: same, folder: same },
    submit: t('Move'),
    onSave(v) {
      withUndo(t('{n} files moved', { n: list.length }), () =>
        list.forEach(f => {
          if (v.classId !== same) f.classId = v.classId;
          if (v.folder !== same) f.folder = v.folder;
        }),
      );
      pickEnd();
    },
  });
}

/* one file as it is, several as .zip; files with the same name get a number */
async function downloadFiles(list) {
  if (list.length === 1) return downloadBlob(await getBlob(list[0].id), list[0].name);
  const used = new Set(),
    out = [];
  let gone = 0;
  for (const f of list) {
    const b = await getBlob(f.id);
    if (!b) {
      gone++;
      continue;
    }
    let name = f.name;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = f.name.replace(/(\.[^.]*)?$/, ` (${i})$1`);
    used.add(name.toLowerCase());
    out.push({ name, data: new Uint8Array(await b.arrayBuffer()) });
  }
  if (gone) toast(t('{n} files could not be read.', { n: gone }));
  if (out.length) await downloadBlob(zipStore(out), `${t('Files')} ${todayISO()}.zip`);
}
