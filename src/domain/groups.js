/* Half classes (GR1 / GR2), also in alternating weeks */
/* ---------- Groups: a class taught in halves (WebUntis GR1 / GR2) ----------
   student.group = '1' | '2' | … ('' = not split, counts in every group)
   slot: group (always the same group), groupAlt {ref, even, odd, by} (alternation, see altParity), groupDates {date: g} (from WebUntis)
   lesson.group overrides the slot for one lesson ('' = whole class) */
const groupShort = g => (g ? t('Gr. {n}', { n: g }) : '');

const groupLabel = g => (g ? t('Group {n}', { n: g }) : t('Whole class'));

const weekParity = (ref, d) => {
  const w = Math.round(daysBetween(iso(startOfWeek(ref)), iso(startOfWeek(d))) / 7);
  return ((w % 2) + 2) % 2;
};

/* which of the two groups a date has, counted from the reference date:
   by '' = every calendar week · 'iso' = odd / even week numbers (2026 has a week 53, so the order turns at New Year) · 'lesson' = every lesson that takes place, holidays not counted */
function altParity(alt, d) {
  if (alt.by === 'iso') return isoWeek(d) % 2 === isoWeek(alt.ref) % 2 ? 0 : 1;
  if (alt.by === 'lesson')
    return memo(`ap:${alt.ref}:${d}`, () => {
      const step = d < alt.ref ? -7 : 7;
      let n = 0;
      for (let x = alt.ref, i = 0; x !== d && i < 60; i++) {
        x = addDaysISO(x, step);
        if (step > 0 ? x > d : x < d) break;
        if (isSchoolDay(x)) n++;
      }
      return n % 2;
    });
  return weekParity(alt.ref, d);
}

function classGroups(cid) {
  const set = new Set(S.students.filter(s => s.classId === cid && s.group).map(s => String(s.group)));
  S.timetable.forEach(sl => {
    if (sl.classId !== cid) return;
    if (sl.group) set.add(String(sl.group));
    if (sl.groupAlt) {
      set.add(String(sl.groupAlt.even));
      set.add(String(sl.groupAlt.odd));
    }
    Object.values(sl.groupDates || {}).forEach(g => set.add(String(g)));
  });
  if (classOf(cid).groups) set.add('1').add('2');
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}

const inGroup = (s, g) => !g || !s.group || String(s.group) === String(g);
const groupStudents = (cid, g) => studentsOf(cid).filter(s => inGroup(s, g));

function slotGroupOn(sl, d) {
  if (!sl) return '';
  const x = sl.groupDates?.[d];
  if (x) return String(x);
  if (sl.groupAlt?.ref) return String((altParity(sl.groupAlt, d) ? sl.groupAlt.odd : sl.groupAlt.even) || '');
  return sl.group ? String(sl.group) : '';
}

function occGroup(o) {
  if (!o) return '';
  if (o.group != null) return String(o.group);
  return o.slotId
    ? slotGroupOn(
        S.timetable.find(x => x.id === o.slotId),
        o.date,
      )
    : '';
}

const occName = o => {
  const c = classOf(o.classId);
  const g = c.duty ? '' : occGroup(o);
  return c.name + (g ? ' · ' + groupShort(g) : '');
};

/* what a lesson is called in lists: class and group — a duty (supervision, PERMA) by its label */
const lessonName = o => {
  const c = classOf(o.classId);
  return c.duty ? o.topic || c.name : occName(o);
};

/* the end of an entry; a test typed in with a start time only counts as one lesson long */
const endOf = x => x.end || (x.start ? hm(mins(x.start) + (+S.settings.period || 50)) : '');

const lessonStudents = o => groupStudents(o.classId, occGroup(o));

/* the group of the class's latest lesson up to today (default for Scratch viewer and code review) */
function latestGroup(cid) {
  if (!classGroups(cid).length) return '';
  const today = todayISO();
  for (let i = 0; i < 21; i++) {
    const d = addDaysISO(today, -i);
    const o = occurrencesOn(d)
      .filter(x => x.classId === cid && x.status !== 'cancelled')
      .pop();
    if (o) return occGroup(o);
  }
  return '';
}
