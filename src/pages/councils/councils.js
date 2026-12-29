/* Class councils: the page.

   Class councils (conseils de classe / Klassenkonferenzen)
   Stored as custom days with kind 'council' (classId, start, time, endTime, room, notes, remarks{studentId:{text,flag}}) */
const councilsAll = () =>
  S.customDays.filter(d => d.kind === 'council').sort((a, b) => (a.start + (a.time || '')).localeCompare(b.start + (b.time || '')));

const councilTitle = k => `${t('Class council')} ${classOf(k.classId).name || ''}`.trim();

function councilEnd(k) {
  if (k.endTime) return k.endTime;
  if (!k.time) return '';
  const next = councilsAll().find(o => o !== k && o.start === k.start && o.time && mins(o.time) > mins(k.time) && o.room === k.room);
  const d = next ? Math.min(+S.settings.councilMinutes || 30, mins(next.time) - mins(k.time)) : +S.settings.councilMinutes || 30;
  return hm(mins(k.time) + Math.max(10, d));
}

function councilStats(k) {
  const per = periodOf(k.start, k.classId);
  const sts = studentsOf(k.classId);
  const gs = sts.map(s => G.periodGrade(k.classId, s.id, '', per)).filter(Boolean);
  const task =
    S.tasks.find(
      x =>
        x.classId === k.classId &&
        String(x.importKey || '').startsWith('council-grades') &&
        x.due <= k.start &&
        x.due >= addDaysISO(k.start, -21),
    ) || S.tasks.find(x => x.councilId === k.id);
  const exams = G.examsFor(k.classId, '', per);
  const pending = exams.filter(e => G.stats(e).pending > 0 && e.date && e.date <= k.start).length;
  return {
    per,
    n: sts.length,
    avg: gs.length ? sum(gs.map(g => g.final)) / gs.length : null,
    low: gs.filter(g => !g.pass).length,
    exams: exams.length,
    req: classOf(k.classId).mandatoryExams || 0,
    task,
    pending,
    remarks: Object.values(k.remarks || {}).filter(r => r.text || r.flag).length,
  };
}

PAGES.councils = {
  title: () => t('Class councils'),
  render(root) {
    const all = councilsAll();
    const today = todayISO();
    const up = all.filter(k => k.start >= today),
      past = all.filter(k => k.start < today).reverse();
    const show = S.settings.councilsInCalendar !== false;
    const card = k => {
      const c = classOf(k.classId),
        st = councilStats(k),
        d = daysBetween(today, k.start);
      return `<div class="card council-card" style="--c:${esc(c.color || '#7c3aed')}">
        <div class="card-head"><div class="row gap-12" style="min-width:0"><span class="avatar" style="background:${esc(c.color || '#7c3aed')};color:#fff">${esc(initials(c.name || '?'))}</span><div style="min-width:0"><h3 class="ellipsis">${esc(c.name || t('Class'))} · ${esc(st.per || '')}</h3><div class="sub">${esc(fmtLong(k.start))}${k.time ? ` · ${esc(k.time)}–${esc(councilEnd(k))}` : ''}${k.room ? ' · ' + esc(k.room) : ''}</div></div></div>
          <span class="when ${d < 0 ? '' : d <= 3 ? 'soon' : ''}">${relDay(k.start)}</span></div>
        <div class="card-body">
          <div class="council-kpis"><div><span class="v">${st.n}</span><span class="l">${t('Students')}</span></div><div><span class="v">${st.avg != null ? G.fmt(st.avg) : '—'}</span><span class="l">${t('Average')} /${G.max()}</span></div><div><span class="v" style="${st.low ? 'color:var(--danger-text)' : ''}">${st.low}</span><span class="l">${t('Below pass')}</span></div><div><span class="v" style="${st.req && st.exams < st.req ? 'color:var(--warn-text)' : ''}">${st.exams}${st.req ? '/' + st.req : ''}</span><span class="l">${t('Tests')}</span></div></div>
          <div class="stack mt-12" style="gap:6px;font-size:13px">
            ${st.task ? `<button class="list-row council-line" data-a="openTask" data-id="${st.task.id}">${icon(st.task.done ? 'checkcircle' : 'flag', 'sm')}<span class="grow ellipsis">${esc(st.task.title)}</span><span class="when ${dueClass(st.task.due, st.task.done)}">${st.task.done ? t('done') : relDay(st.task.due)}</span></button>` : ''}
            ${st.pending ? `<div class="council-line warn">${icon('alert', 'sm')}<span>${t('{n} tests not fully marked yet', { n: st.pending })}</span></div>` : ''}
            ${st.remarks ? `<div class="council-line">${icon('note', 'sm')}<span>${t('{n} remarks prepared', { n: st.remarks })}</span></div>` : ''}
          </div>
          <div class="row wrap mt-12" style="gap:6px"><button class="btn sm primary" data-a="councilSheet" data-id="${k.id}">${icon('clipboard', 'sm')}${t('Prepare')}</button><button class="btn sm" data-a="councilReport" data-id="${k.id}">${icon('download', 'sm')}${t('Report')}</button><button class="btn sm ghost" data-a="councilIcs" data-id="${k.id}" title="${t('Add to my phone / Outlook calendar')}">${icon('calendar', 'sm')}<span class="hide-xs">.ics</span></button><button class="btn sm ghost" data-a="councilEdit" data-id="${k.id}">${icon('edit', 'sm')}</button><a class="btn sm ghost" href="#/class/${k.classId}" title="${t('Class')}">${icon('users', 'sm')}<span class="hide-xs">${t('Class')}</span></a></div>
        </div></div>`;
    };
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Every class council with the marks it needs, students below the pass mark and your remarks — ready to print or export.')}</p></div>
        <div class="toolbar"><label class="check-row" style="font-size:13px"><input type="checkbox" data-c="councilCal" ${show ? 'checked' : ''}> ${t('Show in calendar')}</label><button class="btn" data-a="councilIcsAll" ${up.length ? '' : 'disabled'} title="${t('Add all to my calendar (.ics)')}">${icon('calendar', 'sm')}<span class="hide-xs">${t('Add all to my calendar (.ics)')}</span></button><button class="btn primary" data-a="councilNew">${icon('plus', 'sm')}${t('Class council')}</button></div></div>
      ${all.length ? '' : `<div class="card">${emptyState('users', t('No class councils yet'), t('Import the council calendar (Excel) on the Import page, or add them here.'), `<a class="btn" href="#/import">${icon('upload', 'sm')}${t('Import')}</a>`)}</div>`}
      ${up.length ? `<div class="section-title" style="margin-top:0">${t('Upcoming')} · ${up.length}</div><div class="grid c2 mb-16">${up.map(card).join('')}</div>` : ''}
      ${past.length ? `<div class="section-title">${t('Past')} · ${past.length}</div><div class="grid c2">${past.map(card).join('')}</div>` : ''}`;
  },
};

C.councilCal = el => {
  S.settings.councilsInCalendar = el.checked;
  commit();
  toast(el.checked ? t('Class councils are shown in the calendar.') : t('Class councils are hidden in the calendar.'));
};

A.councilNew = () => openCouncilForm(null);
A.councilEdit = el => openCouncilForm(el.dataset.id);

A.councilReport = el => {
  const k = S.customDays.find(d => d.id === el.dataset.id);
  if (k) reportMenu(el, () => councilReport(k));
};

A.openCouncil = el => {
  const k = S.customDays.find(d => d.id === el.dataset.id);
  if (!k) return;
  popMenu(el, [
    { title: `${councilTitle(k)} · ${k.time || ''}` },
    { label: t('Prepare'), icon: 'clipboard', act: () => openCouncilSheet(k.id) },
    { label: t('Report'), icon: 'download', act: () => go('reports/council/' + k.id) },
    { label: t('Edit'), icon: 'edit', act: () => openCouncilForm(k.id) },
    { label: t('All class councils'), icon: 'users', act: () => go('councils') },
  ]);
};

function councilIcs(list) {
  const stamp = new Date()
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//School Planner//councils//EN', 'CALSCALE:GREGORIAN'];
  list.forEach(k => {
    L.push('BEGIN:VEVENT', 'UID:council-' + k.id + '@school-planner', 'DTSTAMP:' + stamp);
    if (k.time) L.push('DTSTART:' + icsStamp(k.start, k.time), 'DTEND:' + icsStamp(k.start, councilEnd(k)));
    else L.push('DTSTART;VALUE=DATE:' + k.start.replace(/-/g, ''), 'DTEND;VALUE=DATE:' + addDaysISO(k.start, 1).replace(/-/g, ''));
    L.push(
      'SUMMARY:' + icsEsc(councilTitle(k)),
      ...(k.room ? ['LOCATION:' + icsEsc(k.room)] : []),
      'BEGIN:VALARM',
      'TRIGGER:-PT30M',
      'ACTION:DISPLAY',
      'DESCRIPTION:' + icsEsc(councilTitle(k)),
      'END:VALARM',
      'END:VEVENT',
    );
  });
  L.push('END:VCALENDAR');
  return L.join('\r\n');
}

A.councilIcs = el => {
  const k = S.customDays.find(d => d.id === el.dataset.id);
  if (k) downloadText(councilIcs([k]), `${councilTitle(k)} ${k.start}.ics`, 'text/calendar');
};

A.councilIcsAll = () => {
  const up = councilsAll().filter(k => k.start >= todayISO());
  downloadText(councilIcs(up), t('Class councils') + '.ics', 'text/calendar');
  toast(t('Open the file on your phone or in Outlook — {n} councils with a reminder 30 min before.', { n: up.length }));
};
