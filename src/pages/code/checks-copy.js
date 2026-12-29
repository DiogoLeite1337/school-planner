/* Automatic checks at one copy: the tab next to the code, and one line below every question */
const CHECK_TAB = '__checks';

const ckBadge = st => {
  const tone = CK_TONE[st];
  return `<span class="ck-badge ${tone}" aria-hidden="true">${icon(CK_ICON[tone], 'sm')}</span>`;
};

const ckValue = (x, type) =>
  (x.k === 'val' && x.ty === 'String' && x.v !== 'null' ? `"${x.v}"` : x.v) + (type && x.k === 'val' ? ` (${x.ty})` : '');

/* what came out, line by line; lines that differ from the other side are marked */
function ckOutHtml(out, other, type) {
  const a = ckLines(out || []),
    b = other ? ckLines(other) : null,
    many = 40;
  if (!a.length) return `<span class="faint">${t('nothing')}</span>`;
  return (
    a
      .slice(0, many)
      .map((x, i) => {
        const diff = b && !(b[i] && b[i].k === x.k && ckSameText(b[i].v, x.v));
        return `<div class="${diff ? 'diff' : ''}">${esc(ckValue(x, type)) || ' '}</div>`;
      })
      .join('') + (a.length > many ? `<div class="faint">… ${t('{n} lines', { n: a.length })}</div>` : '')
  );
}

const ckGo = (file, line, text) =>
  file && line
    ? `<button type="button" class="ck-go" data-a="umlJump" data-f="${esc(file)}" data-n="${line}">${text || t('Line {n}', { n: line })}</button>`
    : '';

function ckCaseHtml(c) {
  const say = c.st === 'fail' && c.want ? '' : ckCaseText(c), // the comparison says it
    tone = CK_TONE[c.st],
    type = c.why === 'type';
  const lines = (c.errs || []).slice(0, 3).map(e => `<li>${esc(jvErrText(e))} ${ckGo(e.file, e.line)}</li>`).join(''); // prettier-ignore
  const two = c.want
    ? `<div class="ck-two"><div><small>${t('Solution')}</small><div class="ck-out">${ckOutHtml(c.want, null, type)}</div></div>${
        c.got ? `<div><small>${t('Student')}</small><div class="ck-out ${tone}">${ckOutHtml(c.got, c.want, type)}${c.st === 'crash' ? `<div class="diff">${esc(c.type)}</div>` : ''}</div></div>` : ''
      }</div>`
    : c.got
      ? `<div class="ck-two"><div><small>${t('Student')}</small><div class="ck-out">${esc(c.got)}</div></div></div>`
      : '';
  const name = c.need || c.not ? CK_USE_TEXT[c.need || c.not]() : c.text;
  return `<div class="ck-case ${tone}"><div class="ck-case-head">${ckBadge(c.st)}<code>${esc(name)}</code></div>${
    say && !lines ? `<p>${esc(say)} ${ckGo(c.file, c.line)}</p>` : ''
  }${lines ? `<ul>${lines}</ul>` : ''}${c.st === 'pass' && !c.want ? '' : two}</div>`;
} // prettier-ignore

/* the reasons, once for all calls: when nothing ran there is nothing to compare */
function ckReasons(cases) {
  const errs = new Map();
  cases.flatMap(c => c.errs || []).forEach(e => errs.set(`${e.file}:${e.line}:${e.code}`, e));
  if (errs.size) return `<ul class="ck-ul">${[...errs.values()].slice(0, 4).map(e => `<li>${esc(jvErrText(e))} ${ckGo(e.file, e.line)}</li>`).join('')}</ul>`; // prettier-ignore
  const at = cases.find(c => c.file && c.line);
  return at ? `<p class="ck-why">${esc(ckCaseText(at))} ${ckGo(at.file, at.line)}</p>` : '';
}

const CK_SILENT = ['broken', 'hand', 'missing', 'call'];

/* all cases of a check, first those that are not right; '' = the line above says everything */
function ckDetailHtml(res) {
  const bad = res.cases.filter(c => c.st !== 'pass'),
    good = res.cases.filter(c => c.st === 'pass');
  const list = l => l.map(ckCaseHtml).join('');
  const silent = bad.length > 0 && bad.every(c => CK_SILENT.includes(c.st) && !c.got?.length && !c.issues && (c.want || res.st === 'missing' || c.st === 'hand'));
  const why = res.st === 'follow' ? `<p class="ck-why">${t('A mistake counts only once.')}</p>` : '';
  if ((silent && res.cases.some(c => c.want)) || (bad.length && bad.every(c => c.st === 'repair'))) return why + ckReasons(bad);
  if (silent && bad.length === 1 && !good.length) return why;
  return `${why}${list(bad)}${
    good.length && bad.length
      ? `<details class="ck-more"><summary>${t('{n} right', { n: good.length })}${icon('right', 'sm')}</summary>${list(good)}</details>`
      : list(good)
  }`;
} // prettier-ignore

const ckPercent = (left, all) =>
  `<div class="ck-work"><div class="bar"><span style="width:${Math.round(((all - left) / Math.max(1, all)) * 100)}%"></span></div><span class="faint">${t('Checking…')}</span></div>`;

/* ---------- the tab ---------- */
function ckTabHtml(r, p) {
  const scratch = r.kind === 'scratch',
    g = ckStudent(r, p),
    errs = scratch ? [] : ckErrors(g),
    crit = new Map(reviewCriteria(r).map(b => [b.id, b]));
  const build = errs.length
    ? `<p class="faint ck-build">${t('The program does not compile. Methods without a mistake are checked all the same.')}</p>`
    : '';
  const twice = g.twice?.length
    ? `<div class="callout warn mb-12">${icon('copy', 'sm')}<div>${g.twice.map(x => t('{f} is there more than once. Checked: {u}', { f: esc(x.name), u: esc(x.used) })).join('<br>')}<div class="faint">${t('Under “Files” you choose which one counts.')}</div></div></div>`
    : '';
  const list = (scratch ? ckSorted(r) : r.checks)
    .map(c => {
      const res = ckResult(r, p, c),
        b = crit.get(c.crit);
      if (!res) return `<div class="ck-row static"><span class="ck-badge none"></span><div class="grow"><strong>${sgFlagged(esc(ckCheckTitle(r, c)))}</strong></div></div>`;
      const body = scratch ? skDetailHtml(c, res) : ckDetailHtml(res),
        row = `${ckBadge(res.st)}<div class="grow"><strong>${sgFlagged(esc(ckCheckTitle(r, c)))}</strong><span class="ck-say">${esc(res.st === 'broken' && body ? t('does not compile') : ckText(res))}</span></div>${b && b.label !== ckCheckTitle(r, c) ? `<span class="badge hide-xs">${esc(b.label)}</span>` : ''}`;
      if (!body) return `<div class="ck-item ck-row static" data-ck="${c.id}">${row}</div>`;
      return `<details class="ck-item" data-ck="${c.id}" ${CK_TONE[res.st] === 'ok' ? '' : 'open'}><summary class="ck-row">${row}${icon('right', 'sm')}</summary><div class="ck-body">${body}</div></details>`;
    })
    .join('');
  return `${build}${twice}<div class="card ck-list">${list}</div>`;
} // prettier-ignore

const ckTryHtml = r =>
  `<div class="card mt-12 mb-12"><div class="card-head"><h3>${t('Try something')}</h3></div><div class="card-body stack gap-12"><textarea class="ck-code" rows="2" data-key="ck:try" data-try spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(ckExample())}" aria-label="${t('Java calls')}">${esc(r.id === ckTried.id ? ckTried.code : '')}</textarea><div class="row wrap"><button class="btn sm primary" data-a="ckTryRun">${icon('play', 'sm')}${t('Run')}</button><button class="btn sm" data-a="ckTryKeep">${icon('plus', 'sm')}${t('Check it for everybody')}</button></div><div data-tried></div></div></div>`;

const ckTried = { id: '', code: '' };

/* “new Rectangle(3, 4).surface()”, made from the solution */
function ckExample() {
  for (const c of ckSolution().p.classes.values()) {
    if (c.kind !== 'class' || c.abstract) continue;
    const m = c.ast.methods.find(x => x.ret && x.ret.n !== 'void' && !x.mods.has('static') && !x.mods.has('private') && !x.params.length),
      k = ckMakes(c, ckSolution())[0];
    if (m && k) return `${k}.${m.n}()`;
  }
  return 'new Rectangle(3, 4).surface()';
}

A.ckTryRun = () => {
  const r = curReview(),
    code = $('[data-try]').value.trim(),
    box = $('[data-tried]');
  Object.assign(ckTried, { id: r.id, code });
  if (!code) return void $('[data-try]').focus();
  const check = { kind: 'run', code },
    res = ckCheck(check, ckSolution(), ckStudent(r, umlProject())),
    want = ckExpected(check, ckSolution());
  box.innerHTML =
    res.st === 'sol'
      ? `<div class="callout warn">${icon('alert', 'sm')}<div>${esc(ckProblemText(want.problem))}</div></div>`
      : ckDetailHtml(res);
};

A.ckTryKeep = () => {
  const r = curReview(),
    code = $('[data-try]').value.trim();
  if (!code) return void $('[data-try]').focus();
  const want = ckExpected({ kind: 'run', code }, ckSolution());
  if (want.problem) return A.ckTryRun();
  const c = { id: uid(), kind: 'run', title: '', about: '', code, crit: '', rule: '' },
    m = ckAbout(c, ckSolution());
  c.title = m ? `${m.n}()` : '';
  Object.assign(ckTried, { id: '', code: '' });
  withUndo(t('Check added for everybody'), () =>
    r.checks.push({ ...c, ...ckFindLine({ ...c, about: m ? (m.ctor ? `${m.n}()` : `${m.cls}.${m.n}()`) : '' }, reviewCriteria(r)) }),
  );
};

/* ---------- below a question of the test ---------- */
function ckLineHtml(r, p, b) {
  if (!ckOn(r) || !r.checks.some(c => c.crit === b.id)) return '';
  const x = ckLine(r, p, b),
    st = projState(r, p.name),
    v = st.crit?.[b.id];
  if (!x) return ckResults(r, p) ? '' : `<span class="ck-sum faint">${t('Checking…')}</span>`;
  const res = ckResults(r, p),
    mine = r.checks.filter(c => c.crit === b.id && res[c.id].st !== 'sol'),
    worst = mine.map(c => res[c.id].st).sort((a, c) => CK_ORDER.indexOf(c) - CK_ORDER.indexOf(a))[0],
    first = mine.find(c => res[c.id].st === worst);
  const say = x.right === x.all ? (x.all > 1 ? t('{n} of {m} right', { n: x.right, m: x.all }) : t('right')) : x.all > 1 ? `${t('{n} of {m} right', { n: x.right, m: x.all })} · ${ckText(res[first.id])}` : ckText(res[first.id]);
  const guess = hasPoints(v) || (x.clear && x.state) ? null : ckEstimate(r, p)?.lines.get(b.id);
  const take = hasPoints(v)
    ? ''
    : guess
      ? `<button type="button" class="btn xs ck-guess" data-a="ckTake" title="${esc(`${t('Take over the estimated points')}${guess.low < guess.high ? ` (${ckBetween(guess)})` : ''}`)}">≈ ${ptsText(guess.points)}</button>`
      : `<button type="button" class="btn xs ok" data-a="ckTake" title="${t('Take over the points')}">${icon('check', 'sm')}${ptsText(x.points)}</button>`;
  const stale = ckStale(r, p, b) ? `<span class="ck-stale">${icon('alert', 'sm')}${t('These points came from a check that is not right any more.')}</span>` : '';
  const how = !stale && hasPoints(v) && st.auto?.[b.id],
    auto = how === 2 ? `<span class="ck-auto look" title="${t('Estimated points: nobody has looked at them yet')}">≈</span>` : how ? `<span class="ck-auto" title="${t('Points from the checks')}">${icon('zap', 'sm')}</span>` : '';
  return `<div class="ck-sum"><button type="button" class="ck-open" data-a="ckShow" data-id="${first.id}">${ckBadge(worst)}<span>${esc(say)}</span></button>${auto}${take}</div>${stale}`;
} // prettier-ignore

A.ckTake = el => {
  const r = curReview(),
    box = el.closest('[data-crit]'),
    p = CR.projects.find(x => x.name === box.dataset.p),
    one = ckGuesses(r, [p]).find(x => x.b?.id === box.dataset.crit);
  if (!one) return;
  ckTakeGuess(r, one);
  commit();
};

/* ---------- the estimate for this copy ---------- */
/* the maximum when no test is chosen */
const ckOutOfHtml = r =>
  reviewExam(r)
    ? ''
    : `<input class="ck-outof" type="text" inputmode="decimal" autocomplete="off" value="${esc(ptsText(reviewMax(r)))}" data-c="ckOutOf" data-key="ck:outof" aria-label="${t('Points in total')}" title="${t('Points in total')}">`;

C.ckOutOf = el => {
  const n = markNumber(el.value),
    r = curReview();
  if (!(n > 0)) {
    toast(t('Enter a number'));
    return rerender();
  }
  if (n !== reviewMax(r)) dropGuessedTotals(r);
  r.outOf = n;
  commit();
};

/* “≈ 46 / 60, between 38 and 52”; gone as soon as every question has its points */
function ckEstimateHtml(r, p) {
  if (!ckOn(r))
    return `<button type="button" class="btn sm ck-all" data-a="ckEstimateStart">${icon('award', 'sm')}${t('Estimate the points')}</button>`;
  const e = ckEstimate(r, p);
  if (!e) return ckResults(r, p) ? '' : `<span class="faint">${t('Checking…')}</span>`;
  const st = projState(r, p.name),
    crit = reviewCriteria(r),
    own = [...e.lines.values()];
  if (crit.length ? own.every(x => x.from === 'own') : hasPoints(st.points) && !st.auto?.total) return '';
  const todo = ckGuesses(r, [p]).length,
    sure = ckClear(r, [p]),
    outOf = ckOutOfHtml(r);
  const total = +reviewExam(r)?.maxPoints,
    other = crit.length && total && Math.abs(total - e.max) > 0.01;
  const notes = [other ? t('The barème has {a} points, the test {b}', { a: ptsText(e.max), b: ptsText(total) }) : '', ckBetween(e), e.open ? t('{n} points have no check: judge them yourself', { n: ptsText(e.open) }) : ''].filter(Boolean);
  const right = sure.length > 1 && sure.length < todo ? `<span data-ckall><button type="button" class="btn sm" data-a="ckTakeAll" title="${t('Take over what is right ({n})', { n: sure.length })}">${icon('check', 'sm')}${t('Only what is right: {p}', { p: ptsText(sum(sure.map(x => x.points))) })}</button></span>` : '';
  const all = todo ? `<button type="button" class="btn sm" data-a="ckTakeGuesses" title="${t('Take over the estimated points')}">${sure.length === todo ? icon('check', 'sm') : '≈ '}${t('Take over')}</button>` : '';
  return `<div class="ck-est"><div class="grow"><strong>${outOf ? `≈ ${ptsText(e.points)} / ${outOf}` : ckGuessText(e)}</strong>${notes.length ? `<span>${esc(notes.join(' · '))}</span>` : ''}</div>${right}${all}</div>`;
} // prettier-ignore

A.ckTakeGuesses = () => {
  const r = curReview(),
    list = ckGuesses(r, [umlProject()]);
  withUndo(t('Estimated points taken over'), () => list.forEach(x => ckTakeGuess(r, x)));
};

/* one button that asks for what is still missing: the solution, then the checks */
A.ckEstimateStart = () => {
  const r = curReview();
  if (!ckHasSolution()) return void crPickSolution(r, () => A.ckEstimateStart());
  go(`code/${r.id}/checks`);
  if (!r.checks?.length) setTimeout(() => ckSuggestFor(r, () => go(`code/${r.id}/checks`)), 60);
};

/* the check behind a result: into the tab, that one open */
A.ckShow = el => {
  crFile = CHECK_TAB;
  rerender();
  const row = $(`[data-ck="${el.dataset.id}"]`, $('#view'));
  if (!row) return;
  row.open = true;
  row.scrollIntoView({ block: 'center', behavior: noMotion() ? 'auto' : 'smooth' });
};

A.ckTakeAll = () => {
  const r = curReview(),
    list = ckClear(r, [umlProject()]);
  withUndo(t('Points taken over'), () => list.forEach(x => ckTakePoints(r, x.st, x.b, x.state)));
};

/* results arrive a little later: only their places are drawn again, not the fields */
function ckPaint(root, r, p) {
  $$('[data-ckline]', root).forEach(el => {
    const b = reviewCriteria(r).find(x => x.id === el.dataset.ckline);
    if (b) setHtml(el, ckLineHtml(r, p, b));
  });
  const est = $('[data-ckest]', root);
  if (est) setHtml(est, ckEstimateHtml(r, p));
  const tab = $('[data-cktab]', root);
  if (tab) setHtml(tab, ckTabHtml(r, p));
  const name = $('[data-ckcount]', root);
  if (name) setHtml(name, ckCount(r, p));
}

/* on the tab: how many are not right */
function ckCount(r, p) {
  const res = ckResults(r, p);
  if (!res) return '';
  const n = Object.values(res).filter(x => CK_TONE[x.st] !== 'ok' && x.st !== 'sol').length;
  return n ? `<span class="badge warn">${n}</span>` : icon('check', 'sm');
}

function ckReviewWork(root, r, p) {
  if (!ckOn(r)) return;
  ckPaint(root, r, p);
  ckWork(r, () => {
    if (document.contains(root) && route.page === 'code' && !route.args[1] && crSel === p.name) ckPaint(root, r, p);
  });
}
