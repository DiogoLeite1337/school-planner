/* Marking copy by copy with the barème: tap what is right or wrong, the points add up */
let mkSid = '', // the student whose copy is open
  mkFor = ''; // … of this test

const mkStudents = e => studentsOf(e.classId).filter(s => G.sits(e, s.id));

function mkCurrent(e) {
  const sts = mkStudents(e);
  if (mkFor !== e.id || !sts.some(s => s.id === mkSid)) {
    mkFor = e.id;
    mkSid = (sts.find(s => (G.peek(e.id, s.id)?.status || 'pending') === 'pending') || sts[0])?.id || '';
  }
  return { sts, i: sts.findIndex(s => s.id === mkSid) };
}

function mkStep(d) {
  const { sts, i } = mkCurrent(bmExam());
  if (sts[i + d]) mkSid = sts[i + d].id;
}

/* a swipe goes to the next copy */
PAGERS.grades = {
  on: () => route.args[1] === 'exam' && route.args[3] === 'mark',
  get: () => mkSid,
  set: v => {
    mkSid = v;
  },
  at: () => String(mkCurrent(bmExam()).i).padStart(4, '0'),
  step: d => mkStep(d),
};

const rulePtsClass = r => (r.pts == null ? 'open' : r.pts > 0 ? 'plus' : r.pts < 0 ? 'minus' : 'zero');

/* the rules of a criterion as buttons; also used in the code review */
const ruleChips = (b, on, action) =>
  (b.rules || [])
    .filter(r => r.text || r.pts != null)
    .map(
      r =>
        `<button type="button" class="bm-chip ${rulePtsClass(r)} ${on.includes(r.id) ? 'on' : ''}" data-a="${action}" data-r="${r.id}" aria-pressed="${on.includes(r.id)}" title="${esc(decidedText(r))}"><b>${signedPts(r.pts)}</b>${esc(r.text)}</button>`,
    )
    .join('');

function mkRowHtml(e, x, r, off) {
  const { b, no, text } = x,
    v = r?.criteria?.[b.id];
  return `<div class="mk-row ${v == null ? 'todo' : ''}" data-crit="${b.id}"><div class="mk-what"><div class="mk-name"><span class="bm-no">${esc(no)}</span><span>${esc(text)}</span></div>${b.answer ? `<div class="mk-answer">${esc(b.answer)}</div>` : ''}<div class="mk-chips">${ruleChips(b, ticksOf(b, r), 'mkTick')}<button type="button" class="bm-chip add" data-a="mkDecide" title="${t('A case the barème does not cover: decide once, for every student')}">${icon('plus', 'sm')}${t('Decision')}</button></div></div>
    <div class="mk-pts"><button type="button" class="btn sm" data-a="mkSet" data-v="0" ${off ? 'disabled' : ''}>0</button><input inputmode="decimal" autocomplete="off" value="${v == null ? '' : esc(ptsText(v))}" placeholder="·" data-c="mkPts" data-key="mk:${b.id}" aria-label="${t('Points')}: ${esc(b.label)}" ${off ? 'disabled' : ''}><button type="button" class="btn sm" data-a="mkSet" data-v="max" title="${t('Full points')}" ${off ? 'disabled' : ''}>${ptsText(b.max)}</button></div></div>`;
}

const MK_STATUS = () => [
  ['pending', t('Pending')],
  ['written', t('Written')],
  ['absent', t('Absent (0)')],
  ['ill', t('Ill / excused')],
];

/* total, and how many criteria are still empty */
function mkTotalHtml(e, r) {
  if (r?.status === 'absent' || r?.status === 'ill') return `<strong>${r.status === 'absent' ? t('Absent') : t('Ill / excused')}</strong>`;
  const n = G.exactScore(e, r) ?? 0,
    sc = r?.status === 'written' ? G.score(e, r) : null,
    todo = e.bareme.filter(b => r?.criteria?.[b.id] == null).length;
  return `<strong class="mk-total ${sc != null && !todo ? (sc >= G.passMark(e.maxPoints) ? 'pass' : 'fail') : ''}">${ptsText(n)}${sc != null && sc !== n ? ` → ${ptsText(sc)}` : ''}<small> / ${ptsText(+e.maxPoints || G.max())}${inPercent() && sc != null ? ` · ${pctOf(sc, e.maxPoints)} %` : ''}</small></strong><span class="faint">${todo ? t('{n} still open', { n: todo }) : t('complete')}</span>`;
}

function renderMarkPage(root, e, sid) {
  if (sid && !ASIDE && mkStudents(e).some(s => s.id === sid)) {
    mkSid = sid;
    mkFor = e.id;
    history.replaceState(history.state, '', `#/grades/${e.classId}/exam/${e.id}/mark`);
    route.args.length = 4;
  }
  const { sts, i } = mkCurrent(e),
    s = sts[i];
  const head = `<div class="page-head mk-title"><div><h2>${esc(e.title)}</h2><p>${classTag(e.classId)} · ${e.date ? fmtLong(e.date) : t('No date')} · /${e.maxPoints}</p></div></div>${examTabs(e, 'mark')}`;
  if (!s || !e.bareme.length) {
    root.innerHTML =
      head +
      `<div class="card">${
        s
          ? emptyState(
              'sheet',
              t('No barème yet'),
              t('With a barème you tap what is right or wrong, and the points add up.'),
              `<a class="btn primary" href="#/grades/${e.classId}/exam/${e.id}/bareme">${t('Write the barème')}</a>`,
            )
          : emptyState('users', t('No students in {c}', { c: esc(classOf(e.classId).name) }), '')
      }</div>`;
    return;
  }
  const r = G.peek(e.id, s.id),
    off = r?.status === 'absent' || r?.status === 'ill';
  /* where the others are; the open copy has its points next to the name */
  const state = x => {
    if (x === s) return '';
    const q = G.peek(e.id, x.id);
    if (!q || q.status === 'pending') return '';
    if (q.status !== 'written') return ' – ' + (q.status === 'absent' ? t('Absent') : t('Ill / excused'));
    const todo = e.bareme.some(b => q.criteria?.[b.id] == null);
    return ` – ${showMark(G.score(e, q) ?? 0, e.maxPoints)}${todo ? ' …' : ' ✓'}`;
  };
  const arrow = (d, ic, l) =>
    `<button class="icon-btn" data-a="mkStep" data-d="${d}" ${sts[i + d] ? '' : 'disabled'} title="${l}" aria-label="${l}">${icon(ic)}</button>`;
  root.innerHTML = `${head}
    <div class="cr-nav card" data-page-head>${arrow(-1, 'left', t('Previous'))}<select data-c="mkGo" aria-label="${t('Student')}">${sts.map((x, j) => `<option value="${x.id}" ${x === s ? 'selected' : ''}>${j + 1}. ${esc(x.name)}${state(x)}</option>`).join('')}</select><span class="mk-sum" data-mktotal>${mkTotalHtml(e, r)}</span>${arrow(1, 'right', t('Next'))}</div>
    <div class="pager"><div data-page-slide>${handInChips('exam:' + e.id, s.id)}<div class="mk-grid"><div class="mk-main">
      ${baremeGroups(e.bareme)
        .map(
          g =>
            `<div class="card mk-q">${g.title ? `<div class="card-head"><h3>${esc(g.title)}</h3><span class="sub" data-mkq>${mkQuestionSum(g, r)}</span></div>` : ''}${g.items.map(x => mkRowHtml(e, x, r, off)).join('')}</div>`,
        )
        .join('')}</div>
      <aside class="mk-side"><div class="card"><div class="card-body stack">
        <div class="field" style="margin:0"><label>${t('Status')}</label><select data-c="mkStatus">${MK_STATUS()
          .map(([k, l]) => `<option value="${k}" ${(r?.status || 'pending') === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></div>
        <div class="field" style="margin:0"><label>${t('Remark for the student')}</label><textarea rows="3" data-c="mkRemark" data-key="mk:remark" placeholder="${t('Short, direct, what to improve…')}">${esc(r?.comment || '')}</textarea></div>
        <button class="btn primary" data-a="mkStep" data-d="1" ${sts[i + 1] ? '' : 'disabled'}>${t('Next copy')}${icon('right', 'sm')}</button></div></div>
        ${e.baremeRules?.length ? `<details class="fold card"><summary><span class="fold-title">${t('General rules')}</span>${icon('right', 'sm')}</summary><div class="fold-body fold-pad"><ul class="mk-rules">${e.baremeRules.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div></details>` : ''}</aside></div></div></div>`;
  $('.mk-main', root).addEventListener('keydown', mkKeys);
}

const mkQuestionSum = (g, r) => {
  const v = g.items.map(x => r?.criteria?.[x.b.id]).filter(x => x != null);
  return `${v.length ? ptsText(sum(v)) : '—'} / ${ptsText(g.max)}`;
};

/* Enter or the arrows go from field to field */
function mkKeys(ev) {
  if (!ev.target.matches('[data-c=mkPts]') || !['Enter', 'ArrowDown', 'ArrowUp'].includes(ev.key)) return;
  ev.preventDefault();
  const all = $$('[data-c=mkPts]', $('#view')),
    next = all[all.indexOf(ev.target) + (ev.key === 'ArrowUp' ? -1 : 1)];
  if (next) {
    next.focus();
    next.select();
  } else ev.target.blur();
}

/* only what changed is drawn again: scrolling and cursor stay */
function mkRefresh() {
  const e = bmExam(),
    r = G.peek(e.id, mkSid),
    root = $('#view');
  baremeGroups(e.bareme).forEach((g, i) => {
    const qs = $$('.mk-q', root)[i],
      total = $('[data-mkq]', qs);
    if (total) total.textContent = mkQuestionSum(g, r);
    g.items.forEach(({ b }) => {
      const row = $(`[data-crit="${b.id}"]`, qs),
        v = r?.criteria?.[b.id],
        on = ticksOf(b, r);
      row.classList.toggle('todo', v == null);
      $('input', row).value = v == null ? '' : ptsText(v);
      $$('[data-r]', row).forEach(c => {
        c.classList.toggle('on', on.includes(c.dataset.r));
        c.setAttribute('aria-pressed', on.includes(c.dataset.r));
      });
    });
  });
  $('[data-mktotal]', root).innerHTML = mkTotalHtml(e, r);
  $('[data-c=mkStatus]', root).value = r?.status || 'pending';
}

/* new points for one criterion of the open copy */
function mkWrite(b, state) {
  const e = bmExam(),
    r = G.result(e.id, mkSid);
  setCritState(r, b, state);
  const any = Object.values(r.criteria).some(hasPoints);
  if (any && r.status !== 'written') r.status = 'written';
  if (!any && r.status === 'written') r.status = 'pending';
  r.points = null;
  commit({ render: false });
  mkRefresh();
}

A.mkTick = el => {
  const b = bmCrit(el),
    r = G.peek(bmExam().id, mkSid);
  if (r?.status === 'absent' || r?.status === 'ill') return;
  mkWrite(b, tickRule(b, critState(b, r), el.dataset.r));
};

A.mkSet = el => mkWrite(bmCrit(el), el.dataset.v === 'max' ? fullPoints(bmCrit(el)) : { on: [], from: 0 });

C.mkPts = el => {
  const b = bmCrit(el),
    n = readSignedPts(el.value);
  if (n === undefined || n < 0) {
    toast(t('Enter a number'));
    return mkRefresh();
  }
  if (n > b.max) toast(t('This question has {n} points at most.', { n: ptsText(b.max) }));
  mkWrite(b, typePoints(b, critState(b, G.peek(bmExam().id, mkSid)), n == null ? null : Math.min(roundStep(n), b.max)));
};

A.mkStep = el => {
  if (document.activeElement?.blur) document.activeElement.blur();
  pageTo(() => mkStep(+el.dataset.d));
  window.scrollTo(0, 0);
};

C.mkGo = el => {
  mkSid = el.value;
  rerender();
};

C.mkStatus = el => {
  const r = G.result(bmExam().id, mkSid);
  r.status = el.value;
  if (el.value === 'absent' || el.value === 'ill') setNotWritten(r, el.value);
  commit();
};

C.mkRemark = el => {
  G.result(bmExam().id, mkSid).comment = el.value.trim();
  commit({ render: false });
};

/* a case that is not in the barème: a new line of this criterion, offered for every student from now on */
function openDecision(e, b, onDone) {
  formModal({
    title: t('Decision'),
    sub: esc(b.label),
    fields: [
      { k: 'text', label: t('Which case?'), type: 'textarea', rows: 2, span: true, req: true, ph: t('e.g. file saved under another name') },
      {
        k: 'pts',
        label: t('Points'),
        ph: signedPts(-0.5),
        hint: t(
          '−0.5 takes, +1 gives, 0 costs nothing. Empty = decide later: you type the points once and every student who has it gets them.',
        ),
      },
      { k: 'tick', label: t('This student has it'), type: 'check' },
    ],
    value: { tick: true },
    submit: t('Add'),
    onSave(d) {
      const pts = readSignedPts(d.pts);
      if (!d.text.trim() || pts === undefined) {
        toast(d.text.trim() ? t('Enter a number, e.g. +1 or −0.5') : t('Say what the case is.'));
        return false;
      }
      const rule = { id: uid(), text: d.text.trim(), pts, dec: todayISO() };
      (b.rules ||= []).push(rule);
      onDone(d.tick ? rule : null);
    },
  });
}

A.mkDecide = el => {
  const e = bmExam(),
    b = bmCrit(el);
  openDecision(e, b, rule => {
    const r = G.result(e.id, mkSid);
    if (rule && r.status !== 'absent' && r.status !== 'ill') {
      setCritState(r, b, tickRule(b, critState(b, r), rule.id));
      r.status = 'written';
      r.points = null;
    }
    commit();
  });
};
