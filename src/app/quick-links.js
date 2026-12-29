/* Ways into the planner from outside: hold the app icon on the phone, the small icon near the clock on the computer.
   A link is a text like in the notifications (app/remind-send.js, remindOpen). */
const quickLinks = () =>
  [
    !pageHidden('tasks') && { open: 'new:task', label: t('New task'), icon: 'add' },
    { open: 'teach:now', label: t('Teach now'), icon: 'play' },
    !pageHidden('timetable') && { open: 'go:timetable', label: t('Timetable'), icon: 'day' },
    !pageHidden('grades') && { open: 'go:grades', label: t('Gradebook'), icon: 'marks' },
  ].filter(Boolean);

/* the lesson that runs or comes next, also on another day */
function lessonAhead() {
  const today = todayISO(),
    now = nowMins();
  const of = d => occurrencesOn(d).filter(o => o.status !== 'cancelled' && (d !== today || mins(o.end) > now));
  const next = of(today)[0] || (d => d && of(d)[0])(nextSchoolDay(today));
  return next || null;
}

function lessonAheadText(o) {
  const today = todayISO();
  const when = o.date !== today ? fmtDay(o.date) + ' ' + o.start : mins(o.start) <= nowMins() ? t('until {t}', { t: o.end }) : o.start;
  const name = lessonName(o);
  return `${when} · ${name}${o.room && !name.includes(o.room) ? ' · ' + o.room : ''}`;
}

let linksLast = '';

function linksSend() {
  try {
    const links = quickLinks();
    if (window.SPAndroid?.shortcuts) {
      const msg = JSON.stringify(links);
      if (msg !== linksLast) window.SPAndroid.shortcuts(msg);
      linksLast = msg;
    } else if (IS_APP_DESKTOP) {
      const o = lessonAhead();
      const all = [...(o ? [{ open: 'lesson:' + o.id, label: lessonAheadText(o) }, null] : []), ...links];
      const msg = JSON.stringify(all);
      if (msg === linksLast) return;
      linksLast = msg;
      tinvoke('tray_links', { links: all.map(x => (x ? { open: x.open, label: x.label } : { open: '', label: '' })) }).catch(() => {});
    }
  } catch (e) {
    console.warn('links', e);
  }
}

/* the lesson that runs, or one that begins within 20 minutes */
function teachNow() {
  const now = nowMins();
  const o = occurrencesOn(todayISO()).find(
    x => !nonTeaching(classOf(x.classId)) && !['cancelled', 'done'].includes(x.status) && mins(x.start) - 20 <= now && mins(x.end) > now,
  );
  if (o) return startTeach(o.id);
  go('today');
  const next = lessonAhead();
  toast(next ? t('No lesson now. Next: {x}', { x: lessonAheadText(next) }) : t('No lesson now.'));
}
