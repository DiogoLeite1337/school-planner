/* My week */
let weekCursor = null,
  weekArg = null;

function defaultWeekStart() {
  const d = schoolNow();
  const wd = (d.getDay() + 6) % 7;
  return iso(startOfWeek(wd >= 5 || (wd === 4 && d.getHours() >= 18) ? addDays(d, 7) : d));
}

function weekData(ws) {
  const days = Array.from({ length: 7 }, (_, i) => addDaysISO(ws, i)).filter((d, i) => i < 5 || occurrencesOn(d).length);
  /* Saturday / Sunday only when something is on */ const we = addDaysISO(ws, 6);
  const today = todayISO();
  const rows = days.map(d => ({ d, info: dayInfo(d), occ: occurrencesOn(d) }));
  const alerts = [];
  S.exams.forEach(e => {
    if (!e.date) return;
    const f = examFlow(e);
    const draft = f.find(s => s.k === 'draft');
    const review = f.find(s => s.k === 'review');
    if (e.date >= ws && e.date <= addDaysISO(we, 14) && draft && !draft.done && draft.due <= we)
      alerts.push({
        lvl: 'warn',
        ic: 'award',
        text: t('Write the test “{t}” for {c} now (on {d})', { t: e.title, c: classOf(e.classId).name, d: fmtShort(e.date) }),
        a: 'gbOpenExamAny',
        id: e.id,
        sw: `step:${e.id}|draft`,
      });
    else if (review && !review.done && review.due >= ws && review.due <= we)
      alerts.push({
        lvl: 'warn',
        ic: 'mail',
        text: t('Send “{t}” to your tutor by {d}', { t: e.title, d: fmtShort(review.due) }),
        a: 'gbOpenExamAny',
        id: e.id,
        sw: `step:${e.id}|review`,
      });
    else if (e.date >= ws && e.date <= we)
      alerts.push({
        lvl: 'info',
        ic: 'award',
        text: t('Test this week: {c} · {t} ({d})', { c: classOf(e.classId).name, t: e.title, d: fmtDay(e.date) }),
        a: 'gbOpenExamAny',
        id: e.id,
      });
  });
  observations().forEach(o => {
    if (o.date >= ws && o.date <= addDaysISO(we, 7))
      alerts.push({
        lvl: ['sent', 'ok'].includes(o.f11Status) ? 'info' : 'warn',
        ic: 'eye',
        text: t('Observed lesson {c} on {d} — F11: {s}', {
          c: classOf(o.classId).name,
          d: fmtDay(o.date),
          s: F11_STATUS().find(x => x[0] === o.f11Status)?.[1] || '',
        }),
        a: 'obsEdit',
        id: o.id,
      });
  });
  S.assignments.forEach(a => {
    if (a.due >= ws && a.due <= we && !a.closed)
      alerts.push({
        lvl: 'info',
        ic: 'inbox',
        text: t('Hand-in due: {c} · {t} ({d})', { c: classOf(a.classId).name, t: a.title, d: fmtDay(a.due) }),
        a: 'openAssign',
        id: a.id,
      });
  });
  S.dossier.forEach(d => {
    if (!['sent', 'ok'].includes(d.status) && d.due && d.due >= addDaysISO(ws, -14) && d.due <= we)
      alerts.push({
        lvl: d.due < today ? 'danger' : 'warn',
        ic: 'flag',
        text: t('Document due: {t} ({d})', { t: d.title, d: fmtDay(d.due) }),
        a: 'docEdit',
        id: d.id,
        sw: 'doc:' + d.id,
      });
  });
  return { days, rows, alerts, we };
}

PAGES.week = {
  title: () => t('My week'),
  render(root, [arg]) {
    if (parseLooseDate(arg) && arg !== weekArg) weekCursor = arg;
    weekArg = arg; // the date in the address counts once, then the arrows
    if (!weekCursor) weekCursor = defaultWeekStart();
    const ws = iso(startOfWeek(weekCursor));
    const { rows, alerts, we } = weekData(ws);
    const today = todayISO();
    const all = rows.flatMap(r => r.occ).filter(o => !nonTeaching(classOf(o.classId)) && o.status !== 'cancelled');
    const unprepared = all.filter(o => o.virtual || o.status === 'planned');
    const perClass = teachingClasses()
      .map(c => {
        const p = planFor(c.id);
        const pr = p ? planProgress(p) : null;
        return { c, n: all.filter(o => o.classId === c.id).length, pr };
      })
      .filter(x => x.n || x.pr);
    root.innerHTML = `
      <div class="cal-toolbar"><div class="row"><button class="icon-btn bordered" data-a="weekNav" data-d="-7">${icon('left')}</button><button class="btn" data-a="weekNav" data-d="0">${t('This week')}</button><button class="icon-btn bordered" data-a="weekNav" data-d="7">${icon('right')}</button></div>
        <div class="cal-title grow" data-page-head>${t('Week {n}', { n: isoWeek(ws) })} · ${fmtShort(ws)} – ${fmtShort(addDaysISO(ws, 4))}</div>
        <span class="row" data-page-head><button class="btn" data-a="weekFill" data-ws="${ws}">${icon('map', 'sm')}<span class="hide-xs">${t('Topics from year plans')}</span></button><button class="btn" data-a="weekWord" data-ws="${ws}">${icon('download', 'sm')}<span class="hide-xs">${t('Word')}</span></button></span></div>
      <div class="pager"><div data-page-slide><p class="week-sum">${!all.length ? t('No lessons') : [plural(all.length, 'lesson', 'lessons') + ' · ' + round1(sum(all.map(o => lessonMinutes(o))) / 60) + ' h', unprepared.length ? `<strong style="color:var(--warn-text)">${t('{n} still to prepare', { n: unprepared.length })}</strong>` : `<span style="color:var(--ok-text)">${t('all prepared')}</span>`].join(' · ')}</p>
      <div class="week-grid">
        ${
          alerts.length
            ? `<div class="card week-alerts"><div class="card-head"><h3>${icon('flag', 'sm')}${t('Important')}</h3></div><div class="list">${alerts
                .sort((a, b) => ['danger', 'warn', 'info'].indexOf(a.lvl) - ['danger', 'warn', 'info'].indexOf(b.lvl))
                .map(
                  a =>
                    `<button class="list-row" data-a="${a.a}" data-id="${a.id}" ${a.sw ? `data-swipe="${esc(a.sw)}"` : ''}><span class="avatar sm lvl-${a.lvl}">${icon(a.ic, 'sm')}</span><div class="grow" style="min-width:0">${esc(a.text)}</div>${icon('right', 'sm')}</button>`,
                )
                .join('')}</div></div>`
            : ''
        }
        <div class="card week-days"><div class="list">${rows
          .map(r => {
            const off = !r.info.school;
            const label = `<div class="agenda-date ${r.d === today ? 'today' : ''}" style="border-right:0;padding:10px 14px 4px"><small>${weekdayName(weekdayOf(r.d), 'long')}</small> <strong style="display:inline;font-size:16px">${fmtShort(r.d)}</strong></div>`;
            if (off && !r.occ.length)
              return (
                label +
                `<div class="list-row"><span class="avatar sm" style="background:var(--ok-soft);color:var(--ok-text)">${icon('palm', 'sm')}</span><div class="grow muted">${esc(r.info.holiday ? holidayName(r.info.holiday) : r.info.offDay ? r.info.offDay.name : t('No school'))}</div></div>`
              );
            if (!r.occ.length) return label + `<div class="list-row"><div class="grow faint">${t('No lessons')}</div></div>`;
            return (
              label +
              r.occ
                .map(o => {
                  const c = classOf(o.classId);
                  const sc = !o.virtual ? planScore(o) : null;
                  const prev = previousLesson(o.virtual ? { ...o, id: '__v' } : o);
                  const pi = planItemOn(o.classId, o.date);
                  return `<button class="list-row" data-a="openLesson" data-id="${esc(o.id)}" data-drop="lesson:${esc(o.id)}"><span class="bar" style="background:${esc(c.color)};${o.virtual ? 'opacity:.45' : ''}"></span><div class="when" style="text-align:left;min-width:46px;color:var(--text-2)">${o.start}<br>${o.end}</div><div class="grow"><div class="title ellipsis">${esc(lessonName(o))}${c.duty ? '' : ' · '}${c.duty ? '' : o.topic ? esc(o.topic) : pi ? `<span class="faint" style="font-weight:500">${esc(pi.topic)} (${t('plan')})</span>` : `<span class="faint" style="font-weight:500">${t('no topic yet')}</span>`}</div><div class="sub ellipsis">${[o.observationId ? '👁 ' + t('Observed lesson') : '', prev?.homework ? t('Check homework: {h}', { h: esc(mdPlain(prev.homework, 50)) }) : '', prev?.after?.reprise ? t('Reprise: {x}', { x: esc(mdPlain(prev.after.reprise, 50)) }) : ''].filter(Boolean).join(' · ')}</div></div>${sc ? `<span class="badge ${sc.ok === sc.total ? 'ok' : sc.ok >= sc.total * 0.7 ? 'warn' : ''}" title="${t('Plan check')}">${sc.ok}/${sc.total}</span>` : ''}${statusBadge(o.status)}</button>`;
                })
                .join('')
            );
          })
          .join('')}</div></div>
        <div class="week-more">${perClass.length ? `<div class="card mb-16"><div class="card-head"><h3>${icon('map', 'sm')}${t('Where each class stands')}</h3></div><div class="list">${perClass.map(x => `<a class="list-row" href="#/plans/${x.c.id}"><div class="grow"><div class="row between"><span>${classTag(x.c.id)}</span><span class="faint" style="font-size:12px">${plural(x.n, 'lesson', 'lessons')}</span></div>${x.pr ? `<div class="progress thin mt-8"><span style="width:${x.pr.pct}%"></span><i class="marker" style="left:${x.pr.expectedPct}%"></i></div><div class="sub mt-8">${x.pr.behind ? `<span style="color:var(--warn-text);font-weight:600">${t('{n} behind', { n: x.pr.behind })}</span> · ` : ''}${x.pr.next ? t('Next: {x}', { x: esc(x.pr.next.topic) }) : t('All done')}</div>` : `<div class="sub">${t('No year plan')}</div>`}</div></a>`).join('')}</div></div>` : ''}
          <div class="card mb-16"><div class="card-head"><h3>${icon('tasks', 'sm')}${t('Tasks this week')}</h3><a class="btn sm ghost" href="#/tasks">${t('All tasks')} ${icon('right', 'sm')}</a></div>${(() => {
            const ts = S.tasks.filter(x => !x.done && x.due && x.due <= we).sort(by('due'));
            return ts.length ? ts.map(x => taskRow(x, true)).join('') : emptyState('checkcircle', t('Nothing due this week'));
          })()}</div></div>
      </div></div></div>`;
  },
};

function weekMove(d) {
  weekCursor = d === 0 ? defaultWeekStart() : addDaysISO(iso(startOfWeek(weekCursor || defaultWeekStart())), d);
}

A.weekNav = el => pageTo(() => weekMove(+el.dataset.d));

A.weekFill = el => {
  const ws = el.dataset.ws;
  let n = 0;
  for (let i = 0; i < 5; i++) {
    const d = addDaysISO(ws, i);
    occurrencesOn(d).forEach(o => {
      const pi = planItemOn(o.classId, d);
      if (!pi || !pi.topic) return;
      if (o.virtual) {
        const l = materialize(o);
        l.topic = pi.topic;
        l.planItemId = pi.id;
        n++;
      } else if (!o.topic) {
        o.topic = pi.topic;
        o.planItemId = pi.id;
        n++;
      }
    });
  }
  commit();
  toast(n ? t('{n} lessons got their topic from the plan', { n }) : t('No year-plan topics for this week'));
};

A.weekWord = async el => {
  const ws = el.dataset.ws;
  const { rows, alerts } = weekData(ws);
  const body = [
    D.p(t('Week {n}', { n: isoWeek(ws) }) + ` — ${fmtDate(ws)}`, { style: 'Title' }),
    ...(alerts.length ? [D.h2(t('Reminders')), D.bullets(alerts.map(a => a.text))] : []),
    D.table({
      head: [t('Day'), t('Time'), t('Class'), t('Topic'), t('Status')],
      rows: rows.flatMap(r =>
        !r.info.school && !r.occ.length
          ? [[fmtDay(r.d), '', '', r.info.holiday ? holidayName(r.info.holiday) : r.info.offDay?.name || t('No school'), '']]
          : r.occ.map(o => [
              fmtDay(r.d),
              `${o.start}–${o.end}`,
              lessonName(o),
              o.topic || planItemOn(o.classId, o.date)?.topic || '',
              (STATUS().find(s => s[0] === o.status) || ['', o.virtual ? t('Not planned') : ''])[1],
            ]),
      ),
      widths: [18, 15, 12, 40, 15],
    }),
  ].join('');
  try {
    await saveDocx(body, t('Week {n}', { n: isoWeek(ws) }));
    toast(t('Word file downloaded'));
  } catch (e) {
    toast(errMsg(e));
  }
};
