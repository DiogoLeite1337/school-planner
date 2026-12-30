/* What the widget on the home screen of the phone needs for the next two weeks (PlannerWidget.kt draws it, also with the app closed):
   lessons: {day: [{s, e, n name, r room, t topic, q nothing planned yet, k can be taught, c colour, o what a tap opens}]}
   due:     {day: [{t text, late, w the day it was meant for, d the button that ticks it off, o}]}
   free:    {day: name of the holiday}, look: colours as [light, dark], text: words in the language of the planner */
function widgetData(days = 14) {
  const today = todayISO(),
    out = { lessons: {}, due: {}, free: {}, text: widgetWords(), look: widgetLook() };
  const inDay = new Set(); // stands in the timetable part already
  for (let i = 0; i <= days; i++) {
    const d = addDaysISO(today, i);
    const l = widgetDay(d, inDay);
    if (l.length) out.lessons[d] = l;
    const di = dayInfo(d),
      free = di.holiday ? holidayName(di.holiday) : di.offDay?.name;
    if (free) out.free[d] = crShort(free, 40);
  }
  dueItemsRaw(days).forEach(x => {
    if (inDay.has(x.kind + ':' + x.id)) return;
    const d = x.date < today ? today : x.date,
      cl = x.classId ? classOf(x.classId).name : '',
      name = (x.kind === 'exam' ? t('Test') + ': ' : '') + (x.name || x.title);
    const done = remindActs(x, x.date).find(a => a.act.startsWith('done:'));
    (out.due[d] ||= []).push({
      t: crShort((x.time ? x.time + ' ' : '') + name + (cl && !name.includes(cl) ? ' · ' + cl : ''), 60),
      late: x.date < today,
      w: x.date,
      d: done?.act || '',
      o: `ref:${x.kind}:${x.id}`,
    });
  });
  return out;
}

/* everything of one day that has a time: lessons, duties, IFEN, class councils, tests */
function widgetDay(d, inDay) {
  const items = dayItems(d).timed.filter(x => x.item.start && x.item.status !== 'cancelled');
  const lessons = items.filter(x => x.type === 'lesson');
  const out = [];
  const add = (x, n, topic, c, o) =>
    out.push({ s: x.start, e: endOf(x), n, r: x.room && !n.includes(x.room) ? x.room : '', t: crShort(topic || '', 60), c, o });
  /* a test is the topic of the lesson in which it is written, not a second line */
  const testIn = new Map();
  S.exams
    .filter(e => e.date === d && !e.archived)
    .forEach(e => {
      const at = lessons.find(
        x => x.item.classId === e.classId && !testIn.has(x.item.id) && (!e.start || (x.item.start <= e.start && endOf(x.item) > e.start)),
      );
      if (at) testIn.set(at.item.id, e);
      if (at || e.start) inDay.add('exam:' + e.id);
    });
  const placed = new Set([...testIn.values()].map(e => e.id));
  items.forEach(({ type, item: x }) => {
    const c = x.classId ? classOf(x.classId) : {};
    if (type === 'lesson') {
      const e = testIn.get(x.id);
      add(x, lessonName(x), e ? t('Test') + ': ' + e.title : c.duty ? '' : x.topic, c.color, 'lesson:' + x.id);
      if (!e && !c.duty && !x.topic) out.at(-1).q = 1;
      if (!nonTeaching(c) && x.status !== 'done') out.at(-1).k = 1;
    } else if (type === 'training') add(x, x.topic || c.name, '', c.color, 'lesson:' + x.id);
    else if (type === 'council') add(x, councilTitle(x.k), '', c.color || '#7c3aed', 'council:' + x.id);
    else if (type === 'exam' && !placed.has(x.id)) add(x, c.name || '', t('Test') + ': ' + x.title, c.color, 'ref:exam:' + x.id);
    else if (type === 'trainingItem' && x.type !== 'deadline') {
      add({ ...x, room: x.room || x.location }, x.title, '', '#0f766e', 'ref:training:' + x.id);
      inDay.add('training:' + x.id);
    }
  });
  return out;
}

/* the colours of the planner on this phone; null = as the phone (light or dark) */
function widgetLook() {
  const hex = v => (/^#[0-9a-f]{6}$/i.test(v || '') ? v : '#0f766e');
  const a = hex(S.settings.accent),
    black = [1, 3, 5].every(i => parseInt(a.slice(i, i + 2), 16) < 64),
    onDark = black ? '#e4e4e7' : a;
  const mat = uiStyle() === 'material' && !black;
  return {
    dark: S.settings.theme === 'system' ? null : S.settings.theme === 'dark',
    bg: mat ? [mixHex(a, '#fbfcfc', 0.06), mixHex(a, '#101312', 0.06)] : ['#f1f2f5', '#1b1d20'],
    card: mat ? [mixHex(a, '#ffffff', 0.015), mixHex(a, '#1f2423', 0.13)] : ['#ffffff', '#2a2c31'],
    accent: [a, onDark],
    on: ['#ffffff', black ? '#18181b' : '#ffffff'],
    link: [mixHex(a, '#000000', 0.88), mixHex(onDark, '#ffffff', 0.5)],
  };
}

const widgetWords = () => ({
  today: t('Today'),
  tomorrow: t('Tomorrow'),
  days: [1, 2, 3, 4, 5, 6, 7].map(i => weekdayName(i)),
  due: t('To do'),
  free: t('No lessons'),
  none: t('not planned'),
  more: t('+{n} more'),
  left: t('{n} left'),
  soon: t('in {n}'),
  add: t('New task'),
  teach: t('Teach mode'),
  back: t('Previous day'),
  next: t('Next day'),
  tick: t('Done'),
  untick: t('Not done'),
});
