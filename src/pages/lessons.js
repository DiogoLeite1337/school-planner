/* Lesson plans */
let lessonFilter = { q: '', classId: '', status: '', range: 'upcoming' };

PAGES.lessons = {
  title: () => t('Lesson plans'),
  render(root) {
    const f = lessonFilter;
    const today = todayISO();
    let list = [];
    if (f.range === 'upcoming') {
      for (let i = 0; i < 28; i++) occurrencesOn(addDaysISO(today, i), { includeTraining: false }).forEach(o => list.push(o));
    } else list = S.lessons.filter(l => !nonTeaching(classOf(l.classId))).slice();
    if (f.range === 'past') list = list.filter(l => l.date < today);
    list = list.filter(
      l =>
        (!f.classId || l.classId === f.classId) &&
        (!f.status || l.status === f.status) &&
        (!f.q ||
          [l.topic, l.objectives, l.activities, l.notes, l.homework, classOf(l.classId).name]
            .join(' ')
            .toLowerCase()
            .includes(f.q.toLowerCase())),
    );
    list.sort((a, b) =>
      f.range === 'upcoming' ? (a.date + a.start).localeCompare(b.date + b.start) : (b.date + b.start).localeCompare(a.date + a.start),
    );
    const groups = {};
    list.forEach(l => {
      const k = f.range === 'upcoming' ? l.date : l.date.slice(0, 7);
      (groups[k] ||= []).push(l);
    });
    const nVirtual = list.filter(l => l.virtual).length;
    root.innerHTML = `
      <div class="page-head"><div><p class="intro">${f.range === 'upcoming' ? t('Your next four weeks. Dashed = slot from the timetable that has no plan yet.') : t('Everything you planned and taught.')}</p></div>
        <div class="toolbar">${list.length ? pickButton('lesson') : ''}<button class="btn" data-a="manageTemplates">${icon('layers', 'sm')}${t('Templates')}</button><button class="btn primary" data-a="newLessonToday">${icon('plus', 'sm')}${t('Lesson')}</button></div></div>
      <div class="toolbar mb-16">
        <div class="seg">${[
          ['upcoming', t('Upcoming')],
          ['past', t('Past')],
          ['all', t('All')],
        ]
          .map(([k, l]) => `<button class="${f.range === k ? 'on' : ''}" data-a="lessonRange" data-v="${k}">${l}</button>`)
          .join('')}</div>
        <div class="search-input grow" style="max-width:320px">${icon('search', 'sm')}<input type="search" placeholder="${t('Search topics, objectives…')}" value="${esc(f.q)}" data-i="lessonQ" data-key="lessonQ"></div>
        <select class="select-inline" data-c="lessonClass"><option value="">${t('All classes')}</option>${teachingClasses()
          .map(c => `<option value="${c.id}" ${f.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
          .join('')}</select>
        <select class="select-inline" data-c="lessonStatus"><option value="">${t('Any status')}</option>${STATUS()
          .map(([k, l]) => `<option value="${k}" ${f.status === k ? 'selected' : ''}>${l}</option>`)
          .join(
            '',
          )}${f.range === 'upcoming' ? `<option value="virtual" ${f.status === 'virtual' ? 'selected' : ''}>${t('Not planned')}</option>` : ''}</select>
      </div>
      ${f.range === 'upcoming' && nVirtual ? `<div class="callout warn mb-12">${icon('edit', 'sm')}<div>${t('{n} lessons in the next 4 weeks have no plan yet.', { n: nVirtual })}</div></div>` : ''}
      ${
        list.length
          ? '<div class="pair-rows">' +
            Object.entries(groups)
              .map(
                ([k, ls]) =>
                  `<section><div class="section-title">${f.range === 'upcoming' ? `${relDay(k) === fmtShort(k) ? fmtDay(k) : relDay(k) + ' · ' + fmtDay(k)}` : fmtDate(k + '-01', { month: 'long', year: 'numeric' })}</div><div class="card mb-8"><div class="list">${ls
                    .map(l => {
                      const c = classOf(l.classId);
                      const nf = l.virtual ? 0 : filesOf('lesson:' + l.id).length;
                      return `<button class="list-row" data-a="openLesson" data-id="${esc(l.id)}" data-drop="lesson:${esc(l.id)}" ${swipeAttr('lesson', l.id)} ${pickAttr('lesson', l.id)}><span class="bar" style="background:${esc(c.color)};${l.virtual ? 'opacity:.4' : ''}"></span><div style="min-width:64px"><div style="font-weight:650">${f.range === 'upcoming' ? l.start : fmtDate(l.date, { day: 'numeric', month: 'short' })}</div><div class="faint" style="font-size:11.5px">${f.range === 'upcoming' ? l.end : weekdayName(weekdayOf(l.date)) + ' ' + l.start}</div></div><div class="grow"><div class="title ellipsis">${esc(occName(l))} · ${l.topic ? esc(l.topic) : `<span class="faint" style="font-weight:500">${t('no topic')}</span>`}</div><div class="sub ellipsis">${esc(mdPlain(l.objectives || l.activities || '', 120)) || (l.planHint ? t('From the year plan') : '')}</div></div>${nf ? `<span class="faint row gap-4">${icon('clip', 'sm')}${nf}</span>` : ''}${statusBadge(l.status)}</button>`;
                    })
                    .join('')}</div></div></section>`,
              )
              .join('') +
            '</div>'
          : `<div class="card">${emptyState('book', t('No lessons match'), f.range === 'upcoming' && !S.timetable.length ? t('Set up your timetable to see upcoming lessons here.') : '')}</div>`
      }`;
  },
};

A.lessonRange = el => {
  lessonFilter.range = el.dataset.v;
  if (lessonFilter.status === 'virtual' && el.dataset.v !== 'upcoming') lessonFilter.status = '';
  rerender();
};

I.lessonQ = debounce(el => {
  lessonFilter.q = el.value;
  rerender();
}, 200);

C.lessonClass = el => {
  lessonFilter.classId = el.value;
  rerender();
};

C.lessonStatus = el => {
  lessonFilter.status = el.value;
  rerender();
};

A.manageTemplates = () => {
  const draw = () =>
    S.templates.length
      ? `<div class="list card">${S.templates.map(tp => `<div class="list-row click" data-tp="${tp.id}"><div class="grow"><div class="title">${esc(tp.name)}</div><div class="sub ellipsis">${esc(mdPlain(tp.objectives || tp.activities || '', 80))}${tp.phases?.length ? ' · ' + t('{n} phases', { n: tp.phases.length }) : ''}</div></div><button class="icon-btn sm" data-copy aria-label="${t('Duplicate')}">${icon('copy', 'sm')}</button><button class="icon-btn sm" data-del aria-label="${t('Delete')}">${icon('trash', 'sm')}</button></div>`).join('')}</div>`
      : emptyState('layers', t('No templates yet'), t('In any lesson, use “Templates → Save current as template”.'));
  const m = modal({
    title: t('Lesson templates'),
    size: 'sm',
    body: draw(),
    foot: `<button class="btn primary" data-add>${icon('plus', 'sm')}${t('Template')}</button><span class="spacer"></span><button class="btn" data-close>${t('Close')}</button>`,
  });
  const change = fn => {
    fn();
    commit({ render: false });
    m.body.innerHTML = draw();
  };
  const edit = id => {
    m.close();
    openLessonTemplateForm(id);
  };
  $('[data-add]', m.root).onclick = () => edit(null);
  m.body.addEventListener('click', async e => {
    const row = e.target.closest('[data-tp]'),
      tp = row && S.templates.find(x => x.id === row.dataset.tp);
    if (!tp) return;
    if (e.target.closest('[data-copy]'))
      return change(() =>
        S.templates.splice(S.templates.indexOf(tp) + 1, 0, { ...deepClone(tp), id: uid(), name: t('{x} (copy)', { x: tp.name }) }),
      );
    if (!e.target.closest('[data-del]')) return edit(tp.id);
    if (await confirmBox(t('Delete {name}?', { name: `“${tp.name}”` }))) change(() => (S.templates = S.templates.filter(x => x !== tp)));
  });
};

/* what is not shown here (questions, hints …) stays in the template as it was saved from the lesson */
function openLessonTemplateForm(id) {
  const x = id ? S.templates.find(k => k.id === id) : null;
  formModal({
    draftKey: 'lessontpl:' + (id || 'new'),
    title: x ? t('Edit template') : t('New template'),
    size: 'wide',
    fields: [
      { k: 'name', label: t('Template name'), req: true, span: true },
      { k: 'topic', label: t('Topic'), span: true },
      { k: 'objectives', label: t('Learning objectives'), type: 'md', span: true, rows: 3 },
      { k: 'phases', label: t('Lesson phases'), type: 'phases', span: true },
      { k: 'resources', label: t('Materials & resources'), type: 'textarea', rows: 2 },
      { k: 'homework', label: t('Homework'), type: 'textarea', rows: 2 },
      { k: 'activities', label: t('Lesson flow / details'), type: 'md', span: true, rows: 3 },
    ],
    value: x ? { ...x } : { name: '', topic: '', objectives: '', phases: [], resources: '', homework: '', activities: '' },
    onDelete: x
      ? () => {
          withUndo(t('Template deleted'), () => {
            S.templates = S.templates.filter(k => k !== x);
          });
        }
      : null,
    onSave(d) {
      if (x) Object.assign(x, d);
      else S.templates.push({ id: uid(), ...d });
      commit();
      toast(t('Template saved'));
    },
  });
}
