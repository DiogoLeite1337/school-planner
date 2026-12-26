/* Everything that happens on a day, for all calendar pages */
function dayItems(s) {
  const di = dayInfo(s);
  const timed = [],
    allday = [];
  if (di.holiday) allday.push({ type: 'holiday', title: holidayName(di.holiday), id: di.holiday.id });
  if (di.offDay) allday.push({ type: 'holiday', title: di.offDay.name, id: di.offDay.id, custom: true });
  di.events.forEach(e => {
    if (e.kind === 'council') {
      if (S.settings.councilsInCalendar === false) return;
      const it = { id: e.id, classId: e.classId, start: e.time || '', end: e.time ? councilEnd(e) : '', room: e.room || '', k: e };
      (e.time ? timed : allday).push({ type: 'council', item: it, title: councilTitle(e) + (e.time ? '' : '') });
      return;
    }
    allday.push({ type: 'event', title: e.name, id: e.id, custom: true });
  });
  importedOn(s).forEach(e => allday.push({ type: 'event', title: e.name || e.en, id: e.uid }));
  occurrencesOn(s).forEach(o => timed.push({ type: classOf(o.classId).training ? 'training' : 'lesson', item: o }));
  S.exams.filter(e => e.date === s).forEach(e => (e.start ? timed : allday).push({ type: 'exam', item: e, title: e.title }));
  S.tasks.filter(x => x.due === s).forEach(x => allday.push({ type: 'task', item: x, title: x.title }));
  S.assignments.filter(a => a.due === s).forEach(a => allday.push({ type: 'assign', item: a, title: a.title }));
  S.training
    .filter(x => x.date === s)
    .forEach(x => (x.start && x.end ? timed : allday).push({ type: 'trainingItem', item: x, title: x.title }));
  timed.sort((a, b) => mins(a.item.start) - mins(b.item.start) || mins(endOf(a.item)) - mins(endOf(b.item))); // lessons, tests, councils and IFEN in one order
  return { timed, allday, info: di };
}
