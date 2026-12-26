/* The window “Start a new school year” */
A.newYear = () => {
  const year = nextYear(),
    old = getActiveYear(),
    classes = teachingClasses();
  const facts = c =>
    [
      t('{n} students', { n: studentsOf(c.id).length }),
      S.plans.some(p => p.classId === c.id && p.items?.length) ? t('Year plan') : '',
      t('{n} prepared lessons', { n: S.lessons.filter(l => l.classId === c.id && isPrepared(l)).length }),
    ]
      .filter(Boolean)
      .join(' · ');
  const early = todayISO() < addDaysISO(old.end, -21);
  const m = modal({
    title: t('Start the school year {y}', { y: esc(year.name) }),
    size: 'wide',
    body: `<p class="muted" style="margin-top:0">${t('Old classes go into the archive with all their marks, lessons and files. A new class starts without students, but with the year plan of the old one; when you open a lesson, last year’s preparation is already in it.')}</p>
      ${early ? `<div class="callout warn mb-12">${icon('alert', 'sm')}<div>${t('The school year {y} runs until {d}. Do this only when you no longer need its timetable.', { y: esc(old.name), d: fmtDate(old.end) })}</div></div>` : ''}
      <div class="form-grid mb-12"><div class="field"><label>${t('First day')}</label><input type="date" data-start value="${year.start}"></div><div class="field"><label>${t('Last day')}</label><input type="date" data-end value="${year.end}"></div></div>
      <div class="card"><div class="list">${classes
        .map(
          c => `<div class="list-row year-row" data-class="${c.id}"><span class="bar" style="background:${esc(c.color)}"></span><div class="grow"><div class="title">${esc(c.name)}</div><div class="sub">${facts(c)}</div></div>
        <select data-mode aria-label="${t('What happens with {c}', { c: esc(c.name) })}"><option value="new">${t('New class, old plan')}</option><option value="keep">${t('Same students stay')}</option><option value="archive">${t('Archive only')}</option></select>
        <input type="text" data-name value="${esc(c.name)}" aria-label="${t('Name')}"></div>`,
        )
        .join('')}</div></div>
      <ul class="muted mt-12" style="font-size:13px;padding-left:18px"><li>${t('The timetable ends on {d}. The new one comes with the next WebUntis update, or you type it in.', { d: fmtDate(old.end) })}</li><li>${t('A version of your data is saved first (Settings → Data & backup), and you can undo this.')}</li></ul>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Start {y}', { y: esc(year.name) })}</button>`,
  });
  $$('[data-mode]', m.root).forEach(
    s => (s.onchange = () => $('[data-name]', s.parentElement).classList.toggle('invisible', s.value === 'archive')),
  );
  $('[data-ok]', m.root).onclick = async e => {
    const start = $('[data-start]', m.root).value,
      end = $('[data-end]', m.root).value;
    if (!start || !end || end <= start || start <= old.end)
      return void toast(t('The new year must begin after the old one and end later.'));
    e.currentTarget.disabled = true;
    const choice = Object.fromEntries(
      $$('[data-class]', m.root).map(r => [r.dataset.class, { mode: $('[data-mode]', r).value, name: $('[data-name]', r).value.trim() }]),
    );
    try {
      await maybeSnapshot(t('before {y}', { y: year.name }));
    } catch {}
    m.close('ok');
    withUndo(t('School year {y} started', { y: year.name }), () => startNewYear({ ...year, start, end }, choice));
    go('classes');
  };
};

A.newYearLater = () => {
  try {
    localStorage.setItem('sp-newyear-later', addDaysISO(todayISO(), 14));
  } catch {}
  rerender();
};

/* on the page Today, once the old year is over */
function newYearHint() {
  let later = '';
  try {
    later = localStorage.getItem('sp-newyear-later') || '';
  } catch {}
  if (!yearIsOver() || later > todayISO()) return '';
  return `<div class="callout mb-16 cal-note">${icon('palm', 'sm')}<div class="grow"><strong>${t('The school year {y} is over', { y: esc(getActiveYear().name) })}</strong><div>${t('Put the old classes away and start the new year with your plans.')}</div></div><div class="row"><button class="btn sm" data-a="newYearLater">${t('Later')}</button><button class="btn sm primary" data-a="newYear">${t('Start {y}', { y: esc(nextYear().name) })}</button></div></div>`;
}
