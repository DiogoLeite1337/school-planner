/* A new test (homework, sheet) from a template: class, date, other values, other numbers */
A.libUse = async el => {
  const x = libById(el.dataset.id);
  if (!teachingClasses().length) {
    toast(t('Create a class first'));
    return void openClassForm(null);
  }
  openLibUse(x);
};

async function openLibUse(x, preset = {}) {
  const files = libFiles(x),
    { fields, parts } = await libFields(x),
    cls = libClasses(x),
    max = x.bareme?.length ? baremeSum(x) : +x.maxPoints || 0,
    numbers = tvNumbers(parts);
  let target = x.kind === 'test' || x.kind === 'bareme' ? 'test' : x.kind === 'homework' ? 'homework' : 'files';
  const classId = preset.classId || (libF.classId && libF.classId !== '-' ? libF.classId : '') || cls[0]?.id || teachingClasses()[0].id;
  const next = Array.from({ length: 60 }, (_, i) => addDaysISO(todayISO(), i + 1)).find(d =>
    occurrencesOn(d).some(o => o.classId === classId),
  );
  const m = modal({
    title: esc(x.title),
    size: 'wide',
    body: `<div class="stack gap-16 lib-use">
      <div class="seg" data-target>${[['test', t('New test')], ['homework', t('New homework')], ['files', t('Only the files')]].map(([k, l]) => `<button type="button" data-v="${k}" class="${k === target ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div class="form-grid"><div class="field span2"><label>${t('Title')}</label><input data-title value="${esc(preset.title || x.title)}"></div>
        <div class="field"><label>${t('Class')}</label><select data-class>${classOpts(false).map(([v, l]) => `<option value="${v}" ${v === classId ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
        <div class="field"><label data-datelabel>${t('Date')}</label><input type="date" data-date value="${preset.date || next || ''}"></div>
        <div class="field" data-only="test"><label>${t('Max points')}</label><input data-max inputmode="decimal" autocomplete="off" value="${max ? ptsText(max) : ''}" placeholder="${G.max()}"></div></div>
      ${fields.length ? `<div><h4>${t('Values')}</h4><div class="lib-values">${fields.map(f => `<label><span>${esc(f.name.replace(/_/g, ' '))}</span><input data-value="${esc(f.name)}" value="${esc(f.value)}" autocomplete="off"></label>`).join('')}</div></div>` : ''}
      <div><h4>${t('Change in the text')}</h4><div class="lib-pairs" data-pairs></div>
        ${numbers.length ? `<details ${fields.length ? '' : 'open'}><summary>${t('Numbers in the paper')}</summary><div class="row wrap gap-4 lib-found">${numbers.slice(0, 80).map(n => `<button type="button" class="chip xs" data-n="${esc(n.what)}" title="${esc(n.near)}">${esc(n.what)}</button>`).join('')}</div></details>` : ''}</div>
      ${files.length ? `<div><h4>${t('Files')}</h4><div class="list lib-pick">${files.map(f => `<div class="list-row"><label class="check-row grow"><input type="checkbox" data-file="${f.id}" ${libStale(f, files) ? '' : 'checked'}> <span class="grow ellipsis">${esc(f.name)}</span></label>${libStale(f, files) ? `<span class="faint hide-xs">${t('has the old values')}</span>` : hasParts(f.name) ? '' : `<span class="faint hide-xs">${t('stays as it is')}</span>`}<button type="button" class="icon-btn sm" data-see="${f.id}" title="${t('Preview')}" aria-label="${t('Preview')}">${icon('eye', 'sm')}</button></div>`).join('')}</div></div>` : ''}</div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Create')}</button>`,
  }); // prettier-ignore
  const bare = parts.filter(y => !y.only).map(y => ({ num: y.num, text: y.text.replace(TV_ANY, ' ') })), // fields have their own box above
    places = what => sum(bare.map(y => (y.num ? +tvSameNumber(y, what) : tvFind(y.text, what).length)));
  const $m = s => $(s, m.root),
    pairs = [];
  const drawPairs = () => {
    $m('[data-pairs]').innerHTML =
      pairs
        .map((p, i) => {
          const n = p.from ? places(p.from) : 0;
          return `<div class="lib-pair" data-i="${i}"><input data-from value="${esc(p.from)}" placeholder="${t('Text in the paper')}" aria-label="${t('Text in the paper')}" autocomplete="off"><span>→</span><input data-to value="${esc(p.to)}" placeholder="${t('New')}" aria-label="${t('New')}" autocomplete="off"><span class="lib-n ${p.from && !n ? 'none' : ''}" data-count>${p.from ? n + '×' : ''}</span><button type="button" class="icon-btn sm" data-del title="${t('Remove')}" aria-label="${t('Remove')}">${icon('x', 'sm')}</button></div>`;
        })
        .join('') + `<button type="button" class="btn sm ghost" data-addpair>${icon('plus', 'sm')}${t('Replace…')}</button>`;
  }; // prettier-ignore
  const count = i => {
    const p = pairs[i],
      n = p.from ? places(p.from) : 0,
      box = $m(`[data-i="${i}"] [data-count]`);
    box.textContent = p.from ? n + '×' : '';
    box.classList.toggle('none', !!p.from && !n);
  };
  const setTarget = k => {
    target = k;
    $$('[data-target] button', m.root).forEach(b => b.classList.toggle('on', b.dataset.v === k));
    $$('[data-only]', m.root).forEach(b => b.classList.toggle('hidden', b.dataset.only !== k));
    $m('[data-datelabel]').textContent = k === 'homework' ? t('Due date') : t('Date');
  };
  const read = () => ({
    target,
    classId: $m('[data-class]').value,
    date: $m('[data-date]').value,
    title: $m('[data-title]').value.trim() || x.title,
    max: target === 'test' ? readSignedPts($m('[data-max]').value) || 0 : 0,
    files: $$('[data-file]:checked', m.root).map(b => b.dataset.file),
    values: Object.fromEntries($$('[data-value]', m.root).map(b => [b.dataset.value, b.value.trim()])),
    pairs: pairs.filter(p => p.from),
  });
  m.root.addEventListener('input', e => {
    const row = e.target.closest('[data-i]');
    if (!row) return;
    const p = pairs[+row.dataset.i];
    if (e.target.matches('[data-from]')) {
      p.from = e.target.value.trim();
      count(+row.dataset.i);
    } else p.to = e.target.value;
  });
  m.root.addEventListener('click', async e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.closest('[data-target]')) setTarget(b.dataset.v);
    else if (b.dataset.n) {
      let i = pairs.findIndex(p => p.from === b.dataset.n);
      if (i < 0) i = pairs.push({ from: b.dataset.n, to: '' }) - 1;
      drawPairs();
      $m(`[data-i="${i}"] [data-to]`).focus();
    } else if (b.matches('[data-addpair]')) {
      pairs.push({ from: '', to: '' });
      drawPairs();
      $m(`[data-i="${pairs.length - 1}"] [data-from]`).focus();
    } else if (b.matches('[data-del]')) {
      pairs.splice(+b.closest('[data-i]').dataset.i, 1);
      drawPairs();
    } else if (b.dataset.see) {
      const f = files.find(y => y.id === b.dataset.see),
        o = read(),
        file = await libFillFile(await getBlob(f.id), f.name, { values: o.values, planner: libPlanner(o), pairs: o.pairs });
      showFile({ id: '', name: file.name, type: file.type, classId: '', owner: '' }, file, { look: true });
    }
  });
  $m('[data-ok]').onclick = async e => {
    const o = read(),
      empty = o.pairs.find(p => !p.to);
    if (empty) {
      toast(t('What comes in the place of “{x}”?', { x: empty.from }));
      return;
    }
    if (target === 'homework' && !o.date) return void toast(t('Choose a date.'));
    e.currentTarget.disabled = true;
    try {
      const r = await libUse(x, o);
      commit();
      m.close('ok');
      if (r.exam) go(`grades/${o.classId}/exam/${r.exam.id}`);
      else if (r.assignment) go('assignments');
      else go(`files/class:${o.classId}`);
      toast(r.wrong.length ? r.wrong[0] : r.exam ? t('Test created') : t('{n} files added', { n: r.files.length }));
    } catch (err) {
      console.error(err);
      toast(errMsg(err));
      $m('[data-ok]').disabled = false;
    }
  };
  setTarget(target);
  drawPairs();
}

/* choose a template for a new test: the ones of the class first */
function libChoose(classId) {
  const mine = x => libClasses(x).some(c => c.id === classId);
  const list = S.library.slice().sort((a, b) => mine(b) - mine(a) || (b.kind === 'test') - (a.kind === 'test') || a.title.localeCompare(b.title)); // prettier-ignore
  const m = modal({
    title: t('From a template'),
    body: `<div class="list">${list
      .map(x => `<button class="list-row" data-id="${x.id}">${icon(libKind(x.kind)[2])}<div class="grow"><div class="title ellipsis">${esc(x.title)}</div><div class="sub row wrap gap-4">${libTags(x)}</div></div>${icon('right', 'sm')}</button>`)
      .join('')}</div>`,
  }); // prettier-ignore
  m.body.style.padding = '0';
  $$('[data-id]', m.root).forEach(
    b =>
      (b.onclick = () => {
        m.close();
        openLibUse(libById(b.dataset.id), { classId });
      }),
  );
}

/* “New test”: an empty one or one from a template */
function newTestMenu(el, preset) {
  if (!S.library.length) return openExamForm(null, preset);
  popMenu(el, [
    { label: t('Empty test'), icon: 'plus', act: () => openExamForm(null, preset) },
    { label: t('From a template'), icon: 'layers', act: () => libChoose(preset.classId || '') },
  ]);
}

/* a test becomes a template, or brings the one it came from up to date */
A.examToTemplate = el => {
  const e = examById(el.dataset.id),
    from = e.fromTemplate && libById(e.fromTemplate);
  const save = async into => {
    const x = await libFromExam(e, into);
    e.fromTemplate = x.id;
    commit();
    toast(t('Saved in Templates'), { action: t('Open'), onAction: () => go('library/' + x.id) });
  };
  if (!from) return save();
  popMenu(el, [
    { label: t('Save as a new template'), icon: 'plus', act: () => save() },
    { label: t('Update “{x}”', { x: from.title }), sub: t('its files of the same name and its barème'), icon: 'refresh', act: () => save(from) }, // prettier-ignore
  ]);
};
