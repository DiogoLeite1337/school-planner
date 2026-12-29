/* Notifications: what is worth one, and when.

   Notifications of the system: what is due, lessons, appointments, changes in WebUntis and MyIFEN.
   This file decides what is worth one and when (remindPlan); the clock runs where the planner may be closed or hidden:
   - Android: Reminders.kt keeps the plan, wakes up for it and also looks at the calendars every few hours, app closed or not
   - computer app: remind.rs, as long as the planner runs (also with the window closed, if “in the background” is on)
   - browser: here, while the page is open
   Few and useful: everything due on one day is ONE notification, not one per task. */
const REMIND_DEFAULT = { on: null, morning: '07:00', evening: '18:00', lesson: 10, timed: 60, cal: true, bg: false, told: false };

/* per device: the phone may remind, the computer in the classroom not. Never chosen here = the old switch in the settings */
function remindCfg() {
  let c = {};
  try {
    c = JSON.parse(localStorage.getItem('sp-remind') || '{}') || {};
  } catch {}
  c = { ...REMIND_DEFAULT, ...c };
  if (c.on == null) c.on = !IS_ANDROID && !!S.settings.notify;
  return c;
}

function remindSave(ch) {
  const c = { ...remindCfg(), ...ch };
  try {
    localStorage.setItem('sp-remind', JSON.stringify(c));
  } catch {}
  remindSend(true);
  return c;
}

const REMIND_NATIVE = IS_ANDROID && !!window.SPAndroid?.remindPlan;

const wallMs = (date, time) => {
  const [y, m, d] = date.split('-').map(Number),
    [h, mi] = time.split(':').map(Number);
  return wallToDate(y, m, d, h, mi, 0, schoolTZ()).getTime();
};

/* the notifications of the next days: [{key, at, until, ch, title, body, open, acts}]; acts = the buttons (remind-actions.js) */
function remindPlan(days = 21) {
  const c = remindCfg();
  if (!c.on) return [];
  const today = todayISO(),
    now = Date.now(),
    out = snoozed.all(),
    end = addDaysISO(today, days);
  const add = x => {
    if (x.until > now) out.push(x);
  };
  const line = x =>
    '• ' +
    (x.time ? x.time + ' ' : '') +
    (x.kind === 'exam' ? t('Test') + ': ' : '') +
    x.title +
    (x.classId && !x.title.includes(classOf(x.classId).name) ? ' (' + classOf(x.classId).name + ')' : '');
  const byDay = {};
  dueItemsRaw(days + 1).forEach(x => {
    if (x.date >= today && x.date <= addDaysISO(end, 1)) (byDay[x.date] ||= []).push(x);
  });
  /* tests: with several steps ahead only the next one is in the list above, the test itself must not be forgotten on its day */
  S.exams
    .filter(e => e.date && e.date >= today && e.date <= end && !e.archived)
    .forEach(e => {
      const l = (byDay[e.date] ||= []);
      if (!l.some(x => x.kind === 'exam' && x.id === e.id))
        l.push({ kind: 'exam', id: e.id, title: e.title, time: e.start || '', classId: e.classId });
    });
  const text = l => l.slice(0, 6).map(line).join('\n') + (l.length > 6 ? '\n' + t('+{n} more', { n: l.length - 6 }) : '');
  const dayNote = (date, showOn, time, last, pre, title) => {
    const l = byDay[date];
    if (!l?.length) return;
    add({
      key: pre + date,
      at: wallMs(showOn, time),
      until: wallMs(showOn, last),
      ch: 'due',
      title: title + ': ' + (l.length === 1 ? l[0].title : t('{n} things due', { n: l.length })),
      body:
        l.length === 1
          ? [l[0].time, KIND_LABEL()[l[0].kind], l[0].classId ? classOf(l[0].classId).name : ''].filter(Boolean).join(' · ')
          : text(l),
      open: l.length === 1 ? `ref:${l[0].kind}:${l[0].id}` : 'go:today',
      acts: l.length === 1 ? remindActs({ date, ...l[0] }, showOn) : [SNOOZE()],
    });
  };
  for (let d = today; d <= end; d = addDaysISO(d, 1)) {
    if (c.morning) dayNote(d, d, c.morning, '20:00', 'm:', t('Today'));
    if (c.evening) dayNote(addDaysISO(d, 1), d, c.evening, '23:59', 'e:', t('Tomorrow'));
    if (!c.timed && !c.lesson) continue;
    let prev = null;
    dayItems(d).timed.forEach(x => {
      const o = x.item;
      if (!o.start || o.status === 'cancelled' || o.status === 'done') return;
      const at = wallMs(d, o.start);
      const teach = x.type === 'lesson';
      const cl = o.classId ? classOf(o.classId) : null;
      if (teach) {
        /* the second half of a double lesson needs no reminder */
        const goesOn = prev && prev.classId === o.classId && mins(o.start) - mins(prev.end) <= 20 && !cl?.duty;
        prev = o;
        if (c.lesson && !goesOn && d <= addDaysISO(today, 7))
          add({
            key: 'l:' + d + ':' + o.start + ':' + o.classId,
            at: at - c.lesson * 6e4,
            until: at + 6e4,
            ch: 'lesson',
            title: `${o.start} · ${occName(o)}`,
            body: [o.room, o.topic].filter(Boolean).join(' · '),
            open: 'lesson:' + o.id,
          });
      } else if (x.type !== 'exam' && c.timed) {
        const title = x.title || (x.type === 'training' ? o.topic || occName(o) : occName(o));
        add({
          key: 't:' + d + ':' + o.start + ':' + title.slice(0, 30),
          at: at - c.timed * 6e4,
          until: at + 6e4,
          ch: 'due',
          title: `${o.start} · ${title}`,
          body: [o.room || o.location, cl && !cl.training && !title.includes(cl.name) ? cl.name : ''].filter(Boolean).join(' · '),
          open: x.type === 'council' ? 'council:' + o.id : x.type === 'trainingItem' ? 'ref:training:' + o.id : 'lesson:' + o.id,
        });
      }
    });
    if (c.timed)
      S.tasks
        .filter(x => !x.done && x.due === d && x.dueTime)
        .forEach(x => {
          const at = wallMs(d, x.dueTime);
          add({
            key: 't:' + d + ':' + x.dueTime + ':' + x.id,
            at: at - c.timed * 6e4,
            until: at + 6e4,
            ch: 'due',
            title: `${x.dueTime} · ${x.title}`,
            body: x.classId ? classOf(x.classId).name : '',
            open: 'ref:task:' + x.id,
            acts: remindActs({ kind: 'task', id: x.id, date: d }, d),
          });
        });
  }
  return out.sort((a, b) => a.at - b.at).slice(0, 300);
}
