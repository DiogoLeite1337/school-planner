/* Reading and writing calendar files (.ics) */
function unfoldIcs(text) {
  return text.replace(/\r?\n[ \t]/g, '');
}

/* names of Windows for zones with another time than here (Outlook) */
const ICS_ZONES = {
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Etc/UTC',
  UTC: 'Etc/UTC',
  'GTB Standard Time': 'Europe/Bucharest',
  'FLE Standard Time': 'Europe/Kyiv',
  'Eastern Standard Time': 'America/New_York',
};

function icsDate(line) {
  if (!line) return null;
  const c = line.lastIndexOf(':');
  const params = line.slice(0, c),
    value = line.slice(c + 1).trim();
  const isUtc = /Z$/i.test(value);
  const dateOnly = /VALUE=DATE(?!-TIME)/i.test(params) || /^\d{8}$/.test(value);
  const m = value.replace(/Z$/i, '').match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?)?/);
  if (!m) return null;
  if (dateOnly || m[4] == null) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: null, allDay: true };
  const asSchool = d => {
    const z = zoned(d, schoolTZ());
    return { date: iso(z), time: hm(z.getHours() * 60 + z.getMinutes()), allDay: false };
  };
  if (isUtc) {
    try {
      return asSchool(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0))));
    } catch {
      const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)));
      return { date: iso(d), time: hm(d.getHours() * 60 + d.getMinutes()), allDay: false };
    }
  }
  /* TZID=…: times in another zone are moved to school time (Europe/Brussels = Luxembourg time, nothing changes) */
  let tz = (params.match(/TZID=(?:"([^"]+)"|([^";:]+))/i) || []).slice(1).find(Boolean);
  tz = ICS_ZONES[tz] || tz;
  if (tz && tz !== schoolTZ()) {
    try {
      return asSchool(wallToDate(+m[1], +m[2], +m[3], +m[4], +m[5], +(m[6] || 0), tz));
    } catch {}
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}`, allDay: false };
}

function parseIcs(text) {
  const blocks = unfoldIcs(text)
    .split(/BEGIN:VEVENT/i)
    .slice(1);
  const events = blocks
    .map(b => {
      b = b.split(/END:VEVENT/i)[0].replace(/BEGIN:VALARM[\s\S]*?END:VALARM/gi, ''); // a reminder has a description of its own
      const props = n =>
        [...b.matchAll(new RegExp('(?:^|\\n)(' + n + '(?:;(?:"[^"\\n]*"|[^\\n:"])*)?:[^\\n]*)', 'gi'))].map(r => r[1].trim());
      const prop = n => props(n)[0] || '';
      const val = n => {
        const l = prop(n);
        const m = l.match(/^[^:;]+(?:;(?:[^:"]|"[^"]*")*)?:(.*)$/);
        return m ? m[1].trim() : '';
      };
      const a = icsDate(prop('DTSTART')),
        z = icsDate(prop('DTEND')) || icsLater(a, val('DURATION'));
      if (!a) return null;
      const unesc = s => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
      let endDate = z?.date || a.date;
      if (a.allDay && z?.allDay && endDate > a.date) endDate = addDaysISO(endDate, -1);
      return {
        uid: val('UID') || a.date + (a.time || '') + val('SUMMARY'),
        hasUid: !!val('UID'),
        date: a.date,
        endDate,
        start: a.time || '',
        end: z?.time || '',
        allDay: a.allDay,
        summary: unesc(val('SUMMARY')) || 'Event',
        description: unesc(val('DESCRIPTION')),
        location: unesc(val('LOCATION')),
        status: val('STATUS'),
        rawSummary: unesc(val('SUMMARY')),
        rule: val('RRULE'),
        not: props('EXDATE').flatMap(l => l.slice(l.lastIndexOf(':') + 1).split(',').map(v => icsDate(l.slice(0, l.lastIndexOf(':') + 1) + v)?.date)), // prettier-ignore
        moved: prop('RECURRENCE-ID') ? icsDate(prop('RECURRENCE-ID'))?.date || '' : '',
      };
    })
    .filter(Boolean);
  return icsRepeated(events);
}

/* start + “PT1H30M”, “P2D” → end */
function icsLater(a, dur) {
  const m = a && String(dur).match(/^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/i);
  if (!m) return null;
  const days = 7 * (+m[1] || 0) + (+m[2] || 0);
  if (a.allDay) return { date: addDaysISO(a.date, Math.max(1, days)), time: null, allDay: true };
  const end = mins(a.time) + 60 * (+m[3] || 0) + (+m[4] || 0);
  return { date: addDaysISO(a.date, days + Math.floor(end / 1440)), time: hm(end % 1440), allDay: false };
}

/* events that come back (RRULE) → one event per date, at most two years; single dates can be left out (EXDATE) or moved (RECURRENCE-ID) */
function icsRepeated(events) {
  const moved = new Map();
  events.forEach(e => e.moved && moved.set(e.uid, [...(moved.get(e.uid) || []), e.moved]));
  return events.flatMap(({ rule, not, moved: was, ...e }) => {
    if (was) return [{ ...e, uid: `${e.uid}/${was}` }];
    if (!rule) return [e];
    const out = new Set([...not, ...(moved.get(e.uid) || [])]),
      days = daysBetween(e.date, e.endDate);
    return icsDates(e.date, rule, e.start)
      .filter(d => !out.has(d))
      .map(d => ({ ...e, uid: `${e.uid}/${d}`, date: d, endDate: addDaysISO(d, days) }));
  });
}

const ICS_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];

/* the dates of a rule: FREQ=WEEKLY;INTERVAL=2;BYDAY=MO,WE;UNTIL=… */
function icsDates(first, rule, start = '') {
  const r = Object.fromEntries(rule.toUpperCase().split(';').map(x => x.split('='))); // prettier-ignore
  const step = Math.max(1, +r.INTERVAL || 1),
    count = +r.COUNT || 1000,
    end = r.UNTIL ? icsDate('X:' + r.UNTIL) : null,
    until = end && (end.time && end.time < start ? addDaysISO(end.date, -1) : end.date),
    last = [addDaysISO(first, 731), until].filter(Boolean).sort()[0];
  const by = (r.BYDAY || '').split(',').filter(Boolean).map(x => ({ n: +x.slice(0, -2) || 0, d: ICS_DAYS.indexOf(x.slice(-2)) + 1 })); // prettier-ignore
  const [y0, m0, d0] = first.split('-').map(Number),
    monday = iso(startOfWeek(first));
  const inMonth = d => by.some(b => b.d === weekdayOf(d) && (!b.n || (b.n > 0 ? Math.ceil(+d.slice(8) / 7) === b.n : addDaysISO(d, -7 * b.n).slice(0, 7) !== d.slice(0, 7) && addDaysISO(d, -7 * (b.n + 1)).slice(0, 7) === d.slice(0, 7)))); // prettier-ignore
  const fits = {
    DAILY: d => daysBetween(first, d) % step === 0 && (!by.length || by.some(b => b.d === weekdayOf(d))),
    WEEKLY: d => Math.floor(daysBetween(monday, d) / 7) % step === 0 && (by.length ? by.some(b => b.d === weekdayOf(d)) : weekdayOf(d) === weekdayOf(first)),
    MONTHLY: d => ((+d.slice(0, 4) - y0) * 12 + +d.slice(5, 7) - m0) % step === 0 && (by.length ? inMonth(d) : +d.slice(8) === (+r.BYMONTHDAY || d0)),
    YEARLY: d => (+d.slice(0, 4) - y0) % step === 0 && d.slice(5) === first.slice(5),
  }[r.FREQ]; // prettier-ignore
  if (!fits) return [first];
  const out = [];
  for (let d = first; d <= last && out.length < count; d = addDaysISO(d, 1)) if (fits(d) || d === first) out.push(d);
  return out;
}

function icsStamp(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, mi] = (time || '00:00').split(':').map(Number);
  let x;
  try {
    x = wallToDate(y, m, d, h, mi, 0, schoolTZ());
  } catch {
    x = new Date(y, m - 1, d, h, mi);
  }
  return x
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

function icsEsc(s) {
  return String(s || '')
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/([,;])/g, '\\$1');
}

function buildIcs(from, to) {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School Planner//v10//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:School Planner'];
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const ev = (id, date, start, end, title, desc = '', loc = '') => {
    L.push('BEGIN:VEVENT', 'UID:' + id + '@ifen-planner', 'DTSTAMP:' + stamp);
    if (start && end) L.push('DTSTART:' + icsStamp(date, start), 'DTEND:' + icsStamp(date, end));
    else L.push('DTSTART;VALUE=DATE:' + date.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDaysISO(date, 1).replace(/-/g, ''));
    L.push('SUMMARY:' + icsEsc(title));
    if (desc) L.push('DESCRIPTION:' + icsEsc(desc));
    if (loc) L.push('LOCATION:' + icsEsc(loc));
    L.push('END:VEVENT');
  };
  [from, to] = dayBounds(from, to);
  for (let d = from; d && to && d <= to; d = addDaysISO(d, 1)) {
    occurrencesOn(d).forEach(o => {
      if (o.status === 'cancelled') return;
      ev(o.id.replace(/:/g, '-'), d, o.start, o.end, `${occName(o)}${o.topic ? ' · ' + o.topic : ''}`, o.objectives || '', o.room || '');
    });
  }
  S.exams
    .filter(e => e.date && e.date >= from && e.date <= to)
    .forEach(e => ev('exam-' + e.id, e.date, e.start, endOf(e), `📝 ${classOf(e.classId).name} · ${e.title}`));
  S.tasks
    .filter(x => !x.done && x.due && x.due >= from && x.due <= to)
    .forEach(x => ev('task-' + x.id, x.due, '', '', '☑ ' + x.title, x.notes || ''));
  S.assignments
    .filter(a => a.due && a.due >= from && a.due <= to)
    .forEach(a => ev('as-' + a.id, a.due, '', '', `📥 ${classOf(a.classId).name} · ${a.title}`));
  S.customDays
    .filter(k => k.kind === 'council' && k.start >= from && k.start <= to)
    .forEach(k => ev('council-' + k.id, k.start, k.time || '', k.time ? councilEnd(k) : '', councilTitle(k), '', k.room || ''));
  L.push('END:VCALENDAR');
  return L.map(icsFold).join('\r\n') + '\r\n';
}

/* calendar lines may be 75 bytes long, not characters — é, ü count 2 and emoji 4, and none may be cut in half */
function icsFold(line) {
  const enc = new TextEncoder();
  if (enc.encode(line).length <= 75) return line;
  let out = '',
    n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > 74) {
      out += '\r\n ';
      n = 1;
    }
    out += ch;
    n += b;
  }
  return out;
}
