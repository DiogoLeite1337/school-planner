/* The barème of a test as a simple sheet: questions, criteria, expected answers, what gives or takes points */
const examTabs = (e, on) =>
  `<div class="tabs">${[
    ['', t('Marks'), 'list'],
    ['mark', t('Copy by copy'), 'user'],
    ['bareme', t('Barème'), 'sheet'],
  ]
    .map(
      ([k, l, ic]) =>
        `<a class="tab ${k === on ? 'on' : ''}" href="#/grades/${e.classId}/exam/${e.id}${k && '/' + k}">${icon(ic, 'sm')}${l}</a>`,
    )
    .join('')}</div>`;

const examById = id => S.exams.find(x => x.id === id);

/* the test (or the template, #/library/<id>/bareme) and the criterion a click belongs to */
const bmExam = () => (route.page === 'library' ? libById(route.args[0]) : examById(route.args[2]));
const bmCrit = el => bmExam()?.bareme.find(b => b.id === el.closest('[data-crit]')?.dataset.crit);
const bmRule = el => bmCrit(el)?.rules?.find(r => r.id === el.closest('[data-rule]')?.dataset.rule);

const decidedText = r => (r.dec ? t('Decided on {d}', { d: fmtShort(r.dec) }) : '');

function bmRuleHtml(e, r) {
  const n = ruleCounts(e)[r.id];
  return `<div class="bm-line ${r.pts == null ? 'open' : ''}" data-rule="${r.id}"><input class="bm-pts" inputmode="text" autocomplete="off" value="${r.pts == null ? '' : signedPts(r.pts)}" placeholder="?" data-c="bmRulePts" data-key="rp:${r.id}" aria-label="${t('Points')}" title="${t('+1 gives a point, −0.5 takes half a point, empty = still to decide')}"><textarea rows="1" data-c="bmRuleText" data-key="rt:${r.id}" placeholder="${t('e.g. formula right, unit missing')}" aria-label="${t('What gives or takes points')}">${esc(r.text)}</textarea>${n || r.dec ? `<span class="bm-n ${r.dec ? 'dec' : ''}" title="${esc([decidedText(r), n ? plural(n, 'student', 'students') : ''].filter(Boolean).join(' · '))}">${n ? n + '×' : icon('user', 'sm')}</span>` : ''}<button class="icon-btn sm" data-a="bmRuleDel" title="${t('Delete')}" aria-label="${t('Delete')}">${icon('x', 'sm')}</button></div>`;
}

/* the lines that give points should add up to the maximum */
function bmHint(b) {
  const n = pts2(sum((b.rules || []).filter(r => r.pts > 0).map(r => r.pts)));
  return n && Math.abs(n - b.max) > 0.004 ? t('The lines give {n}', { n: '+' + ptsText(n) }) : '';
}

function bmCritHtml(e, { b, no, text }, comps) {
  return `<div class="bm-row" data-crit="${b.id}">
    <span class="bm-no">${esc(no)}</span>
    <div class="bm-cell bm-crit"><textarea rows="1" data-c="bmLabel" data-key="bl:${b.id}" placeholder="${t('Criterion')}" aria-label="${t('Criterion')}">${esc(text)}</textarea></div>
    <div class="bm-cell bm-answer"><textarea rows="1" data-c="bmAnswer" data-key="ba:${b.id}" placeholder="${t('Expected answer')}" aria-label="${t('Expected answer')}">${esc(b.answer || '')}</textarea></div>
    <div class="bm-cell bm-lines">${(b.rules || []).map(r => bmRuleHtml(e, r)).join('')}<button class="bm-add" data-a="bmRuleAdd">${icon('plus', 'sm')}${t('Gives / takes points')}</button></div>
    <div class="bm-cell bm-max"><input inputmode="decimal" autocomplete="off" value="${esc(ptsText(b.max))}" data-c="bmMax" data-key="bx:${b.id}" aria-label="${t('Points')}">${comps.length ? `<select data-c="bmComp" title="${t('Competence')}" aria-label="${t('Competence')}"><option value="">—</option>${comps.map(c => `<option ${b.comp === c.k ? 'selected' : ''}>${esc(c.k)}</option>`).join('')}</select>` : ''}<small class="bm-hint" data-hint>${bmHint(b)}</small></div>
    <button class="icon-btn sm bm-menu" data-a="bmMenu" title="${t('More')}" aria-label="${t('More')}">${icon('more', 'sm')}</button></div>`;
}

function bmTotalHtml(e) {
  const n = baremeSum(e),
    max = +e.maxPoints || G.max(),
    fits = Math.abs(n - max) < 0.005;
  return `<strong class="bm-total">${ptsText(n)} / ${ptsText(max)}</strong>${
    fits
      ? `<span class="sum-pill ok">✓</span><button class="btn sm" data-a="examRescale">${t('Change…')}</button>`
      : `<span class="sum-pill warn">${n < max ? t('{n} points missing', { n: ptsText(max - n) }) : t('{n} points too many', { n: ptsText(n - max) })}</span>${n ? `<button class="btn sm" data-a="bmSetMax">${t('Set the test to {n} points', { n: ptsText(n) })}</button><button class="btn sm" data-a="bmFit">${t('Convert the barème to {n} points', { n: ptsText(max) })}</button>` : ''}`
  }`;
}

function renderBaremePage(root, e) {
  const tpl = route.page === 'library';
  const groups = baremeGroups(e.bareme),
    comps = parseCompetences(classOf(tpl ? libClasses(e)[0]?.id : e.classId).competences),
    open = openDecisions(e).filter(x => x.n);
  const start = `<div class="card bm-start">${emptyState('sheet', t('No barème yet'), t('Write down the questions with their points, the expected answers and what gives or takes points. Or take it from a file.'), `<div class="row wrap" style="justify-content:center"><button class="btn primary" data-a="bmAddQ">${icon('plus', 'sm')}${t('First question')}</button><button class="btn" data-a="bmImport">${icon('upload', 'sm')}${t('From a file…')}</button><button class="btn" data-a="bmTemplate">${icon('list', 'sm')}${t('Template…')}</button></div>`)}</div>`;
  const sheet = `<div class="card bm-sheet">
      <div class="bm-row bm-head"><span>${t('No.')}</span><span>${t('Criterion')}</span><span>${t('Expected answer')}</span><span>${t('Gives / takes points')}</span><span>${t('Points')}</span><span></span></div>
      ${groups
        .map(
          (g, gi) =>
            `<section data-q="${gi}">${g.title ? `<div class="bm-row bm-q"><textarea rows="1" data-c="bmQ" data-key="bq:${g.items[0].b.id}" aria-label="${t('Question')}">${esc(g.title)}</textarea><strong data-qsum>${ptsText(g.max)}</strong><button class="icon-btn sm bm-menu" data-a="bmQMenu" title="${t('More')}" aria-label="${t('More')}">${icon('more', 'sm')}</button></div>` : ''}${g.items.map(x => bmCritHtml(e, x, comps)).join('')}<button class="bm-add bm-addc" data-a="bmAddC">${icon('plus', 'sm')}${t('Criterion')}</button></section>`,
        )
        .join('')}
      <div class="bm-foot"><button class="btn sm" data-a="bmAddQ">${icon('plus', 'sm')}${t('Question')}</button><label class="check-row"><input type="checkbox" data-c="bmRoundUp" ${e.roundUp ? 'checked' : ''}> ${t('Round the total up (30.5 → 31)')}</label><span class="grow"></span><span class="bm-totals" data-total>${bmTotalHtml(e)}</span></div></div>`;
  root.innerHTML = `
    <div class="page-head"><div><h2>${esc(e.title)}</h2><p>${tpl ? libTags(e) || t('Template') : `${classTag(e.classId)} · ${e.date ? fmtLong(e.date) : t('No date')} · /${e.maxPoints}`}</p></div>
      <div class="toolbar">${e.bareme.length ? `<button class="btn" data-a="bmImport">${icon('upload', 'sm')}<span class="hide-xs">${t('From a file…')}</span></button><button class="btn" data-a="bmExport">${icon('download', 'sm')}${t('Export')}</button>${tpl ? '' : `<a class="btn primary" href="#/grades/${e.classId}/exam/${e.id}/mark">${icon('award', 'sm')}${t('Mark')}</a>`}` : ''}</div></div>
    ${tpl ? libTabs(e, 'bareme') : examTabs(e, 'bareme')}
    ${open.length ? `<div class="callout warn mb-12">${icon('alert', 'sm')}<div><strong>${t('Still to decide')}</strong> ${open.map(x => `${esc(x.rule.text || '…')} (${plural(x.n, 'student', 'students')})`).join(' · ')}<div class="faint">${t('Type the points in the line with the “?”: every student who has it gets them.')}</div></div></div>` : ''}
    ${e.bareme.length ? sheet : start}
    <div class="card mt-16"><div class="card-head"><h3>${t('General rules')}</h3>${e.baremeRules?.length ? '' : `<button class="btn sm" data-a="bmUsualRules">${t('Usual rules')}</button>`}</div><div class="card-body"><textarea class="bm-rules" rows="3" data-c="bmRules" data-key="bm:rules" placeholder="${t('One rule per line, e.g. the same mistake costs points only once')}">${esc((e.baremeRules || []).join('\n'))}</textarea></div></div>`;
  growAll(root);
  bindBaremeKeys(root);
}

/* text fields as high as their text (field-sizing does it where the browser knows it) */
const GROWS = typeof CSS !== 'undefined' && CSS.supports?.('field-sizing', 'content');

function growAll(root) {
  if (GROWS) return;
  const fit = el => {
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 2 + 'px';
  };
  $$('.bm-sheet textarea', root).forEach(fit);
  $('.bm-sheet', root)?.addEventListener('input', ev => ev.target.matches('textarea') && fit(ev.target));
}

/* Enter goes on like in a table: points → next criterion, criterion → its points, line → new line */
function bindBaremeKeys(root) {
  $('.bm-sheet', root)?.addEventListener('keydown', ev => {
    if (ev.key !== 'Enter' || ev.shiftKey || ev.isComposing) return;
    const el = ev.target,
      kind = el.dataset.c;
    if (!kind || kind === 'bmAnswer') return;
    ev.preventDefault();
    const row = el.closest('[data-crit]');
    if (kind === 'bmQ') return $('.bm-crit textarea', el.closest('[data-q]')).focus();
    if (kind === 'bmLabel') return $('.bm-max input', row).focus();
    el.blur(); // saves
    if (kind === 'bmRulePts') return $('textarea', el.closest('[data-rule]'))?.focus();
    if (kind === 'bmRuleText') return el.value.trim() ? A.bmRuleAdd(el) : null;
    const next = row.nextElementSibling;
    if (next?.matches('[data-crit]')) $('.bm-crit textarea', next).focus();
    else A.bmAddC(row);
  });
}

/* the sums without drawing the page again: the cursor stays where it is */
function bmRefresh() {
  const e = bmExam(),
    root = $('#view');
  baremeGroups(e.bareme).forEach((g, i) => {
    const box = $(`[data-q="${i}"] [data-qsum]`, root);
    if (box) box.textContent = ptsText(g.max);
    g.items.forEach(({ b, no }) => {
      const row = $(`[data-crit="${b.id}"]`, root);
      if (!row) return;
      $('.bm-no', row).textContent = no;
      $('[data-hint]', row).textContent = bmHint(b);
    });
  });
  const total = $('[data-total]', root);
  if (total) total.innerHTML = bmTotalHtml(e);
}

function bmSave(fn) {
  if (baremeHasMarks(bmExam())) syncStamp(); // may change the points of a whole class: a step of its own for undo
  const n = changeBareme(bmExam(), fn);
  commit({ render: false });
  bmRefresh();
  if (n) toast(t('New points for {n}', { n: plural(n, 'student', 'students') }));
}

const bmFocus = key => $(`[data-key="${CSS.escape(key)}"]`, $('#view'))?.focus();

/* the number of the criterion (1a) has its own column; typed in front of the text it replaces the old one */
C.bmLabel = el =>
  bmSave(() => {
    const b = bmCrit(el),
      own = ownNumber(b.label),
      typed = el.value.trim();
    b.label = own && typed && !ownNumber(typed) ? `${own[1]} ${typed}` : typed;
    el.value = ownNumber(b.label)?.[2] ?? b.label;
  });
C.bmAnswer = el =>
  bmSave(() => {
    const b = bmCrit(el);
    if (el.value.trim()) b.answer = el.value.trim();
    else delete b.answer;
  });

C.bmMax = el => {
  const n = readSignedPts(el.value),
    b = bmCrit(el);
  if (n == null || n < 0) toast(t('Enter a number'));
  else bmSave(() => (b.max = n));
  el.value = ptsText(b.max);
};

C.bmComp = el =>
  bmSave(() => {
    const b = bmCrit(el);
    if (el.value) b.comp = el.value;
    else delete b.comp;
  });

C.bmQ = el => {
  const e = bmExam(),
    g = baremeGroups(e.bareme)[+el.closest('[data-q]').dataset.q];
  const title = el.value.trim() || nextQuestion(e);
  el.value = title;
  bmSave(() => g.items.forEach(x => (x.b.q = title)));
};

C.bmRuleText = el => bmSave(() => (bmRule(el).text = el.value.trim()));

C.bmRulePts = el => {
  const r = bmRule(el),
    n = readSignedPts(el.value),
    was = r.pts;
  if (n === undefined) toast(t('Enter a number, e.g. +1 or −0.5'));
  else bmSave(() => (r.pts = n));
  el.value = r.pts == null ? '' : signedPts(r.pts);
  el.closest('[data-rule]').classList.toggle('open', r.pts == null);
  if ((was == null) !== (r.pts == null) && ruleCounts(bmExam())[r.id]) $('.callout.warn', $('#view')) && setTimeout(rerender, 0);
};

C.bmRules = el => {
  bmExam().baremeRules = el.value
    .split('\n')
    .map(x => x.replace(/^\s*[-•]\s*/, '').trim())
    .filter(Boolean);
  commit({ render: false });
};

C.bmRoundUp = el => {
  bmExam().roundUp = el.checked;
  S.settings.examRoundUp = el.checked; // the next new test starts like this one
  commit();
};

A.bmSetMax = () => {
  bmExam().maxPoints = baremeSum(bmExam());
  commit();
};

/* 26 points in the barème of a test of 60: every line grows; points that are entered keep their share */
A.bmFit = () => {
  const e = bmExam(),
    max = +e.maxPoints || G.max();
  withUndo(t('The test has {n} points now', { n: ptsText(max) }), () => {
    e.maxPoints = baremeSum(e);
    rescaleExam(e, max, { exact: examHasMarks(e) });
  });
};

/* the rules of the last test in the same language, otherwise the usual ones */
A.bmUsualRules = () => {
  const e = bmExam(),
    lang = baremeLang(e);
  const last = S.exams.filter(x => x !== e && x.baremeRules?.length && classLang(x.classId) === lang).sort(by(x => x.date || '', -1))[0];
  e.baremeRules = [...(last?.baremeRules || refData().baremeRules[lang] || BAREME_RULES[lang] || BAREME_RULES.en)];
  commit();
};

/* ---------- questions and criteria ---------- */
const nextQuestion = e => {
  const word = baremeWords(e).question,
    has = new Set(e.bareme.map(b => b.q));
  let n = baremeGroups(e.bareme).filter(g => g.title).length + 1;
  while (has.has(`${word} ${n}`)) n++;
  return `${word} ${n}`;
};

A.bmAddQ = () => {
  const e = bmExam(),
    b = { id: uid(), label: '', max: 0, q: nextQuestion(e) };
  e.bareme.push(b);
  commit();
  bmFocus('bq:' + b.id);
};

A.bmAddC = el => {
  const e = bmExam(),
    items = baremeGroups(e.bareme)[+el.closest('[data-q]').dataset.q].items;
  const last = items[items.length - 1].b,
    b = { id: uid(), label: '', max: 0, ...(last.q ? { q: last.q } : {}) };
  e.bareme.splice(e.bareme.indexOf(last) + 1, 0, b);
  commit();
  bmFocus('bl:' + b.id);
};

A.bmMenu = el => {
  const e = bmExam(),
    b = bmCrit(el),
    i = e.bareme.indexOf(b);
  const move = d => () => {
    const other = e.bareme[i + d];
    if (other.q === b.q) [e.bareme[i], e.bareme[i + d]] = [other, b];
    else if (other.q)
      b.q = other.q; // over the edge of its question: into the next one
    else delete b.q;
    commit();
  };
  popMenu(el, [
    ...(i ? [{ label: t('Move up'), icon: 'up', act: move(-1) }] : []),
    ...(i < e.bareme.length - 1 ? [{ label: t('Move down'), icon: 'down', act: move(1) }] : []),
    {
      label: t('Duplicate'),
      icon: 'copy',
      act: () => {
        const c = copyBareme([b])[0];
        e.bareme.splice(i + 1, 0, c);
        commit();
        bmFocus('bl:' + c.id);
      },
    },
    {
      label: t('Delete'),
      icon: 'trash',
      danger: true,
      act: () => withUndo(t('Criterion deleted'), () => changeBareme(e, () => e.bareme.splice(i, 1))),
    },
  ]);
};

A.bmQMenu = el => {
  const e = bmExam(),
    groups = baremeGroups(e.bareme),
    i = +el.closest('[data-q]').dataset.q;
  const order = list => {
    e.bareme = list.flatMap(g => g.items.map(x => x.b));
    commit();
  };
  const move = d => () => {
    const list = [...groups];
    [list[i], list[i + d]] = [list[i + d], list[i]];
    order(list);
  };
  popMenu(el, [
    ...(i ? [{ label: t('Move up'), icon: 'up', act: move(-1) }] : []),
    ...(i < groups.length - 1 ? [{ label: t('Move down'), icon: 'down', act: move(1) }] : []),
    {
      label: t('Delete the question'),
      icon: 'trash',
      danger: true,
      act: () =>
        withUndo(t('Question deleted'), () => {
          const gone = groups[i].items.map(x => x.b);
          changeBareme(e, () => (e.bareme = e.bareme.filter(b => !gone.includes(b))));
        }),
    },
  ]);
};

/* ---------- lines that give or take points ---------- */
A.bmRuleAdd = el => {
  const b = bmCrit(el),
    r = { id: uid(), text: '', pts: null };
  /* a first line that is empty is used, not doubled */
  const empty = (b.rules || []).find(x => !x.text && x.pts == null);
  if (!empty) (b.rules ||= []).push(r);
  commit();
  bmFocus('rp:' + (empty || r).id);
};

A.bmRuleDel = el => {
  const b = bmCrit(el),
    r = bmRule(el),
    remove = () =>
      changeBareme(bmExam(), () => {
        b.rules = b.rules.filter(x => x !== r);
        if (!b.rules.length) delete b.rules;
      });
  if (r.text || ruleCounts(bmExam())[r.id]) return withUndo(t('Line deleted'), remove);
  remove();
  commit();
};

/* ---------- from a file, a template, another test ---------- */
const baremeHasMarks = e => examResultsOf(e).some(r => (e.bareme || []).some(b => r.criteria?.[b.id] != null));

/* marks = [{ sid, vals }]: points of the students that stood in the same file, one per row */
async function takeBareme(e, rows, { rules, max, marks = [] } = {}) {
  if (
    baremeHasMarks(e) &&
    !(await confirmBox(t('Copies are already marked with this barème. With another one their points per question are lost.'), {
      ok: t('Replace'),
    }))
  )
    return;
  withUndo(t('Barème taken over'), () => {
    changeBareme(e, () => (e.bareme = rows));
    if (rules?.length) e.baremeRules = rules;
    if (max) e.maxPoints = max;
    marks.forEach(({ sid, vals }) => {
      const criteria = Object.fromEntries(rows.map((b, i) => [b.id, vals[i] == null ? null : Math.min(vals[i], b.max)]).filter(x => x[1] != null)); // prettier-ignore
      if (Object.keys(criteria).length) Object.assign(G.result(e.id, sid), { status: 'written', points: null, criteria });
    });
  });
}

function pickBaremeFile(use) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = BAREME_FILES.map(x => '.' + x).join(',');
  inp.onchange = () => inp.files[0] && use(inp.files[0]);
  inp.click();
}

/* a new test made from a barème file; onDone(test) */
const examFromBareme = (preset, onDone) => pickBaremeFile(file => examFromBaremeFile(file, preset, onDone));

async function examFromBaremeFile(file, preset, onDone) {
  const r = await bareme_fromFileDialog(file, G.max(), preset.classId);
  if (!r) return;
  const cid = preset.classId || teachingClasses()[0]?.id,
    date = preset.date || todayISO();
  if (!cid) return void toast(t('Create a class first'));
  const e = { id: uid(), created: new Date().toISOString(), title: preset.title || file.name.replace(/\.[^.]+$/, ''), classId: cid, subjectId: S.subjects[0]?.id || '', date, start: '', end: '', period: periodOf(date, cid), maxPoints: G.max(), weight: 1, importance: 'medium', bareme: [], studentIds: [], room: '', chapters: '', roundUp: !!S.settings.examRoundUp, flow: { steps: {}, lastLesson: '', versionB: false } }; // prettier-ignore
  S.exams.push(e);
  await takeBareme(e, r.rows, r);
  onDone(e);
}

/* a barème that was dropped on the import page: for which test is it? */
function importBareme(file) {
  const year = getActiveYear(),
    tests = S.exams
      .filter(e => (e.date || year.start) >= year.start && !classOf(e.classId).archived)
      .sort((a, b) => !!a.bareme.length - !!b.bareme.length || String(b.date || '').localeCompare(a.date || ''));
  formModal({
    title: t('Barème (marking scheme)'),
    sub: esc(file.name),
    size: 'sm',
    submit: t('Continue'),
    fields: [
      {
        k: 'exam',
        label: t('Test'),
        type: 'select',
        span: true,
        opts: [['', t('New test')], ...tests.map(e => [e.id, `${classOf(e.classId).name} · ${e.title}${e.date ? ' · ' + fmtShort(e.date) : ''}${e.bareme.length ? ' ✓' : ''}`])],
      },
      { k: 'classId', label: t('Class'), type: 'select', span: true, opts: classOpts(), show: v => !v.exam },
    ],
    value: { exam: '', classId: classInText(file.name)?.cls?.id || teachingClasses()[0]?.id || '' },
    onSave(d) {
      const open = e => go(`grades/${e.classId}/exam/${e.id}/bareme`);
      const e = S.exams.find(x => x.id === d.exam);
      if (e) baremeFromFile(e, file).then(ok => ok && open(e));
      else examFromBaremeFile(file, { classId: d.classId }, open);
    },
  }); // prettier-ignore
}

async function baremeFromFile(e, file) {
  const r = await bareme_fromFileDialog(file, +e.maxPoints || G.max(), e.classId);
  if (r) await takeBareme(e, r.rows, r);
  return !!r;
}

A.bmImport = el => {
  const e = bmExam();
  const pick = () => pickBaremeFile(file => baremeFromFile(e, file));
  const files = filesOf((route.page === 'library' ? 'tpl:' : 'exam:') + e.id).filter(f => BAREME_FILES.includes(extOf(f.name)));
  const tests = S.exams
    .filter(x => x !== e && x.bareme?.length)
    .sort(by(x => x.date || '', -1))
    .slice(0, 6);
  popMenu(el, [
    { label: t('From a file…'), sub: 'Excel, Word, PDF, CSV, LaTeX, Markdown', icon: 'upload', act: pick },
    {
      label: t('Paste…'),
      sub: t('copied from Excel, Word or an e-mail'),
      icon: 'clipboard',
      act: async () => {
        const r = await baremePasteDialog(+e.maxPoints || G.max(), e.classId);
        if (r) await takeBareme(e, r.rows, r);
      },
    },
    ...files.map(f => ({
      label: f.name,
      icon: 'file',
      act: async () => {
        const b = await getBlob(f.id);
        if (b) baremeFromFile(e, new File([b], f.name, { type: b.type }));
      },
    })),
    ...(tests.length ? ['-', { title: t('From another test') }] : []),
    ...tests.map(x => ({
      label: x.title,
      sub: `${classOf(x.classId).name}${x.date ? ' · ' + fmtShort(x.date) : ''} · ${ptsText(baremeSum(x))}`,
      icon: 'copy',
      act: () =>
        takeBareme(e, copyBareme(x.bareme), { rules: e.baremeRules?.length ? null : [...(x.baremeRules || [])], max: x.maxPoints }),
    })),
  ]);
};

A.bmTemplate = el =>
  popMenu(
    el,
    Object.keys(BAREME_TEMPLATES).map(k => ({
      label: baremeTemplateName(k),
      icon: 'list',
      act: () => takeBareme(bmExam(), scaleBareme(BAREME_TEMPLATES[k], +bmExam().maxPoints || G.max())),
    })),
  );

A.bmExport = el => baremeExportMenu(el, bmExam());
