/* Code review: one student. Around the code (or the Scratch blocks) everything is the same: review-code.js, review-scratch.js */
function renderReview(root, r) {
  const ps = CR.projects;
  r.filters ||= { ...DEF_FILTERS };
  if (!ps.length) {
    root.innerHTML =
      emptyState('code', t('No source files found'), t('Try another project folder level.')) +
      `<div class="row wrap mt-12" style="justify-content:center">${levelSelect(r)}<button class="btn" data-a="crDelete">${icon('trash', 'sm')}${t('Delete this review')}</button></div>`;
    return;
  }
  if (!ps.some(p => p.name === crSel)) crSel = ps[0].name;
  const p = ps.find(x => x.name === crSel),
    phone = isMobile(),
    o = { r, p, ps, phone, st: projState(r, p.name), idx: ps.indexOf(p), sts: studentsOf(r.classId) };
  o.canCheck = r.kind === 'scratch' || p.files.some(x => extOf(x.name) === 'java');
  o.assigned = new Set(ps.map(x => projState(r, x.name).studentId).filter(Boolean));
  const main = r.kind === 'scratch' ? scratchMain(o) : codeMain(o);
  const checks = reviewIssuesHtml(o),
    mark = reviewMarkHtml(o, phone ? '' : checks);
  const stuck = !!$('.cr-nav.stuck', root);
  root.innerHTML =
    reviewHeadHtml(o) +
    (phone
      ? reviewEstimateHtml(o) + (checks ? `<div class="mb-12">${checks}</div>` : '') + main.html + mark
      : `<div class="cr-grid ${main.wide ? 'cr-two' : ''}">${reviewSideHtml(o)}<div class="cr-aside">${mark}</div><div class="cr-main">${main.html}</div></div>`);
  main.after?.(root);
  ckReviewWork(root, r, p);
  const nav = $('.cr-nav', root);
  if (nav) {
    nav.classList.toggle('stuck', stuck);
    stickWatch(nav);
  }
}

const crOpt = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;

/* how alike two copies are, for the list */
const alikePercent = x => Math.min(99, Math.round(x.v * 100)) + '%'; // 100 would mean “identical”
const crAlike = i => (CR.sim[i].flag ? (CR.sim[i].same ? '=' : alikePercent(CR.sim[i])) : '');

const crSteps = ({ idx, ps }) => [
  `<button class="icon-btn" data-a="crStep" data-d="-1" ${idx ? '' : 'disabled'} title="${t('Previous')}">${icon('left')}</button>`,
  `<button class="icon-btn" data-a="crStep" data-d="1" ${idx < ps.length - 1 ? '' : 'disabled'} title="${t('Next')}">${icon('right')}</button>`,
];

/* students of the class (or half class) without a hand-in */
function crNoHandIn({ r, sts, assigned }) {
  const grs = r.classId ? classGroups(r.classId) : [];
  return sts.filter(s => !assigned.has(s.id) && inGroup(s, grs.length ? r.group || '' : ''));
}

const crNoHandHtml = o => {
  const n = o.sts.length ? crNoHandIn(o).length : 0;
  return n ? `<button class="badge danger" data-a="crMissing">${t('{n} without hand-in', { n })}</button>` : '';
};

/* class, test, tools and, on a phone, who is shown */
function reviewHeadHtml(o) {
  const { r, p, ps, phone, sts } = o,
    grs = r.classId ? classGroups(r.classId) : [],
    none = sts.length ? crNoHandIn(o).length : 0,
    scratch = r.kind === 'scratch',
    opt = crOpt;
  const selects = `<select class="select-inline" data-c="crClass">${[['', t('Class…')], ...classOpts(false)].map(([v, l]) => opt(v, l, v === r.classId)).join('')}</select>
    ${grs.length ? `<select class="select-inline" data-c="crGroup">${opt('', t('Whole class'), !r.group)}${grs.map(g => opt(g, groupLabel(g), g === (r.group || ''))).join('')}</select>` : ''}
    <select class="select-inline" data-c="crAssign">${[['', t('Hand-in…')], ...S.assignments.filter(a => !r.classId || a.classId === r.classId).map(a => [a.id, a.title])].map(([v, l]) => opt(v, l, v === r.assignmentId)).join('')}</select>
    <select class="select-inline" data-c="crExam" title="${t('The points go to this test in the gradebook')}">${[['', t('Test…')], ...reviewExams(r).map(e => [e.id, e.title + (e.date ? ' · ' + fmtShort(e.date) : '')]), ['__new', '+ ' + t('New test')], ['__file', '+ ' + t('Barème from a file…')]].map(([v, l]) => opt(v, l, v === (r.examId || ''))).join('')}</select>
    ${levelSelect(r)}`;
  const nSkip = (r.skip || []).length;
  const hasChecks = scratch || ps.some(x => x.files.some(y => extOf(y.name) === 'java'));
  const tools = `<button class="btn sm" data-a="crSolution" title="${esc(r.solutionName || '')}">${icon(r.solutionFileId ? 'checkcircle' : 'plus', 'sm')}${r.solutionFileId ? t('Solution') : t('Add solution')}</button>
    ${hasChecks ? `<a class="btn sm" href="#/code/${r.id}/checks">${icon('checkcircle', 'sm')}${t('Checks')}${r.checks?.length ? ` <span class="badge">${r.checks.length}</span>` : ''}</a>` : ''}
    <button class="btn sm" data-a="crFiles">${icon('file', 'sm')}${t('Files')}${nSkip ? ` <span class="badge warn">−${nSkip}</span>` : ''}</button>
    ${scratch ? '' : `<button class="btn sm" data-a="crFilters">${icon('filter', 'sm')}${t('Filters')}</button>`}
    <button class="btn sm" data-a="crOverview">${icon('list', 'sm')}${t('Overview')}</button>`;
  const exam = reviewExam(r);
  const open = exam ? reviewMarks(r).filter(x => x.sid && markDiffers(exam, x)).length : 0;
  const toBook = exam
    ? `<button class="btn sm ${open ? 'primary' : ''}" data-a="crToBook">${icon(open ? 'award' : 'checkcircle', 'sm')}${t('To the gradebook')}${open ? ` <span class="badge">${open}</span>` : ''}</button>`
    : '';
  const print = `${toBook}<a class="btn sm ${open ? '' : 'primary'}" href="#/code/${r.id}/print">${icon('print', 'sm')}${t('Print / PDF')}</a><button class="icon-btn sm" data-a="crMore" title="${t('More')}">${icon('more', 'sm')}</button>`;
  if (!phone) return `<div class="row wrap mb-12 cr-bar">${selects}<div class="row wrap cr-acts">${tools}${print}</div></div>`;
  const [back, next] = crSteps(o);
  return `<details class="fold card mb-12 cr-set"><summary><span class="fold-title">${r.classId ? esc(classOf(r.classId).name) : t('Class…')}</span><span class="fold-info">${t('{n} projects', { n: ps.length })}${none ? ' · ' + t('{n} without hand-in', { n: none }) : ''}</span>${icon('right', 'sm')}</summary><div class="fold-body fold-pad row wrap">${selects}${crNoHandHtml(o)}</div></details>
      <div class="chip-strip mb-12 cr-tools">${tools}</div><div class="row mb-12 cr-go">${print}</div>
      <div class="cr-nav card">${back}<select data-c="crGo" aria-label="${t('Student')}">${ps.map((x, i) => opt(x.name, `${i + 1}. ${projName(r, x)}${projState(r, x.name).done ? ' ✓' : ''}${crAlike(i) ? ` · ${t('similar')} ${crAlike(i)}` : ''}`, x === p)).join('')}</select>${next}</div>`;
}

/* all students, on the left */
function reviewSideHtml(o) {
  const { r, p, ps, sts } = o;
  return `<div class="cr-side card"><div class="cr-side-head"><strong>${t('{n} projects', { n: ps.length })}</strong>${crNoHandHtml(o)}</div><div class="list">${ps
    .map((x, i) => {
      const s2 = projState(r, x.name);
      return `<button class="list-row ${x === p ? 'on' : ''}" data-a="crPick" data-p="${esc(x.name)}"><span class="cr-dot ${s2.done ? 'ok' : nComments(s2) || s2.remark ? 'warn' : ''}"></span><div class="grow"><div class="title ellipsis">${esc(projName(r, x))}</div><div class="sub ellipsis">${hasPoints(s2.points) ? `<b>${stGuessed(s2) ? '≈ ' : ''}${esc(s2.points)} P</b> · ` : ''}${s2.studentId ? (normName(x.name) === normName(projName(r, x)) ? '' : esc(x.name) + ' · ') : sts.length ? `<span style="color:var(--warn-text)">${t('no student')}</span> · ` : ''}${plural(filesIn(r, x).length, 'file', 'files')}</div></div>${CR.sim[i].flag ? `<span class="badge danger" title="${t('Very similar to {p}', { p: esc(ps[CR.sim[i].j].name) })}">${icon('copy', 'sm')}${crAlike(i)}</span>` : ''}</button>`;
    })
    .join('')}</div></div>`;
}

/* what is missing, wrong or copied */
function reviewIssuesHtml({ r, p, ps, idx }) {
  const sim = CR.sim[idx],
    issues = projIssues(r, p);
  const simHtml = sim.flag
    ? (() => {
        const other = `<a href="#" data-a="crPick" data-p="${esc(ps[sim.j].name)}">${esc(projName(r, ps[sim.j]))}</a>`;
        if (r.kind === 'scratch')
          return `<div class="cr-issue bad">${icon('copy', 'sm')}<span>${t('Copy: {n} blocks have the same hidden numbers as those of {p}. Scratch gives every new block a number by chance.', { n: sim.n, p: other })}</span></div>`;
        return `<div class="cr-issue bad">${icon('copy', 'sm')}<span>${sim.same ? t('Identical code to {p} (apart from spaces and comments)', { p: other }) : t('{v}% of the code is the same as {p}', { v: Math.min(99, Math.round(sim.v * 100)), p: other })} <span class="faint">(${t('class median {m}%', { m: Math.round(sim.median * 100) })})</span></span></div>`;
      })()
    : '';
  const checks =
    issues.length || sim.flag
      ? `<div class="cr-issues">${simHtml}${issues.map(x => `<div class="cr-issue ${x.lvl}">${icon(x.lvl === 'info' ? 'sparkle' : 'alert', 'sm')}<span>${esc(x.text)}${x.count > 1 ? ` <span class="faint">×${x.count}</span>` : ''}${x.line ? ` ${x.file ? ckGo(x.file, x.line) : `<span class="faint">(${t('line')} ${x.line})</span>`}` : ''}</span><button class="btn xs ghost" data-a="crIssueToRemark" data-t="${esc(x.text)}" title="${t('Add to the remark')}">${icon('plus', 'sm')}</button></div>`).join('')}</div>`
      : CR.sol?.length
        ? `<div class="cr-issue ok">${icon('checkcircle', 'sm')}<span>${t('Everything of the solution is there.')}</span></div>`
        : '';
  return checks;
}

/* phone: above the code, computer: in the card with the points; ckPaint() writes the results into it */
const reviewEstimateHtml = ({ r, p, canCheck }) => (canCheck ? `<div data-ckest>${ckOn(r) ? '' : ckEstimateHtml(r, p)}</div>` : '');

/* points, remark, corrected */
function reviewMarkHtml(o, checks) {
  const { r, p, ps, st, sts, idx, phone, assigned } = o,
    exam = reviewExam(r),
    crit = reviewCriteria(r),
    files = filesIn(r, p),
    opt = crOpt,
    [step, step2] = crSteps(o);
  const stuSel = `<select class="select-inline" data-c="crStudent" data-p="${esc(p.name)}">${opt('', t('Student…'), !st.studentId)}${sts.map(s => opt(s.id, s.name + (assigned.has(s.id) && s.id !== st.studentId ? ' ✓' : ''), s.id === st.studentId)).join('')}</select>`;
  /* wide window: all comments of this student as a list next to the code, a click goes to the line */
  const all = files.flatMap(fl => crEntries(st, fl.path).map(e => ({ fl, e })));
  const list =
    phone || !all.length
      ? ''
      : `<div class="cr-all"><div class="section-title">${t('My comments')} <span class="badge">${all.length}</span></div>${all.map(({ fl, e }) => `<button type="button" class="cr-jump" data-a="crJump" data-f="${esc(fl.path)}" data-n="${e.n}"><b>${e.n}</b><span>${e.s ? `<q>${esc(crShort(e.s))}</q> ` : ''}${esc(e.note || '')}${files.length > 1 ? ` <small class="faint">${esc(fl.name)}</small>` : ''}</span></button>`).join('')}</div>`;
  /* one question of the test: its points, below them the rules of the barème */
  const critBox = b => {
    const chips = ruleChips(b, ticksOf(b, asResult(st)), 'crRule');
    return `<div class="cr-critbox" data-crit="${b.id}" data-p="${esc(p.name)}"><label title="${esc([b.label, b.answer].filter(Boolean).join('\n'))}"><span class="ellipsis">${esc(b.label)}</span><span class="row gap-4"><input type="text" inputmode="decimal" autocomplete="off" value="${esc(st.crit?.[b.id] ?? '')}" data-c="crCrit" data-p="${esc(p.name)}" data-b="${b.id}" data-key="crc:${b.id}"><span class="faint">/${b.max}</span></span></label>${chips ? `<div class="mk-chips">${chips}</div>` : ''}<div data-ckline="${b.id}"></div></div>`;
  };
  const mark = `<div class="card mb-12 cr-mark"><div class="card-body stack gap-12">
      <div class="cr-who"><div class="field"><label class="ellipsis" title="${esc(p.name)}">${esc(p.name)}</label>${stuSel}</div>
        <div class="field cr-pts"><label>${t('Points')}${exam || r.outOf ? ' /' + reviewMax(r) : ''}</label><input type="text" inputmode="decimal" autocomplete="off" value="${esc(st.points ?? '')}" data-c="crPoints" data-p="${esc(p.name)}" data-key="crp:${esc(p.name)}" ${crit.length ? 'readonly tabindex="-1"' : ''}></div>
        <label class="check-row"><input type="checkbox" data-c="crDone" data-p="${esc(p.name)}" ${st.done ? 'checked' : ''}> ${t('Corrected')}</label>
        <div class="row cr-steps">${step}<span class="faint">${idx + 1}/${ps.length}</span>${step2}</div></div>
      ${phone ? '' : reviewEstimateHtml(o)}
      ${crit.length ? `<div class="cr-crit">${crit.map(b => critBox(b)).join('')}</div>` : ''}
      <div class="field" style="margin:0"><label>${t('Remark for the student')}</label><textarea rows="2" data-c="crRemark" data-p="${esc(p.name)}" placeholder="${t('Short, direct, what to improve…')}">${esc(st.remark || '')}</textarea></div>
      ${checks}${list}</div></div>`;
  return mark;
}

/* the tests this review can belong to: those of the class, the latest first */
const reviewExams = r =>
  S.exams
    .filter(e => e.id === r.examId || ((!r.classId || e.classId === r.classId) && !e.archived))
    .sort((a, b) => (b.date || '9999').localeCompare(a.date || '9999'))
    .slice(0, 30);

/* the row with the student's name becomes part of the top bar while it is held there */
function stickWatch(nav) {
  const top = $('#topbar').getBoundingClientRect().bottom;
  new IntersectionObserver(([e]) => nav.classList.toggle('stuck', e.intersectionRatio < 1 && e.boundingClientRect.top < top + 2), {
    threshold: [0.99, 1],
    rootMargin: `-${Math.ceil(top) + 1}px 0px 0px 0px`,
  }).observe(nav);
}

function levelSelect(r) {
  return `<select class="select-inline" data-c="crLevel" title="${t('Which folder is one student')}">${`<option value="auto">${t('Project level: auto ({n})', { n: r.level })}</option>`}${[1, 2, 3, 4].map(k => `<option value="${k}">${t('Folder level {n}', { n: k })}</option>`).join('')}</select>`;
}
