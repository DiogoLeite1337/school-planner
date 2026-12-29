/* Computer: the right mouse button on a lesson, test, task, file or class shows what can be done with it.
   (Rows that can be swiped have their two actions in touch/mouse-touchpad.js; what stands here comes first.) */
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
      route.page === 'tasks' && { label: t('Select several'), icon: 'checkcircle', act: () => pickStart('task', id) },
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
    ];
  },
};

/* what the element under the mouse stands for */
function contextOf(el) {
  const x = el.closest?.('[data-a="openLesson"],[data-a="openExamEv"],[data-a="openTask"],.task[data-swipe],.file-card,.class-card');
  if (!x) return null;
  if (x.matches('.class-card')) return ['class', (x.getAttribute('href') || '').split('/').pop()];
  if (x.matches('.file-card')) return ['file', x.dataset.id];
  if (x.dataset.a === 'openLesson') return ['lesson', x.dataset.id];
  if (x.dataset.a === 'openExamEv') return ['exam', x.dataset.id];
  return ['task', x.dataset.id || x.dataset.swipe.slice(5)];
}

/* true = shown (or nothing to show here, but the menu of the browser would only confuse) */
function contextShow(e) {
  if (TOUCH_ONLY || e.shiftKey || modalStack.length || e.target.closest?.('input,textarea,[contenteditable]')) return false;
  if (String(getSelection() || '').trim()) return false; // selected text: copy it
  const of = contextOf(e.target),
    list = of && CONTEXT[of[0]](of[1]);
  if (!list) {
    /* the app is not a web page: “Back” and “Reload” do not belong into it */
    if (IS_APP_DESKTOP && !e.target.closest?.('img,svg,canvas,iframe')) e.preventDefault();
    return false;
  }
  e.preventDefault();
  rowQuickHide();
  const at = { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY };
  /* no line twice, none at the beginning or the end */
  const items = list.filter(Boolean).filter((x, i, a) => x !== '-' || (a[i - 1] && a[i - 1] !== '-' && a[i + 1]));
  popMenu(
    { getBoundingClientRect: () => at },
    items.map(x => (x.act ? { ...x, act: () => setTimeout(() => runQuick(x, at), 0) } : x)),
    { align: 'left' },
  );
  return true;
}
