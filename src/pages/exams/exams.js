/* Tests */
let exF = { classId: '', show: 'active', view: 'flow' };

function examRow(e) {
  const pr = examProgress(e);
  const n = pr.next;
  const late = n?.due && n.due < todayISO();
  return `<div class="list-row click" data-a="gbOpenExamAny" data-id="${e.id}" data-drop="exam:${e.id}" ${swipeAttr('exam', e.id)}><span class="bar" style="background:${esc(classOf(e.classId).color)}"></span>
    <div style="min-width:70px"><strong>${e.date ? fmtDate(e.date, { day: 'numeric', month: 'short' }) : '—'}</strong><div class="faint" style="font-size:11.5px">${!e.date ? '' : relDay(e.date) === fmtShort(e.date) ? fmtDate(e.date, { weekday: 'long' }) : relDay(e.date)}</div></div>
    <div class="grow"><div class="title ellipsis">${esc(classOf(e.classId).name)} · ${esc(e.title)}${e.parentExamId ? ` <span class="badge">${t('make-up')}</span>` : ''}</div>
      <div class="sub ellipsis">${n ? `${t('Next')}: <span style="${late ? 'color:var(--danger-text);font-weight:600' : ''}">${esc(n.label)}${n.due ? ' · ' + relDay(n.due) : ''}</span>` : `<span style="color:var(--ok-text)">${t('All steps done')}</span>`}</div>
      <div class="progress thin mt-8" style="max-width:260px"><span style="width:${pr.total ? (pr.done / pr.total) * 100 : 0}%"></span></div></div>
    ${n ? `<button class="btn sm" data-a="examStepDone" data-id="${e.id}" data-k="${n.k}" title="${t('Mark this step as done')}">${icon('check', 'sm')}<span class="hide-xs">${t('Done')}</span></button>` : ''}</div>`;
}

PAGES.exams = {
  title: () => t('Tests'),
  render(root) {
    const today = todayISO();
    const tc0 = teachingClasses();
    const bar = `<div class="toolbar ex-bar"><div class="seg"><button class="${exF.view !== 'overview' ? 'on' : ''}" data-a="exView" data-v="flow">${t('To do')}</button><button class="${exF.view === 'overview' ? 'on' : ''}" data-a="exView" data-v="overview">${t('Overview')}</button></div><select class="select-inline" data-c="exClass"><option value="">${t('All classes')}</option>${tc0.map(c => `<option value="${c.id}" ${exF.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>${exF.view === 'overview' ? `<a class="btn" href="#/reports/examlist/${exF.classId || 'all'}">${icon('download', 'sm')}${t('Report')}</a>` : ''}<button class="btn primary" data-a="exNew">${icon('plus', 'sm')}${t('Test')}</button></div>`;
    if (exF.view === 'overview') {
      root.innerHTML = examOverviewHtml(bar);
      return;
    }
    const list = S.exams.filter(e => !exF.classId || e.classId === exF.classId);
    const active = list.filter(e => examNext(e));
    const finished = list.filter(e => !examNext(e));
    const upcoming = active.filter(e => !e.date || e.date >= today).sort(by(e => e.date || '9999'));
    const after = active.filter(e => e.date && e.date < today).sort(by('date'));
    // requirement table per class & period
    const tc = teachingClasses();
    const req = tc.map(c => {
      const keys = periodKeys(c.periodType);
      return {
        c,
        cells: keys.map(k => ({
          k,
          n: S.exams.filter(e => e.classId === c.id && e.period === k && !e.parentExamId && G.thisYear(e)).length,
          need: c.mandatoryExams || 0,
          current: currentPeriod(c.id) === k,
        })),
      };
    });
    root.innerHTML = `
      <div class="page-head"><div><p class="intro">${t('Every test with its steps and deadlines — from writing it and the tutor’s review to marking, the sample copies and the analysis.')}</p></div>
        ${bar}</div>
      ${
        tc.length
          ? `<div class="table-wrap mb-16"><table class="table"><thead><tr><th>${t('Class')}</th>${['T1', 'T2', 'T3'].map(k => `<th class="center">${k} / S${k.slice(1)}</th>`).join('')}<th class="hide-xs">${t('Rules')}</th></tr></thead><tbody>${req
              .map(
                r =>
                  `<tr><td>${classTag(r.c.id)}</td>${[0, 1, 2]
                    .map(i => {
                      const x = r.cells[i];
                      if (!x) return '<td class="center faint">—</td>';
                      const ok = !x.need || x.n >= x.need;
                      return `<td class="center"><span class="badge ${ok ? (x.n ? 'ok' : '') : x.current ? 'warn' : ''}">${x.k}: ${x.n}${x.need ? '/' + x.need : ''}</span></td>`;
                    })
                    .join(
                      '',
                    )}<td class="hide-xs faint" style="font-size:12px">${[r.c.noTestWeeks ? t('no tests in the last {n} weeks', { n: r.c.noTestWeeks }) : '', r.c.competences ? esc(r.c.competences) : ''].filter(Boolean).join(' · ')}</td></tr>`,
              )
              .join('')}</tbody></table></div>`
          : ''
      }
      <div class="split even"><div><div class="section-title">${t('Coming up')} <span class="badge">${upcoming.length}</span></div>
      ${upcoming.length ? `<div class="card mb-16"><div class="list">${upcoming.map(examRow).join('')}</div></div>` : `<div class="card mb-16">${emptyState('award', t('No tests coming up'), t('Plan the date early: the app counts back to when you should write it and send it to your tutor.'), `<button class="btn primary" data-a="exNew">${icon('plus', 'sm')}${t('Test')}</button>`)}</div>`}
      </div>${after.length ? `<div><div class="section-title">${t('To finish')} <span class="badge warn">${after.length}</span></div><div class="card mb-16"><div class="list">${after.map(examRow).join('')}</div></div></div>` : ''}</div>
      ${finished.length ? `<div class="section-title"><button class="btn sm ghost" data-a="exShowDone">${icon(exF.show === 'all' ? 'down' : 'right', 'sm')}${t('Completed')} (${finished.length})</button></div>${exF.show === 'all' ? `<div class="card"><div class="list">${finished.sort(by('date', -1)).map(examRow).join('')}</div></div>` : ''}` : ''}`;
  },
};

C.exClass = el => {
  exF.classId = el.value;
  rerender();
};

A.exView = el => {
  exF.view = el.dataset.v;
  rerender();
};

/* every test of the school year in one table, month by month */
function examOverviewHtml(bar) {
  const y = getActiveYear();
  const today = todayISO();
  const lines = examsInRange({ classId: exF.classId, from: y?.start || '', to: y?.end || '' }).map(examLine);
  const months = [];
  lines.forEach(l => {
    const k = l.date ? l.date.slice(0, 7) : '';
    let m = months.find(x => x.k === k);
    if (!m) months.push((m = { k, items: [] }));
    m.items.push(l);
  });
  const badge = l =>
    `<span class="badge ${l.state.k === 'planned' ? '' : l.state.k === 'done' || l.state.k === 'marked' ? 'ok' : 'warn'}">${esc(l.state.label)}</span>`;
  const row = l =>
    `<tr class="click ${l.date === today ? 'today' : ''}" data-a="gbOpenExamAny" data-id="${l.e.id}"><td style="white-space:nowrap"><strong>${l.date ? fmtDate(l.date, { day: 'numeric', month: 'short' }) : '—'}</strong><div class="faint" style="font-size:11.5px">${esc(l.day)}${l.time ? ' · ' + l.time : ''}</div></td><td>${classTag(l.e.classId)}${examGroup(l.e) ? ` <span class="badge">${esc(groupShort(examGroup(l.e)))}</span>` : ''}</td><td><div class="ellipsis" style="max-width:260px">${esc(l.title)}</div>${l.room ? `<div class="faint" style="font-size:11.5px">${esc(l.room)}</div>` : ''}</td><td class="hide-xs">${esc(l.period)}</td><td>${badge(l)}</td><td class="num">${l.mean != null ? `${showMark(l.mean, l.max)}<span class="faint">${inPercent() ? '' : ` /${numText(l.max)}`}</span>` : `<span class="faint">/${l.max}</span>`}</td><td class="num hide-xs">${l.below ?? ''}</td></tr>`;
  const counts = {
    all: lines.length,
    planned: lines.filter(l => l.state.k === 'planned').length,
    mark: lines.filter(l => ['written', 'marking'].includes(l.state.k)).length,
  };
  return `<div class="page-head"><div><p class="intro">${t('All tests of the school year, month by month, with their status and average. “Report” exports the list as PDF, Excel, CSV and more.')}</p></div>${bar}</div>
    <div class="row wrap mb-12"><span class="chip" style="cursor:default">${t('Tests')}: ${counts.all}</span><span class="chip" style="cursor:default">${t('Planned')}: ${counts.planned}</span>${counts.mark ? `<span class="chip" style="cursor:default;color:var(--warn-text)">${t('To mark')}: ${counts.mark}</span>` : ''}</div>
    ${
      lines.length
        ? months
            .map(
              m => `<div class="section-title">${m.k ? esc(fmtDate(m.k + '-01', { month: 'long', year: 'numeric' })) : t('No date yet')} <span class="badge">${m.items.length}</span></div>
      ${isMobile() ? `<div class="card mb-16"><div class="list">${m.items.map(l => `<div class="list-row click" data-a="gbOpenExamAny" data-id="${l.e.id}"><span class="bar" style="background:${esc(classOf(l.e.classId).color)}"></span><div style="min-width:54px"><strong>${l.date ? fmtDate(l.date, { day: 'numeric', month: 'short' }) : '—'}</strong><div class="faint" style="font-size:11.5px">${esc(l.day)}</div></div><div class="grow" style="min-width:0"><div class="title ellipsis">${esc(l.cls)} · ${esc(l.title)}</div><div class="sub ellipsis">${[l.time, l.room, l.period].filter(Boolean).map(esc).join(' · ')}</div></div><div style="text-align:right">${badge(l)}${l.mean != null ? `<div class="faint" style="font-size:12px;margin-top:3px">Ø ${showMarkOf(l.mean, l.max)}</div>` : ''}</div></div>`).join('')}</div></div>` : `<div class="table-wrap mb-16"><table class="table"><thead><tr><th>${t('Date')}</th><th>${t('Class')}</th><th>${t('Test')}</th><th class="hide-xs">${t('Period')}</th><th>${t('Status')}</th><th class="num">${t('Average')}</th><th class="num hide-xs">${t('Below pass')}</th></tr></thead><tbody>${m.items.map(row).join('')}</tbody></table></div>`}`,
            )
            .join('')
        : `<div class="card">${emptyState('award', t('No tests this school year'), t('Add a test with its date: it shows here, in the calendar and in the timetable.'), `<button class="btn primary" data-a="exNew">${icon('plus', 'sm')}${t('Test')}</button>`)}</div>`
    }`;
}

A.exNew = el => newTestMenu(el, { classId: exF.classId });

A.exShowDone = () => {
  exF.show = exF.show === 'all' ? 'active' : 'all';
  rerender();
};

A.gbOpenExamAny = (el, e) => {
  if (e.target.closest('[data-a="examStepDone"]')) return;
  const x = S.exams.find(k => k.id === el.dataset.id);
  if (x) go(`grades/${x.classId}/exam/${x.id}`);
};

A.examStepDone = (el, ev) => {
  ev?.stopPropagation();
  const e = S.exams.find(x => x.id === el.dataset.id);
  setExamStep(e, el.dataset.k, true);
};

function setExamStep(e, k, done) {
  e.flow ||= { steps: {} };
  e.flow.steps ||= {};
  const rec = (e.flow.steps[k] ||= {});
  syncStamp();
  rec.done = done;
  rec.at = done ? todayISO() : '';
  commit();
  if (done) toastUndo(t('Step done'));
}
