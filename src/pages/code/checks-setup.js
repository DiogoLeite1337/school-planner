/* Automatic checks: which ones there are. Each shows at once what the solution gives. */
const ckOf = el => curReview().checks.find(c => c.id === el.closest('[data-check]').dataset.check);

const ckOption = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;

/* the page around the checks; o = { add: action of the button “Add”, warn, card(check), empty } */
function ckSetupPage(root, r, o) {
  const tools = `<button class="btn" data-a="${o.add}">${icon('plus', 'sm')}${t('Add')}</button><button class="btn ${r.checks.length ? '' : 'primary'}" data-a="ckSuggest">${icon('wand', 'sm')}${t('Suggest from the solution')}</button>`;
  root.innerHTML = `<div class="page-head"><div><h2>${esc(r.title)}</h2><p>${ckIntro(r)}</p></div><div class="toolbar">${r.checks.length ? tools : ''}</div></div>${r.checks.length ? ckTabs(r, 'setup') : ''}
    <div data-cksug></div>${o.warn}${
      r.checks.length && !reviewCriteria(r).length
        ? `<div class="callout mb-12">${icon('info', 'sm')}<div>${reviewExam(r) ? t('This test has no barème yet. With one, right results can become points.') : t('Choose a test with a barème at the top of the review: then right results can become points.')}</div></div>`
        : ''
    }${
      r.checks.length
        ? `<div class="stack gap-12">${r.checks.map(o.card).join('')}</div>`
        : `<div class="card">${emptyState('checkcircle', t('No checks yet'), o.empty, `<div class="row wrap" style="justify-content:center">${tools}</div>`)}</div>`
    }`;
}

function renderCheckSetup(root, r) {
  const sol = ckSolution(),
    errs = ckErrors(sol);
  const bad = errs.length
    ? `<div class="callout danger mb-12">${icon('alert', 'sm')}<div><strong>${t('Your solution does not compile')}</strong><ul class="ck-ul">${errs.slice(0, 5).map(e => `<li>${esc(`${e.file.split('/').pop()}:${e.line}`)} ${esc(jvErrText(e))}</li>`).join('')}</ul></div></div>`
    : '';
  const twice = sol.twice.length
    ? `<div class="callout warn mb-12">${icon('copy', 'sm')}<div>${sol.twice.map(x => t('{f} is there more than once. Checked: {u}', { f: esc(x.name), u: esc(x.used) })).join('<br>')}</div></div>`
    : '';
  ckSetupPage(root, r, {
    add: 'ckAddMenu',
    warn: bad + twice,
    card: c => ckCardHtml(r, c, ckBodyHtml(r, c)),
    empty: t('The planner can suggest calls for every constructor and method of your solution. You look through them and change what you want.'),
  });
  $$('[data-ckout]', root).forEach(el => ckShowExpected(el));
  $$('textarea.ck-code', root).forEach(ckGrow);
} // prettier-ignore

const ckGrow = el => {
  if (GROWS) return;
  el.style.height = 'auto';
  el.style.height = el.scrollHeight + 2 + 'px';
};

/* the lines of the barème to choose from; lines that give points one by one */
function ckLineOptions(r, c) {
  const crit = reviewCriteria(r),
    now = c.crit + (c.rule ? '|' + c.rule : '');
  const known = crit.some(b => b.id === c.crit && (!c.rule || (b.rules || []).some(x => x.id === c.rule)));
  return (
    ckOption('', t('No line of the barème'), !known) +
    crit
      .map(b => {
        const gives = (b.rules || []).filter(x => x.pts > 0);
        return (
          ckOption(b.id, `${b.label} (${ptsText(b.max)})`, now === b.id) +
          (gives.length > 1 ? gives.map(x => ckOption(b.id + '|' + x.id, `   ${signedPts(x.pts)} ${x.text}`, now === b.id + '|' + x.id)).join('') : '')
        );
      })
      .join('')
  );
} // prettier-ignore

function ckBodyHtml(r, c) {
  const sol = ckSolution();
  if (c.kind === 'run')
    return `<div class="ck-edit"><div class="field"><label>${t('Java calls')}</label><textarea class="ck-code" rows="2" data-c="ckCode" data-i="ckCode" data-key="ck:${c.id}" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="${esc(ckExample())}">${esc(c.code || '')}</textarea></div><div class="ck-exp" data-ckout="${c.id}"></div></div>`;
  if (c.kind === 'has') {
    const opts = (CR.sol || [])
      .map(k => {
        const one = [...(k.attrs || []).map(a => [a.name, umlAttr(a)]), ...(k.methods || []).map(m => [m.name + '()', umlMethod(m)])];
        return `<optgroup label="${esc(k.name)}">${k.attrs?.length ? ckOption(k.name + '|attrs', t('all attributes of {c}', { c: k.name }), c.cls === k.name && c.what === 'attrs') : ''}${k.methods?.length ? ckOption(k.name + '|methods', t('all methods of {c}', { c: k.name }), c.cls === k.name && c.what === 'methods') : ''}${one.map(([v, l]) => ckOption(k.name + '|' + v, l, c.cls === k.name && c.what === v)).join('')}</optgroup>`;
      })
      .join('');
    return `<div class="field"><label>${t('Has to be there, with the same type and private / public')}</label><select data-c="ckHas">${opts}</select></div>`;
  }
  const members = [...sol.p.classes.values()].flatMap(k => [
    ...(k.ast.ctors.length ? [`${k.name}()`] : []),
    ...[...new Set(k.ast.methods.map(m => m.n))].map(n => `${k.name}.${n}()`),
  ]);
  const chips = (key, l) =>
    `<div class="ck-uses"><span class="faint">${l}</span><div class="mk-chips">${Object.keys(CK_USE_TEXT)
      .map(k => `<button type="button" class="bm-chip ${key === 'need' ? 'plus' : 'minus'} ${(c[key] || []).includes(k) ? 'on' : ''}" aria-pressed="${(c[key] || []).includes(k)}" data-a="ckUse" data-k="${key}" data-v="${esc(k)}">${esc(CK_USE_TEXT[k]())}</button>`)
      .join('')}</div></div>`;
  return `<div class="stack gap-12"><div class="field"><label>${t('Where')}</label><select data-c="ckWhere">${ckOption('', t('anywhere in the program'), !c.where)}${members.map(m => ckOption(m, m, c.where === m)).join('')}</select></div>${chips('need', t('has to be used'))}${chips('not', t('must not be used'))}<p class="faint ck-note">${t('Only when the test asked for it. Everything else may be solved in another way.')}</p></div>`;
} // prettier-ignore

const ckCardHtml = (r, c, body) =>
  `<div class="card ck-card-set" data-check="${c.id}"><div class="card-body stack gap-12"><div class="ck-head"><input value="${esc(c.title || '')}" placeholder="${esc(ckCheckTitle(r, { ...c, title: '' }))}" data-c="ckTitle" data-key="ckt:${c.id}" aria-label="${t('Name of the check')}">${
    reviewCriteria(r).length ? `<select data-c="ckCrit" aria-label="${t('Line of the barème')}" class="${c.crit ? '' : 'unset'}">${ckLineOptions(r, c)}</select>` : ''
  }<button class="icon-btn sm" data-a="ckMenu" title="${t('More')}" aria-label="${t('More')}">${icon('more', 'sm')}</button></div>${body}</div></div>`; // prettier-ignore

/* the line of a case that tells the cases apart: the call of the method it is about */
function ckCaseName(text, about) {
  const lines = text.split('\n');
  return (about && lines.find(l => l.includes(about.ctor ? `new ${about.n}(` : `.${about.n}(`))) || lines[lines.length - 1];
}

/* what the solution gives, and which small mistakes the check would miss */
function ckExpectedHtml(c) {
  const sol = ckSolution(),
    want = ckExpected(c, sol);
  if (!Array.isArray(want)) return `<div class="ck-problem">${icon('alert', 'sm')}<span>${esc(ckProblemText(want.problem))}</span></div>`;
  const chance = want.some(x => x.want.flags.random),
    about = ckAbout(c, sol),
    few = !chance && want.length === 1 && about && !/\.main\(/.test(c.code);
  const s = chance ? null : ckStrength(c, sol);
  const miss = s?.missed.length
    ? `<details class="ck-more"><summary>${t('Would not notice: {n} of {m} small mistakes', { n: s.missed.length, m: s.all })}${icon('right', 'sm')}</summary><ul class="ck-ul">${s.missed
        .slice(0, 8)
        .map(m => `<li>${esc(ckMissedText(m))}</li>`)
        .join('')}</ul><p class="faint">${t('These mistakes were put into your solution to test the check. Another value may find them; some change nothing.')}</p></details>`
    : '';
  return `<small>${t('The solution gives')}</small>${want
    .map(x => `<div class="ck-want">${want.length > 1 ? `<code>${esc(ckCaseName(x.text, about))}</code>` : ''}<div class="ck-out">${ckOutHtml(x.want.out)}</div></div>`)
    .join('')}${chance ? `<p class="ck-hint">${t('Chance is involved: you compare this one yourself.')}</p>` : ''}${few ? `<p class="ck-hint">${t('Only one value: a fixed answer would also be right. Add a second call.')}</p>` : ''}${miss}`;
} // prettier-ignore

function ckShowExpected(el) {
  const c = curReview().checks.find(x => x.id === el.dataset.ckout);
  const had = JSON.stringify([c.code, c.about]);
  el.dataset.for = had;
  setTimeout(() => el.isConnected && el.dataset.for === had && setHtml(el, ckExpectedHtml(c)), 0); // one after the other: the page is there first
}

/* ---------- changes ---------- */
const ckSaved = () => commit({ render: false });

C.ckTitle = el => {
  ckOf(el).title = el.value.trim();
  ckSaved();
};

C.ckCode = el => {
  ckOf(el).code = el.value.trim();
  ckShowExpected($('[data-ckout]', el.closest('[data-check]')));
  ckSaved();
};

/* the result follows while the call is typed */
I.ckCode = debounce(el => {
  if (!el.isConnected) return;
  ckOf(el).code = el.value.trim();
  ckShowExpected($('[data-ckout]', el.closest('[data-check]')));
}, 350);

C.ckCrit = el => {
  const c = ckOf(el),
    [crit, rule = ''] = el.value.split('|');
  Object.assign(c, { crit, rule });
  el.classList.toggle('unset', !crit);
  ckSaved();
};

C.ckHas = el => {
  const [cls, what] = el.value.split('|');
  Object.assign(ckOf(el), { cls, what });
  ckSaved();
};

C.ckWhere = el => {
  ckOf(el).where = el.value;
  ckSaved();
};

A.ckUse = el => {
  const c = ckOf(el),
    { k, v } = el.dataset,
    other = k === 'need' ? 'not' : 'need';
  const had = (c[k] || []).includes(v);
  c[k] = had ? c[k].filter(x => x !== v) : [...(c[k] || []), v];
  c[other] = (c[other] || []).filter(x => x !== v);
  commit();
};

A.ckMenu = el => {
  const r = curReview(),
    c = ckOf(el),
    i = r.checks.indexOf(c);
  const move = d => () => {
    r.checks.splice(i, 1);
    r.checks.splice(i + d, 0, c);
    commit();
  };
  popMenu(el, [
    ...(c.kind === 'run'
      ? [{ label: t('Which method is it about?'), sub: ckAboutText(c), icon: 'target', act: () => ckChooseAbout(c) }]
      : []),
    ...(i ? [{ label: t('Move up'), icon: 'up', act: move(-1) }] : []),
    ...(i < r.checks.length - 1 ? [{ label: t('Move down'), icon: 'down', act: move(1) }] : []),
    {
      label: t('Duplicate'),
      icon: 'copy',
      act: () => {
        r.checks.splice(i + 1, 0, { ...deepClone(c), id: uid() });
        commit();
      },
    },
    { label: t('Delete'), icon: 'trash', danger: true, act: () => withUndo(t('Check deleted'), () => r.checks.splice(i, 1)) },
  ]);
};

const ckMemberName = m => (m.ctor ? `${m.n}()` : `${m.cls}.${m.n}()`);

function ckAboutText(c) {
  const m = ckAbout(c, ckSolution());
  return m ? ckMemberName(m) : '';
}

/* a mistake elsewhere does not count for this check: for that the planner has to know what it is about */
function ckChooseAbout(c) {
  const all = [...ckSolution().p.classes.values()].flatMap(k => [
    ...(k.ast.ctors.length ? [`${k.name}()`] : []),
    ...[...new Set(k.ast.methods.map(m => m.n))].map(n => `${k.name}.${n}()`),
  ]);
  formModal({
    title: t('Which method is it about?'),
    sub: t('When this method is right by itself and only another one is wrong, the check says so.'),
    fields: [
      { k: 'about', label: t('Method'), type: 'select', options: [['', t('find it from the calls ({m})', { m: ckAboutText({ ...c, about: '' }) || '—' })], ...all.map(x => [x, x])], span: true },
    ],
    value: { about: c.about || '' },
    onSave(d) {
      c.about = d.about;
      commit();
    },
  });
} // prettier-ignore

/* ---------- new ones ---------- */
/* then = where to go afterwards, instead of the page for setting up */
function ckAdd(list, label, then) {
  const r = curReview(),
    have = new Set(r.checks.map(ckKey)),
    fresh = list.filter(c => !have.has(ckKey(c)));
  if (!fresh.length) return void toast(t('These checks are already there.'));
  withUndo(label || t('{n} added', { n: plural(fresh.length, 'check', 'checks') }), () => r.checks.push(...fresh));
  (then || ckToSetup)(r);
}

/* the first checks were added on the empty page: now their tab is there */
const ckToSetup = r => route.args[2] !== 'setup' && go(`code/${r.id}/checks/setup`);

/* a new one at the end, with the cursor in its first field */
function ckNew(c) {
  const r = curReview(),
    x = { id: uid(), title: '', crit: '', rule: '', ...c };
  r.checks.push(x);
  if (route.args[2] !== 'setup') (history.replaceState(history.state, '', `#/code/${r.id}/checks/setup`), (route.args[2] = 'setup'));
  commit();
  const card = $(`[data-check="${x.id}"]`, $('#view'));
  card?.scrollIntoView({ block: 'center' });
  $('textarea, select[data-c=ckHas], .ck-uses button, .sk-set select', card)?.focus();
}

A.ckAddMenu = el => {
  const r = curReview(),
    first = CR.sol?.[0];
  popMenu(el, [
    { label: t('Result of Java calls'), sub: t('the usual one'), icon: 'play', act: () => ckNew({ kind: 'run', code: '', about: '' }) },
    { label: t('Attribute or method is there'), sub: t('name, type, private / public'), icon: 'list', act: () => ckNew({ kind: 'has', cls: first?.name || '', what: 'attrs' }) },
    { label: t('Something has to be used'), sub: t('only when the test asked for it'), icon: 'code', act: () => ckNew({ kind: 'uses', where: '', need: [], not: [] }) },
    '-',
    { label: t('Paste as text…'), sub: '## surface()', icon: 'clipboard', act: ckPaste },
    ...ckFromOthers(r),
  ]);
}; // prettier-ignore

/* menu: the checks of the latest reviews of the same kind */
function ckFromOthers(r) {
  const list = (S.reviews || [])
    .filter(x => x !== r && x.kind === r.kind && x.checks?.length)
    .sort(by('created', -1))
    .slice(0, 6);
  return [
    ...(list.length ? [{ title: t('From another review') }] : []),
    ...list.map(x => ({ label: x.title, sub: plural(x.checks.length, 'check', 'checks'), icon: 'copy', act: () => ckTakeOver(r, x) })),
  ];
}

/* the checks of another review; their line of the barème is found by its words when it is another test */
function ckTakeOver(r, from) {
  const mine = reviewCriteria(r),
    theirs = new Map(reviewCriteria(from).map(b => [b.id, b]));
  ckAdd(
    from.checks.map(c => {
      const x = { ...deepClone(c), id: uid() };
      if (mine.some(b => b.id === c.crit)) return x;
      const b = mine.find(y => y.label === theirs.get(c.crit)?.label);
      return { ...x, crit: '', rule: '', ...(b ? { crit: b.id } : c.kind === 'stage' ? {} : ckFindLine(c, mine)) };
    }),
  );
}

function ckPaste() {
  formModal({
    title: t('Paste as text…'),
    sub: t('A line with ## and the name, below it the Java calls. An empty line starts the next case.'),
    fields: [{ k: 'text', label: t('Java calls'), type: 'textarea', rows: 10, span: true, req: true, ph: '## surface()\nnew Rectangle(3, 4).surface()\nnew Rectangle(5, 2).surface()' }],
    value: {},
    submit: t('Add'),
    onSave(d) {
      const sol = ckSolution(),
        list = ckFromText(d.text).map(c => {
          const m = ckAbout(c, sol);
          return { ...c, ...(m ? ckFindLine({ ...c, about: ckMemberName(m) }, reviewCriteria(curReview())) : {}) };
        });
      if (!list.length) {
        toast(t('No calls found.'));
        return false;
      }
      ckAdd(list);
    },
  });
} // prettier-ignore

/* Suggestions are tried out one after the other: a generator that stops in between, so that the page stays alive.
   It goes on when the page is drawn again in the meantime, and stops when the teacher leaves it. */
let ckSuggesting = null; // the hand-ins for which it runs

function ckSuggestWork(work, all, nothing, then) {
  const cr = CR,
    here = () => CR === cr && route.page === 'code' && route.args[0] === cr.id && route.args[1] === 'checks';
  if (ckSuggesting === cr) return;
  ckSuggesting = cr;
  let n = 0;
  const show = html => {
    const box = $('[data-cksug]');
    if (box) box.innerHTML = html;
  };
  const step = () => {
    let x = null;
    try {
      if (here()) x = work.next();
    } finally {
      if (!x || x.done) {
        ckSuggesting = null;
        show('');
      }
    }
    if (x && !x.done) {
      show(ckPercent(all - Math.min(++n, all), all));
      return void setTimeout(step, 0);
    }
    if (!x) return;
    if (x.value.length) ckAdd(x.value, '', then);
    else toast(nothing);
  };
  show(ckPercent(all, all));
  setTimeout(step, 20);
}

A.ckSuggest = () => ckSuggestFor(curReview());

function ckSuggestFor(r, then) {
  const sol = ckSolution();
  if (r.kind === 'scratch') {
    const all = sum(
      [...sol.values()].map(f => 2 + skStartsOf(f.project).length * f.project.targets.length * skAnswersOf(f.project).length),
    );
    return ckSuggestWork(skSuggestSteps(sol, reviewCriteria(r)), all, t('Nothing to suggest: nothing happens in the solution.'), then);
  }
  const all = sum([...sol.p.classes.values()].map(c => 1 + new Set(c.ast.methods.map(m => m.n)).size)) || 1;
  ckSuggestWork(
    ckSuggestSteps(sol, reviewCriteria(r)),
    all,
    t('Nothing to suggest: the solution has no methods that can be called.'),
    then,
  );
}
