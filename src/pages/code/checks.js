/* Automatic checks: the results of the whole class. Setting them up: checks-setup.js, one copy: checks-copy.js */
const ckTabs = (r, on) =>
  `<div class="tabs">${[
    ['', t('Results'), 'list'],
    ['setup', t('Set up'), 'settings'],
  ]
    .map(([k, l, ic]) => `<a class="tab ${k === on ? 'on' : ''}" href="#/code/${r.id}/checks${k && '/' + k}">${icon(ic, 'sm')}${l}</a>`)
    .join('')}</div>`;

const ckIntro = r =>
  r.kind === 'scratch'
    ? t(
        'Your solution and every hand-in are played with the same clicks and keys. What happens on the stage counts, not which blocks were used.',
      )
    : t('The same calls run with your solution and with every hand-in. Another way with the same result is right.');

function renderChecksPage(root, r, part) {
  if (!ckHasSolution()) {
    root.innerHTML = `<div class="card">${emptyState(
      'checkcircle',
      t('First your solution'),
      ckIntro(r),
      `<button class="btn primary" data-a="crSolution">${icon('plus', 'sm')}${t('Add solution')}</button>`,
    )}</div>`;
    return;
  }
  r.checks ||= [];
  if (part === 'setup' || !r.checks.length) return (r.kind === 'scratch' ? renderStageSetup : renderCheckSetup)(root, r);
  root.innerHTML = `<div class="page-head"><div><h2>${esc(r.title)}</h2><p>${ckIntro(r)}</p></div><div class="toolbar" data-ckbar></div></div>${ckTabs(r, '')}<div data-ckwork></div><div data-ckgrid></div>`;
  const draw = (left = 0, all = 0) => {
    setHtml($('[data-ckwork]', root), left ? ckPercent(left, all) : '');
    if (left) return;
    setHtml($('[data-ckbar]', root), ckBarHtml(r));
    setHtml($('[data-ckgrid]', root), isMobile() ? ckCardsHtml(r) : ckGridHtml(r));
  };
  const open = ckOpen(r).length;
  draw(open, open);
  ckWork(
    r,
    (left, all) => document.contains($('[data-ckgrid]', root)) && curReview() === r && route.args[1] === 'checks' && draw(left, all),
  );
}

/* the checks in the order of the barème, those without a line at the end */
function ckSorted(r) {
  const at = new Map(reviewCriteria(r).map((b, i) => [b.id, i]));
  return r.checks.map((c, i) => [c, at.get(c.crit) ?? 1e6, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(x => x[0]); // prettier-ignore
}

function ckBarHtml(r) {
  const exam = reviewExam(r),
    crit = reviewCriteria(r);
  const n = crit.length ? ckClear(r).length : 0,
    guesses = ckGuesses(r).length,
    guess = guesses > n ? guesses : 0,
    linked = r.checks.some(c => crit.some(b => b.id === c.crit));
  return `${markViewSeg()}<button class="btn" data-a="ckExport">${icon('download', 'sm')}Excel</button>${
    n
      ? `<button class="btn primary" data-a="ckTakeClass">${icon('check', 'sm')}${t('Take over what is right ({n})', { n })}</button>`
      : !crit.length && !exam
        ? `<label class="row gap-4 ck-total">${t('Points in total')} ${ckOutOfHtml(r)}</label>`
        : !crit.length
          ? `<a class="btn" href="#/grades/${exam.classId}/exam/${exam.id}/bareme">${icon('sheet', 'sm')}${t('Write the barème')}</a>`
          : linked
            ? ''
            : `<button class="btn" data-a="ckLink">${icon('link', 'sm')}${t('Link with the barème')}</button>`
  }${guess ? `<button class="btn ${n ? '' : 'primary'}" data-a="ckGuessClass">${icon('award', 'sm')}${t('Take over the estimates ({n})', { n: guess })}</button>` : ''}`;
}

const ckCount3 = list => {
  const n = { ok: 0, look: 0, bad: 0, none: 0 };
  list.forEach(x => n[CK_TONE[x.st]]++);
  return n;
};

const ckLegend = n =>
  `<div class="cr-legend ck-legend">${[
    ['ok', t('right'), n.ok],
    ['look', t('look at it yourself'), n.look],
    ['bad', t('other result'), n.bad],
  ]
    .map(([k, l, v]) => `<span><span class="ck-badge ${k}">${icon(CK_ICON[k], 'sm')}</span><b>${v}</b> ${l}</span>`)
    .join('')}</div>`;

/* the points that are certain, out of those that have a check */
function ckSure(r, p) {
  const crit = reviewCriteria(r).filter(b => r.checks.some(c => c.crit === b.id));
  if (!crit.length) return '';
  const n = sum(crit.map(b => ckLine(r, p, b)).map(x => (x?.clear ? x.points : 0)));
  return showMarkOf(n, sum(crit.map(b => +b.max)));
}

/* most of the class has another result: perhaps the check asks for more than the test did */
function ckDoubtHtml(r, list, all) {
  if (all.length < 4) return '';
  const odd = list.filter((c, i) => {
    const res = all.map(x => x[1][i]),
      other = res.filter(x => CK_TONE[x.st] === 'bad' && x.st !== 'missing').length;
    return other > res.filter(x => x.st !== 'missing').length / 2;
  });
  return odd.length
    ? `<div class="callout warn mb-12">${icon('info', 'sm')}<div><strong>${sgFlagged(esc(odd.map(c => ckCheckTitle(r, c)).join(', ')))}</strong><div>${t('More than half of the class has another result here. Look whether the check asks for something that the test did not say.')}</div></div></div>`
    : '';
}

function ckGridHtml(r) {
  const list = ckSorted(r),
    crit = new Map(reviewCriteria(r).map(b => [b.id, b])),
    all = CR.projects.map(p => [p, list.map(c => ckResult(r, p, c))]),
    sure = list.some(c => crit.has(c.crit));
  const heads = [];
  list.forEach(c => {
    const b = crit.get(c.crit),
      last = heads[heads.length - 1];
    if (last && last.b === b) last.n++;
    else heads.push({ b, n: 1, c });
  });
  const over = h => (h.b && (h.n > 1 || h.b.label !== ckCheckTitle(r, h.c)) ? esc(h.b.label) : ''); // not the same words twice
  const about = all.map(([p]) => ckEstimate(r, p)),
    known = about.filter(Boolean);
  return `${ckLegend(ckCount3(all.flatMap(x => x[1])))}${ckDoubtHtml(r, list, all)}${ckOpenHtml(known)}<div class="table-wrap ck-grid"><table class="table"><thead>
    ${heads.some(over) ? `<tr class="ck-lines"><th></th><th></th>${heads.map(h => `<th colspan="${h.n}" title="${over(h)}"><span>${over(h)}</span></th>`).join('')}<th></th></tr>` : ''}
    <tr><th>${t('Student')}</th><th class="num" title="${t('Estimated from the checks: you confirm or change the points.')}">${t('Points, more or less')}</th>${list.map(c => `<th title="${esc(ckCheckTitle(r, c))}"><span>${sgFlagged(esc(ckCheckTitle(r, c)))}</span></th>`).join('')}<th class="num">${sure ? t('Certain points') : t('Right')}</th></tr></thead><tbody>
    ${all
      .map(
        ([p, res], k) =>
          `<tr><th><button type="button" class="ck-name" data-a="ckCopy" data-p="${esc(p.name)}">${esc(projName(r, p))}</button></th><td class="num ck-about">${ckAboutHtml(about[k])}</td>${res
            .map((x, i) => `<td><button type="button" class="ck-cell" data-a="ckCell" data-p="${esc(p.name)}" data-id="${list[i].id}" title="${esc(ckText(x))}" aria-label="${esc(`${projName(r, p)}, ${ckCheckTitle(r, list[i])}: ${ckText(x)}`)}">${ckBadge(x.st)}</button></td>`)
            .join('')}<td class="num">${sure ? ckSure(r, p) : `${res.filter(x => x.st === 'pass').length} / ${res.length}`}</td></tr>`,
      )
      .join('')}</tbody>
    <tfoot><tr><th>${t('Right')}</th><td class="num">${known.length ? `⌀ ${showMark(round1(sum(known.map(e => e.points)) / known.length), known[0].max)}` : ''}</td>${list.map((c, i) => `<td>${all.filter(x => x[1][i].st === 'pass').length}</td>`).join('')}<td></td></tr></tfoot></table></div>`;
} // prettier-ignore

const ckAboutHtml = e => (e ? `<strong>${ckGuessText(e)}</strong>${e.low < e.high ? `<small>${ckRange(e)}</small>` : ''}` : '—');

/* lines of the barème that no check looks at */
function ckOpenHtml(known) {
  const open = Math.max(0, ...known.map(e => e.open));
  return open
    ? `<p class="faint mb-12">${t('{n} points of the barème have no check. In the estimate they count like the rest; you judge them yourself.', { n: ptsText(open) })}</p>`
    : '';
}

/* phone: one row per student, the results as a line of signs */
function ckCardsHtml(r) {
  const list = ckSorted(r),
    all = CR.projects.map(p => [p, list.map(c => ckResult(r, p, c))]);
  return `${ckLegend(ckCount3(all.flatMap(x => x[1])))}${ckDoubtHtml(r, list, all)}${ckOpenHtml(all.map(x => ckEstimate(r, x[0])).filter(Boolean))}<div class="card"><div class="list">${all
    .map(
      ([p, res]) =>
        `<button type="button" class="list-row ck-card" data-a="ckCopy" data-p="${esc(p.name)}"><div class="grow"><div class="title ellipsis">${esc(projName(r, p))}</div><div class="ck-dots">${res.map(x => ckBadge(x.st)).join('')}</div></div><span class="ck-about">${ckAboutHtml(ckEstimate(r, p))}</span>${icon('right', 'sm')}</button>`,
    )
    .join('')}</div></div>`;
}

/* to the copy, with its checks open */
A.ckCopy = el => {
  modalStack.slice().forEach(m => m.close('jump'));
  crSel = el.dataset.p;
  crFile = CHECK_TAB;
  go('code/' + curReview().id);
};

/* one result: what the solution gives and what the student has */
A.ckCell = el => {
  const r = curReview(),
    list = ckSorted(r);
  let i = CR.projects.findIndex(p => p.name === el.dataset.p),
    k = list.findIndex(c => c.id === el.dataset.id);
  const m = modal({
    title: t('Checks'),
    sub: '…',
    size: 'wide',
    className: 'ck-modal',
    body: '<div data-b></div>',
    foot: `<button class="icon-btn" data-step="-1" title="${t('Previous')}" aria-label="${t('Previous')}">${icon('left')}</button><button class="icon-btn" data-step="1" title="${t('Next')}" aria-label="${t('Next')}">${icon('right')}</button><span class="spacer"></span><button class="btn primary" data-a="ckCopy">${icon('code', 'sm')}${t('Open the copy')}</button>`,
  });
  const draw = () => {
    const p = CR.projects[i],
      res = ckResult(r, p, list[k]);
    $('.modal-head h2', m.root).textContent = projName(r, p);
    $('.modal-head p', m.root).textContent = ckCheckTitle(r, list[k]);
    $('[data-b]', m.root).innerHTML = `<div class="ck-modal-say">${ckBadge(res.st)}<strong>${esc(ckText(res))}</strong></div>${r.kind === 'scratch' ? `<div data-skp="${esc(p.name)}">${skDetailHtml(list[k], res)}</div>` : ckDetailHtml(res)}`;
    $('[data-a=ckCopy]', m.root).dataset.p = p.name;
    $('[data-step="-1"]', m.root).disabled = !i;
    $('[data-step="1"]', m.root).disabled = i === CR.projects.length - 1;
  };
  $$('[data-step]', m.root).forEach(b => (b.onclick = () => ((i += +b.dataset.step), draw())));
  draw();
}; // prettier-ignore

/* all clear points of the class; never over points that are already there */
A.ckTakeClass = async () => {
  const r = curReview(),
    list = ckClear(r),
    who = new Set(list.map(x => x.p.name)).size;
  const ok = await confirmBox(
    t(
      'Full points for {n} questions of {s}. Only where everything is right and nothing is entered yet; nobody loses points. The rest stays open for you.',
      {
        n: list.length,
        s: plural(who, 'student', 'students'),
      },
    ),
    { ok: t('Take over'), danger: false },
  );
  if (!ok) return;
  withUndo(t('Points taken over'), () => list.forEach(x => ckTakePoints(r, x.st, x.b, x.state)));
};

/* by the words; when none fits, the teacher chooses the lines himself */
A.ckLink = () => {
  const r = curReview(),
    before = r.checks,
    n = ckLinkAll(r),
    after = r.checks;
  r.checks = before;
  if (n) return withUndo(t('{n} linked with the barème', { n: plural(n, 'check', 'checks') }), () => (r.checks = after));
  toast(t('No line of the barème speaks about these checks: choose the lines here.'));
  go(`code/${r.id}/checks/setup`);
};

/* the estimate for the whole class; never over points that are already there */
A.ckGuessClass = async () => {
  const r = curReview(),
    list = ckGuesses(r),
    who = new Set(list.map(x => x.p.name)).size;
  const ok = await confirmBox(
    t(
      '{s} get the estimated points. They are marked with ≈ until you change them: look through the copies before you give the test back. Points that are already entered stay.',
      {
        s: plural(who, 'student', 'students'),
      },
    ),
    { ok: t('Take over'), danger: false },
  );
  if (!ok) return;
  withUndo(t('Estimated points taken over'), () => list.forEach(x => ckTakeGuess(r, x)));
};

A.ckExport = () => {
  const r = curReview();
  return exportRows(ckRows(r), r.title.replace(/[^\w-]+/g, '_') + '_checks', t('Checks'));
};
