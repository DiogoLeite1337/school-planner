/* Today: lessons and to-do list */
const emptyState = (ic, title, text = '', action = '') =>
  `<div class="empty"><div class="ill">${icon(ic, 'lg')}</div><strong>${title}</strong>${text ? `<span>${text}</span>` : ''}${action}</div>`;

function greeting() {
  const h = schoolNow().getHours();
  return h < 5 ? t('Good night') : h < 12 ? t('Good morning') : h < 18 ? t('Good afternoon') : t('Good evening');
}

function nextSchoolDay(from) {
  for (let i = 1; i < 30; i++) {
    const d = addDaysISO(from, i);
    if (occurrencesOn(d).length) return d;
  }
  return null;
}

function occRow(o, { showDate = false, next = false } = {}) {
  const c = classOf(o.classId);
  const now = nowMins();
  const isToday = o.date === todayISO();
  const past = isToday && mins(o.end) < now,
    cur = isToday && mins(o.start) <= now && mins(o.end) >= now;
  const canClose = (past || (!isToday && o.date < todayISO()) || cur) && !nonTeaching(c) && !['done', 'cancelled'].includes(o.status);
  const startsIn = mins(o.start) - now;
  const canTeach = !nonTeaching(c) && isToday && !past && (cur || o.live || (next && startsIn <= 20));
  const when = !next ? '' : cur ? t('Now') : isToday ? (startsIn < 60 ? t('in {n} min', { n: startsIn }) : t('Next')) : t('Next');
  const teach = canTeach
    ? `<button class="btn ${next ? 'sm' : 'xs'} primary" data-a="teach" data-id="${esc(o.id)}" title="${t('Teach mode')}">${icon('play', 'sm')}${o.live ? t('Resume') : t('Teach')}</button>`
    : '';
  const done = canClose
    ? `<button class="tl-done" data-a="quickDone" data-id="${esc(o.id)}" title="${t('Mark as done')}" aria-label="${t('Mark as done')}">${icon('check', 'sm')}</button>`
    : '';
  const badge = o.status === 'planned' ? '' : statusBadge(o.status);
  return `<div class="tl-item ${past ? 'past' : ''} ${cur ? 'now' : ''} ${next ? 'next' : ''}" style="--c:${esc(c.color)}" data-a="openLesson" data-id="${esc(o.id)}" data-drop="lesson:${esc(o.id)}" ${canClose ? swipeAttr('lesson', o.id) : ''}>
    <div class="tl-time">${o.start}<small>${o.end}</small></div><div class="tl-rail"><i></i></div>
    <div class="tl-body"><div class="row between${teach && !next ? ' mb-4' : ''}"><strong class="ellipsis">${esc(lessonName(o))}${o.room && !lessonName(o).includes(o.room) ? ` <span class="faint" style="font-weight:500">· ${esc(o.room)}</span>` : ''}</strong><span class="row gap-4">${when ? `<span class="badge ${cur ? 'ok' : 'accent'}">${esc(when)}</span>` : ''}${next ? '' : teach}${done || (next ? '' : badge)}</span></div>
    <div class="muted ellipsis" style="font-size:13px">${c.duty ? '' : o.topic ? esc(o.topic) : `<span class="faint">${t('No topic yet — tap to plan')}</span>`}${showDate ? ' · ' + fmtDay(o.date) : ''}</div>
    ${next && !c.duty ? `<div class="row wrap mt-8">${teach}<button class="btn sm" data-a="openLesson" data-id="${esc(o.id)}">${icon(o.virtual ? 'edit' : 'eye', 'sm')}${o.virtual ? t('Plan it') : t('Open')}</button>${o.homework ? `<span class="badge">${t('Homework set')}</span>` : ''}${filesOf('lesson:' + o.id).length ? `<span class="badge">${icon('clip', 'sm')} ${filesOf('lesson:' + o.id).length}</span>` : ''}</div>` : ''}</div></div>`;
}

/* ---------- To do: everything with a date in one list — late first, one line per test ---------- */
function todoGroups() {
  const today = todayISO();
  const items = dueItems().slice();
  /* the next observed lesson is announced three weeks ahead, until its F11 has its own line */
  const obs = observations().find(o => o.date >= today && o.date <= addDaysISO(today, 21));
  if (obs && !items.some(x => ['f11', 'training'].includes(x.kind) && x.id === obs.id)) {
    const f11 = !['sent', 'ok'].includes(obs.f11Status);
    const d = obsF11Due(obs);
    items.push({
      kind: 'observation',
      id: obs.id,
      title: obs.title,
      name: t('Observed lesson {d}', { d: relDay(obs.date) }),
      sub: f11 && d ? t('F11 due {d}', { d: relDay(d) }) : t('F11 sent — get ready for the lesson'),
      date: f11 && d ? d : obs.date,
      classId: obs.classId,
      ref: obs,
    });
  }
  const own = x => (x.kind === 'task' ? (x.prio === 'high' ? 0 : 1) : 2);
  const late = items.filter(x => x.date < today).sort((a, b) => own(a) - own(b) || a.date.localeCompare(b.date));
  return [
    { id: 'late', label: t('Overdue'), cap: 5, items: late },
    { id: 'today', label: t('Today'), cap: 8, items: items.filter(x => x.date === today).sort((a, b) => own(a) - own(b)) },
    { id: 'soon', label: t('Next days'), cap: 5, items: items.filter(x => x.date > today).sort(by('date')) },
  ].filter(g => g.items.length);
}

function todoCard() {
  const groups = todoGroups();
  return `<div class="card todo-card"><div class="card-head"><h3>${icon('tasks', 'sm')}${t('To do')}</h3><a class="btn sm ghost" href="#/tasks">${t('All tasks')} ${icon('right', 'sm')}</a></div>
    <form class="quick-add" data-qtask><input placeholder="${t('Quick task… e.g. “Print sheets #3GIG fri”')}" data-key="qtask" aria-label="${t('Quick task')}"><button class="btn primary" type="submit" aria-label="${t('Add')}">${icon('plus', 'sm')}</button></form>
    ${strandedHtml()}${groups.map(g => `<div class="todo-head ${g.id}">${g.label}<span>${g.items.length}</span></div><div class="list">${g.items.slice(0, g.cap).map(dueRow).join('')}</div>${g.items.length > g.cap ? `<a class="btn ghost sm todo-more" href="#/tasks">${t('+{n} more', { n: g.items.length - g.cap })}</a>` : ''}`).join('') || (strandedLessons().length ? '' : emptyState('checkcircle', t('Nothing due in the next days')))}</div>`;
}
