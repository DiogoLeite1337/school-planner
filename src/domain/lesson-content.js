/* What is prepared in a lesson, and moving it to other lessons: a cancelled lesson, a copy for another class.

   A lesson is two things: its PLACE (day, time, room, slot of the timetable, keys of the calendars) and its CONTENT (everything written in it).
   Moving a lesson gives the record a new place, so files, preparation and links stay with it. */
const PLACE_KEYS = [
  'date',
  'start',
  'end',
  'room',
  'slotId',
  'group',
  'subjectId',
  'icsUid',
  'icsKey',
  'untisKey',
  'importKey',
  'userClassSet',
  'imported',
];

const CONTENT_KEYS = [
  'topic',
  'objectives',
  'phases',
  'activities',
  'resources',
  'homework',
  'full',
  'objList',
  'questions',
  'hints',
  'bis',
  'difficulties',
  'rationale',
  'goal',
  'prereq',
  'lessonRef',
];

const isPrepared = l =>
  !!l &&
  !l.virtual &&
  (CONTENT_KEYS.some(k => (Array.isArray(l[k]) ? l[k].length : k !== 'full' && l[k])) || !!filesOf('lesson:' + l.id).length);

const plannedStatus = l => (l.topic && (l.objectives || (l.objList || []).length || (l.phases || []).length) ? 'ready' : 'planned');

/* the lesson takes place after all */
function uncancelLesson(l) {
  const note = t('Not in WebUntis on this day.');
  l.status = plannedStatus(l);
  delete l.cancelledBy;
  delete l.noMove;
  l.notes = String(l.notes || '')
    .split('\n')
    .filter(x => x !== note)
    .join('\n');
}

/* a test on this day or an observed lesson has a fixed date: nothing moves in or out */
function isFixedLesson(o) {
  if (!o.virtual && (o.observationId || S.training.some(x => x.lessonId === o.id))) return true;
  return S.exams.some(
    e =>
      e.classId === o.classId &&
      e.date === o.date &&
      !e.archived &&
      (!e.start || (mins(e.start) < mins(o.end) && mins(endOf(e)) > mins(o.start))),
  );
}

const sameGroup = (o, g) => !g || !occGroup(o) || occGroup(o) === g;

/* the year plan of a class on one day, without what is done */
const planItemsOn = (cid, d) =>
  S.plans.filter(p => p.classId === cid).flatMap(p => (p.items || []).filter(i => i.date === d && i.topic && !i.done));

/* ---------- cancelled lessons whose content has no lesson any more ----------
   [{ classId, date, start, group, topic, lessons, items }] — records marked “cancelled” and topics of the year plan */
function strandedLessons() {
  return memo('stranded:' + todayISO(), strandedLessonsRaw);
}

function strandedLessonsRaw() {
  const from = addDaysISO(todayISO(), -7),
    to = addDaysISO(todayISO(), 45);
  const out = new Map();
  const at = (cid, d, g) => {
    const k = cid + '|' + d + '|' + g;
    if (!out.has(k)) out.set(k, { classId: cid, date: d, start: '', group: g, lessons: [], items: [] });
    return out.get(k);
  };
  const mine = cid => {
    const c = classOf(cid);
    return !!c.id && !c.archived && !nonTeaching(c);
  };
  S.lessons
    .filter(l => l.status === 'cancelled' && !l.noMove && l.date >= from && l.date <= to && mine(l.classId) && isPrepared(l))
    .forEach(l => at(l.classId, l.date, occGroup(l)).lessons.push(l));
  /* the year plan: a day of the class on which a slot was taken out and no lesson is left for the topic */
  const off = new Map();
  S.slotExceptions.forEach(x => {
    if (x.date < from || x.date > to) return;
    const sl = S.timetable.find(s => s.id === x.slotId);
    if (sl && mine(sl.classId)) off.set(sl.classId + '|' + x.date, [sl.classId, x.date, slotGroupOn(sl, x.date), sl.start]);
  });
  S.lessons
    .filter(l => l.status === 'cancelled' && l.date >= from && l.date <= to && mine(l.classId))
    .forEach(l => off.set(l.classId + '|' + l.date, [l.classId, l.date, occGroup(l), l.start]));
  off.forEach(([cid, d, g, start]) => {
    if (!isSchoolDay(d)) return;
    const held = occurrencesOn(d).filter(o => o.classId === cid && o.status !== 'cancelled').length;
    const items = planItemsOn(cid, d)
      .slice(held)
      .filter(i => !i.noMove);
    if (!items.length) return;
    const x = at(cid, d, g);
    x.start ||= start;
    x.items = items;
  });
  return [...out.values()]
    .map(x => ({
      ...x,
      lessons: x.lessons.sort(by('start')),
      start: x.lessons[0]?.start || x.start,
      topic: x.lessons[0]?.topic || x.items[0]?.topic || '',
    }))
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
}

/* who goes where: each content takes the next lesson of the class (and group), what stood there goes on to the one after,
   until a lesson with nothing in it takes the last one. { moves: [{ lesson, item, from, to }], left: what no longer fits in the year } */
function planMoveBack(x) {
  const n = Math.max(x.lessons.length, x.items.length);
  const queue = Array.from({ length: n }, (_, i) => ({ lesson: x.lessons[i] || null, item: x.items[i] || null, from: x.date }));
  const moves = [];
  const end = getActiveYear().end;
  for (let d = x.date; queue.length && d <= end; d = addDaysISO(d, 1)) {
    const places = occurrencesOn(d).filter(o => o.classId === x.classId && o.status !== 'cancelled');
    const items = planItemsOn(x.classId, d);
    places.forEach((o, i) => {
      if (!queue.length || !sameGroup(o, x.group) || o.status === 'done' || o.live) return;
      if (d === x.date && mins(o.start) <= mins(x.start || '00:00')) return;
      if (isFixedLesson(o)) return;
      const here = { lesson: isPrepared(o) ? o : null, item: items[i] || null, from: d };
      if (here.lesson || here.item) queue.push(here);
      moves.push({ ...queue.shift(), to: o });
    });
  }
  return { moves, left: queue };
}

function moveLessonsBack(x) {
  const { moves, left } = planMoveBack(x);
  const place = o => Object.fromEntries(PLACE_KEYS.map(k => [k, o[k]]));
  /* first note all places, then give them out: a record is both a place and a content */
  const todo = moves.map(m => ({
    ...m,
    place: place(m.to),
    empty: m.to.virtual || isPrepared(m.to) ? null : m.to,
    slot: S.timetable.find(s => s.id === m.to.slotId),
  }));
  const stubs = x.lessons.map(l => ({
    ...place(l),
    id: uid(),
    classId: l.classId,
    status: 'cancelled',
    cancelledBy: l.cancelledBy,
    topic: '',
    attendance: {},
    phases: [],
    notes: '',
    created: new Date().toISOString(),
  }));
  const taken = new Set(todo.filter(m => m.lesson).map(m => m.lesson.id));
  todo.forEach(m => {
    if (m.item) m.item.date = m.place.date;
    if (m.lesson) {
      PLACE_KEYS.forEach(k => (m.place[k] == null ? delete m.lesson[k] : (m.lesson[k] = m.place[k])));
      uncancelLesson(m.lesson);
      Object.assign(m.lesson, { attendance: {}, updated: new Date().toISOString() });
      if (m.empty) S.lessons = S.lessons.filter(l => l !== m.empty);
    } else if (m.empty) Object.assign(m.empty, { topic: m.item.topic, planItemId: m.item.id });
    else if (!m.to.virtual && (!m.slot || (m.place.room || '') !== (m.slot.room || '')))
      /* an extra lesson or one with another room: the place is only known from its record, which has just left */
      S.lessons.push({
        ...m.place,
        id: uid(),
        classId: x.classId,
        topic: m.item.topic,
        planItemId: m.item.id,
        status: 'planned',
        attendance: {},
        phases: [],
        notes: '',
        created: new Date().toISOString(),
      });
  });
  /* the day itself stays in the calendar as “cancelled”, empty */
  S.lessons.push(...stubs.filter((s, i) => taken.has(x.lessons[i].id)));
  left.forEach(c => {
    if (c.item) c.item.date = '';
    if (c.lesson) Object.assign(c.lesson, { date: x.date, status: 'cancelled', noMove: true, slotId: '' });
  });
  return { moved: moves.length, left };
}

/* ---------- a copy for another class or group ---------- */
async function copyLessonTo(src, occ, srcId = '') {
  const l = materialize(occ);
  CONTENT_KEYS.forEach(k => {
    if (src[k] != null) l[k] = deepClone(src[k]);
    else delete l[k];
  });
  l.status = plannedStatus(l);
  l.updated = new Date().toISOString();
  if (srcId) await copyLessonFiles(srcId, l);
  return l;
}

/* the files of a lesson once more for another lesson */
async function copyLessonFiles(srcId, l) {
  for (const f of filesOf('lesson:' + srcId)) {
    if (filesOf('lesson:' + l.id).some(x => x.name === f.name)) continue;
    const blob = await getBlob(f.id);
    if (blob)
      S.files.push({ ...f, id: await saveBlob(blob), owner: 'lesson:' + l.id, classId: l.classId, added: new Date().toISOString() });
  }
}

/* a topic of the year plan taken over from last year knows its old lesson (item.from): the preparation comes with it */
function planContent(item) {
  const old = item?.from && S.lessons.find(l => l.id === item.from);
  if (!old) return {};
  return Object.fromEntries(CONTENT_KEYS.filter(k => k !== 'topic' && old[k] != null).map(k => [k, deepClone(old[k])]));
}
