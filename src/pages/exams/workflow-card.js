/* Tests: the steps, make-up test, repetition lesson */
function examWorkflowCard(e) {
  const flow = examFlow(e);
  const today = todayISO();
  const checks = examRuleChecks(e);
  const sample = examSample(e);
  const abs = examAbsentees(e);
  const child = S.exams.find(x => x.parentExamId === e.id);
  const extra = k => {
    if (k === 'sample' && sample.length)
      return `<div class="faint" style="font-size:12px;margin-top:2px">${t('Suggested')}: ${sample.map(x => `${esc(x.s.name)} (${showMark(x.sc, e.maxPoints)}${x.role ? ', ' + x.role : ''})`).join(' · ')}</div>`;
    if (k === 'rattrapage')
      return `<div class="faint" style="font-size:12px;margin-top:2px">${abs.length ? esc(abs.map(s => s.name).join(', ')) : ''}${child ? ` · <a href="#/grades/${e.classId}/exam/${child.id}">${esc(child.title)}</a>` : ''}</div>`;
    if (k === 'review' && e.flow?.lastLesson)
      return `<div class="faint" style="font-size:12px;margin-top:2px">${t('Range')}: ${esc(e.flow.lastLesson)}</div>`;
    return '';
  };
  const action = k => {
    if (k === 'rattrapage' && abs.length && !child)
      return `<button class="btn sm" data-a="examMakeup" data-id="${e.id}">${t('Create make-up test')}</button>`;
    if (k === 'sample' && sample.length)
      return `<button class="btn sm ghost" data-a="examCopySample" data-id="${e.id}">${icon('copy', 'sm')}</button>`;
    if (k === 'analysis' && G.stats(e).n)
      return `<button class="btn sm" data-a="examReprise" data-id="${e.id}">${t('Plan repetition lesson')}</button>`;
    if (k === 'remarks') return `<button class="btn sm ghost" data-a="examRemarksFocus">${t('Write')}</button>`;
    return '';
  };
  return `<div class="card mb-16"><div class="card-head"><h3>${icon('flag', 'sm')}${t('Workflow')}</h3><div class="row wrap" style="justify-content:flex-end"><button class="btn sm ghost" data-a="examAllDone" data-id="${e.id}">${t('Mark all done')}</button><label class="check-row" style="font-size:12.5px;min-height:0"><input type="checkbox" data-c="examTutorFlow" data-id="${e.id}" ${e.flow?.noTutor ? '' : 'checked'} ${S.settings.tutorReview === false ? 'disabled' : ''}> ${t('Tutor review')}</label></div></div>
    ${checks.length ? `<div style="padding:10px 16px 0" class="stack gap-4">${checks.map(c => `<div class="callout ${c.ok ? 'ok' : c.level === 'info' ? '' : 'warn'}" style="padding:7px 11px">${icon(c.ok ? 'checkcircle' : 'alert', 'sm')}<div>${esc(c.text)}</div></div>`).join('')}</div>` : ''}
    <div>${flow
      .map(s => {
        const late = !s.done && s.due && s.due < today;
        return `<div class="flow-row ${s.done ? (s.auto ? 'auto' : 'done') : ''}"><button class="ck" data-a="examStepToggle" data-id="${e.id}" data-k="${s.k}" title="${s.auto ? t('Done automatically') : t('Mark as done')}" ${s.auto ? 'disabled' : ''}>${icon('check', 'sm')}</button><div class="lbl" style="min-width:0"><div style="font-weight:550;${late ? 'color:var(--danger-text)' : ''}">${esc(s.label)}${s.auto ? ` <span class="faint" style="font-weight:400;font-size:12px">· ${t('automatic')}</span>` : ''}</div>${extra(s.k)}</div><div class="row">${action(s.k)}<input type="date" value="${s.due || ''}" data-c="examStepDate" data-id="${e.id}" data-k="${s.k}" title="${t('Deadline')}"></div></div>`;
      })
      .join('')}</div></div>`;
}

A.examStepToggle = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  const cur = !!e.flow?.steps?.[el.dataset.k]?.done;
  setExamStep(e, el.dataset.k, !cur);
};

C.examStepDate = el => {
  if (el.value && el.value < '2000') return;
  const e = S.exams.find(x => x.id === el.dataset.id);
  e.flow ||= { steps: {} };
  (e.flow.steps[el.dataset.k] ||= {}).due = el.value;
  commit({ render: false });
  el.onblur = () => setTimeout(rerender, 0);
};

C.examTutorFlow = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  e.flow ||= { steps: {} };
  e.flow.noTutor = !el.checked;
  commit();
};

A.examCopySample = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  const txt = examSample(e)
    .map(x => `${x.s.name} — ${x.sc}/${e.maxPoints}${x.role ? ' (' + x.role + ')' : ''}`)
    .join('\n');
  copyText(txt);
};

A.examRemarksFocus = () => {
  const el = $('[data-comment]:not([disabled])');
  if (el) {
    el.scrollIntoView({ block: 'center' });
    el.focus();
  }
};

A.examMakeup = async el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  const abs = examAbsentees(e);
  const date = await promptBox(t('Date of the make-up test'), addDaysISO(todayISO(), 7), { type: 'date', ok: t('Create') });
  if (!date) return;
  const mk = {
    ...deepClone(e),
    id: uid(),
    title: e.title + ' — ' + t('make-up'),
    date,
    start: '',
    end: '',
    studentIds: abs.map(s => s.id),
    parentExamId: e.id,
    flow: { steps: {}, versionB: false, lastLesson: e.flow?.lastLesson || '', noTutor: true },
    created: new Date().toISOString(),
  };
  S.exams.push(mk);
  commit();
  toast(t('Make-up test created for {n} students', { n: abs.length }));
};

A.examReprise = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  const st = G.stats(e);
  const weak = st.crit
    .filter(c => c.pct != null)
    .sort((a, b) => a.pct - b.pct)
    .slice(0, 3)
    .filter(c => c.pct < 70);
  let occ = null;
  for (let i = 1; i < 30 && !occ; i++) occ = occurrencesOn(addDaysISO(todayISO(), i)).find(o => o.classId === e.classId) || null;
  const preset = {
    classId: e.classId,
    topic: t('Reprise: {x}', { x: e.title }),
    objectives: weak.length
      ? weak.map(c => `- ${c.label} (${Math.round(c.pct)} %)`).join('\n')
      : t('Repeat what was missed most in the test.'),
    date: occ?.date || todayISO(),
  };
  setExamStep(e, 'analysis', true);
  openLessonEditor(occ ? occ.id : null, preset);
};

A.examAllDone = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  e.flow ||= { steps: {} };
  syncStamp();
  examFlow(e).forEach(st => {
    (e.flow.steps[st.k] ||= {}).done = true;
  });
  commit();
  toastUndo(t('All steps marked as done'));
};
