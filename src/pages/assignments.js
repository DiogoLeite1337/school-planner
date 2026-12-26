/* Hand-ins */
function assignRow(a) {
  const sts = studentsOf(a.classId);
  const n = sts.length;
  const inN = sts.filter(s => ['submitted', 'late', 'excused'].includes(a.submissions[s.id]?.status)).length;
  const dc = a.closed ? '' : dueClass(a.due);
  return `<button class="list-row" data-a="openAssign" data-id="${a.id}" data-drop="assign:${a.id}"><span class="bar" style="background:${esc(classOf(a.classId).color)}"></span><div class="grow"><div class="title ellipsis">${esc(a.title)}</div><div class="sub">${esc(classOf(a.classId).name)} · ${inN}/${n} ${t('handed in')}</div><div class="progress thin mt-8" style="max-width:220px"><span style="width:${n ? (inN / n) * 100 : 0}%;background:var(--ok)"></span></div></div><div class="when ${dc}">${a.closed ? `<span class="badge">${t('Closed')}</span>` : relDay(a.due)}</div></button>`;
}

let assignFilter = { classId: '', show: 'open' };

PAGES.assignments = {
  title: () => t('Hand-ins'),
  render(root) {
    const f = assignFilter;
    let list = S.assignments.filter(a => !f.classId || a.classId === f.classId);
    if (f.show === 'open') list = list.filter(a => !a.closed);
    else if (f.show === 'closed') list = list.filter(a => a.closed);
    list.sort(by('due', f.show === 'closed' ? -1 : 1));
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Homework, projects and documents — see at a glance who handed in.')}</p></div><div class="toolbar"><button class="btn primary" data-a="newAssign">${icon('plus', 'sm')}${t('Hand-in')}</button></div></div>
      <div class="toolbar mb-16"><div class="seg">${[
        ['open', t('Pending')],
        ['closed', t('Closed')],
        ['all', t('All')],
      ]
        .map(([k, l]) => `<button class="${f.show === k ? 'on' : ''}" data-a="assignShow" data-v="${k}">${l}</button>`)
        .join('')}</div><select class="select-inline" data-c="assignClass"><option value="">${t('All classes')}</option>${teachingClasses()
        .map(c => `<option value="${c.id}" ${f.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
        .join('')}</select></div>
      ${list.length ? `<div class="card"><div class="list">${list.map(a => `<div class="row auto-row">${assignRow(a)}<button class="icon-btn" style="margin-right:8px" data-a="assignMenu" data-id="${a.id}">${icon('more')}</button></div>`).join('')}</div></div>` : `<div class="card">${emptyState('inbox', t('No hand-ins'), t('Create one from a lesson’s homework or with the button above.'))}</div>`}`;
  },
};

A.newAssign = () => openAssignmentForm(null, assignFilter.classId ? { classId: assignFilter.classId } : {});

A.assignShow = el => {
  assignFilter.show = el.dataset.v;
  rerender();
};

C.assignClass = el => {
  assignFilter.classId = el.value;
  rerender();
};

A.assignMenu = el => {
  const a = S.assignments.find(x => x.id === el.dataset.id);
  popMenu(el, [
    { label: t('Edit'), icon: 'edit', act: () => openAssignmentForm(a.id) },
    {
      label: a.closed ? t('Reopen') : t('Close (all checked)'),
      icon: 'check',
      act: () => {
        a.closed = !a.closed;
        commit();
      },
    },
    {
      label: t('Export list'),
      icon: 'download',
      act: () =>
        exportRows(
          [
            [t('Student'), t('Status'), t('Date')],
            ...studentsOf(a.classId).map(s => [s.name, subLabel(a.submissions[s.id]?.status || ''), a.submissions[s.id]?.date || '']),
          ],
          `${classOf(a.classId).name}-${a.title}`.replace(/[^\w\- ]+/g, ''),
          a.title,
        ),
    },
    '-',
    {
      label: t('Delete'),
      icon: 'trash',
      danger: true,
      act: () =>
        withUndo(t('Hand-in deleted'), () => {
          S.assignments = S.assignments.filter(x => x.id !== a.id);
        }),
    },
  ]);
};
