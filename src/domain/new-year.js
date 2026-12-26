/* Starting a new school year: old classes into the archive, new ones with last year's plan and preparation */

/* the year after the active one; made when it is not in the list yet */
function nextYear() {
  const cur = getActiveYear();
  const next = S.years.filter(y => y.start > cur.end).sort(by('start'))[0];
  if (next) return next;
  const y = +cur.end.slice(0, 4);
  return { name: `${y}–${y + 1}`, start: `${y}-09-15`, end: `${y + 1}-07-15` };
}

const shortYear = name => name.replace(/\b20(\d\d)/g, '$1').replace('–', '/');

/* the topics of a class for next year: its year plan, or, without one, the topics of its lessons. Dates and ticks are left out,
   every topic remembers the lesson in which it was prepared (from) */
function planForNextYear(cid, newId, year) {
  const plan = S.plans.find(p => p.classId === cid && (p.items || []).length);
  const lessons = S.lessons.filter(l => l.classId === cid && l.status !== 'cancelled' && isPrepared(l)).sort(by(l => l.date + l.start));
  const lessonFor = i => lessons.find(l => l.planItemId === i.id) || lessons.find(l => i.date && l.date === i.date);
  let items;
  if (plan)
    items = plan.items
      .slice()
      .sort(by(i => i.date || '9999'))
      .map(i => ({ ...i, from: lessonFor(i)?.id || i.from || '' }));
  else {
    const seen = new Set(); // two groups had the same lesson
    items = lessons
      .filter(l => l.topic && !seen.has(normName(l.topic)) && seen.add(normName(l.topic)))
      .map(l => ({ topic: l.topic, kind: detectKind(l.topic), hours: '', section: '', notes: '', from: l.id }));
  }
  if (!items.length) return null;
  return {
    id: uid(),
    classId: newId,
    title: plan?.title && !/20\d\d/.test(plan.title) ? plan.title : `${classOf(newId).name} ${year.name}`,
    created: todayISO(),
    items: items.map(({ noMove, ...i }) => ({ ...i, id: uid(), date: '', done: false })),
  };
}

/* choice = { class id: { mode: 'new' | 'keep' | 'archive', name } } */
function startNewYear(year, choice) {
  const old = getActiveYear();
  const known = S.years.find(y => y.name === year.name);
  if (known) Object.assign(known, year);
  else S.years.push({ ...year });
  S.years.sort(by('start'));
  /* the old timetable ends with the old year; the new one comes from WebUntis or is typed in */
  S.timetable.forEach(sl => {
    if (!classOf(sl.classId).training && (!sl.to || sl.to > old.end) && (!sl.from || sl.from <= old.end)) sl.to = old.end;
  });
  const made = [];
  for (const [cid, { mode, name }] of Object.entries(choice)) {
    const c = S.classes.find(x => x.id === cid);
    if (!c) continue;
    if (mode === 'keep') {
      c.name = name || c.name;
      /* the marks stay with their year: the same periods begin again, and next year's workbook must not write over them */
      [...S.exams, ...S.adjustments]
        .filter(e => e.classId === cid && !e.year)
        .forEach(e => {
          e.year = old.name;
          if (e.importKey) e.importKey += '@' + old.name;
        });
      continue;
    }
    if (mode === 'new') {
      const { id, archived, notes, info, groups, ...same } = c;
      const nc = { ...deepClone(same), id: uid(), name: name || c.name, info: '' };
      S.classes.push(nc);
      const plan = planForNextYear(cid, nc.id, year);
      if (plan) S.plans.push(plan);
      libNewYear(cid, nc.id);
      made.push(nc);
    }
    c.archived = true;
    c.name = `${c.name} ${shortYear(old.name)}`;
  }
  S.settings.activeYear = year.name;
  return made;
}

/* the old year is over and nobody has started the new one */
const yearIsOver = () => todayISO() > getActiveYear().end && teachingClasses().length > 0;
