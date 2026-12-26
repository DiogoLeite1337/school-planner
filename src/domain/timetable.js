/* Weekly slots → lessons of a day. An unplanned lesson is “virtual” until something is written into it (materialize) */
function abWeekOf(s) {
  if (!S.settings.abWeeks || !S.settings.abRef) return null;
  const w = Math.round(daysBetween(iso(startOfWeek(S.settings.abRef)), iso(startOfWeek(s))) / 7);
  return ((w % 2) + 2) % 2 === 0 ? 'A' : 'B';
}

function slotsOn(s) {
  const di = dayInfo(s);
  if (!di.school) return [];
  const wd = weekdayOf(s),
    ab = abWeekOf(s);
  return S.timetable.filter(
    sl =>
      +sl.day === wd &&
      (!sl.from || s >= sl.from) &&
      (!sl.to || s <= sl.to) &&
      (!sl.week || sl.week === 'all' || !ab || sl.week === ab) &&
      !classOf(sl.classId).archived &&
      !S.slotExceptions.some(x => x.slotId === sl.id && x.date === s),
  );
}

function planItemOn(classId, s) {
  for (const p of S.plans)
    if (p.classId === classId) {
      const it = (p.items || []).find(i => i.date === s);
      if (it) return it;
    }
  return null;
}

function occurrencesOn(s, { includeTraining = true } = {}) {
  const lessons = lessonsOn(s).filter(l => includeTraining || !nonTeaching(classOf(l.classId)));
  const used = new Set(lessons.map(l => l.slotId).filter(Boolean));
  const virt = slotsOn(s)
    .filter(
      sl =>
        (includeTraining || !nonTeaching(classOf(sl.classId))) &&
        !used.has(sl.id) &&
        !lessons.some(l => l.classId === sl.classId && l.start === sl.start && !l.untisKey),
    )
    .map(sl => {
      const pi = planItemOn(sl.classId, s);
      return {
        virtual: true,
        id: `v:${sl.id}:${s}`,
        slotId: sl.id,
        classId: sl.classId,
        subjectId: sl.subjectId,
        date: s,
        start: sl.start,
        end: sl.end,
        room: sl.room || classOf(sl.classId).room || '',
        topic: pi ? pi.topic : sl.label || '',
        planHint: !!pi,
        status: 'virtual',
      };
    });
  return [...lessons, ...virt].sort((a, b) => mins(a.start) - mins(b.start));
}

function materialize(occ) {
  if (!occ.virtual) return occ;
  const l = {
    id: uid(),
    slotId: occ.slotId,
    classId: occ.classId,
    subjectId: occ.subjectId,
    date: occ.date,
    start: occ.start,
    end: occ.end,
    room: occ.room || '',
    topic: occ.topic || '',
    status: 'planned',
    objectives: '',
    activities: '',
    phases: [],
    resources: '',
    homework: '',
    notes: '',
    reflection: '',
    attendance: {},
    created: new Date().toISOString(),
  };
  const pi = planItemOn(occ.classId, occ.date);
  if (pi) Object.assign(l, planContent(pi), { planItemId: pi.id });
  S.lessons.push(l);
  if (pi?.from) copyLessonFiles(pi.from, l).then(() => commit({ render: false }));
  return l;
}

function findOccurrence(idStr) {
  if (!idStr) return null;
  if (idStr.startsWith('v:')) {
    const date = idStr.slice(idStr.lastIndexOf(':') + 1);
    return occurrencesOn(date).find(o => o.id === idStr) || null;
  }
  return S.lessons.find(l => l.id === idStr) || null;
}

/* a half-typed date (“0002-…”) must not send a day-by-day loop through two thousand years: one year around the school years is enough */
function dayBounds(from, to) {
  const lo = addDaysISO(S.years.map(y => y.start).sort()[0], -400),
    hi = addDaysISO(
      S.years
        .map(y => y.end)
        .sort()
        .pop(),
      400,
    );
  return [from && from < lo ? lo : from, to && to > hi ? hi : to];
}

function lessonDates(classId, from, to) {
  const out = [];
  [from, to] = dayBounds(from, to);
  if (!from || !to || from > to) return out;
  for (let d = from; d <= to; d = addDaysISO(d, 1)) {
    const occ = occurrencesOn(d).filter(o => o.classId === classId && o.status !== 'cancelled');
    occ.forEach(o => out.push(o));
  }
  return out;
}

function slotMinutes(sl) {
  return Math.max(0, mins(sl.end) - mins(sl.start));
}

/* the weekly slots of a class as they stand now: ended slots and slots that will replace an active one later (ATELI1 → ATELI2) are left out */
function currentSlots(classId) {
  const d = todayISO(),
    all = S.timetable.filter(s => s.classId === classId && (!s.to || s.to >= d));
  const now = all.filter(s => !s.from || s.from <= d);
  return all.filter(
    s => !s.from || s.from <= d || !now.some(o => +o.day === +s.day && mins(o.start) < mins(s.end) && mins(o.end) > mins(s.start)),
  );
}

function weeklyMinutes(classId) {
  const sl = currentSlots(classId);
  return (
    sum(sl.filter(s => !s.week || s.week === 'all').map(slotMinutes)) +
    sum(sl.filter(s => s.week === 'A' || s.week === 'B').map(slotMinutes)) / 2
  );
}

function lessonsUnits(occ) {
  const p = +S.settings.period || 50;
  return Math.max(1, Math.round((mins(occ.end) - mins(occ.start)) / p));
}
