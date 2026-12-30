/* What can be done with a lesson, test, task, file or class: the right mouse button on the computer, holding it on the phone
   (touch/long-press-menu.js). The other kinds of entries are in app/entry-menus.js. */
const CONTEXT = {
  lesson(id) {
    const o = findOccurrence(id);
    if (!o) return null;
    const c = classOf(o.classId),
      today = todayISO(),
      teach = !nonTeaching(c),
      off = o.status === 'cancelled',
      open = !off && o.status !== 'done';
    const d = { dataset: { id } };
    return [
      { title: `${lessonName(o)} · ${fmtDay(o.date)} ${o.start}` },
      { label: o.virtual && teach ? t('Plan it') : t('Open'), icon: 'edit', act: () => openLessonEditor(o.id) },
      teach && open && o.date === today && { label: t('Teach mode'), icon: 'play', act: () => startTeach(o.id) },
      teach && open && o.date <= today && { label: t('Mark as done'), icon: 'check', act: () => A.quickDone(d) },
      teach && open && o.date <= today && { label: t('After the lesson') + ' …', icon: 'note', act: () => A.closeLesson(d) },
      '-',
      teach && isPrepared(o) && { label: t('Copy to another class or group'), icon: 'copy', act: () => openCopyLesson(o, o.id) },
      open && { label: t('Move') + ' …', icon: 'calendar', act: () => openMoveForm(o) },
      teach && open && { label: t('Does not take place…'), icon: 'x', act: () => cancelLesson(o) },
      off && {
        label: t('Takes place after all'),
        icon: 'refresh',
        act: () => withUndo(t('Takes place after all'), () => uncancelLesson(o)),
      },
      ...(teach
        ? [
            '-',
            {
              label: t('New test on this day'),
              icon: 'award',
              act: () => openExamForm(null, { classId: o.classId, date: o.date, start: o.start }),
            },
            { label: t('New task for {c}', { c: c.name }), icon: 'tasks', act: () => openTaskForm(null, { classId: o.classId }) },
            { label: t('Open {c}', { c: c.name }), icon: 'users', act: () => go('class/' + c.id) },
          ]
        : []),
    ];
  },
  exam(id) {
    const e = S.exams.find(x => x.id === id);
    if (!e) return null;
    const at = `grades/${e.classId}/exam/${e.id}`;
    return [
      { title: `${classOf(e.classId).name} · ${e.title}` },
      { label: t('Enter marks'), icon: 'award', act: () => go(at) },
      { label: t('Barème'), icon: 'list', act: () => go(at + '/bareme') },
      { label: t('Edit test'), icon: 'edit', act: () => openExamForm(e.id) },
      e.date && { label: t('Move') + ' …', icon: 'calendar', act: () => openMoveForm(e, true) },
      { label: t('Duplicate'), icon: 'copy', act: () => copyExam(e) },
      '-',
      { label: t('Delete'), icon: 'trash', danger: true, act: () => deleteExam(e) },
    ];
  },
  task(id) {
    const x = S.tasks.find(k => k.id === id),
      a = ROW_SWIPE.task(id);
    if (!x) return null;
    return [
      { title: x.title },
      { label: a.right.label, icon: a.right.icon, act: a.right.act },
      !x.done && { label: a.left.label + ' …', icon: 'clock', act: a.left.act },
      { label: t('Open'), icon: 'edit', act: () => openTaskForm(id) },
      !x.done && {
        label: `${t('Priority')} …`,
        icon: 'flag',
        act: () => chooseMenu(t('Priority'), TASK_PRIOS(), x.priority, v => withUndo(t('Task saved'), () => (x.priority = v))),
      },
      { label: `${t('Class')} …`, icon: 'users', act: () => pickClassFor(x.classId, v => (x.classId = v)) },
      pickLine('task', id),
      '-',
      {
        label: t('Delete'),
        icon: 'trash',
        danger: true,
        act: () =>
          withUndo(t('Task deleted'), () => {
            S.tasks = S.tasks.filter(k => k.id !== id);
          }),
      },
    ];
  },
  file: id => fileMenuItems(S.files.find(x => x.id === id)),
  class(id) {
    const c = S.classes.find(x => x.id === id);
    if (!c) return null;
    const marks = !nonTeaching(c);
    return [
      { title: c.name },
      { label: t('Open'), icon: 'users', act: () => go('class/' + id) },
      marks && { label: t('Gradebook'), icon: 'award', act: () => go('grades/' + id) },
      marks && !pageHidden('plans') && { label: t('Year plan'), icon: 'map', act: () => go('plans/' + id) },
      { label: t('Files'), icon: 'folder', act: () => go('files/class:' + id) },
      '-',
      { label: t('Edit'), icon: 'edit', act: () => openClassForm(id) },
      !c.training && {
        label: c.archived ? t('Take out of the archive') : t('Archive'),
        icon: 'inbox',
        act: () => withUndo(c.archived ? t('Class is back') : t('Class archived'), () => (c.archived = !c.archived)),
      },
    ];
  },
};

/* “Select several”, where the rows of this page can be selected */
const pickLine = (kind, id) =>
  !!$(`#view [data-pick^="${kind}:"]`) && { label: t('Select several'), icon: 'checkcircle', act: () => pickStart(kind, id) };

const pickClassFor = (now, set) =>
  chooseMenu(t('Class'), classOpts(t('No class'), true), now || '', v => withUndo(t('Saved'), () => set(v)));

/* what an element stands for, by what a click on it does */
const ENTRY_OF = {
  openLesson: 'lesson',
  openExamEv: 'exam',
  gbOpenExamAny: 'exam',
  openTask: 'task',
  openNote: 'note',
  openAssign: 'assign',
  openStudent: 'student',
  openFileCard: 'file',
  openTrainingEv: 'training',
  obsEdit: 'training',
  editCustomDay: 'day',
  openCouncil: 'council',
  editSlot: 'slot',
  docEdit: 'doc',
  ruleEdit: 'rule',
  editSubject: 'subject',
  editClass: 'class',
};
const ENTRY_SWIPE = { step: 'exam', f11: 'training' };

/* → [kind, id] of the entry an element belongs to, or null. data-entry="kind:id" says it directly */
function contextOf(el) {
  for (let x = el.closest?.('[data-entry],[data-swipe],[data-a]'); x; x = x.parentElement?.closest('[data-entry],[data-swipe],[data-a]')) {
    const { entry, swipe, a, id } = x.dataset;
    if (entry) return cutKind(entry);
    if (swipe) {
      const [k, i] = cutKind(swipe);
      if (CONTEXT[ENTRY_SWIPE[k] || k]) return [ENTRY_SWIPE[k] || k, k === 'step' ? i.split('|')[0] : i];
    }
    if (a && id && ENTRY_OF[a]) return [ENTRY_OF[a], id];
  }
  return null;
}

const cutKind = s => [s.slice(0, s.indexOf(':')), s.slice(s.indexOf(':') + 1)];

/* the menu of an entry at a place on the screen; false when there is nothing to show */
function entryMenu(el, x, y) {
  const of = contextOf(el),
    list = of && CONTEXT[of[0]]?.(of[1]);
  if (!list) return false;
  rowQuickHide();
  const at = { left: x, right: x, top: y, bottom: y };
  popMenu({ getBoundingClientRect: () => at }, menuLines(list, at), { align: 'left' });
  return true;
}

/* no line twice, none at the beginning or the end; a second menu (“Priority …”) opens at the same place */
function menuLines(list, at) {
  return list
    .filter(Boolean)
    .filter((x, i, a) => x !== '-' || (a[i - 1] && a[i - 1] !== '-' && !a[i - 1].title && a[i + 1]))
    .map(x => (x.act ? { ...x, act: () => setTimeout(() => (at ? runQuick(x, at) : x.act()), 0) } : x));
}

/* the “…” button of a row */
A.entryMenu = (el, e) => {
  e?.stopPropagation?.();
  const [kind, id] = cutKind(el.dataset.entry),
    list = CONTEXT[kind]?.(id);
  if (list) popMenu(el, menuLines(list, el.getBoundingClientRect()));
};

/* one of several values: chooseMenu(t('Priority'), [['high', t('High')] …], x.priority, v => …) */
function chooseMenu(title, opts, now, set) {
  popMenu(
    quickAt || document.body,
    [{ title }, ...opts.map(([v, label]) => ({ label, icon: v === now ? 'check' : 'circle', on: v === now, act: () => set(v) }))],
    {
      align: 'left',
    },
  );
}

/* true = shown (or nothing to show here, but the menu of the browser would only confuse) */
function contextShow(e) {
  if (TOUCH_ONLY || e.shiftKey || modalStack.length || e.target.closest?.('input,textarea,[contenteditable]')) return false;
  if (String(getSelection() || '').trim()) return false; // selected text: copy it
  if (entryMenu(e.target, e.clientX, e.clientY)) {
    e.preventDefault();
    return true;
  }
  /* the app is not a web page: “Back” and “Reload” do not belong into it */
  if (IS_APP_DESKTOP && !e.target.closest?.('img,svg,canvas,iframe')) e.preventDefault();
  return false;
}
