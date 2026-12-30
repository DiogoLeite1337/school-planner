/* The list under the bell */
const KIND_ICON = {
  task: 'tasks',
  assign: 'inbox',
  exam: 'award',
  training: 'cap',
  lesson: 'book',
  examStep: 'flag',
  f11: 'clipboard',
  obsActions: 'target',
  observation: 'eye',
  dossier: 'flag',
};

const KIND_LABEL = () => ({
  task: t('Task'),
  assign: t('Hand-in due'),
  exam: t('Test'),
  training: S.settings.trainingLabel || t('Training'),
  examStep: t('Next step'),
  f11: 'F11',
  obsActions: t('Observed lesson'),
  observation: t('Observed lesson'),
  dossier: t('Document to hand in'),
});

function reminderRow(x) {
  const cls = dueClass(x.date);
  const label = x.sub || KIND_LABEL()[x.kind];
  return `<button class="list-row" data-a="openRef" data-kind="${x.kind}" data-id="${x.id}"><span class="avatar sm" style="background:var(--surface-2)">${icon(KIND_ICON[x.kind], 'sm')}</span><div class="grow"><div class="title ellipsis">${esc(x.name || x.title)}</div><div class="sub ellipsis">${x.classId ? esc(classOf(x.classId).name) + ' · ' : ''}${esc(label)}</div></div><div class="when ${cls}">${relDay(x.date)}${x.time ? '<br>' + x.time : ''}</div></button>`;
}

/* one line of a to-do list: a task with its tick box, a test step with “done”, everything else as a link */
function dueRow(x) {
  if (x.kind === 'task') return taskRow(x.ref, true);
  const tick =
    x.kind === 'examStep'
      ? `<button class="tl-done" data-a="examStepDone" data-id="${x.ref.id}" data-k="${x.step.k}" title="${t('Mark this step as done')}" aria-label="${t('Mark this step as done')}">${icon('check', 'sm')}</button>`
      : '';
  const kind = SWIPE_KIND[x.kind];
  return `<div class="row auto-row" ${kind ? swipeAttr(kind, x.id) : ''}>${reminderRow(x)}${tick}</div>`;
}

A.openRef = el => {
  const { kind, id } = el.dataset;
  closeMenu();
  modalStack.slice().forEach(m => m.root.querySelector('.notif-panel') && m.close());
  if (kind === 'task') openTaskForm(id);
  else if (kind === 'assign') openAssignment(id);
  else if (kind === 'exam') {
    const e = S.exams.find(x => x.id === id);
    if (e) go('grades/' + e.classId + '/exam/' + e.id);
  } else if (kind === 'training') openTrainingForm(id);
  else if (kind === 'lesson') openLessonEditor(id);
  else if (kind === 'examStep') {
    const e = S.exams.find(x => x.id === id.split('|')[0]);
    if (e) go(`grades/${e.classId}/exam/${e.id}`);
  } else if (['f11', 'obsActions', 'observation'].includes(kind)) openObservationForm(id);
  else if (kind === 'dossier') openDossierForm(id);
};

function notifHtml() {
  const due = dueItems();
  const corr = correctionQueue();
  const unprep = unpreparedLessons(2);
  return `<div class="card-head"><h3>${t('Reminders')}</h3><span class="sub">${t('Next {n} days', { n: S.settings.reminderDays ?? 3 })}</span></div>
    ${calChangesHtml()}
    ${due.length ? `<div class="list">${due.map(dueRow).join('')}</div>` : `<div class="empty sm">${icon('checkcircle', 'lg')}<span>${t('Nothing due soon')}</span></div>`}
    ${corr.length ? `<div class="section-title" style="padding:0 16px">${t('To correct')}</div><div class="list">${corr.map(c => `<button class="list-row" data-a="openRef" data-kind="${c.kind}" data-id="${c.ref.id}" ${c.kind === 'assign' ? swipeAttr('assign', c.ref.id) : ''}><span class="avatar sm">${icon(KIND_ICON[c.kind], 'sm')}</span><div class="grow"><div class="title ellipsis">${esc(c.ref.title)}</div><div class="sub">${esc(classOf(c.ref.classId).name)} · ${t('{n} open', { n: c.missing })}</div></div></button>`).join('')}</div>` : ''}
    ${
      unprep.length
        ? `<div class="section-title" style="padding:0 16px">${t('Not prepared yet')}</div><div class="list">${unprep
            .slice(0, 6)
            .map(
              o =>
                `<button class="list-row" data-a="openLesson" data-id="${o.id}"><span class="bar" style="background:${classOf(o.classId).color}"></span><div class="grow"><div class="title">${esc(occName(o))}</div><div class="sub">${fmtDay(o.date)} · ${o.start}</div></div></button>`,
            )
            .join('')}</div>`
        : ''
    }
    ${P.canNotify() && !remindCfg().on ? `<div class="card-foot"><button class="btn sm" data-a="remindOn">${icon('bell', 'sm')}${t('Switch on notifications')}</button></div>` : ''}`;
}

A.notifs = el => popMenu(el, [], { html: notifHtml(), className: 'notif-panel' });

/* the panel stays open while its lines are ticked or swiped */
function notifRefresh() {
  const m = openMenuEl;
  if (!m?.classList.contains('notif-panel')) return;
  const y = m.scrollTop,
    grip = $('.sheet-grip', m);
  m.innerHTML = notifHtml();
  if (grip) m.prepend(grip);
  m.scrollTop = y;
}

listeners.add(() => setTimeout(notifRefresh, 0));
