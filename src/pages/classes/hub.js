/* A class: overview, students, lessons, attendance … */
const HUB_TABS = () => [
  ['overview', t('Overview'), 'today'],
  ['students', t('Students'), 'users'],
  ['lessons', t('Lessons'), 'book'],
  ['attendance', t('Attendance'), 'checkcircle'],
  ['handins', t('Hand-ins'), 'inbox'],
  ['files', t('Files'), 'folder'],
  ['notes', t('Notes'), 'note'],
];

PAGES.class = {
  title: args => classOf(args[0]).name,
  crumb: () => t('Classes'),
  back: () => 'classes',
  render(root, [cid, tab = 'overview']) {
    const c = S.classes.find(x => x.id === cid);
    if (c) recordRecent('class', cid);
    if (!c) {
      root.innerHTML = emptyState('users', t('Class not found'), '', `<a class="btn" href="#/classes">${t('Back')}</a>`);
      return;
    }
    const tabs = HUB_TABS().filter(([k]) => !nonTeaching(c) || ['overview', 'lessons', 'files', 'notes'].includes(k));
    const head = `<div class="page-head"><div class="row gap-12"><span class="avatar" style="width:44px;height:44px;font-size:15px;background:${esc(c.color)};color:#fff">${esc(initials(c.name))}</span><div><h2>${esc(c.name)}</h2><p>${esc([c.level, c.language, c.room ? t('Room') + ' ' + c.room : '', c.periodType === 'semester' ? t('Semesters') : t('Trimesters')].filter(Boolean).join(' · '))}</p></div></div>
      <div class="toolbar named">${nonTeaching(c) ? '' : `<a class="btn" href="#/grades/${c.id}">${icon('award', 'sm')}<span class="hide-xs">${t('Gradebook')}</span></a><a class="btn" href="#/plans/${c.id}">${icon('map', 'sm')}<span class="hide-xs">${t('Year plan')}</span></a><a class="btn" href="#/programme/${c.id}">${icon('layers', 'sm')}<span class="hide-xs">${t('Programme')}</span></a>`}<button class="btn" data-a="editClass" data-id="${c.id}">${icon('edit', 'sm')}<span class="hide-xs">${t('Edit')}</span></button></div></div>
      <div class="tabs">${tabs.map(([k, l, ic]) => `<a class="tab ${tab === k ? 'on' : ''}" href="#/class/${c.id}/${k}">${icon(ic, 'sm')}${l}${k === 'students' ? `<span class="badge">${studentsOf(c.id).length}</span>` : ''}</a>`).join('')}</div>`;
    root.innerHTML = classSwitch(c.id, id => `#/class/${id}/${tab}`, nonTeaching(c)) + head + (HUB[tab] || HUB.overview)(c);
    HUB_BIND[tab] && HUB_BIND[tab](root, c);
  },
};

/* one click to another class, staying on the same tab */
function classSwitch(cid, href, all = false) {
  const list = all ? S.classes.filter(c => !c.archived) : teachingClasses();
  if (list.length < 2) return '';
  return `<nav class="class-switch" aria-label="${t('Classes')}">${list.map(x => `<a class="chip ${x.id === cid ? 'on' : ''}" href="${href(x.id)}"><span class="dot" style="background:${esc(x.color)}"></span>${esc(x.name)}</a>`).join('')}</nav>`;
}

const HUB = {},
  HUB_BIND = {};

HUB.overview = c => {
  const today = todayISO();
  const upcoming = [];
  for (let i = 0; i < 21 && upcoming.length < 6; i++)
    occurrencesOn(addDaysISO(today, i))
      .filter(o => o.classId === c.id && (i > 0 || mins(o.end) >= nowMins()))
      .forEach(o => upcoming.push(o));
  const recent = S.lessons
    .filter(l => l.classId === c.id && l.date < today && l.status !== 'cancelled')
    .sort(by('date', -1))
    .slice(0, 5);
  if (nonTeaching(c))
    return `<div class="grid c2"><div class="card"><div class="card-head"><h3>${t('Upcoming sessions')}</h3></div>${upcoming.length ? `<div class="timeline">${upcoming.map(o => occRow(o, { showDate: true })).join('')}</div>` : emptyState('calendar', t('Nothing planned'))}</div><div class="card"><div class="card-head"><h3>${t('Info')}</h3></div><div class="card-body md">${c.info ? renderMarkdown(c.info) : `<span class="faint">—</span>`}</div></div></div>`;
  const st = classStats(c);
  const per = periodKeys(c.periodType);
  const sts = studentsOf(c.id);
  const avgs = per.map(k => {
    const gs = sts.map(s => G.periodGrade(c.id, s.id, '', k)).filter(Boolean);
    return { k, avg: gs.length ? sum(gs.map(g => g.final)) / gs.length : null, fails: gs.filter(g => !g.pass).length, n: gs.length };
  });
  const exams = S.exams.filter(e => e.classId === c.id).sort(by(e => e.date || '9'));
  const nextExam = exams.find(e => e.date >= today);
  const openHand = S.assignments.filter(a => a.classId === c.id && !a.closed && a.due >= addDaysISO(today, -14)).sort(by('due'));
  const plan = S.plans.find(p => p.classId === c.id);
  const pp = plan ? planProgress(plan) : null;
  return `
    <div class="grid c4 mb-16">
      <div class="card kpi"><span class="label">${t('Students')}</span><span class="value">${st.students}</span><span class="meta">${numText(round1(weeklyMinutes(c.id) / (+S.settings.period || 50)))} ${t('lessons/wk')}</span></div>
      <div class="card kpi"><span class="label">${t('Lessons left in {p}', { p: st.per })}</span><span class="value">${st.lessonsLeftPeriod}</span><span class="meta">${st.pr ? t('until {d}', { d: fmtShort(st.pr.end) }) : ''}</span></div>
      <div class="card kpi"><span class="label">${t('Lessons left this year')}</span><span class="value">${st.lessonsLeftYear}</span><span class="meta">${t('holidays excluded')}</span></div>
      <div class="card kpi"><span class="label">${t('Tests in {p}', { p: st.per })}</span><span class="value" style="${c.mandatoryExams && st.exPer < c.mandatoryExams ? 'color:var(--warn-text)' : ''}">${st.exPer}${c.mandatoryExams ? ' / ' + c.mandatoryExams : ''}</span><span class="meta">${nextExam ? t('next: {d}', { d: fmtShort(nextExam.date) }) : t('none planned')}</span></div>
    </div>
    ${c.info ? `<div class="callout warn mb-16">${icon('alert', 'sm')}<div class="md grow">${renderMarkdown(c.info)}</div></div>` : ''}
    <div class="grid dash">
      <div>
        <div class="card mb-16"><div class="card-head"><h3>${icon('calendar', 'sm')}${t('Next lessons')}</h3><button class="btn sm" data-a="newLessonFor" data-id="${c.id}">${icon('plus', 'sm')}${t('Lesson')}</button></div>${upcoming.length ? `<div class="timeline">${upcoming.map(o => occRow(o, { showDate: true })).join('')}</div>` : emptyState('clock', t('No upcoming lessons'), t('Add this class to your timetable.'), `<a class="btn sm" href="#/timetable">${t('Timetable')}</a>`)}</div>
        <div class="card mb-16"><div class="card-head"><h3>${icon('book', 'sm')}${t('Recently taught')}</h3><a class="btn sm ghost" href="#/class/${c.id}/lessons">${t('All')} ${icon('right', 'sm')}</a></div>${recent.length ? `<div class="list">${recent.map(l => `<button class="list-row" data-a="openLesson" data-id="${l.id}"><div class="grow"><div class="title ellipsis">${esc(l.topic || t('Lesson'))}</div><div class="sub">${fmtDay(l.date)}${l.homework ? ' · ' + t('Homework') + ': ' + esc(mdPlain(l.homework, 50)) : ''}</div></div>${statusBadge(l.status)}</button>`).join('')}</div>` : emptyState('book', t('Nothing yet'))}</div>
      </div>
      <div>
        <div class="card mb-16"><div class="card-head"><h3>${icon('award', 'sm')}${t('Class average')}</h3><a class="btn sm ghost" href="#/grades/${c.id}">${t('Gradebook')} ${icon('right', 'sm')}</a></div><div class="card-body"><div class="grid c3" style="gap:10px">${avgs.map(a => `<div><div class="faint" style="font-size:12px">${a.k}</div><div style="font-size:20px;font-weight:700;${a.avg != null && a.avg < G.passMark(G.max()) ? 'color:var(--danger-text)' : ''}">${a.avg != null ? G.fmt(a.avg) : '—'}</div><div class="faint" style="font-size:11.5px">${a.n ? t('{n} below pass', { n: a.fails }) : ''}</div></div>`).join('')}</div></div></div>
        ${pp ? `<div class="card mb-16"><div class="card-head"><h3>${icon('map', 'sm')}${t('Year plan')}</h3><a class="btn sm ghost" href="#/plans/${c.id}">${t('Open')} ${icon('right', 'sm')}</a></div><div class="card-body"><div class="row between" style="font-size:13px"><span>${pp.done} / ${pp.total} ${t('done')}</span>${pp.behind ? `<span class="badge warn">${t('{n} behind', { n: pp.behind })}</span>` : `<span class="badge ok">${t('On track')}</span>`}</div><div class="progress mt-8"><span style="width:${pp.pct}%"></span><i class="marker" style="left:${pp.expectedPct}%"></i></div>${pp.next ? `<div class="mt-12" style="font-size:13px"><span class="faint">${t('Next')}:</span> ${esc(pp.next.topic)} · ${fmtShort(pp.next.date)}</div>` : ''}</div></div>` : ''}
        ${classSideCard(c)}
        <div class="card mb-16"><div class="card-head"><h3>${icon('inbox', 'sm')}${t('Hand-ins')}</h3><button class="btn sm" data-a="newAssignFor" data-id="${c.id}">${icon('plus', 'sm')}</button></div>${openHand.length ? `<div class="list">${openHand.map(a => assignRow(a)).join('')}</div>` : emptyState('inbox', t('No open hand-ins'))}</div>
      </div>
    </div>`;
};

function classSideCard(c) {
  const p = programmeFor(c);
  const today = todayISO();
  const councils = S.customDays.filter(d => d.kind === 'council' && d.classId === c.id).sort(by('start'));
  const next = councils.find(d => d.start >= today) || councils[councils.length - 1];
  const gradeTask = S.tasks
    .filter(x => x.classId === c.id && String(x.importKey || '').startsWith('council-grades') && !x.done)
    .sort(by('due'))[0];
  const reviews = (S.reviews || []).filter(r => r.classId === c.id);
  if (!p && !next && !reviews.length) return '';
  const cov = p ? progCoverage(c, p) : {};
  const n = p ? programmeItems(p).length : 0;
  return `<div class="card mb-16"><div class="card-head"><h3>${icon('layers', 'sm')}${p ? esc(p.title) : t('Class')}</h3>${p ? `<a class="btn sm ghost" href="#/programme/${c.id}">${t('Open')} ${icon('right', 'sm')}</a>` : ''}</div><div class="card-body stack">
    ${p ? `<div><div class="row between" style="font-size:13px"><span>${t('{a} of {b} contents covered', { a: Object.keys(cov).length, b: n })}</span><span class="faint">${t('{n} lessons/week', { n: p.lessonsPerWeek })}</span></div><div class="progress mt-8"><span style="width:${n ? Math.round((Object.keys(cov).length / n) * 100) : 0}%"></span></div></div>` : ''}
    ${next ? `<div class="row" style="font-size:13px">${icon('users', 'sm')}<span class="grow">${t('Class council')}: <strong>${fmtDay(next.start)}</strong>${next.time ? ' · ' + next.time : ''}${next.room ? ' · ' + esc(next.room) : ''}</span><span class="when ${dueClass(next.start)}">${relDay(next.start)}</span></div>` : ''}
    ${gradeTask ? `<button class="list-row" style="padding:6px 0" data-a="openTask" data-id="${gradeTask.id}"><span class="grow" style="font-size:13px">${icon('flag', 'sm')} ${esc(gradeTask.title)}</span><span class="when ${dueClass(gradeTask.due)}">${relDay(gradeTask.due)}${gradeTask.dueTime ? ' ' + gradeTask.dueTime : ''}</span></button>` : ''}
    ${reviews.length ? `<div style="font-size:13px">${icon('code', 'sm')} ${reviews.map(r => `<a href="#/code/${r.id}">${esc(r.title)}</a>`).join(', ')}</div>` : ''}
  </div></div>`;
}

A.newLessonFor = el => openLessonEditor(null, { classId: el.dataset.id, date: todayISO() });
A.newAssignFor = el => openAssignmentForm(null, { classId: el.dataset.id });

HUB.students = c => {
  const sts = studentsOf(c.id);
  const per = currentPeriod(c.id);
  const y = getActiveYear();
  const grs = classGroups(c.id);
  return `<div class="row wrap mb-12"><button class="btn primary" data-a="addStudent" data-id="${c.id}">${icon('plus', 'sm')}${t('Student')}</button><button class="btn" data-a="pasteStudents" data-id="${c.id}">${icon('copy', 'sm')}${t('Paste list')}</button><label class="btn">${icon('upload', 'sm')}${t('Import Excel / CSV')}<input type="file" accept=".xlsx,.xls,.ods,.csv,.txt" hidden data-c="importStudents" data-id="${c.id}"></label><span class="grow hide-xs"></span>${sts.length ? `<button class="btn" data-a="studentGroups" data-id="${c.id}">${icon('users', 'sm')}${grs.length ? t('Groups') : t('Split into groups')}</button>` : ''}<button class="btn ghost" data-a="sortStudents" data-id="${c.id}">${t('Sort A–Z')}</button></div>
  ${
    sts.length
      ? `<div class="table-wrap"><table class="table stu-table"><thead><tr><th style="width:36px">#</th><th>${t('Name')}</th>${grs.length ? `<th>${t('Group')}</th>` : ''}<th class="num">${t('Average')} ${per}</th><th class="num hide-xs">${t('Absences')}</th><th class="num hide-xs">${t('Missing hand-ins')}</th><th class="hide-xs">${t('Remarks')}</th><th style="width:80px"></th></tr></thead><tbody>${sts
          .map((s, i) => {
            const g = G.periodGrade(c.id, s.id, '', per);
            const ab = absenceCount(s.id, y.start, y.end);
            const miss = S.assignments.filter(a => a.classId === c.id && a.submissions[s.id]?.status === 'missing').length;
            return `<tr class="click" data-a="openStudent" data-id="${s.id}"><td class="faint">${i + 1}</td><td><div class="row"><span class="avatar sm" style="background:${hashColor(s.name)};color:#fff">${esc(initials(s.name))}</span><strong>${esc(s.name)}</strong>${S.notes.some(n => n.studentId === s.id && n.importance === 'critical') ? `<span class="badge danger">!</span>` : ''}</div></td>${grs.length ? `<td>${s.group ? `<span class="badge">${esc(groupShort(s.group))}</span>` : '<span class="faint">—</span>'}</td>` : ''}<td class="num"><strong style="${g && !g.pass ? 'color:var(--danger-text)' : ''}">${g ? G.fmt(g.final) : '—'}</strong></td><td class="num hide-xs">${ab.absent + ab.excused || ''}${ab.late ? ` <span class="faint">(${ab.late} ${t('late')})</span>` : ''}</td><td class="num hide-xs">${miss || ''}</td><td class="hide-xs faint ellipsis" style="max-width:220px">${esc(s.remarks || '')}</td><td><div class="row" style="justify-content:flex-end"><button class="icon-btn sm" data-a="moveStudent" data-id="${s.id}" data-dir="-1" title="${t('Move up')}">${icon('up', 'sm')}</button><button class="icon-btn sm" data-a="moveStudent" data-id="${s.id}" data-dir="1" title="${t('Move down')}">${icon('down', 'sm')}</button></div></td></tr>`;
          })
          .join('')}</tbody></table></div>`
      : `<div class="card">${emptyState('users', t('No students yet'), t('Paste names from a list or import the class list from Excel.'))}</div>`
  }`;
};

A.addStudent = el => openStudentForm(null, { classId: el.dataset.id });

/* who is in which half of the class (5G8 GR1 / GR2): one tap per student */
A.studentGroups = el => {
  const c = classOf(el.dataset.id);
  const sts = studentsOf(c.id);
  const val = Object.fromEntries(sts.map(s => [s.id, s.group ? String(s.group) : '']));
  const groups = [...new Set(['1', '2', ...classGroups(c.id)])];
  let dirty = false;
  const m = modal({
    title: t('Groups of {c}', { c: esc(c.name) }),
    size: 'sm',
    guard: () => dirty,
    body: `<p class="muted" style="margin-top:0">${t('For a class taught in halves: lessons, attendance, the Scratch viewer and code review then only list the students of the lesson’s group. Students without a group count in every group.')}</p>
      <div class="row wrap mb-12"><button type="button" class="btn sm" data-split>${t('Split A–Z in half')}</button><button type="button" class="btn sm ghost" data-none>${t('No groups')}</button><span class="grow"></span><span class="faint" data-cnt style="font-size:12.5px"></span></div>
      <div class="list card" data-grp></div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-save>${t('Save')}</button>`,
  });
  const box = $('[data-grp]', m.root);
  m.body.addEventListener('click', e => {
    if (e.target.closest('button')) dirty = true;
  });
  const draw = () => {
    box.innerHTML = sts
      .map(
        s =>
          `<div class="list-row" style="min-height:48px"><span class="grow ellipsis">${esc(s.name)}</span><div class="seg">${['', ...groups].map(g => `<button type="button" class="${val[s.id] === g ? 'on' : ''}" data-s="${s.id}" data-g="${g}">${g ? esc(g) : '—'}</button>`).join('')}</div></div>`,
      )
      .join('');
    $('[data-cnt]', m.root).textContent = groups.map(g => `${groupShort(g)}: ${sts.filter(s => val[s.id] === g).length}`).join(' · ');
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    val[b.dataset.s] = b.dataset.g;
    draw();
  });
  $('[data-split]', m.root).onclick = () => {
    const az = [...sts].sort((a, b) => a.name.localeCompare(b.name));
    const half = Math.ceil(az.length / 2);
    az.forEach((s, i) => (val[s.id] = i < half ? '1' : '2'));
    draw();
  };
  $('[data-none]', m.root).onclick = () => {
    sts.forEach(s => (val[s.id] = ''));
    draw();
  };
  $('[data-save]', m.root).onclick = () => {
    withUndo(t('Groups saved'), () => {
      sts.forEach(s => {
        if (val[s.id]) s.group = val[s.id];
        else delete s.group;
      });
      if (sts.some(s => s.group)) c.groups = true;
      else delete c.groups;
    });
    m.close();
  };
  draw();
};

A.pasteStudents = el => openPasteStudents(el.dataset.id);

C.importStudents = el => {
  const f = el.files[0];
  if (f) importStudentsFromFile(f, el.dataset.id);
  el.value = '';
};

A.sortStudents = el => {
  withUndo(t('Sorted A–Z'), () => {
    studentsOf(el.dataset.id)
      .sort((a, b) => a.name.localeCompare(b.name))
      .forEach((s, i) => (s.order = i));
  });
};

A.moveStudent = (el, e) => {
  e.stopPropagation();
  const s = studentOf(el.dataset.id);
  const list = studentsOf(s.classId);
  const i = list.indexOf(s);
  const j = i + +el.dataset.dir;
  if (j < 0 || j >= list.length) return;
  list.splice(i, 1);
  list.splice(j, 0, s);
  list.forEach((x, k) => (x.order = k));
  commit();
};

HUB.lessons = c => {
  const all = S.lessons.filter(l => l.classId === c.id).sort(by('date', -1));
  const y = getActiveYear(),
    withFiles = new Set(S.files.map(f => f.owner));
  return `<div class="row wrap mb-12"><button class="btn primary" data-a="newLessonFor" data-id="${c.id}">${icon('plus', 'sm')}${t('Lesson')}</button><button class="btn" data-a="exportLog" data-id="${c.id}">${icon('download', 'sm')}${t('Export lesson log')}</button><span class="faint grow" style="text-align:right;font-size:12.5px">${t('{n} lessons this year', { n: all.filter(l => l.date >= y.start && l.date <= y.end && l.status !== 'cancelled').length })}</span></div>
  ${all.length ? `<div class="card"><div class="list">${all.map(l => `<button class="list-row" data-a="openLesson" data-id="${l.id}"><div style="min-width:70px"><div style="font-weight:700">${fmtDate(l.date, { day: 'numeric', month: 'short' })}</div><div class="faint" style="font-size:11.5px">${weekdayName(weekdayOf(l.date))} ${l.start}</div></div><div class="grow"><div class="title ellipsis">${esc(l.topic || t('Lesson'))}</div><div class="sub ellipsis">${esc(mdPlain(l.objectives || l.activities || l.notes || '', 100))}</div></div>${withFiles.has('lesson:' + l.id) ? `<span class="faint">${icon('clip', 'sm')}</span>` : ''}${statusBadge(l.status)}</button>`).join('')}</div></div>` : `<div class="card">${emptyState('book', t('No lessons yet'), t('Lessons from your timetable become real entries as soon as you plan them.'))}</div>`}`;
};

A.exportLog = async el => {
  const c = classOf(el.dataset.id);
  const ls = S.lessons.filter(l => l.classId === c.id && l.status !== 'cancelled').sort(by('date'));
  const rows = [
    [t('Date'), t('Start'), t('End'), t('Topic'), t('Learning objectives'), t('Homework'), t('Absent'), t('Status')],
    ...ls.map(l => [
      l.date,
      l.start,
      l.end,
      l.topic || '',
      mdPlain(l.objectives || '', 400),
      l.homework || '',
      Object.entries(l.attendance || {})
        .filter(([, v]) => v === 'absent' || v === 'excused')
        .map(([k]) => studentOf(k).name)
        .join(', '),
      l.status,
    ]),
  ];
  await exportRows(rows, `${c.name}-lesson-log`, c.name);
};

HUB.attendance = c => {
  const sts = studentsOf(c.id);
  const lg = new Map();
  const y = getActiveYear();
  const today = todayISO();
  const ls = S.lessons
    .filter(l => l.classId === c.id && l.date <= today && l.date >= y.start && l.status !== 'cancelled')
    .sort(by('date', -1))
    .slice(0, 40);
  const mark = v =>
    v === 'absent'
      ? '<span class="st-pill st-absent">A</span>'
      : v === 'late'
        ? '<span class="st-pill" style="background:var(--warn-soft);color:var(--warn-text)">L</span>'
        : v === 'excused'
          ? '<span class="st-pill st-ill">E</span>'
          : '<span class="faint">·</span>';
  return `<div class="callout mb-12">${icon('checkcircle', 'sm')}<div>${t('Attendance is taken inside each lesson (tab “Attendance”). A = absent, L = late, E = excused. Only lessons you opened are listed.')}</div></div>
  ${
    sts.length && ls.length
      ? `<div class="table-wrap"><table class="table"><thead><tr><th class="sticky-col">${t('Student')}</th><th class="num">${t('Total')}</th>${ls.map(l => `<th class="center click" data-a="openLesson" data-id="${l.id}" title="${esc((occGroup(l) ? groupLabel(occGroup(l)) + ' · ' : '') + (l.topic || ''))}">${fmtDate(l.date, { day: 'numeric', month: 'numeric' })}${occGroup(l) ? `<br><small class="faint">${esc(groupShort(occGroup(l)))}</small>` : ''}</th>`).join('')}</tr></thead><tbody>${sts
          .map(s => {
            const ab = absenceCount(s.id, y.start, y.end);
            return `<tr><td class="sticky-col"><strong>${esc(s.name)}</strong></td><td class="num">${ab.absent + ab.excused}${ab.late ? ` <span class="faint">+${ab.late}L</span>` : ''}</td>${ls
              .map(l => {
                if (!lg.has(l.id)) lg.set(l.id, occGroup(l));
                return `<td class="center">${inGroup(s, lg.get(l.id)) ? mark(l.attendance?.[s.id]) : '<span class="faint" title="' + esc(groupLabel(lg.get(l.id))) + '">–</span>'}</td>`;
              })
              .join('')}</tr>`;
          })
          .join('')}</tbody></table></div>`
      : `<div class="card">${emptyState('checkcircle', t('No attendance yet'), t('Open a lesson and use the Attendance tab.'))}</div>`
  }`;
};

HUB.handins = c => {
  const list = S.assignments.filter(a => a.classId === c.id).sort(by('due', -1));
  return `<div class="row mb-12"><button class="btn primary" data-a="newAssignFor" data-id="${c.id}">${icon('plus', 'sm')}${t('Hand-in')}</button><button class="btn" data-a="hiUpload" data-id="${c.id}">${icon('users', 'sm')}${t('Files of the students')}</button></div>${handInSetsHtml(handInSets(c.id))}${list.length ? `<div class="card"><div class="list">${list.map(a => assignRow(a)).join('')}</div></div>` : `<div class="card">${emptyState('inbox', t('No hand-ins yet'))}</div>`}`;
};

HUB.files = c =>
  `<div class="row wrap mb-12"><button class="btn primary" data-a="uploadFor" data-id="${c.id}">${icon('upload', 'sm')}${t('Upload')}</button><button class="btn" data-a="hiUpload" data-id="${c.id}">${icon('users', 'sm')}${t('Files of the students')}</button><a class="btn" href="#/files/class:${c.id}">${t('Open in Files')}</a></div>${fileGrid(S.files.filter(f => f.classId === c.id).sort(by('added', -1)))}`;

A.uploadFor = el => pickAndUpload({ classId: el.dataset.id });

HUB.notes = c => {
  const list = S.notes
    .filter(n => n.classId === c.id)
    .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updated || b.created || '').localeCompare(a.updated || a.created || ''));
  return `<div class="row mb-12"><button class="btn primary" data-a="newNoteFor" data-id="${c.id}">${icon('plus', 'sm')}${t('Note')}</button></div>${list.length ? `<div class="grid auto">${list.map(noteCard).join('')}</div>` : `<div class="card">${emptyState('note', t('No notes yet'))}</div>`}`;
};

A.newNoteFor = el => openNoteForm(null, { classId: el.dataset.id });
