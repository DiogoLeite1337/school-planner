/* WebUntis: what the events of the export mean.

   WebUntis (iCal export): the timetable built from the real lessons.
   - lessons that come back every week (same class, weekday, time) → timetable slots
   - a weekly lesson missing on a school day in the export → it does not take place
   - one-off lessons, substitutions, supervisions, permanences → single entries
   - bell times taken from the lessons when the default bells are still set
   The export only covers some weeks; slots keep repeating after it ends. */
const isUntis = text => /WebUntis/i.test(text) || (/iCal4j/i.test(text) && /UID:\d+-\d+/.test(text));

/* a half class: “5G8 INFOR GR1”, “5G8_GR2 INFOR”, “Gr. 1”, “Gruppe 2”, “groupe 1” → '1' / '2' (taken out before the rest is read) */
const UNTIS_GROUP = /(?:^|[\s_\-/(,;])(?:GR|Gr|gr|Gruppe|gruppe|Groupe|groupe|Group|group)\.?\s*-?\s*([1-9])(?=$|[\s_\-/),;])/;

function untisGroup(sum) {
  const m = String(sum || '').match(UNTIS_GROUP);
  return m
    ? {
        group: m[1],
        rest: String(sum)
          .replace(UNTIS_GROUP, m[0].match(/^[\s_\-/(,;]/) ? ' ' : '')
          .replace(/[_-]\s/g, ' ')
          .replace(/\s+/g, ' ')
          .trim(),
      }
    : { group: '', rest: String(sum || '') };
}

function untisSummary(sum) {
  const gr = untisGroup(sum);
  const group = gr.group;
  const s = gr.rest.trim();
  if (!s) return { kind: 'supervision', classes: [], subject: '', extra: '', group };
  const parts = s.split(/;\s*/);
  const last = parts.pop().trim().split(/\s+/);
  const classes = [...parts.map(x => x.trim()), last[0]];
  if (!classes.every(c => /^\d{1,2}[A-Z][A-Z0-9/]*$/i.test(c)))
    return { kind: 'duty', classes: [], subject: s.split(/\s+/)[1] || s, extra: s, group };
  return { kind: 'lesson', classes, subject: last[1] || '', extra: last.slice(2).join(' '), group };
}

function untisFragment(text, source = 'WebUntis') {
  const fr = newFrag('untis');
  const ev = parseIcs(text).filter(x => !x.allDay && x.start);
  const head = (text.match(/^(?:X-WR-CALNAME|NAME):(.*)$/im) || [])[1] || '';
  fr.untis = {
    source,
    calName: head.trim(),
    events: ev.map(x => ({
      uid: x.uid,
      date: x.date,
      start: x.start,
      end: x.end,
      summary: x.rawSummary ?? x.summary,
      room: x.location,
      parts: Math.max(1, (x.uid.match(/-/g) || []).length),
      cancelled: /CANCELLED/i.test(x.status || ''),
      ...untisSummary(x.rawSummary ?? x.summary),
      exam: UNTIS_EXAM.test((x.rawSummary ?? x.summary ?? '') + ' ' + (x.description || '')),
      desc: x.description || '',
    })),
  };
  if (ev.length) {
    const ds = ev.map(x => x.date).sort();
    fr.untis.from = ds[0];
    fr.untis.to = ds[ds.length - 1];
  }
  return fr;
}

/* a test entered in WebUntis: “5G8 INFOR Test”, “Prüfung”, “Klassenarbeit”, “Devoir en classe”, “Examen” … */
const UNTIS_EXAM =
  /(?:^|[\s:(,;-])(Prüfung|Pruefung|Klausur|Klassenarbeit|Test|Devoir|Examen|Exam|Contr[oô]le|Interro(?:gation)?|[ÉE]preuve)(?=$|[\s:),;.-])/i;

const untisDutyName = () => t('Duties & substitutions');

function untisDutyClass(create) {
  let c = S.classes.find(x => x.duty);
  if (!c && create) {
    c = {
      id: uid(),
      name: untisDutyName(),
      color: '#64748b',
      duty: true,
      periodType: 'trimester',
      info: t('Supervisions, permanences and substitutions from WebUntis.'),
      room: '',
      level: '',
      language: '',
    };
    S.classes.push(c);
  }
  return c;
}

/* what the export means for the planner (computed without changing anything) */
function untisPlan(fr) {
  const U = fr.untis;
  if (!U || !U.events.length) return null;
  const own = new Map(); // class name in export → planner class
  const ownClass = names => {
    for (const n of names) {
      if (!own.has(n))
        own.set(
          n,
          matchClass(n) ||
            (fr.classes?.length
              ? matchClass(
                  n,
                  fr.classes.filter(c => !c.training && !c.duty).map(c => ({ ...c, id: 'new:' + c.name })),
                )
              : null) ||
            null,
        );
      if (own.get(n)) return own.get(n);
    }
    return null;
  };
  /* a lesson of your class in another subject (oral exam, substitution) is not your lesson */
  const subjOk = (c, subj) => {
    const known = [
      c.subjectName,
      (programmeFor(c)?.id || '').split('-').slice(1).join('-'),
      ...S.timetable.filter(x => x.classId === c.id && x.subjectId).map(x => subjectOf(x.subjectId).name),
    ]
      .filter(Boolean)
      .join(' ')
      .toUpperCase();
    if (!known || !subj) return true;
    const s = subj.toUpperCase();
    return known.includes(s) || known.includes(s.replace(/\d+$/, ''));
  };
  const evs = U.events
    .filter(e => !e.cancelled)
    .map(e => {
      let c = e.kind === 'lesson' ? ownClass(e.classes) : null;
      if (c && !subjOk(c, e.subject)) c = null;
      return {
        ...e,
        classId: c?.id || '',
        mine: !!c,
        wd: weekdayOf(e.date),
        label: c ? '' : e.kind === 'supervision' ? `${t('Supervision')} · ${e.room}` : e.summary,
      };
    });
  // patterns: same class (or same duty), weekday, start, end, subject
  const pk = e =>
    [e.mine ? e.classId : 'duty:' + (e.kind === 'supervision' ? 'sup' : e.summary), e.wd, e.start, e.end, e.mine ? e.subject : ''].join(
      '|',
    );
  const exams = evs.filter(e => e.exam && e.mine);
  const groups = new Map();
  evs
    .filter(e => !(e.exam && e.mine))
    .forEach(e => {
      const k = pk(e);
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(e);
    });
  const slots = [],
    oneOff = [];
  for (const [key, list] of groups) {
    const e0 = list[0];
    const dates = new Set(list.map(e => e.date));
    // the weekday's school days inside the export
    const cand = [];
    for (let d = U.from; d <= U.to; d = addDaysISO(d, 1)) if (weekdayOf(d) === e0.wd && isSchoolDay(d)) cand.push(d);
    const sorted = [...dates].sort();
    const first = sorted[0],
      last = sorted[sorted.length - 1];
    /* weekly = there on most of the school days between its first and its last date (e.g. ATELI1 until the end of S1) */
    const span = cand.filter(d => d >= first && d <= last);
    const n = span.filter(d => dates.has(d)).length;
    /* a weekly lesson the planner already has stays one, also when the export only shows its last one or two dates (end of the year) */
    const old = S.timetable.find(x => x.untisKey === key && (!x.to || x.to >= first));
    if (n >= (old ? 1 : 3) && n >= span.length * 0.6) {
      const before = cand.filter(d => d < first).length,
        after = cand.filter(d => d > last).length;
      const rooms = {};
      list.forEach(e => (rooms[e.room] = (rooms[e.room] || 0) + 1));
      const room = Object.entries(rooms).sort((a, b) => b[1] - a[1])[0][0];
      /* The export begins today, not in September. Known lessons keep their beginning (the first dates can just be cancelled); a lesson that
         appears later in the year begins with the export, or it would be drawn into the months before as well */
      const later = S.timetable.some(x => x.source === 'untis');
      const from = old && (!old.from || old.from < U.from) ? old.from || '' : before >= 2 ? first : later ? U.from : '',
        to = after >= 2 ? last : '';
      const missing = cand.filter(d => !dates.has(d) && (!from || d >= from) && (!to || d <= to));
      slots.push({
        key,
        classId: e0.classId,
        mine: e0.mine,
        label: e0.label,
        subject: e0.mine ? e0.subject : '',
        day: e0.wd,
        start: e0.start,
        end: e0.end,
        room,
        from,
        to,
        missing,
        events: list,
        classes: e0.classes,
        extra: e0.extra,
      });
    } else oneOff.push(...list);
  }
  return {
    U,
    slots,
    oneOff,
    exams,
    unmatched: [...own].filter(([, c]) => !c).map(([n]) => n),
    matched: [...new Set([...own.values()].filter(Boolean))],
  };
}
