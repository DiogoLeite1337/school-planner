/* Automatic checks of Scratch projects: which ones there are. Each says at once whether the solution does it. */
const SK_WHAT = {
  moves: () => t('moves'),
  place: () => t('is at a place'),
  upright: () => t('is never upside down'),
  turns: () => t('turns'),
  costume: () => t('changes its costume'),
  size: () => t('changes its size'),
  show: () => t('appears'),
  hide: () => t('disappears'),
  says: () => t('says something'),
  asks: () => t('asks a question'),
  clones: () => t('makes clones'),
  pen: () => t('draws'),
  there: () => t('is there'),
  backdrop: () => t('the backdrop changes'),
  value: () => t('a variable'),
  sound: () => t('a sound is played'),
  stops: () => t('everything stops'),
  reacts: () => t('something happens'),
  block: () => t('uses a certain block'),
};
const SK_STAGE_ONLY = ['backdrop', 'value', 'sound', 'stops', 'reacts', 'block'];
const SK_BLOCKS = ['control_forever', 'control_repeat', 'control_repeat_until', 'control_if', 'control_if_else', 'control_wait', 'event_broadcast', 'data_setvariableto', 'data_changevariableby', 'motion_glidesecstoxy', 'motion_ifonedgebounce', 'sensing_touchingobject', 'sensing_askandwait', 'operator_random', 'control_create_clone_of', 'procedures_call']; // prettier-ignore

function renderStageSetup(root, r) {
  const bad = CR.solFiles.filter(f => f.error);
  ckSetupPage(root, r, {
    add: 'skAddMenu',
    warn: bad.length ? `<div class="callout danger mb-12">${icon('alert', 'sm')}<div>${bad.map(f => esc(`${f.name}: ${f.error}`)).join('<br>')}</div></div>` : '',
    card: c => ckCardHtml(r, c, skBodyHtml(c)),
    empty: t('The planner plays your solution and suggests what every figure does after the flag, a key or a click. You look through it and change what you want.'),
  });
  $$('[data-sksol]', root).forEach(skShowSolution);
} // prettier-ignore

const skSelect = (c, k, label, options, now = c[k] ?? '') =>
  `<div class="field"><label>${label}</label><select data-c="skSet" data-k="${k}">${options.map(([v, l]) => crOpt(v, l, String(v) === String(now))).join('')}</select></div>`;
const skInput = (c, k, label, more = '') =>
  `<div class="field"><label>${label}</label><input value="${esc(skNrText(c[k]))}" data-c="skSet" data-k="${k}" data-key="sk:${c.id}:${k}" autocomplete="off" ${more}></div>`;
const skNumber = (c, k, label) => skInput(c, k, label, 'inputmode="decimal" data-num="1" class="sk-num"');
const skTick = (c, k, label) =>
  `<label class="check-row"><input type="checkbox" data-c="skTick" data-k="${k}" ${c[k] ? 'checked' : ''}> ${label}</label>`;

/* what the user does: the starts of the solution first */
function skStartOptions(project, now) {
  const figs = project.targets.filter(x => !x.isStage).map(x => 'click:' + x.name),
    keys = ['space', 'right arrow', 'left arrow', 'up arrow', 'down arrow'];
  const all = ['open', 'flag', ...skStartsOf(project), ...figs, 'stage', ...keys.map(k => 'key:' + k), ...keys.map(k => 'hold:' + k), now];
  return [...new Set(all.filter(Boolean))].map(s => [s, s === 'flag' ? t('⚑ is clicked') : skStartText(s)]);
} // prettier-ignore

/* the fields that belong to a kind of check */
const SK_FIELDS = {
  place: c =>
    skSelect(c, 'mode', t('Place'), [['xy', 'x / y'], ...Object.entries(SK_AREA_TEXT).map(([k, f]) => [k, f()])], c.area || 'xy') +
    (c.area ? '' : skNumber(c, 'x', 'x') + skNumber(c, 'y', 'y') + skNumber(c, 'tol', '±')),
  moves: c =>
    skSelect(c, 'dir', t('Where to'), Object.entries({ ...SK_DIR_TEXT, any: () => t('anywhere'), no: () => t('does not move') }).map(([k, f]) => [k, f()])) + // prettier-ignore
    (c.dir === 'no'
      ? ''
      : skNumber(c, 'by', t('Steps altogether')) +
        skNumber(c, 'step', t('Steps at once')) +
        skTick(c, 'on', t('all the time')) +
        skTick(c, 'slow', t('not in one jump'))),
  costume: c => skNumber(c, 'times', t('How often')) + skNumber(c, 'pace', t('Every … s')) + skTick(c, 'on', t('all the time')),
  says: c => skInput(c, 'text', t('Text')) + skNumber(c, 'secs', t('For … s')),
  asks: c => skInput(c, 'text', t('Question')),
  size: c =>
    skSelect(c, 'mode', t('Size'), [['size', '%'], ['bigger', t('gets bigger')], ['smaller', t('gets smaller')]], c.dir || 'size') + // prettier-ignore
    (c.dir ? '' : skNumber(c, 'size', '%')),
  turns: c => skNumber(c, 'by', t('Degrees altogether')) + skTick(c, 'on', t('all the time')),
  backdrop: (c, p) =>
    skSelect(c, 'to', t('To'), [['', t('any other')], ...p.targets.find(x => x.isStage).costumes.map(x => [x.name, x.name])]) +
    skTick(c, 'on', t('all the time')),
  value: (c, p) =>
    skSelect(c, 'name', t('Variable'), [['', '…'], ...p.targets.flatMap(tg => Object.values(tg.variables || {}).map(v => [v[0], v[0]]))]) +
    skSelect(
      c,
      'mode',
      t('Value'),
      [
        ['value', '='],
        ['up', t('goes up')],
        ['down', t('goes down')],
      ],
      c.dir || 'value',
    ) + // prettier-ignore
    (c.dir ? '' : skInput(c, 'value', t('at the end'))),
  pen: c => skNumber(c, 'long', t('Length of the line')),
  there: c => (c.who ? skTick(c, 'own', t('not the cat')) : ''),
};

function skBodyHtml(c) {
  const exam = skExercise(c, ckSolution()),
    project = exam?.project;
  if (!project) return `<div class="ck-problem">${icon('alert', 'sm')}<span>${esc(t('the solution has no project “{x}”', { x: c.ex }))}</span></div>`;
  const exs = [...ckSolution().keys()],
    figs = project.targets.filter(x => !x.isStage).map(x => [x.name, x.name]);
  const first = `${exs.length > 1 ? skSelect(c, 'ex', t('Exercise'), exs.map(x => [x, x])) : ''}${
    c.what === 'block' ? '' : skSelect(c, 'start', t('When'), skStartOptions(project, c.start))
  }${SK_STAGE_ONLY.includes(c.what) ? '' : skSelect(c, 'who', t('Figure'), [...(c.what === 'there' ? [['', t('Backdrop')]] : []), ...figs])}${skSelect(c, 'what', t('What'), Object.entries(SK_WHAT).map(([k, f]) => [k, f()]))}`;
  const more = c.what === 'block' ? '' : SK_FIELDS[c.what]?.(c, project) || '',
    asks = skAnswersOf(project)[0] !== '' && !['there', 'place', 'block'].includes(c.what);
  const rest = `${asks ? skInput(c, 'answer', t('Answer that is typed in')) : ''}${['there', 'block'].includes(c.what) || c.start === 'open' ? '' : skNumber({ ...c, secsWatch: c.secsWatch || 6 }, 'secsWatch', t('Watch for … s'))}`;
  return `<div class="sk-set">${first}</div>${more || rest ? `<div class="sk-set sk-more">${more}${rest}</div>` : ''}${c.what === 'block' ? skBlockChips(c, project) : ''}<div class="sk-sol" data-sksol="${c.id}"></div>`;
} // prettier-ignore

function skBlockChips(c, project) {
  const own = [...skUsed(project).keys()].filter(op => SB_LABELS[op] && !/^event_when|_menu$|^argument/.test(op)),
    ops = [...new Set([...SK_BLOCKS, ...own, ...(c.need || []), ...(c.not || [])])];
  const chips = (key, l) =>
    `<div class="ck-uses"><span class="faint">${l}</span><div class="mk-chips">${ops
      .map(op => `<button type="button" class="bm-chip ${key === 'need' ? 'plus' : 'minus'} ${(c[key] || []).includes(op) ? 'on' : ''}" aria-pressed="${(c[key] || []).includes(op)}" data-a="ckUse" data-k="${key}" data-v="${op}">${esc(op === 'procedures_call' ? t('own block') : skBlockText(op))}</button>`)
      .join('')}</div></div>`;
  return `<div class="stack gap-12">${chips('need', t('has to be used'))}${chips('not', t('must not be used'))}<p class="faint ck-note">${t('Only when the test asked for it. Everything else may be solved in another way.')}</p></div>`;
} // prettier-ignore

/* does the solution do it? Shown a moment later, one after the other: the page is there first */
function skShowSolution(box) {
  setTimeout(() => {
    const c = box.isConnected && curReview().checks.find(x => x.id === box.dataset.sksol);
    if (!c) return;
    const x = skSolutionDoes(c, ckSolution());
    setHtml(
      box,
      x.st === 'pass'
        ? `<span class="ck-badge ok">${icon('check', 'sm')}</span><span>${sgFlagged(esc(skTitle({ ...c, title: '' })))}</span>`
        : `<span class="ck-badge look">${icon('alert', 'sm')}</span><span>${esc(t('Your solution does not do this: {x}', { x: skGotText(x.got) }))}</span>`,
    );
  }, 0);
}

/* ---------- changes ---------- */
C.skSet = el => {
  const c = ckOf(el),
    { k, num } = el.dataset;
  const v = num ? (el.value.trim() === '' ? '' : Number(el.value.replace(',', '.').replace(/[−–]/, '-'))) : el.value;
  if (num && v !== '' && !Number.isFinite(v)) {
    toast(t('Enter a number'));
    return rerender();
  }
  if (k === 'mode')
    Object.assign(c, c.what === 'place' ? { area: v === 'xy' ? '' : v } : { dir: ['bigger', 'smaller', 'up', 'down'].includes(v) ? v : '' }); // prettier-ignore
  else c[k] = v;
  if (k === 'what') skFresh(c);
  if (k === 'ex') Object.assign(c, { who: '' }, skFirst(c));
  commit();
};

C.skTick = el => {
  ckOf(el)[el.dataset.k] = el.checked;
  commit();
};

const skFirst = c => {
  const project = skExercise(c, ckSolution())?.project;
  return SK_STAGE_ONLY.includes(c.what) ? { who: '' } : { who: project?.targets.find(x => !x.isStage)?.name || '' };
};

/* another kind of check: only what it needs stays */
function skFresh(c) {
  const keep = ['id', 'kind', 'title', 'crit', 'rule', 'ex', 'start', 'who', 'what'];
  Object.keys(c).forEach(k => keep.includes(k) || delete c[k]);
  if (SK_STAGE_ONLY.includes(c.what) || (!c.who && c.what !== 'there')) Object.assign(c, skFirst(c));
  if (c.what === 'moves') c.dir = 'any';
  if (c.start === 'open' && !['there', 'place', 'block'].includes(c.what)) c.start = 'flag';
}

A.skAddMenu = el => {
  const r = curReview(),
    ex = [...ckSolution().keys()][0];
  const add = more => () => {
    const c = { kind: 'stage', ex, start: 'flag', ...more };
    ckNew({ ...c, ...(c.who == null ? skFirst(c) : {}) });
  };
  popMenu(el, [
    { label: t('What a figure does'), sub: t('moves, says, changes …'), icon: 'play', act: add({ what: 'moves', dir: 'any' }) },
    { label: t('Figure or backdrop is there'), icon: 'image', act: add({ what: 'there', start: 'open' }) },
    { label: t('Something happens after a key or a click'), icon: 'zap', act: add({ what: 'reacts' }) },
    { label: t('Something has to be used'), sub: t('only when the test asked for it'), icon: 'code', act: add({ what: 'block', start: 'open', need: [], not: [] }) },
    ...ckFromOthers(r),
  ]);
}; // prettier-ignore
