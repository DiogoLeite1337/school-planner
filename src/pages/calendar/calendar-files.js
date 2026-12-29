/* Calendar: importing and exporting .ics, days off */
function importCalendarPicker() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.ics,.ical,.csv,text/calendar,text/csv';
  inp.onchange = async () => {
    const f = inp.files[0];
    if (!f) return;
    const text = await blobText(f);
    importCalendarText(text, f.name);
  };
  inp.click();
}

/* a calendar as CSV (Outlook, Google, a table of the school) → the same entries as from an .ics file */
function csvEvents(rows) {
  const COLS = {
    title: /subject|summary|title|titre|betreff|sujet|objet|[ée]v[ée]nement|ereignis|event|name|bezeichnung/,
    date: /start ?date|beginnt am|commence le|^date|datum|^d[ée]but$|^von$|^tag$|^jour$/,
    endDate: /end ?date|endet am|(finit|se termine) le|date de fin|enddatum/,
    st: /start ?time|beginnt um|commence [àa]|heure|uhrzeit|beginn|^time|^zeit/,
    en: /end ?time|endet um|(finit|se termine) [àa]|^fin|^ende|^bis/,
    room: /location|lieu|^ort|raum|salle|room/,
    text: /description|beschreibung|remarque|bemerkung/,
  };
  const h = rows.slice(0, 10).findIndex(r => r.some(c => COLS.date.test(String(c).trim().toLowerCase())));
  if (h < 0) return [];
  const head = rows[h].map(c => String(c).trim().toLowerCase()),
    used = new Set(),
    col = Object.fromEntries(
      ['date', 'endDate', 'title', 'st', 'en', 'room', 'text'].map(k => {
        const j = head.findIndex((c, i) => c && !used.has(i) && COLS[k].test(c));
        if (j >= 0) used.add(j);
        return [k, j];
      }),
    );
  const body = rows.slice(h + 1),
    at = (r, k) => String(r[col[k]] ?? '').trim();
  /* American dates (12/31/2026): one day above 12 in the place of the month shows it */
  const american = body.some(r => /^\d{1,2}\/(1[3-9]|2\d|3[01])\//.test(at(r, 'date'))) && !body.some(r => /^(1[3-9]|2\d|3[01])\//.test(at(r, 'date'))); // prettier-ignore
  const date = v => parseLooseDate(american ? v.replace(/^(\d{1,2})\/(\d{1,2})\//, '$2/$1/') : v);
  return body
    .map(r => {
      const day = date(at(r, 'date')),
        start = parseLooseTime(at(r, 'st')),
        until = parseLooseTime(at(r, 'en'));
      let last = date(at(r, 'endDate'));
      const allDay = !start || (start === '00:00' && (!until || until === '00:00'));
      if (allDay && start && last > day) last = addDaysISO(last, -1); // Outlook: until 00:00 of the next day
      return {
        uid: 'csv-' + day + start + at(r, 'title'),
        date: day,
        endDate: last > day ? last : day,
        start: allDay ? '' : start,
        end: allDay ? '' : until,
        summary: at(r, 'title') || t('Event'),
        location: at(r, 'room'),
        description: at(r, 'text'),
        allDay,
      };
    })
    .filter(x => x.date);
}

function importCalendarText(text, source) {
  const items = /BEGIN:VCALENDAR/i.test(text) ? parseIcs(text) : csvEvents(parseCsv(text));
  if (!items.length) {
    toast(t('No events found in this file'));
    return;
  }
  const targets = S.classes.filter(c => !c.archived);
  const trainingCls = S.classes.find(c => c.training) || S.classes[0];
  formModal({
    title: t('Import {n} events', { n: items.length }),
    sub: esc(source),
    submit: t('Import'),
    fields: [
      {
        k: 'classId',
        label: t('Put timed events into'),
        type: 'select',
        opts: targets.map(c => [c.id, c.name + (c.training ? ' (' + t('training') + ')' : '')]),
      },
      {
        k: 'allday',
        label: t('All-day events'),
        type: 'select',
        opts: [
          ['event', t('Show as events')],
          ['noschool', t('Treat as days off')],
          ['skip', t('Skip')],
        ],
      },
      {
        k: 'info',
        type: 'info',
        html: `<div class="callout">${icon('refresh', 'sm')}<div>${t('Importing the same file again updates existing events instead of duplicating them.')}</div></div>`,
      },
    ],
    value: { classId: trainingCls?.id, allday: 'event' },
    onSave(d) {
      let n = 0;
      withUndo(
        () => t('{n} events imported', { n }),
        () =>
          items.forEach(x => {
            if (x.allDay) {
              if (d.allday === 'skip') return;
              const old = S.importedDays.find(e => e.uid === x.uid) || S.customDays.find(e => e.uid === x.uid);
              if (old) {
                Object.assign(old, { name: x.summary, start: x.date, end: x.endDate || x.date });
                n++;
                return;
              }
              if (!S.importedDays.some(e => e.uid === x.uid) && !S.customDays.some(e => e.uid === x.uid)) {
                if (d.allday === 'noschool')
                  S.customDays.push({ id: uid(), uid: x.uid, name: x.summary, start: x.date, end: x.endDate || x.date, type: 'noschool' });
                else S.importedDays.push({ uid: x.uid, name: x.summary, start: x.date, end: x.endDate || x.date, source });
                n++;
              }
              return;
            }
            const ex = S.lessons.find(l => l.icsUid === x.uid);
            const data = { date: x.date, start: x.start, end: x.end || hm(mins(x.start) + 60), topic: x.summary, room: x.location || '' };
            if (ex) {
              Object.assign(ex, data);
              if (!ex.userClassSet) ex.classId = d.classId;
              if (x.description && !ex.activities) ex.activities = x.description;
            } else
              S.lessons.push({
                id: uid(),
                icsUid: x.uid,
                classId: d.classId,
                subjectId: '',
                ...data,
                activities: x.description || '',
                status: x.date < todayISO() ? 'done' : 'planned',
                attendance: {},
                phases: [],
                notes: '',
                created: new Date().toISOString(),
                imported: source,
              });
            n++;
          }),
      );
    },
  });
}

function exportIcsDialog() {
  const y = getActiveYear();
  formModal({
    title: t('Export to phone calendar'),
    sub: t('Creates an .ics file you can open on your phone or import into Outlook / Google Calendar.'),
    submit: t('Download .ics'),
    fields: [
      { k: 'from', label: t('From'), type: 'date' },
      { k: 'to', label: t('To'), type: 'date' },
    ],
    value: { from: todayISO() > y.start ? todayISO() : y.start, to: y.end },
    onSave(d) {
      downloadText(buildIcs(d.from, d.to), `planner-${d.from}-${d.to}.ics`, 'text/calendar');
    },
  });
}

function openCustomDayForm(id, preset = {}) {
  const x = id ? S.customDays.find(d => d.id === id) : null;
  formModal({
    title: x ? t('Edit day') : t('Day off / school event'),
    fields: [
      { k: 'name', label: t('Name'), req: true, span: true, ph: t('e.g. Journée pédagogique, school trip, conference day') },
      { k: 'start', label: t('From'), type: 'date', req: true },
      { k: 'end', label: t('To'), type: 'date' },
      {
        k: 'type',
        label: t('Type'),
        type: 'select',
        span: true,
        opts: [
          ['noschool', t('No lessons (day off)')],
          ['event', t('Event — lessons still happen')],
        ],
      },
    ],
    value: x ? { ...x } : { name: '', start: preset.start || todayISO(), end: '', type: 'noschool' },
    onDelete: x
      ? () => {
          withUndo(t('Deleted'), () => {
            S.customDays = S.customDays.filter(d => d.id !== x.id);
          });
        }
      : null,
    onSave(d) {
      if (!d.end || d.end < d.start) d.end = d.start;
      if (x) Object.assign(x, d);
      else S.customDays.push({ id: uid(), ...d });
      commit();
    },
  });
}
