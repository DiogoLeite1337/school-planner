/* Reports: the page */
let REP = {
  type: 'gradebook',
  classId: '',
  period: '',
  studentId: 'all',
  examId: '',
  councilId: '',
  from: '',
  to: '',
  examClass: '',
  exFrom: '',
  exTo: '',
};

function repDefaults(o) {
  const tc = teachingClasses();
  const y = getActiveYear();
  if (!S.classes.some(c => c.id === o.classId && !nonTeaching(c))) o.classId = tc[0]?.id || '';
  const keys = o.classId ? [...periodKeys(periodTypeOf(o.classId)), 'ALL'] : [];
  if (!keys.includes(o.period)) o.period = o.classId ? currentPeriod(o.classId) || keys[0] : '';
  if (o.studentId !== 'all' && !S.students.some(s => s.id === o.studentId && s.classId === o.classId)) o.studentId = 'all';
  if (!S.exams.some(e => e.id === o.examId))
    o.examId =
      S.exams
        .slice()
        .sort(by(e => e.date || '0', -1))
        .find(e => e.classId === o.classId)?.id ||
      S.exams[0]?.id ||
      '';
  const cs = S.customDays.filter(d => d.kind === 'council').sort(by('start'));
  if (!cs.some(d => d.id === o.councilId)) o.councilId = (cs.find(d => d.start >= todayISO()) || cs[cs.length - 1])?.id || '';
  if (o.examClass && !S.classes.some(c => c.id === o.examClass)) o.examClass = '';
  if (!o.exFrom) o.exFrom = y?.start || addDaysISO(todayISO(), -120);
  if (!o.exTo) o.exTo = y?.end || addDaysISO(todayISO(), 240); // tests: the whole school year, the coming ones included
  if (!o.from) o.from = y?.start || addDaysISO(todayISO(), -90);
  if (!o.to) o.to = todayISO() < (y?.end || '9') ? todayISO() : y.end;
  return o;
}

function buildReport(o = REP) {
  const R = REPORTS[o.type];
  if (!R) return null;
  try {
    return R.build(repDefaults({ ...o }));
  } catch (e) {
    console.error(e);
    toast(t('Could not build the report: {e}', { e: errMsg(e) }));
    return null;
  }
}

PAGES.reports = {
  title: () => t('Reports'),
  render(root, [type, a1, a2]) {
    if (type && REPORTS[type]) {
      REP.type = type;
      if (type === 'examlist') {
        if (a1 != null) REP.examClass = a1 === 'all' ? '' : a1;
      } else if (type === 'exam' && a1) REP.examId = a1;
      else if (type === 'council' && a1) REP.councilId = a1;
      else if (a1) REP.classId = a1;
      if (a2) REP.period = a2;
    }
    repDefaults(REP);
    const R = REPORTS[REP.type];
    const tc = teachingClasses();
    const sel = (k, opts, lbl) =>
      `<div class="field"><label>${lbl}</label><select data-c="repOpt" data-k="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(REP[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`;
    const opt = {
      class: () =>
        sel(
          'classId',
          tc.map(c => [c.id, c.name]),
          t('Class'),
        ),
      period: () =>
        sel(
          'period',
          [...periodKeys(periodTypeOf(REP.classId)), 'ALL'].map(k => [k, perLabel(k)]),
          t('Period'),
        ),
      student: () =>
        sel('studentId', [['all', t('All students (one page each)')], ...studentsOf(REP.classId).map(s => [s.id, s.name])], t('Student')),
      exam: () =>
        sel(
          'examId',
          S.exams
            .slice()
            .sort(by(e => e.date || '0', -1))
            .map(e => [e.id, `${classOf(e.classId).name} · ${e.title}${e.date ? ' · ' + fmtShort(e.date) : ''}`]),
          t('Test'),
        ),
      council: () =>
        sel(
          'councilId',
          S.customDays
            .filter(d => d.kind === 'council')
            .sort(by('start'))
            .map(d => [d.id, `${classOf(d.classId).name} · ${fmtShort(d.start)}${d.time ? ' ' + d.time : ''}`]),
          t('Class council'),
        ),
      classAll: () => sel('examClass', [['', t('All classes')], ...tc.map(c => [c.id, c.name])], t('Class')),
      exFrom: () =>
        `<div class="field"><label>${t('From')}</label><input type="date" value="${REP.exFrom}" data-c="repOpt" data-k="exFrom" data-key="rep:exFrom"></div>`,
      exTo: () =>
        `<div class="field"><label>${t('To')}</label><input type="date" value="${REP.exTo}" data-c="repOpt" data-k="exTo" data-key="rep:exTo"></div>`,
      from: () =>
        `<div class="field"><label>${t('From')}</label><input type="date" value="${REP.from}" data-c="repOpt" data-k="from" data-key="rep:from"></div>`,
      to: () =>
        `<div class="field"><label>${t('To')}</label><input type="date" value="${REP.to}" data-c="repOpt" data-k="to" data-key="rep:to"></div>`,
    };
    const empty =
      (R.opts.includes('class') && !tc.length) ||
      ((R.opts.includes('exam') || R.opts.includes('classAll')) && !S.exams.length) ||
      (R.opts.includes('council') && !S.customDays.some(d => d.kind === 'council'));
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Every report in PDF, Excel, CSV, JSON, LaTeX, Markdown or HTML — built from your data on this device, nothing is sent anywhere.')}</p></div></div>
      <div class="rep-layout">
        <nav class="rep-list">${Object.entries(REPORTS)
          .map(
            ([k, r]) =>
              `<a class="rep-item ${k === REP.type ? 'on' : ''}" href="#/reports/${k}">${icon(r.icon)}<span><strong>${esc(r.title())}</strong><small>${esc(r.desc())}</small></span></a>`,
          )
          .join('')}</nav>
        <div class="rep-main">
          <div class="card mb-12"><div class="card-body"><div class="rep-opts">${R.opts.map(k => opt[k]()).join('') || `<span class="faint" style="font-size:13px">${t('No options — everything is included.')}</span>`}</div>
            <div class="rep-formats">${REPORT_FORMATS()
              .map(
                ([f, l, ic]) =>
                  `<button class="btn ${f === 'pdf' ? 'primary' : ''}" data-a="repExport" data-f="${f}" ${empty ? 'disabled' : ''}>${icon(ic, 'sm')}${esc(l)}</button>`,
              )
              .join(
                '',
              )}<button class="btn ghost" data-a="repSave" title="${t('Save in Files (Markdown)')}" ${empty ? 'disabled' : ''}>${icon('folder', 'sm')}${t('Save in Files')}</button></div></div></div>
          <div class="card rep-preview">${empty ? emptyState(R.icon, t('Nothing to report yet'), t('Add classes, tests or class councils first.')) : `<iframe title="${t('Preview')}" data-rep-frame></iframe>`}</div>
        </div>
      </div>`;
    const fr = $('[data-rep-frame]', root);
    if (fr) {
      const rep = buildReport();
      fr.srcdoc = rep ? reportHtmlDoc(rep) : `<p style="font:14px sans-serif;color:#888;padding:20px">${t('No data')}</p>`;
    }
  },
};

const repDraw = debounce(() => {
  if (route.page === 'reports') rerender();
}, 700);

C.repOpt = el => {
  if (el.type === 'date') {
    if (el.value && el.value < '2000') return;
    REP[el.dataset.k] = el.value;
    repDraw();
    return;
  } // still being typed: wait a moment
  REP[el.dataset.k] = el.value;
  if (el.dataset.k === 'classId') {
    REP.period = '';
    REP.studentId = 'all';
  }
  rerender();
};

A.repExport = el => exportReport(buildReport(), el.dataset.f);

A.repSave = () => {
  const r = buildReport();
  if (r) saveReportToFiles(r, 'md', r.classId || '');
};
