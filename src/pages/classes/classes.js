/* Classes: the list */
function classStats(c) {
  const y = getActiveYear();
  const today = todayISO();
  const per = currentPeriod(c.id);
  const pr = periodRange(c.id, per);
  const lessonsLeftPeriod = pr && pr.end >= today ? lessonDates(c.id, today > pr.start ? today : pr.start, pr.end).length : 0;
  const lessonsLeftYear = y.end >= today ? lessonDates(c.id, today > y.start ? today : y.start, y.end).length : 0;
  const exPer = S.exams.filter(e => e.classId === c.id && e.period === per && G.thisYear(e)).length;
  return { per, pr, lessonsLeftPeriod, lessonsLeftYear, exPer, students: studentsOf(c.id).length };
}

PAGES.classes = {
  title: () => t('Classes'),
  render(root) {
    const list = S.classes.filter(c => !c.archived);
    const archived = S.classes.filter(c => c.archived);
    root.innerHTML = `
      <div class="page-head"><div><p class="intro">${t('Open a class for its students, lessons, attendance, marks and files.')}</p></div>
        <div class="toolbar"><button class="btn" data-a="manageSubjects">${icon('layers', 'sm')}${t('Subjects')}</button><button class="btn primary" data-a="newClass">${icon('plus', 'sm')}${t('New class')}</button></div></div>
      ${
        list.length
          ? `<div class="grid auto">${list
              .map(c => {
                const st = nonTeaching(c) ? null : classStats(c);
                const plan = S.plans.find(p => p.classId === c.id);
                const pp = plan ? planProgress(plan) : null;
                return `<a class="card class-card" style="--c:${esc(c.color)}" href="#/class/${c.id}" data-drop="class:${c.id}" data-entry="class:${c.id}" ${dragAttr('class', c.id)}><div class="row between"><div><h3>${esc(c.name)}</h3><div class="faint" style="font-size:12.5px">${esc([c.level, c.language, c.training ? S.settings.trainingLabel || t('Training') : ''].filter(Boolean).join(' · ') || ' ')}</div></div><span class="avatar" style="background:${esc(c.color)};color:#fff">${esc(initials(c.name))}</span></div>
          ${st ? `<div class="stat-row"><div><strong>${st.students}</strong><small>${t('students')}</small></div><div><strong>${numText(round1(weeklyMinutes(c.id) / (+S.settings.period || 50)))}</strong><small>${t('lessons/wk')}</small></div><div><strong>${st.lessonsLeftPeriod}</strong><small>${t('left in {p}', { p: st.per })}</small></div><div><strong style="${c.mandatoryExams && st.exPer < c.mandatoryExams ? 'color:var(--warn-text)' : ''}">${st.exPer}${c.mandatoryExams ? '/' + c.mandatoryExams : ''}</strong><small>${t('tests {p}', { p: st.per })}</small></div></div>` : `<div class="faint" style="font-size:13px">${t('{n} sessions', { n: S.lessons.filter(l => l.classId === c.id).length })}</div>`}
          ${pp ? `<div><div class="row between" style="font-size:12px"><span class="muted">${t('Year plan')}</span><span class="faint">${pp.pct}%${pp.behind ? ` · <span style="color:var(--warn-text)">${t('{n} behind', { n: pp.behind })}</span>` : ''}</span></div><div class="progress thin mt-8"><span style="width:${pp.pct}%"></span><i class="marker" style="left:${pp.expectedPct}%"></i></div></div>` : ''}
          ${c.info ? `<div class="callout" style="padding:8px 10px;font-size:12.5px">${icon('alert', 'sm')}<div class="ellipsis">${esc(mdPlain(c.info, 90))}</div></div>` : ''}</a>`;
              })
              .join('')}</div>`
          : `<div class="card">${emptyState('users', t('No classes yet'), t('Create the classes you teach — e.g. 2GIG, 6C8, 5G8.'), `<button class="btn primary" data-a="newClass">${icon('plus', 'sm')}${t('New class')}</button>`)}</div>`
      }
      ${archived.length ? `<div class="section-title">${t('Archived')}</div><div class="row wrap">${archived.map(c => `<button class="chip" data-a="editClass" data-id="${c.id}" data-entry="class:${c.id}">${classTag(c.id)}</button>`).join('')}</div>` : ''}`;
  },
};

A.newClass = () => openClassForm(null);
A.editClass = el => openClassForm(el.dataset.id);

A.manageSubjects = () => {
  const draw = () =>
    S.subjects.length
      ? `<div class="list card">${S.subjects.map(s => `<button class="list-row" data-sub="${s.id}"><span class="dot lg" style="background:${esc(s.color)}"></span><div class="grow title">${esc(s.name)}</div>${icon('edit', 'sm')}</button>`).join('')}</div>`
      : emptyState('layers', t('No subjects yet'));
  const m = modal({
    title: t('Subjects'),
    sub: t('Used for lessons, timetable and tests.'),
    size: 'sm',
    body: draw(),
    foot: `<button class="btn primary" data-add>${icon('plus', 'sm')}${t('New subject')}</button><span class="spacer"></span><button class="btn" data-close>${t('Close')}</button>`,
  });
  const bind = () =>
    $$('[data-sub]', m.body).forEach(
      b =>
        (b.onclick = () => {
          m.close();
          openSubjectForm(b.dataset.sub);
        }),
    );
  bind();
  $('[data-add]', m.root).onclick = () => {
    m.close();
    openSubjectForm(null);
  };
};
