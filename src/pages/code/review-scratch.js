/* Code review of Scratch projects: the blocks (next to the solution), the stage to play with, and the checks */
const STAGE_TAB = '__stage';
let skNow = ''; // the exercise on the screen: the next student opens with the same one
const skSameExercise = (r, p, files) => files.find(f => skExerciseOf(r, p, f) === skNow) || files[0];

function scratchMain({ r, p }) {
  const files = filesIn(r, p),
    checked = ckOn(r) && files.some(f => f.project),
    hasSol = !!CR.solFiles?.length,
    ckTab = crFile === CHECK_TAB && checked,
    stage = crFile === STAGE_TAB && files.some(f => f.project);
  const chosen = files.find(f => f.path === crFile);
  if (chosen) skNow = skExerciseOf(r, p, chosen);
  else if (!ckTab && !stage) crFile = skSameExercise(r, p, files)?.path || '';
  const file = files.find(f => f.path === crFile),
    duo = hasSol && !!r.side && !!file;
  const tab = (key, label, more = '') => `<a class="tab ${crFile === key ? 'on' : ''}" href="#" data-a="crFile" data-f="${esc(key)}">${label}${more}</a>`;
  const html = `<div class="row wrap cr-tabrow"><div class="tabs cr-tabs grow">${files.map(f => tab(f.path, esc(f.name.replace(/\.sb3$/i, '')))).join('')}${files.some(f => f.project) ? tab(STAGE_TAB, t('The stage')) : ''}${checked ? tab(CHECK_TAB, t('Checks'), ' <span data-ckcount></span>') : ''}</div>${
    hasSol && file ? `<label class="check-row"><input type="checkbox" data-c="crSide" ${duo ? 'checked' : ''}> ${t('Solution side by side')}</label>` : ''
  }</div>${duo ? skLegendHtml() : ''}${
    ckTab ? '<div data-cktab></div>' : stage ? skStageHtml(r, p, files) : file ? `${skPairHtml(r, p, file)}<div class="sb3 cr-sb3" data-sbout></div>` : `<div class="card">${emptyState('grid', t('No Scratch project'), p.starter?.length ? t('Only the starter project, unchanged') : '')}</div>`
  }`;
  return {
    html,
    wide: duo,
    after(root) {
      const out = $('[data-sbout]', root);
      if (out) {
        out.append(skBlocksOf(r, p, file, duo));
        soFill(out);
      }
      if (stage) skStageStart(root, files);
    },
  };
} // prettier-ignore

const skLegendHtml = () =>
  `<div class="cr-legend sb-legend"><span><i class="l-same"></i>gleich</span><span><i class="l-mod"></i>anders</span><span><i class="l-lack"></i>fehlt beim Schüler</span><span><i class="l-extra"></i>nur beim Schüler</span></div>`;

/* the blocks of one file, next to the exercise it belongs to */
function skBlocksOf(r, p, file, duo) {
  if (!file.project) return el('p', 'sb-error', `${file.name}: ${file.error}`);
  const ex = skExerciseOf(r, p, file),
    sol = duo && (CR.solFiles || []).find(f => f.project && skExName(f) === ex);
  return sol ? sbDuo(file.name, file, { name: sol.name, project: sol.project }) : sbProject(file.name, file.project);
}

/* which exercise is this file? Only to be asked when there are several */
function skPairHtml(r, p, file) {
  const sols = (CR.solFiles || []).filter(f => f.project).map(skExName);
  if (sols.length < 2 || !file.project) return '';
  const now = skExerciseOf(r, p, file);
  return `<div class="row mb-12 sk-pair"><span class="faint">${t('Exercise')}</span><select class="select-inline" data-c="skPair" data-f="${esc(file.path)}">${crOpt('', t('none'), !now)}${sols.map(s => crOpt(s, s, s === now)).join('')}</select></div>`;
}

C.skPair = el => {
  const r = curReview(),
    p = CR.projects.find(x => x.name === crSel),
    file = p.files.find(f => f.path === el.dataset.f);
  (r.pairs ||= {})[skipKey(p, file)] = el.value || '-';
  commit();
};

/* ---------- the stage ---------- */
let skStageFile = ''; // which exercise is on the stage

function skStageHtml(r, p, files) {
  const list = files.filter(f => f.project),
    file = list.find(f => f.path === skStageFile) || skSameExercise(r, p, list),
    ex = skExerciseOf(r, p, file),
    sol = (CR.solFiles || []).find(f => f.project && skExName(f) === ex);
  if (skStageFile === file.path) skNow = ex;
  const keys = f => skStartsOf(f.project).filter(s => /^(key|hold):/.test(s)).map(s => s.slice(s.indexOf(':') + 1)); // prettier-ignore
  return `${list.length > 1 ? `<div class="seg mb-12" role="group">${list.map(f => `<button type="button" class="${f === file ? 'on' : ''}" data-a="skStageFile" data-f="${esc(f.path)}">${esc(f.name.replace(/\.sb3$/i, ''))}</button>`).join('')}</div>` : ''}
    <div class="sg-two" data-stages="${esc(file.path)}">${sgHtml({ label: t('Student'), keys: keys(file) })}${sol ? sgHtml({ label: t('Solution'), keys: keys(sol) }) : ''}</div>
    <p class="faint sg-note">${t('Click on the figures, press the keys. The arrow keys and the space bar work after a click on the stage.')}</p>`;
}

A.skStageFile = el => {
  skStageFile = el.dataset.f;
  rerender();
};

function skStageStart(root, files) {
  const r = curReview(),
    p = CR.projects.find(x => x.name === crSel),
    file = files.find(f => f.path === $('[data-stages]', root).dataset.stages),
    ex = skExerciseOf(r, p, file),
    sol = (CR.solFiles || []).find(f => f.project && skExName(f) === ex);
  const [a, b] = $$('.sg', $('[data-stages]', root));
  new SgStage(a, file.project);
  if (b) new SgStage(b, sol.project);
}

/* ---------- one result ---------- */
/* the title says what is wanted, the line below it what is there; here both can be watched */
function skDetailHtml(c, res) {
  const seen = res.seen ? `<p class="ck-why">${t('What was seen: {x}', { x: esc(skGotText(res.seen)) })}</p>` : '';
  if (c.what === 'block' || res.st === 'missing' || res.st === 'sol') return seen;
  return `${seen}<div class="sk-show"><button type="button" class="btn sm" data-a="skShow" data-id="${c.id}">${icon('play', 'sm')}${t('Watch')}</button><div class="sg-two" data-skstage></div></div>`;
}

/* plays what the check has seen: the same clicks and keys for the solution and for the student */
A.skShow = el => {
  const r = curReview(),
    c = r.checks.find(x => x.id === el.dataset.id),
    p = CR.projects.find(x => x.name === (el.closest('[data-skp]')?.dataset.skp || crSel)),
    box = $('[data-skstage]', el.parentElement),
    sol = ckSolution(),
    exam = skExercise(c, sol),
    mine = ckStudent(r, p).get([...sol].find(x => x[1] === exam)[0]);
  const own = ckResult(r, p, c)?.start || c.start; // it happens after another key or click: that one is shown
  const film = (films, start) => new SkFilm(films.project, { start, answers: c.answer ? [c.answer] : [], find: films.find });
  const secs = c.start === 'open' ? 0.1 : Math.min(20, skWatchSecs(c));
  box.innerHTML =
    sgHtml({ label: t('Student') + (own === c.start ? '' : ` · ${skStartText(own)}`), demo: true }) +
    sgHtml({ label: t('Solution'), demo: true });
  el.innerHTML = `${icon('refresh', 'sm')}${t('Again')}`;
  const [a, b] = $$('.sg', box);
  new SgStage(a, mine.project, { film: film(mine, own), secs });
  new SgStage(b, exam.project, { film: film(exam, c.start), secs });
};

/* ---------- print ---------- */
/* every student on a new page: points, remark and the blocks */
function renderScratchPrint(root, r) {
  const ps = cpProjects(r);
  root.innerHTML = `<div class="page-head"><div><h2>${esc(r.title)}</h2></div><div class="toolbar"><select class="select-inline" data-c="cpScope">${[
    ['all', t('All students')],
    ['one', t('Only {n}', { n: projName(r, CR.projects.find(p => p.name === crSel) || CR.projects[0]) })],
    ['done', t('Only corrected')],
  ]
    .map(([v, l]) => crOpt(v, l, v === (cpv.scope || 'all')))
    .join(
      '',
    )}</select><label class="check-row"><input type="checkbox" data-c="sbPaper" ${SBX.paper ? 'checked' : ''}> ${t('For paper')}</label><button class="btn primary" data-a="sbPrint">${icon('print', 'sm')}${t('Print')}</button></div></div><div class="sb3 ${SBX.paper ? 'so-paper' : ''}" id="sbOut"></div>`;
  const out = $('#sbOut', root);
  for (const p of ps) {
    const st = projState(r, p.name),
      art = el('article', 'sb-student'),
      head = el('header', 'sb-student-head');
    head.append(el('h2', '', projName(r, p)));
    if (hasPoints(st.points)) head.append(el('strong', '', t('Points: {n}', { n: pointsText(r, st) })));
    art.append(head);
    if (st.remark?.trim()) art.append(el('p', 'sk-remark', st.remark.trim()));
    filesIn(r, p).forEach(f => art.append(f.project ? sbProject(f.name, f.project) : el('p', 'sb-error', `${f.name}: ${f.error}`)));
    out.append(art);
  }
  soFill(out);
}
