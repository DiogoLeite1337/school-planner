/* Today: the page */
const foldState = {
  get: () => {
    try {
      return JSON.parse(localStorage.getItem('sp-folds') || '[]');
    } catch {
      return [];
    }
  },
  set: v => {
    try {
      localStorage.setItem('sp-folds', JSON.stringify(v));
    } catch {}
  },
};

document.addEventListener(
  'toggle',
  e => {
    const id = e.target.dataset?.fold;
    if (!id) return;
    const s = new Set(foldState.get());
    if (e.target.open) s.add(id);
    else s.delete(id);
    foldState.set([...s]);
  },
  true,
);

const fold = ({ id, ic, title, n = '', info = '', warn = false, body }) =>
  `<details class="fold" data-fold="${id}" ${foldState.get().includes(id) ? 'open' : ''}><summary>${icon(ic, 'sm')}<span class="fold-title">${title}${n !== '' ? ` <span class="badge ${warn ? 'warn' : ''}">${n}</span>` : ''}</span><span class="fold-info ellipsis">${info}</span>${icon('right', 'sm')}</summary><div class="fold-body">${body}</div></details>`;

function openFolds() {
  const today = todayISO();
  const out = [];
  const close = lessonsToClose();
  if (close.length)
    out.push(
      fold({
        id: 'close',
        ic: 'checkcircle',
        title: t('To close'),
        n: close.length,
        info: t('lessons that took place'),
        body: closeListHtml(close),
      }),
    );
  const corr = correctionQueue();
  const corrName = c => esc(classOf(c.ref.classId).name + ' ' + c.ref.title);
  if (corr.length)
    out.push(
      fold({
        id: 'correct',
        ic: 'award',
        title: t('To correct'),
        n: corr.length,
        info: corr.slice(0, 2).map(corrName).join(', '),
        body: `<div class="list">${corr.map(c => `<button class="list-row" data-a="openRef" data-kind="${c.kind}" data-id="${c.ref.id}"><span class="bar" style="background:${esc(classOf(c.ref.classId).color)}"></span><div class="grow"><div class="title ellipsis">${esc(c.ref.title)}</div><div class="sub">${esc(classOf(c.ref.classId).name)} · ${c.kind === 'exam' ? t('{n} of {m} not marked', { n: c.missing, m: c.total }) : t('{n} of {m} not checked', { n: c.missing, m: c.total })}</div></div><div class="when">${fmtShort(c.ref.date || c.ref.due)}</div></button>`).join('')}</div>`,
      }),
    );
  const prep = unpreparedLessons(7);
  if (prep.length)
    out.push(
      fold({
        id: 'prepare',
        ic: 'edit',
        title: t('Lessons to prepare'),
        n: prep.length,
        info: t('next 7 days'),
        body: `<div class="timeline">${prep
          .slice(0, 12)
          .map(o => occRow(o, { showDate: true }))
          .join(
            '',
          )}</div>${prep.length > 12 ? `<a class="btn ghost sm todo-more" href="#/lessons">${t('+{n} more', { n: prep.length - 12 })}</a>` : ''}`,
      }),
    );
  const plans = pageHidden('plans')
    ? []
    : S.plans.filter(p => !classOf(p.classId).archived && (p.items || []).length).map(p => ({ p, pr: planProgress(p) }));
  const behind = plans.filter(x => x.pr.behind);
  if (plans.length)
    out.push(
      fold({
        id: 'plans',
        ic: 'map',
        title: t('Year plan progress'),
        info: behind.length
          ? behind.map(x => esc(classOf(x.p.classId).name) + ' ' + t('{n} behind', { n: x.pr.behind })).join(', ')
          : t('On track'),
        body: `<div class="list">${plans.map(({ p, pr }) => `<a class="list-row" href="#/plans/${p.classId}"><div class="grow"><div class="row between"><span>${classTag(p.classId)}</span><span class="faint" style="font-size:12px">${pr.done}/${pr.total}</span></div><div class="progress thin mt-8" title="${t('bar = done · line = where you should be')}"><span style="width:${pr.pct}%"></span><i class="marker" style="left:${pr.expectedPct}%"></i></div><div class="sub mt-8">${pr.behind ? `<span style="color:var(--warn-text);font-weight:600">${t('{n} behind', { n: pr.behind })}</span> · ` : ''}${pr.next ? t('Next: {x}', { x: esc(pr.next.topic) }) : t('All done')}</div></div></a>`).join('')}</div>`,
      }),
    );
  if (!pageHidden('training')) {
    const trS = trainingSessions();
    const hours = round1(sum(trS.filter(s => s.done && s.date <= today).map(s => s.hours)));
    const target = +S.settings.trainingTarget || 0;
    const next = [
      ...S.training.filter(x => x.date >= today && x.status === 'planned' && x.type !== 'course'),
      ...trS.filter(s => s.date >= today),
    ].sort(by('date'))[0];
    const actions = openActionPoints();
    if (next || hours || actions.length)
      out.push(
        fold({
          id: 'training',
          ic: 'cap',
          title: esc(S.settings.trainingLabel || t('Training')),
          info: next ? `${esc(next.title || next.topic)} · ${relDay(next.date)}` : `${hours}${target ? ' / ' + target : ''} h`,
          body: `<div class="fold-pad"><div class="row between"><span class="muted">${t('Training hours')}</span><strong>${hours}${target ? ' / ' + target : ''} h</strong></div>
      ${target ? `<div class="progress mt-8"><span style="width:${clamp((hours / target) * 100, 0, 100)}%"></span></div>` : ''}
      ${actions.length ? `<div class="mt-12" style="font-size:13px"><span class="badge warn">${actions.length}</span> ${t('open action points from feedback')}</div>` : ''}
      <a class="btn sm mt-12" href="#/training">${t('Open')} ${icon('right', 'sm')}</a></div>`,
        }),
      );
  }
  return out.length ? `<div class="card folds">${out.join('')}</div>` : '';
}

PAGES.today = {
  title: () => t('Today'),
  render(root) {
    const today = todayISO(),
      now = nowMins(),
      di = dayInfo(today),
      tc = teachingClasses();
    /* the day shown: today until its last lesson is over, then the next school day */
    const todays = occurrencesOn(today);
    const left = todays.filter(o => mins(o.end) >= now && o.status !== 'cancelled');
    const day = left.length ? today : nextSchoolDay(today) || (todays.length ? today : null);
    const sched = day ? occurrencesOn(day) : [];
    const nextOcc = todays.find(o => o.live) || left[0] || sched.find(o => o.status !== 'cancelled');
    const setup = [
      { done: tc.length > 0, label: t('Add your classes'), to: 'classes', ic: 'users' },
      { done: S.timetable.length > 0, label: t('Enter your weekly timetable'), to: 'timetable', ic: 'clock' },
      {
        done: S.students.length > 0,
        label: t('Add students (paste or import from Excel)'),
        to: tc[0] ? 'class/' + tc[0].id + '/students' : 'classes',
        ic: 'user',
      },
      { done: S.plans.length > 0, label: t('Import a year plan (.md or Excel)'), to: 'plans', ic: 'map' },
    ];
    const setupLeft = setup.filter(s => !s.done).length;
    const brk = nextBreak(today);
    const toBreak = brk ? daysBetween(today, brk.start) : null;
    const facts = [
      fmtLong(today),
      t('Week') + ' ' + isoWeek(today),
      tc[0] ? currentPeriod(tc[0].id) : '',
      di.holiday
        ? esc(holidayName(di.holiday))
        : brk && toBreak > 0 && toBreak <= 60
          ? `${esc(holidayName(brk))}: ${relDay(brk.start)}`
          : '',
    ].filter(Boolean);
    const backupOld = !S.settings.lastExport || daysBetween(dayOf(S.settings.lastExport), today) > 14;
    const hasData = S.lessons.length + S.students.length + S.exams.length > 5;
    root.innerHTML = `${safetyBannerHtml()}${newYearHint()}
      <div class="hero"><div><h2>${greeting()}${S.settings.teacherName ? ', ' + esc(S.settings.teacherName) : ''}</h2><p>${facts.join(' · ')}</p></div></div>
      ${
        setupLeft && !S.settings.setupDismissed
          ? `<div class="card mb-16"><div class="card-head"><h3>${icon('sparkle', 'sm')}${t('Getting started')}</h3><div class="row"><span class="sub">${t('{n} of {m} done', { n: setup.length - setupLeft, m: setup.length })}</span><button class="icon-btn sm" data-a="dismissSetup" title="${t('Hide')}">${icon('x', 'sm')}</button></div></div><div class="list">${setup
              .filter(s => !s.done || setupLeft > 2)
              .map(
                s =>
                  `<a class="list-row" href="#/${s.to}"><span class="avatar sm" style="background:${s.done ? 'var(--ok-soft)' : 'var(--surface-2)'};color:${s.done ? 'var(--ok-text)' : 'var(--text-2)'}">${icon(s.done ? 'check' : s.ic, 'sm')}</span><div class="grow title" style="${s.done ? 'text-decoration:line-through;color:var(--text-3)' : ''}">${s.label}</div>${s.done ? '' : icon('right', 'sm')}</a>`,
              )
              .join('')}</div></div>`
          : ''
      }
      <div class="today-grid">
        <div class="card day-card"><div class="card-head"><h3>${icon('clock', 'sm')}${day === today ? t('Today’s schedule') : day ? t('Next school day — {d}', { d: fmtDay(day) }) : t('Schedule')}</h3><a class="btn sm ghost" href="#/week">${t('Week')} ${icon('right', 'sm')}</a></div>
          ${sched.length ? `<div class="timeline">${sched.map(o => occRow(o, { next: o.id === nextOcc?.id })).join('')}</div>` : emptyState('calendar', t('No lessons scheduled'), S.timetable.length ? t('Enjoy the free time.') : t('Add your weekly timetable and lessons appear here automatically.'), S.timetable.length ? '' : `<a class="btn sm" href="#/timetable">${t('Set up timetable')}</a>`)}
        </div>
        ${todoCard()}
        <div class="more-col">${openFolds()}
          ${backupOld && hasData && !backupDir ? `<div class="callout warn mt-16">${icon('database', 'sm')}<div class="grow"><strong>${t('Time for a backup')}</strong><div>${S.settings.lastExport ? t('Last backup {d}.', { d: fmtDate(dayOf(S.settings.lastExport)) }) : t('You have not exported a backup yet.')} ${t('Your data lives in this browser only.')}</div><button class="btn sm mt-8" data-a="exportBackup">${icon('download', 'sm')}${t('Download backup')}</button></div></div>` : ''}
        </div>
      </div>`;
    swipeTip(root);
    const qf = $('[data-qtask]', root);
    qf.onsubmit = e => {
      e.preventDefault();
      const inp = $('input', qf);
      const v = inp.value.trim();
      if (!v) return;
      const p = parseQuickTask(v);
      S.tasks.push({ id: uid(), done: false, created: new Date().toISOString(), category: 'other', checklist: [], notes: '', ...p });
      inp.value = '';
      commit();
      toast(p.due ? t('Task added for {d}', { d: relDay(p.due) }) : t('Task added'));
    };
  },
};

A.dismissSetup = () => {
  S.settings.setupDismissed = true;
  commit();
};

A.newLessonToday = () => openLessonEditor(null, { date: todayISO() });
A.exportBackup = () => exportBackup(true);
