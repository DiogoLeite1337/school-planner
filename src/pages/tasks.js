/* Tasks */
function taskRow(x, compact = false) {
  const c = x.classId ? classOf(x.classId) : null;
  const dc = dueClass(x.due, x.done);
  const cl = x.checklist || [];
  const cd = cl.filter(k => k.done).length;
  const cat = TASK_CATS().find(k => k[0] === x.category);
  return `<div class="task ${x.done ? 'done' : ''}" ${swipeAttr('task', x.id)}${compact ? '' : ' ' + pickAttr('task', x.id)}><span class="prio ${x.priority}"></span><button class="check" data-a="toggleTask" data-id="${x.id}" aria-label="${t('Done')}">${icon('check', 'sm')}</button><div class="grow" style="min-width:0"><div class="title ${compact ? 'ellipsis' : ''}" data-a="openTask" data-id="${x.id}">${esc(x.title)}</div><div class="meta">${x.due ? `<span class="when ${dc}">${icon('calendar', 'sm')} ${relDay(x.due)}${x.dueTime ? ' ' + x.dueTime : ''}</span>` : ''}${c ? `<span>${classTag(x.classId)}</span>` : ''}${!compact && cat && x.category !== 'other' ? `<span>${esc(cat[1])}</span>` : ''}${cl.length ? `<span>☑ ${cd}/${cl.length}</span>` : ''}${x.repeat ? `<span>${icon('refresh', 'sm')}</span>` : ''}${!compact && x.notes ? `<span>${icon('note', 'sm')}</span>` : ''}</div></div></div>`;
}

let taskFilter = { cat: '', classId: '', showDone: false, all: {} };

/* long groups show their first 40 tasks (a full year can have hundreds overdue) — the rest on request */
const TASK_CAP = 40;

PAGES.tasks = {
  title: () => t('Tasks'),
  render(root) {
    const f = taskFilter;
    const today = todayISO();
    const wkEnd = iso(addDays(startOfWeek(today), 6));
    const all = S.tasks.filter(x => (!f.cat || x.category === f.cat) && (!f.classId || x.classId === f.classId));
    const open = all.filter(x => !x.done);
    const sortFn = (a, b) =>
      (a.due || '9999').localeCompare(b.due || '9999') ||
      { high: 0, medium: 1, low: 2 }[a.priority] - { high: 0, medium: 1, low: 2 }[b.priority];
    const groups = [
      [t('Overdue'), open.filter(x => x.due && x.due < today), 'danger'],
      [t('Today'), open.filter(x => x.due === today), ''],
      [t('This week'), open.filter(x => x.due > today && x.due <= wkEnd), ''],
      [t('Later'), open.filter(x => x.due > wkEnd), ''],
      [t('No date'), open.filter(x => !x.due), ''],
    ];
    const done = all.filter(x => x.done).sort(by('doneAt', -1));
    root.innerHTML = `
      <div class="card mb-16"><form class="quick-add" data-qtask style="border-bottom:0"><input placeholder="${TOUCH_ONLY ? t('New task — e.g. “Correct tests #3GIG fri !high”') : t('Type a task and press Enter — try “Correct tests #3GIG fri !high”')}" data-key="qtask2" aria-label="${t('Task')}"><button class="btn primary" type="submit" aria-label="${t('Add')}">${icon('plus', 'sm')}<span class="hide-xs">${t('Add')}</span></button></form></div>
      <div class="row wrap mb-16 task-bar"><span class="grow task-count">${t('{n} open', { n: open.length })}${groups[0][1].length ? ` · <span style="color:var(--danger-text);font-weight:600">${t('{n} overdue', { n: groups[0][1].length })}</span>` : ''}</span><select class="select-inline" data-c="taskCat" aria-label="${t('Category')}"><option value="">${t('All categories')}</option>${TASK_CATS()
        .map(([k, l]) => `<option value="${k}" ${f.cat === k ? 'selected' : ''}>${esc(l)}</option>`)
        .join(
          '',
        )}</select><select class="select-inline" data-c="taskClass" aria-label="${t('Class')}"><option value="">${t('All classes')}</option>${S.classes
        .filter(c => !c.archived)
        .map(c => `<option value="${c.id}" ${f.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
        .join(
          '',
        )}</select><div class="task-btns">${all.length ? `<button class="btn" data-a="pickStart" data-kind="task" title="${TOUCH_ONLY ? t('Select several') : t('Select several (Ctrl or Shift and a click)')}">${icon('checkcircle', 'sm')}<span>${t('Select')}</span></button>` : ''}<button class="btn" data-a="newTask">${icon('edit', 'sm')}${t('With details')}</button></div></div>
      <div class="split"><div>${
        groups
          .filter(g => g[1].length)
          .map(([label, items, cls]) => {
            const full = f.all[label] || items.length <= TASK_CAP + 10;
            const shown = items.sort(sortFn).slice(0, full ? undefined : TASK_CAP);
            return `<div class="section-title" style="${cls ? 'color:var(--danger-text)' : ''}">${label} <span class="badge">${items.length}</span></div><div class="card mb-8">${shown.map(x => taskRow(x)).join('')}${full ? '' : `<button class="btn ghost sm" style="margin:8px 12px" data-a="taskShowAll" data-g="${esc(label)}">${t('Show all {n}', { n: items.length })}</button>`}</div>`;
          })
          .join('') || `<div class="card">${emptyState('checkcircle', t('All clear'), t('No open tasks. Nice.'))}</div>`
      }</div>
      <div>${(() => {
        const auto = stageDueItems(21);
        return auto.length
          ? `<div class="section-title">${t('From tests & stage')} <span class="badge">${auto.length}</span></div><div class="card mb-8"><div class="list">${(f.all.__auto || auto.length <= 8 ? auto : auto.slice(0, 6)).map(dueRow).join('')}</div>${f.all.__auto || auto.length <= 8 ? '' : `<button class="btn ghost sm" style="margin:8px 12px" data-a="taskShowAll" data-g="__auto">${t('Show all {n}', { n: auto.length })}</button>`}</div>`
          : '';
      })()}
      ${
        done.length
          ? `<div class="section-title"><button class="btn sm ghost" data-a="toggleDone">${icon(f.showDone ? 'down' : 'right', 'sm')}${t('Completed')} (${done.length})</button>${f.showDone ? `<button class="btn sm ghost" data-a="clearDone">${t('Clear completed')}</button>` : ''}</div>${
              f.showDone
                ? `<div class="card">${done
                    .slice(0, 100)
                    .map(x => taskRow(x))
                    .join('')}</div>`
                : ''
            }`
          : ''
      }</div></div>`;
    swipeTip(root);
    $('[data-qtask]', root).onsubmit = e => {
      e.preventDefault();
      const inp = $('input', e.target);
      const v = inp.value.trim();
      if (!v) return;
      const p = parseQuickTask(v);
      S.tasks.push({
        id: uid(),
        done: false,
        created: new Date().toISOString(),
        category: f.cat || 'other',
        checklist: [],
        notes: '',
        classId: f.classId || '',
        ...p,
      });
      inp.value = '';
      commit();
      toast(p.due ? t('Task added for {d}', { d: relDay(p.due) }) : t('Task added'));
    };
  },
};

A.newTask = () => openTaskForm(null, { classId: taskFilter.classId, category: taskFilter.cat || 'prep' });

C.taskCat = el => {
  taskFilter.cat = el.value;
  rerender();
};

C.taskClass = el => {
  taskFilter.classId = el.value;
  rerender();
};

A.taskShowAll = el => {
  taskFilter.all[el.dataset.g] = true;
  rerender();
};

A.toggleDone = () => {
  taskFilter.showDone = !taskFilter.showDone;
  rerender();
};

A.clearDone = async () => {
  if (!(await confirmBox(t('Delete all completed tasks?')))) return;
  withUndo(t('Completed tasks cleared'), () => {
    S.tasks = S.tasks.filter(x => !x.done);
  });
};
