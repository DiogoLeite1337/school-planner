/* Lessons that took place but are not closed; the question when a lesson ends.

   Day-to-day helpers: close lessons, end-of-lesson prompt, recent items,
   backup reminder, drag & drop in the week view */
/* ---- Lessons that took place but are not closed yet ---- */
function lessonsToClose(days = 14) {
  return memo('tc:' + days + todayISO() + Math.floor(nowMins() / 5), () => {
    const today = todayISO(),
      now = nowMins();
    const out = [];
    for (let i = days; i >= 0; i--) {
      const d = addDaysISO(today, -i);
      occurrencesOn(d).forEach(o => {
        if (nonTeaching(classOf(o.classId)) || ['done', 'cancelled'].includes(o.status)) return;
        if (d === today && mins(o.end) > now) return;
        out.push(o);
      });
    }
    return out;
  });
}

function markLessonDone(o) {
  const l = o.virtual ? materialize(o) : o;
  l.status = 'done';
  l.updated = new Date().toISOString();
  if (l.live) {
    l.taught = { started: l.live.started, ended: Date.now() };
    delete l.live;
  }
  const pi = planItemOn(l.classId, l.date) || (l.planItemId && planFor(l.classId)?.items?.find(x => x.id === l.planItemId));
  if (pi) {
    pi.done = true;
    if (!l.topic) l.topic = pi.topic;
  }
  return l;
}

A.quickDone = el => {
  const o = findOccurrence(el.dataset.id);
  if (!o) return;
  withUndo(t('Lesson marked as done'), () => markLessonDone(o));
};

A.closeLesson = el => {
  const o = findOccurrence(el.dataset.id);
  if (!o) return;
  const l = o.virtual ? materialize(o) : o;
  closeLessonForm(l);
};

A.closeAllPast = () => {
  const list = lessonsToClose();
  if (!list.length) return;
  withUndo(t('{n} lessons marked as done', { n: list.length }), () => list.forEach(markLessonDone));
};

function closeListHtml(list) {
  return `<div class="list">${list
    .slice(0, 8)
    .map(o => {
      const c = classOf(o.classId);
      return `<div class="list-row close-row" ${swipeAttr('lesson', o.id)}><span class="bar" style="background:${esc(c.color)}"></span><div class="grow" style="min-width:0"><div class="title ellipsis">${esc(occName(o))} · ${o.topic ? esc(o.topic) : `<span class="faint">${t('no topic yet')}</span>`}</div><div class="sub">${relDay(o.date)} · ${o.start}–${o.end}</div></div><button class="btn sm ghost" data-a="closeLesson" data-id="${esc(o.id)}" title="${t('Close with notes and homework')}">${icon('edit', 'sm')}<span class="hide-xs">${t('Notes')}</span></button><button class="btn sm" data-a="quickDone" data-id="${esc(o.id)}">${icon('check', 'sm')}${t('Done')}</button></div>`;
    })
    .join('')}</div>
    ${list.length > 1 ? `<div class="card-foot">${list.length > 8 ? `<span class="faint grow">${t('+{n} more', { n: list.length - 8 })}</span>` : ''}<button class="btn sm" data-a="closeAllPast">${icon('check', 'sm')}${t('All done')}</button></div>` : ''}`;
}

/* ---- In-app prompt when a lesson has just ended ---- */
function lessonEndPrompt() {
  if (!S || modalStack.length || route.page === 'teach') return;
  const today = todayISO(),
    now = nowMins();
  occurrencesOn(today).forEach(o => {
    if (nonTeaching(classOf(o.classId)) || ['done', 'cancelled'].includes(o.status)) return;
    const e = mins(o.end);
    if (now < e || now - e > 10) return;
    const key = 'close:' + o.id;
    if (S.notified[key]) return;
    S.notified[key] = Date.now();
    commit({ render: false });
    toast(t('{c} has ended — close the lesson?', { c: occName(o) }), {
      action: t('Close'),
      ms: 20000,
      onAction: () => closeLessonForm(o.virtual ? materialize(o) : o),
    });
  });
}
