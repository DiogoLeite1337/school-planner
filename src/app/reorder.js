/* Putting things into another order or place by dragging: students, classes, topics of the year plan, lessons of the timetable.
   What is dropped on another entry takes its place, the others move up. */
const dragAttr = (kind, id) =>
  `draggable="true" data-drag="${kind}:${esc(id)}"${['student', 'plan'].includes(kind) ? ` data-drop="${kind}:${esc(id)}"` : ''}`;

/* a handle where the row itself holds fields to type in */
const dragGrip = (kind, id) =>
  `<span class="drag-grip" draggable="true" data-drag="${kind}:${esc(id)}" title="${t('Drag to another place')}" aria-hidden="true"></span>`;

/* what is dragged is shown as a whole row, or with its name when a row cannot stand alone */
const dragRow = el => el.closest('[data-drag-row]') || el;

function dragGhost(el) {
  const row = dragRow(el);
  if (row.tagName !== 'TR') return row.cloneNode(true);
  const g = document.createElement('div');
  g.textContent = $('.topic', row)?.value || $('strong', row)?.textContent || row.textContent.trim().slice(0, 60);
  g.style.padding = '12px 16px';
  g.style.fontWeight = '600';
  return g;
}

/* the entry at place from goes to place to */
function moveInList(list, from, to) {
  const out = [...list];
  out.splice(to, 0, ...out.splice(from, 1));
  return out;
}

function orderStudents(id, before) {
  const s = studentOf(id),
    list = studentsOf(s.classId),
    from = list.indexOf(s),
    to = list.findIndex(x => x.id === before);
  if (from < 0 || to < 0 || from === to) return;
  withUndo(t('Moved'), () => moveInList(list, from, to).forEach((x, i) => (x.order = i)));
}

/* the order counts everywhere: menus, chips, timetable. It is kept in the class, so that the other device gets it too */
function orderClasses(id, before) {
  const from = S.classes.findIndex(c => c.id === id),
    to = S.classes.findIndex(c => c.id === before);
  if (from < 0 || to < 0 || from === to) return;
  withUndo(t('Moved'), () => {
    S.classes = moveInList(S.classes, from, to);
    S.classes.forEach((c, i) => (c.order = i));
  });
}

/* the topics change places, the dates of the lessons stay where they are */
function orderTopics(id, before) {
  const plan = S.plans.find(p => (p.items || []).some(i => i.id === id));
  const list = (plan?.items || []).slice().sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999')),
    from = list.findIndex(i => i.id === id),
    to = list.findIndex(i => i.id === before);
  if (from < 0 || to < 0 || from === to) return;
  const dates = list.map(i => i.date);
  withUndo(t('Topic moved, the dates of the lessons stay'), () => {
    plan.items = moveInList(list, from, to);
    plan.items.forEach((i, k) => (i.date = dates[k]));
  });
}

/* start and end when a lesson begins at another bell: it keeps its number of periods */
function bellSpan(x, start) {
  const bells = S.settings.bells || [],
    n = bells.filter(b => mins(b.start) < mins(x.end) && mins(b.end) > mins(x.start)).length,
    k = bells.findIndex(b => b.start === start),
    whole = bells.some(b => b.start === x.start) && bells.some(b => b.end === x.end),
    last = whole && bells[k + Math.max(1, n) - 1];
  return { start, end: last ? last.end : hm(Math.min(mins(start) + mins(x.end) - mins(x.start), 1439)) };
}

/* the usual week: a slot goes to another day or period */
function moveSlot(id, day, start) {
  const s = S.timetable.find(x => x.id === id);
  if (!s || (+s.day === +day && s.start === start)) return;
  if (s.source === 'untis') return toast(t('This lesson comes from WebUntis, the next update would put it back.'), { ms: 6000 });
  withUndo(t('Timetable saved'), () => Object.assign(s, { day: +day }, bellSpan(s, start)));
}

/* the real week: one lesson or test goes to another day or period */
function moveInWeek(kind, id, date, start) {
  const exam = kind === 'exam',
    x = exam ? S.exams.find(e => e.id === id) : findOccurrence(id);
  if (!x || (x.date === date && x.start === start)) return;
  const at = bellSpan({ start: x.start, end: endOf(x) }, start);
  moveOccurrence(x, exam, date, at.start, at.end);
}
