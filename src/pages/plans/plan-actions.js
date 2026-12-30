/* Year plans: entries, shifting, taking over into lessons */
A.planAddItem = el => openPlanItem(el.dataset.id, null);

function openPlanItem(cid, itemId) {
  const plan = planFor(cid);
  const it = itemId ? plan.items.find(i => i.id === itemId) : null;
  formModal({
    title: it ? t('Edit topic') : t('New topic'),
    fields: [
      { k: 'topic', label: t('Topic'), req: true, span: true },
      { k: 'date', label: t('Date'), type: 'date' },
      { k: 'kind', label: t('Type'), type: 'select', opts: KINDS },
      { k: 'hours', label: t('Lessons'), type: 'number', min: 0, step: 0.5 },
      { k: 'done', label: t('Done'), type: 'check' },
      { k: 'notes', label: t('Notes'), type: 'textarea', rows: 2, span: true },
    ],
    value: it ? { ...it } : { topic: '', date: '', kind: 'lesson', hours: '', done: false, notes: '' },
    onDelete: it ? () => deletePlanItems(plan, [it.id]) : null,
    onSave(d) {
      if (it) Object.assign(it, d);
      else plan.items.push({ id: uid(), section: '', ...d });
      commit();
    },
  });
}

A.planItemMenu = el => popMenu(el, menuLines(planItemLines(el.dataset.cid, el.dataset.id)));

function planItemLines(cid, id) {
  const plan = planFor(cid),
    it = plan.items.find(i => i.id === id);
  return [
    { label: t('Edit'), icon: 'edit', act: () => openPlanItem(cid, id) },
    it.date && {
      label: t('Open / plan this lesson'),
      icon: 'book',
      act: () => {
        const o = occurrencesOn(it.date).find(x => x.classId === cid);
        if (o) openLessonEditor(o.id);
        else openLessonEditor(null, { classId: cid, date: it.date });
      },
    },
    { label: `${t('Type')} …`, icon: 'flag', act: () => chooseMenu(t('Type'), KINDS(), it.kind || 'lesson', v => withUndo(t('Saved'), () => (it.kind = v))) },
    {
      label: t('Insert topic after'),
      icon: 'plus',
      act: () => {
        const x = { id: uid(), topic: '', date: it.date || '', kind: 'lesson', hours: '', done: false, notes: '' };
        withUndo(t('Topic added'), () => plan.items.splice(plan.items.indexOf(it) + 1, 0, x));
        $(`[data-pi-topic="${x.id}"]`)?.focus();
      },
    },
    { label: t('Duplicate'), icon: 'copy', act: () => withUndo(t('Topic duplicated'), () => plan.items.splice(plan.items.indexOf(it) + 1, 0, { ...deepClone(it), id: uid(), done: false })) },
    it.date && { label: t('Shift from here…'), icon: 'arrowR', act: () => openShift(cid, it.date) },
    pickLine('plan', id),
    ...withDelete('', () => deletePlanItems(plan, [id])),
  ]; // prettier-ignore
}

function deletePlanItems(plan, ids) {
  const gone = new Set(ids);
  withUndo(ids.length === 1 ? t('Topic deleted') : t('{n} topics deleted', { n: ids.length }), () => {
    plan.items = plan.items.filter(i => !gone.has(i.id));
  });
}

A.planShift = el =>
  openShift(
    el.dataset.id,
    planProgress(planFor(el.dataset.id)).behind
      ? planFor(el.dataset.id)
          .items.filter(i => i.date && !i.done && i.date < todayISO())
          .sort(by('date'))[0]?.date
      : todayISO(),
  );

function openShift(cid, from) {
  formModal({
    title: t('Shift the plan'),
    sub: t(
      'Moves every topic from this date on by a number of lessons, following your timetable and skipping holidays. Use it when a lesson was cancelled or you need more time.',
    ),
    fields: [
      { k: 'from', label: t('From date'), type: 'date', req: true },
      { k: 'n', label: t('Lessons (+ later / − earlier)'), type: 'number', step: 1, req: true },
    ],
    value: { from: from || todayISO(), n: 1 },
    submit: t('Shift'),
    onSave(d) {
      const plan = planFor(cid);
      const y = getActiveYear();
      const n = Math.round(+d.n || 0);
      if (!n) return;
      const dates = [
        ...new Set(
          lessonDates(cid, addDaysISO(d.from, -120) > y.start ? addDaysISO(d.from, -120) : y.start, addDaysISO(y.end, 0)).map(o => o.date),
        ),
      ];
      if (!dates.length) {
        toast(t('No timetable lessons for this class'));
        return false;
      }
      let overflow = 0;
      withUndo(t('Plan shifted'), () => {
        plan.items
          .filter(i => i.date && i.date >= d.from)
          .forEach(i => {
            let idx = dates.findIndex(x => x >= i.date);
            if (idx < 0) idx = dates.length - 1;
            const ni = idx + n;
            if (ni >= dates.length) {
              i.date = '';
              overflow++;
            } else {
              i.date = dates[Math.max(0, ni)];
            }
          });
      });
      if (overflow) toast(t('{n} topics no longer fit before the end of the year (date cleared).', { n: overflow }));
    },
  });
}

A.planMore = el => {
  const cid = el.dataset.id;
  const plan = planFor(cid);
  popMenu(el, [
    { label: t('Copy topics into my lessons'), icon: 'book', act: () => syncPlanToLessons(cid) },
    {
      label: t('Put undated topics onto lessons'),
      icon: 'calendar',
      act: () => {
        const n = scheduleUndated(plan, planStart());
        commit();
        toast(t('{n} topics scheduled', { n }));
      },
    },
    { label: t('Shift plan…'), icon: 'arrowR', act: () => openShift(cid, todayISO()) },
    {
      label: t('Add missing lesson dates'),
      icon: 'plus',
      act: () => {
        const y = getActiveYear();
        const have = new Set(plan.items.map(i => i.date));
        let n = 0;
        [...new Set(lessonDates(cid, y.start, y.end).map(o => o.date))].forEach(dd => {
          if (!have.has(dd)) {
            plan.items.push({ id: uid(), date: dd, topic: '', kind: 'lesson', hours: '', done: false, notes: '' });
            n++;
          }
        });
        commit();
        toast(t('{n} dates added', { n }));
      },
    },
    '-',
    {
      label: t('Export to Excel'),
      icon: 'download',
      act: () =>
        exportRows(
          [
            [t('Date'), t('Week'), t('Topic'), t('Type'), t('Lessons'), t('Done'), t('Notes')],
            ...plan.items
              .slice()
              .sort(by(i => i.date || '9999'))
              .map(i => [
                i.date ? fmtDate(i.date, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
                i.date ? isoWeek(i.date) : '',
                i.topic,
                (KINDS().find(k => k[0] === i.kind) || ['', ''])[1],
                i.hours,
                i.done ? '✓' : '',
                i.notes || '',
              ]),
          ],
          `${classOf(cid).name}-year-plan`,
          classOf(cid).name,
        ),
    },
    { label: t('Replace with another file'), icon: 'upload', act: () => A.planImport({ dataset: { id: cid } }) },
    {
      label: t('Rename'),
      icon: 'edit',
      act: async () => {
        const n = await promptBox(t('Plan name'), plan.title);
        if (n) {
          plan.title = n;
          commit();
        }
      },
    },
    '-',
    {
      label: t('Delete plan'),
      icon: 'trash',
      danger: true,
      act: async () => {
        if (await confirmBox(t('Delete the year plan of {c}?', { c: classOf(cid).name })))
          withUndo(t('Plan deleted'), () => {
            S.plans = S.plans.filter(p => p !== plan);
          });
      },
    },
  ]);
};

function syncPlanToLessons(cid) {
  const plan = planFor(cid);
  const today = todayISO();
  let n = 0;
  /* two lessons and two topics on one day: each lesson gets its own; one topic goes to both */
  const days = new Map();
  plan.items.filter(i => i.date && i.date >= today && i.topic).forEach(i => days.set(i.date, [...(days.get(i.date) || []), i])); // prettier-ignore
  days.forEach((items, date) => {
    occurrencesOn(date)
      .filter(o => o.classId === cid && o.status !== 'cancelled')
      .forEach((o, k) => {
        const i = items[Math.min(k, items.length - 1)];
        if (o.virtual) {
          const l = materialize(o);
          l.topic = i.topic;
          l.planItemId = i.id;
          n++;
        } else if (!o.topic) {
          o.topic = i.topic;
          o.planItemId = i.id;
          n++;
        }
      });
  });
  commit();
  toast(t('{n} lessons got their topic from the plan', { n }));
}

/* topics without a date go onto lessons from today on, or from the first day of a year that has not begun */
const planStart = () => (todayISO() > getActiveYear().start ? todayISO() : getActiveYear().start);

A.planUndated = el => {
  const plan = planFor(el.dataset.id);
  let n = 0;
  withUndo(
    () => t('{n} topics scheduled', { n }),
    () => (n = scheduleUndated(plan, planStart())),
  );
};
