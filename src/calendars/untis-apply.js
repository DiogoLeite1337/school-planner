/* WebUntis: the timetable built from them */
function untisSummaryText(fr) {
  const p = untisPlan(fr);
  if (!p) return t('No lessons found in this calendar.');
  const mine = p.slots.filter(s => s.mine),
    duty = p.slots.filter(s => !s.mine);
  const nEx = (p.exams || []).length;
  return [
    nEx ? t('{n} tests', { n: nEx }) : '',
    t('{n} weekly lessons ({c})', {
      n: mine.length,
      c: [...new Set(mine.map(s => (s.classId.startsWith('new:') ? s.classId.slice(4) : classOf(s.classId).name)))].join(', ') || '—',
    }),
    duty.length ? t('{n} weekly duties', { n: duty.length }) : '',
    p.oneOff.length ? t('{n} single events (substitutions, extra lessons…)', { n: p.oneOff.length }) : '',
    t('{n} lessons that do not take place', { n: sum(mine.map(s => s.missing.length)) }),
    t('export {a} – {b}', { a: fmtShort(p.U.from), b: fmtShort(p.U.to) }),
  ]
    .filter(Boolean)
    .join(' · ');
}

/* bell times from single and multi-period lessons (only while the default bells are set) */
function untisBells(evs) {
  const lens = evs
    .filter(e => e.parts === 1 && e.kind === 'lesson')
    .map(e => mins(e.end) - mins(e.start))
    .filter(m => m >= 40 && m <= 60)
    .sort((a, b) => a - b);
  if (lens.length < 3) return null;
  const p = lens[Math.floor(lens.length / 2)];
  const set = new Map();
  const add = (a, b) => {
    if (b - a >= p - 5 && b - a <= p + 5) set.set(hm(a), hm(b));
  };
  evs
    .filter(e => e.kind === 'lesson')
    .forEach(e => {
      const a = mins(e.start),
        b = mins(e.end);
      if (e.parts === 1) add(a, b);
      else {
        add(a, a + p);
        add(b - p, b);
        if (e.parts === 3) add(b - 2 * p, b - p);
      }
    });
  const out = [...set].sort((x, y) => mins(x[0]) - mins(y[0])).filter((x, i, arr) => !i || mins(x[0]) >= mins(arr[i - 1][1]));
  return out.length >= 4 ? out.map(([s, e], i) => ({ n: i + 1, start: s, end: e })) : null;
}

/* GR1 / GR2 of a weekly lesson: always the same group, or in turns, and the exact group of every date in the export.
   The turns are read from the dates: by calendar week, by odd / even week number, or lesson by lesson. If the order changed on the way, the latest one counts. */
function untisGroupPattern(list) {
  const gs = list.filter(e => e.group);
  if (!gs.length) return null;
  const out = { groupDates: Object.fromEntries(gs.map(e => [e.date, e.group])) };
  const uniq = [...new Set(gs.map(e => e.group))];
  if (uniq.length === 1) {
    out.group = uniq[0];
    return out;
  }
  if (uniq.length > 2) return out;
  gs.sort(by('date'));
  const fits = (list, mode) => {
    const alt = { ref: list[0].date, by: mode };
    const par = {};
    for (const e of list) {
      const w = altParity(alt, e.date);
      if (par[w] && par[w] !== e.group) return null;
      par[w] = e.group;
    }
    return par[0] && par[1] ? { ref: alt.ref, even: par[0], odd: par[1], ...(mode ? { by: mode } : {}) } : null;
  };
  for (let i = 0; i <= gs.length - 2 && !out.groupAlt; i++) {
    const list = gs.slice(i);
    if (i && list.length < 3) break;
    out.groupAlt = fits(list, '') || fits(list, 'iso') || fits(list, 'lesson') || undefined;
  }
  if (!out.groupAlt) delete out.groupAlt;
  return out;
}

/* a planned lesson for which WebUntis has no place any more; “Lessons that do not take place” then offers to move what is prepared in it */
function untisCancel(l) {
  l.status = 'cancelled';
  l.cancelledBy = 'untis';
  l.notes = (l.notes ? l.notes + '\n' : '') + t('Not in WebUntis on this day.');
}

const isAhead = l => ['planned', 'ready'].includes(l.status);

/* the weekly lesson of a slot ended: a lesson already written for a later day goes into the lesson that replaces it on that day, if there is one */
function untisRehouse(old, from, p) {
  S.lessons
    .filter(l => l.slotId === old.id && l.date >= from && l.date <= p.U.to && isAhead(l))
    .forEach(l => {
      const now = p.slots.find(
        s =>
          s.mine &&
          s.classId === l.classId &&
          s.events.some(e => e.date === l.date && mins(e.start) < mins(l.end) && mins(e.end) > mins(l.start)),
      );
      const slot = now && S.timetable.find(x => x.untisKey === now.key);
      if (slot)
        Object.assign(l, { slotId: slot.id, start: slot.start, end: slot.end, room: slot.room || l.room, subjectId: slot.subjectId });
      else untisCancel(l);
    });
}

function applyUntis(fr, n) {
  const p = untisPlan(fr);
  if (!p) return;
  const today = todayISO();
  const sub = name => {
    if (!name) return '';
    let s = S.subjects.find(x => x.name.toUpperCase() === name.toUpperCase());
    if (!s) {
      s = { id: uid(), name, color: PALETTE[S.subjects.length % PALETTE.length] };
      S.subjects.push(s);
    }
    return s.id;
  };
  const duty = p.slots.some(s => !s.mine) || p.oneOff.some(e => !e.mine) ? untisDutyClass(true) : untisDutyClass(false);
  if (JSON.stringify(S.settings.bells) === JSON.stringify(defaultBells())) {
    const b = untisBells(p.U.events);
    if (b) {
      S.settings.bells = b;
      S.settings.period = mins(b[0].end) - mins(b[0].start);
      n.bells = b.length;
    }
  }
  const keep = new Set();
  p.slots.forEach(s => {
    const classId = s.mine ? s.classId : duty.id;
    let sl =
      S.timetable.find(x => x.untisKey === s.key) ||
      S.timetable.find(x => !x.untisKey && x.classId === classId && +x.day === s.day && x.start === s.start);
    const data = {
      classId,
      subjectId: sub(s.subject),
      day: s.day,
      start: s.start,
      end: s.end,
      room: s.room,
      week: 'all',
      from: s.from,
      to: s.to,
      untisKey: s.key,
      source: 'untis',
      label: s.label || '',
    };
    if (s.mine) {
      const gp = untisGroupPattern(s.events);
      if (gp) {
        /* the export forgets the past, the planner does not; and one last date does not turn “in turns” into “always group 1” */
        const past = Object.entries(sl?.groupDates || {}).filter(([d]) => d < p.U.from),
          alt = sl?.groupAlt,
          same = alt?.ref && s.events.every(e => !e.group || String(altParity(alt, e.date) ? alt.odd : alt.even) === e.group);
        gp.groupDates = { ...Object.fromEntries(past), ...gp.groupDates };
        Object.assign(data, { group: '', groupAlt: null, groupDates: null }, gp, same ? { group: '', groupAlt: alt } : {});
      }
    }
    if (sl) {
      Object.assign(sl, data);
      n.updated++;
    } else {
      sl = { id: uid(), ...data };
      S.timetable.push(sl);
      n.slots = (n.slots || 0) + 1;
    }
    keep.add(sl.id);
    // lessons of the export that are missing: they do not take place
    S.slotExceptions = S.slotExceptions.filter(
      x => !(x.slotId === sl.id && x.source === 'untis' && x.date >= p.U.from && x.date <= p.U.to),
    );
    s.missing.forEach(d => {
      S.slotExceptions.push({ slotId: sl.id, date: d, source: 'untis' });
      n.off = (n.off || 0) + 1;
      S.lessons.filter(l => l.slotId === sl.id && l.date === d && isAhead(l)).forEach(untisCancel);
    });
    // cancelled earlier, back in WebUntis now: it takes place after all
    const there = new Set(s.events.map(e => e.date));
    S.lessons
      .filter(l => l.slotId === sl.id && l.status === 'cancelled' && l.cancelledBy === 'untis' && there.has(l.date))
      .forEach(uncancelLesson);
    // a room change on one day → that lesson gets the room
    s.events
      .filter(e => e.room && e.room !== s.room)
      .forEach(e => {
        const o = occurrencesOn(e.date).find(x => x.slotId === sl.id);
        if (o) {
          const l = materialize(o);
          l.room = e.room;
        }
      });
  });
  p.slots
    .filter(s => s.to && s.to < p.U.to)
    .forEach(s => {
      const sl = S.timetable.find(x => x.untisKey === s.key);
      if (sl) untisRehouse(sl, [today, addDaysISO(s.to, 1)].sort()[1], p);
    });
  // timetable slots of your classes that WebUntis does not have stop where the export starts
  const mineIds = new Set(p.matched.map(c => c.id));
  S.timetable
    .filter(x => !keep.has(x.id) && (mineIds.has(x.classId) || (duty && x.classId === duty.id)) && (!x.to || x.to >= p.U.from))
    .forEach(x => {
      if (x.source === 'untis' || !x.from || x.from < p.U.from) {
        x.to = addDaysISO(p.U.from, -1);
        untisRehouse(x, today, p);
        n.ended = (n.ended || 0) + 1;
      }
    });
  // single events
  const seen = new Set();
  p.oneOff.forEach(e => {
    const classId = e.mine ? e.classId : duty.id;
    const key = 'untis:' + e.uid + ':' + e.date;
    seen.add(key);
    const l = S.lessons.find(x => x.untisKey === key);
    const data = {
      classId,
      date: e.date,
      start: e.start,
      end: e.end,
      room: e.room,
      untisKey: key,
      subjectId: sub(e.mine ? e.subject : ''),
    };
    if (e.mine && e.group) data.group = e.group;
    if (l) {
      Object.assign(l, data);
      if (l.status === 'cancelled' && l.cancelledBy === 'untis') uncancelLesson(l);
      n.updated++;
    } else {
      S.lessons.push({
        id: uid(),
        ...data,
        topic: e.mine ? '' : e.label,
        status: e.date < today ? 'done' : 'planned',
        objectives: '',
        activities: e.mine ? '' : e.summary,
        phases: [],
        resources: '',
        homework: '',
        notes: e.mine ? t('Extra lesson from WebUntis.') : '',
        reflection: '',
        attendance: {},
        created: new Date().toISOString(),
        imported: 'WebUntis',
      });
      n.oneoff = (n.oneoff || 0) + 1;
    }
  });
  // single events that disappeared from the export: removed if untouched, otherwise marked
  S.lessons = S.lessons.filter(l => {
    if (!l.untisKey || seen.has(l.untisKey) || l.date < p.U.from || l.date > p.U.to) return true;
    const touched = l.objectives || (l.phases || []).length || l.homework || l.reflection;
    if (!touched) {
      n.removed = (n.removed || 0) + 1;
      return false;
    }
    l.status = 'cancelled';
    l.cancelledBy = 'untis';
    return true;
  });
  (p.exams || []).forEach(e => {
    const key = 'untis:' + e.uid;
    const words = (e.extra || '').replace(UNTIS_EXAM, ' ').trim();
    const x = S.exams.find(k => k.untisKey === key) || S.exams.find(k => !k.untisKey && k.classId === e.classId && k.date === e.date);
    const when = { date: e.date, start: e.start, end: e.end, room: e.room || '' };
    if (x) {
      if (!x.untisKey) {
        x.untisKey = key;
        if (!x.start) Object.assign(x, { start: e.start, end: e.end });
        if (!x.room) x.room = e.room || '';
      } else Object.assign(x, when);
      x.period = periodOf(x.date, x.classId);
      n.updated++;
    } else {
      S.exams.push({
        id: uid(),
        created: new Date().toISOString(),
        title: words || `${t('Test')} ${e.subject || ''}`.trim(),
        classId: e.classId,
        subjectId: sub(e.subject),
        ...when,
        period: periodOf(e.date, e.classId),
        maxPoints: G.max(),
        weight: 1,
        importance: 'medium',
        bareme: [],
        studentIds: e.group ? groupStudents(e.classId, e.group).map(s => s.id) : [],
        room: e.room || '',
        chapters: '',
        untisKey: key,
        flow: { steps: {} },
      });
      n.exams = (n.exams || 0) + 1;
    }
  });
  S.settings.untisSyncedAt = new Date().toISOString();
}
