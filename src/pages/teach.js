/* Teach mode */
let teachRang = '',
  teachTick = null,
  teachPick = null,
  teachPickAt = 0,
  teachPickIn = '', // the lesson the picked student belongs to
  projOn = false;

function teachLesson(id) {
  const l = S.lessons.find(x => x.id === id);
  return l || null;
}

function startTeach(idStr) {
  const o = findOccurrence(idStr);
  if (!o) return toast(t('Lesson not found'));
  const l = o.virtual ? materialize(o) : o;
  if (!l.live) l.live = { started: Date.now(), phase: 0, phaseStart: Date.now() };
  commit({ render: false });
  go('teach/' + l.id);
}

A.teach = el => startTeach(el.dataset.id);

/* Timing helpers */
function teachClock(l) {
  const ph = (l.phases || []).filter(p => +p.min > 0 || p.title);
  const i = Math.min(l.live?.phase || 0, Math.max(ph.length - 1, 0));
  const cur = ph[i];
  const elapsed = l.live ? Math.floor((Date.now() - l.live.phaseStart) / 1000) : 0;
  const left = cur ? (+cur.min || 0) * 60 - elapsed : null;
  const nowSec = (() => {
    const d = schoolNow();
    return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
  })();
  const lessonLeft = l.date === todayISO() ? mins(l.end) * 60 - nowSec : null;
  return { ph, i, cur, left, lessonLeft, elapsed };
}

const mmss = s => {
  const neg = s < 0;
  s = Math.abs(Math.round(s));
  return (neg ? '+' : '') + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

function teachUpdateTimers() {
  if (route.page !== 'teach') return;
  const l = teachLesson(route.args[0]);
  if (!l) return;
  const c = teachClock(l);
  $$('[data-tk=phase]').forEach(e => {
    if (c.left == null) return;
    e.textContent = mmss(c.left);
    e.classList.toggle('over', c.left < 0);
    e.classList.toggle('soon', c.left >= 0 && c.left <= 60);
  });
  $$('[data-tk=lesson]').forEach(e => {
    e.textContent = c.lessonLeft == null ? '—' : c.lessonLeft > 0 ? mmss(c.lessonLeft) : t('over');
  });
  $$('[data-tk=clock]').forEach(e => (e.textContent = hm(nowMins())));
  const bar = $('[data-tk=bar]');
  if (bar && c.cur) bar.style.width = Math.min(100, Math.max(0, (c.elapsed / ((+c.cur.min || 1) * 60)) * 100)) + '%';
  const pk = $('.proj-pick');
  if (pk && teachPickAt && Date.now() - teachPickAt > 12000) pk.remove();
  /* once per phase, also when the tablet slept or the browser slowed the timer down and second 0 was skipped */
  if (c.cur && +c.cur.min && c.left <= 0 && c.left > -60 && teachRang !== l.id + l.live?.phaseStart) {
    teachRang = l.id + l.live?.phaseStart;
    try {
      navigator.vibrate?.(200);
    } catch {}
    toast(t('Time for the next phase: {p}', { p: c.ph[c.i + 1]?.title || t('End of the lesson') }));
  }
}

PAGES.teach = {
  title: () => t('Teach mode'),
  render(root, [id]) {
    const l = teachLesson(id);
    if (!l) {
      root.innerHTML = `<div class="card">${emptyState('book', t('Lesson not found'), '')}</div>`;
      return;
    }
    if (teachPickIn !== l.id) teachPick = null;
    const c = classOf(l.classId);
    const sts = nonTeaching(c) ? [] : lessonStudents(l);
    const { ph, i, cur } = teachClock(l);
    const att = l.attendance || {};
    const part = l.participation || {};
    const absentN = sts.filter(s => att[s.id] === 'absent' || att[s.id] === 'excused').length;
    const lateN = sts.filter(s => att[s.id] === 'late').length;
    const prev = previousLesson(l);
    const files = filesOf('lesson:' + l.id);
    const goal = l.goal || (l.objList || [])[0]?.text || mdPlain(l.objectives || '', 160) || '';
    let t0 = mins(l.start);
    const timeline = ph
      .map((p, k) => {
        const a = t0;
        t0 += +p.min || 0;
        return `<button class="tl-step ${k < i ? 'done' : k === i ? 'on' : ''}" data-a="teachPhase" data-i="${k}"><span class="tl-time">${hm(a)}</span><span class="tl-title">${esc(p.title || t('Phase {n}', { n: k + 1 }))}</span><span class="tl-min">${p.min ? p.min + "'" : ''}</span></button>`;
      })
      .join('');
    const chip = s => {
      const a = att[s.id] || '';
      const n = part[s.id] || 0;
      return `<div class="stu-chip ${a} ${teachPick === s.id ? 'picked' : ''}"><button class="stu-name" data-a="teachAtt" data-id="${s.id}" title="${t('Tap: present → absent → late')}"><span class="ellipsis">${esc(s.name)}</span>${a ? `<small>${a === 'absent' ? t('Absent') : a === 'late' ? t('Late') : t('Excused')}</small>` : ''}</button><div class="stu-part"><button data-a="teachPart" data-id="${s.id}" data-d="-1" aria-label="−">${icon('minus', 'sm')}</button><span class="${n > 0 ? 'pos' : n < 0 ? 'neg' : ''}">${n > 0 ? '+' + n : n || '·'}</span><button data-a="teachPart" data-id="${s.id}" data-d="1" aria-label="+">${icon('plus', 'sm')}</button></div></div>`;
    };

    root.innerHTML = `
      <div class="teach-top">
        <button class="btn ghost" data-a="teachExit">${icon('left', 'sm')}<span class="hide-xs">${t('Leave')}</span></button>
        <div class="grow" style="min-width:0"><div class="row gap-4" style="min-width:0">${classTag(l.classId)}<strong class="ellipsis">${esc(l.topic || t('Lesson'))}</strong></div><div class="faint" style="font-size:12.5px">${l.start}–${l.end}${occGroup(l) ? ' · ' + groupLabel(occGroup(l)) : ''}${l.room ? ' · ' + esc(l.room) : ''} <span class="hide-xs"> · <span data-tk="clock">${hm(nowMins())}</span></span></div></div>
        <div class="teach-left"><small>${t('Lesson ends in')}</small><strong data-tk="lesson">—</strong></div>
        <button class="btn" data-a="teachProjector" title="${t('Projector view')} (P)">${icon('max', 'sm')}<span class="hide-xs">${t('Projector')}</span></button>
        <button class="btn primary" data-a="teachEnd">${icon('check', 'sm')}<span class="hide-xs">${t('End lesson')}</span></button>
      </div>
      <div class="teach-grid" data-drop="lesson:${l.id}">
        <div class="stack gap-16">
          <div class="card teach-phase" style="order:1">
            ${
              cur
                ? `<div class="row between wrap gap-8"><span class="eyebrow">${t('Phase {n} of {m}', { n: i + 1, m: ph.length })}${cur.social ? ' · ' + esc((SOCIAL().find(x => x[0] === cur.social) || [])[1] || '') : ''}</span><div class="row"><button class="btn sm" data-a="teachStep" data-d="-1" ${i === 0 ? 'disabled' : ''}>${icon('left', 'sm')}</button><button class="btn sm" data-a="teachRestart" title="${t('Restart phase timer')}">${icon('reset', 'sm')}</button><button class="btn sm primary" data-a="teachStep" data-d="1" ${i >= ph.length - 1 ? 'disabled' : ''}>${t('Next phase')} ${icon('right', 'sm')}</button></div></div>
              <div class="teach-now"><h2>${esc(cur.title || t('Phase {n}', { n: i + 1 }))}</h2><div class="teach-count" data-tk="phase">—</div></div>
              <div class="progress thin"><span data-tk="bar" style="width:0"></span></div>
              <div class="grid c2 mt-16 teach-do">${cur.teacher ? `<div><div class="eyebrow">${t('Teacher does')}</div><div>${esc(cur.teacher)}</div></div>` : ''}${cur.students ? `<div><div class="eyebrow">${t('Students do')}</div><div>${esc(cur.students)}</div></div>` : ''}${cur.support ? `<div><div class="eyebrow">${t('Material')}</div><div>${esc(cur.support)}</div></div>` : ''}</div>`
                : `<div class="eyebrow">${t('No phases planned')}</div><div class="teach-now"><h2>${esc(l.topic || t('Lesson'))}</h2><div class="teach-count" data-tk="lesson">—</div></div><p class="faint">${t('Add phases in the lesson plan to get a timer for each step.')}</p><button class="btn sm" data-a="openLesson" data-id="${l.id}">${icon('edit', 'sm')}${t('Edit the plan')}</button>`
            }
          </div>
          ${ph.length > 1 ? `<div class="teach-tl" style="order:2">${timeline}</div>` : ''}
          ${
            goal || prev?.after?.reprise || prev?.homework || (l.questions || []).length || l.bis
              ? `<div class="card" style="order:4"><div class="card-body stack gap-12">
            ${goal ? `<div><div class="eyebrow">${t('Goal')}</div><div>${esc(goal)}</div></div>` : ''}
            ${prev?.after?.reprise ? `<div><div class="eyebrow">${t('To take up from last lesson')}</div><div>${esc(prev.after.reprise)}</div></div>` : ''}
            ${prev?.homework ? `<div><div class="eyebrow">${t('Homework to check')}</div><div>${esc(mdPlain(prev.homework, 200))}</div></div>` : ''}
            ${(l.questions || []).length ? `<details><summary class="eyebrow click">${t('Prepared questions')} (${l.questions.length})</summary>${l.questions.map(q => `<div class="mt-8"><strong>${esc(q.q || '')}</strong>${q.a ? `<div class="faint">→ ${esc(q.a)}</div>` : ''}</div>`).join('')}</details>` : ''}
            ${(l.hints || []).length ? `<details><summary class="eyebrow click">${t('Graduated hints')} (${l.hints.length})</summary>${l.hints.map((h, k) => `<div class="mt-8">${k + 1}. ${esc(h.text || '')}</div>`).join('')}</details>` : ''}
            ${l.bis ? `<details><summary class="eyebrow click">${t('Extra task for fast students')}</summary><div class="mt-8">${esc(l.bis)}</div></details>` : ''}
          </div></div>`
              : ''
          }
          <div class="card" style="order:6"><div class="card-head"><h3>${icon('note', 'sm')}${t('Quick notes')}</h3><span class="sub">${t('Saved in the lesson')}</span></div><div class="card-body"><textarea rows="3" data-i="teachNote" data-key="teachNote" placeholder="${t('Who needed help, what to repeat, ideas…')}">${esc(l.notes || '')}</textarea></div></div>
        </div>
        <div class="stack gap-16">
          ${
            sts.length
              ? `<div class="card" style="order:3"><div class="card-head"><h3>${icon('users', 'sm')}${t('Class')}</h3><span class="sub">${t('{n} present', { n: sts.length - absentN })}${absentN ? ' · ' + t('{n} absent', { n: absentN }) : ''}${lateN ? ' · ' + t('{n} late', { n: lateN }) : ''}</span></div>
            <div class="card-body">
              <div class="row wrap mb-12"><button class="btn primary" data-a="teachPick">${icon('dice', 'sm')}${t('Random student')}</button>${teachPick ? `<span class="pick-banner">${esc(studentOf(teachPick).name)}</span>` : ''}<span class="spacer"></span>${absentN || lateN ? `<button class="btn sm ghost" data-a="teachAllPresent">${t('Everyone present')}</button>` : ''}</div>
              <div class="stu-grid">${sts.map(chip).join('')}</div>
              <p class="faint mt-8" style="font-size:12px">${t('Tap a name to mark absent or late. +/− notes participation.')}</p>
            </div></div>`
              : ''
          }
          ${
            files.length || l.homework || l.resources
              ? `<div class="card" style="order:5"><div class="card-body stack gap-12">
            ${files.length ? `<div><div class="eyebrow">${t('Files')}</div><div class="stack gap-4 mt-8">${files.map(f => `<button class="list-row click" data-a="viewFile" data-id="${f.id}" style="text-align:left">${icon('file', 'sm')}<span class="grow ellipsis">${esc(f.name)}</span>${icon('eye', 'sm')}</button>`).join('')}</div></div>` : ''}
            ${l.resources ? `<div><div class="eyebrow">${t('Materials & resources')}</div><div>${esc(l.resources)}</div></div>` : ''}
            ${l.homework ? `<div><div class="eyebrow">${t('Homework')}</div><div>${esc(l.homework)}</div></div>` : ''}
          </div></div>`
              : ''
          }
        </div>
      </div>
      ${projOn ? projectorHtml(l) : ''}`;
    teachUpdateTimers();
    clearInterval(teachTick);
    teachTick = setInterval(() => {
      if (route.page !== 'teach') {
        clearInterval(teachTick);
        teachTick = null;
        return;
      }
      teachUpdateTimers();
    }, 1000);
  },
};

function projectorHtml(l) {
  const { cur, ph, i } = teachClock(l);
  const goal = l.goal || (l.objList || [])[0]?.text || '';
  const last = i >= ph.length - 1;
  return `<div class="projector" data-a="noop">
    <button class="icon-btn proj-x" data-a="teachProjector" aria-label="${t('Close')}">${icon('x')}</button>
    <div class="proj-head"><span>${esc(occName(l))}</span><span data-tk="clock">${hm(nowMins())}</span></div>
    <div class="proj-main">
      ${goal ? `<div class="proj-goal">${esc(goal)}</div>` : `<div class="proj-goal">${esc(l.topic || '')}</div>`}
      ${cur ? `<div class="proj-phase">${esc(cur.title || '')}</div>${cur.students ? `<div class="proj-do">${esc(cur.students)}</div>` : ''}<div class="proj-count" data-tk="phase">—</div>` : `<div class="proj-count" data-tk="lesson">—</div>`}
      ${teachPick && Date.now() - teachPickAt < 12000 ? `<div class="proj-pick">${esc(studentOf(teachPick).name)}</div>` : ''}
      ${last && l.homework ? `<div class="proj-hw"><small>${t('Homework')}</small>${esc(l.homework)}</div>` : ''}
    </div>
    ${TOUCH_ONLY ? '' : `<div class="proj-foot">${t('Space: random student · → next phase · Esc: close')}</div>`}
  </div>`;
}

const teachL = () => {
  const l = teachLesson(route.args[0]);
  if (l && !l.live) l.live = { started: Date.now(), phase: 0, phaseStart: Date.now() };
  return l;
};

A.noop = () => {};

A.teachPhase = el => {
  const l = teachL();
  l.live.phase = +el.dataset.i;
  l.live.phaseStart = Date.now();
  commit();
};

A.teachStep = el => {
  const l = teachL();
  const n = teachClock(l).ph.length;
  l.live.phase = Math.max(0, Math.min(n - 1, (l.live.phase || 0) + +el.dataset.d));
  l.live.phaseStart = Date.now();
  commit();
};

A.teachRestart = () => {
  const l = teachL();
  l.live.phaseStart = Date.now();
  commit();
};

A.teachAtt = el => {
  const l = teachL();
  l.attendance ||= {};
  const cyc = { '': 'absent', absent: 'late', late: '', excused: '' };
  const v = cyc[l.attendance[el.dataset.id] || ''];
  if (v) l.attendance[el.dataset.id] = v;
  else delete l.attendance[el.dataset.id];
  commit();
};

A.teachAllPresent = () => {
  const l = teachL();
  l.attendance = {};
  commit();
};

A.teachPart = el => {
  const l = teachL();
  l.participation ||= {};
  const v = (l.participation[el.dataset.id] || 0) + +el.dataset.d;
  if (v) l.participation[el.dataset.id] = v;
  else delete l.participation[el.dataset.id];
  commit();
};

A.teachPick = () => {
  const l = teachL();
  const cid = l.classId;
  const att = l.attendance || {};
  const pool = lessonStudents(l).filter(s => !['absent', 'excused'].includes(att[s.id]));
  if (!pool.length) return;
  let hist = (S.pickerHistory[cid] || []).filter(id => pool.some(s => s.id === id));
  let left = pool.filter(s => !hist.includes(s.id));
  if (!left.length) {
    hist = [];
    left = pool;
  }
  const pick = left[Math.floor(Math.random() * left.length)];
  S.pickerHistory[cid] = [...hist, pick.id];
  teachPick = pick.id;
  teachPickIn = l.id;
  teachPickAt = Date.now();
  commit();
};

const teachNoteSave = debounce(() => commit({ render: false }), 400);

I.teachNote = el => {
  const l = teachL();
  if (!l) return;
  l.notes = el.value;
  flags.dirty = true;
  teachNoteSave();
}; // kept at once: leaving or picking a student right after typing loses nothing

A.teachProjector = () => {
  projOn = !projOn;
  rerender();
  try {
    if (projOn && !document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (!projOn && document.fullscreenElement) document.exitFullscreen?.();
  } catch {}
};

A.teachExit = () => {
  projOn = false;
  teachPick = null;
  go('today');
  toast(t('Teach mode paused — resume it from Today.'));
};

A.teachEnd = () => closeLessonForm(teachL());

/* Close a lesson: done + homework + after-lesson notes + year plan */
function closeLessonForm(l, after) {
  if (!l) return;
  const pi = planItemOn(l.classId, l.date) || (l.planItemId && planFor(l.classId)?.items?.find(x => x.id === l.planItemId));
  formModal({
    draftKey: 'close:' + l.id,
    title: t('Close the lesson'),
    sub: `${esc(classOf(l.classId).name)} · ${fmtShort(l.date)}${l.topic ? ' · ' + esc(l.topic) : ''}`,
    value: {
      topic: l.topic || '',
      homework: l.homework || '',
      worked: l.after?.worked || '',
      change: l.after?.change || '',
      reprise: l.after?.reprise || '',
      follow: l.after?.follow || followFromParticipation(l),
      plan: !!pi && !pi.done,
    },
    fields: [
      { k: 'topic', label: t('What was covered'), span: true },
      { k: 'homework', label: t('Homework given'), type: 'textarea', rows: 2, span: true },
      {
        k: 'reprise',
        label: t('To take up next lesson (reprise)'),
        type: 'textarea',
        rows: 2,
        span: true,
        hint: t('Shown automatically in the next lesson of this class.'),
      },
      { k: 'worked', label: t('What worked'), type: 'textarea', rows: 2 },
      { k: 'change', label: t('What to change'), type: 'textarea', rows: 2 },
      { k: 'follow', label: t('Students to follow'), type: 'textarea', rows: 2, span: true },
      ...(pi ? [{ k: 'plan', label: t('Tick “{x}” in the year plan', { x: pi.topic }), type: 'check', span: true }] : []),
    ],
    submit: t('Lesson done'),
    onSave: d => {
      l.topic = d.topic;
      l.homework = d.homework;
      l.after = { ...(l.after || {}), worked: d.worked, change: d.change, reprise: d.reprise, follow: d.follow };
      l.status = 'done';
      l.updated = new Date().toISOString();
      if (l.live) {
        l.taught = { started: l.live.started, ended: Date.now() };
        delete l.live;
      }
      if (pi && d.plan) pi.done = true;
      projOn = false;
      teachPick = null;
      commit();
      toast(t('Lesson closed'));
      if (route.page === 'teach') go('today');
      after && after();
    },
  });
}

function followFromParticipation(l) {
  const n = l.participation || {};
  const att = l.attendance || {};
  const low = Object.entries(n)
    .filter(([, v]) => v < 0)
    .map(([k]) => studentOf(k).name);
  const late = Object.entries(att)
    .filter(([, v]) => v === 'late')
    .map(([k]) => studentOf(k).name + ' (' + t('Late').toLowerCase() + ')');
  return [...low, ...late].join(', ');
}

document.addEventListener('keydown', e => {
  if (route.page !== 'teach' || modalStack.length || ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.ctrlKey || e.metaKey || e.altKey || !teachLesson(route.args[0])) return; // Ctrl P prints, it does not open the projector
  if (e.code === 'Space') {
    e.preventDefault();
    A.teachPick();
  } else if (e.key === 'ArrowRight') A.teachStep({ dataset: { d: 1 } });
  else if (e.key === 'ArrowLeft') A.teachStep({ dataset: { d: -1 } });
  else if (e.key === 'p' || e.key === 'P') A.teachProjector();
  else if (e.key === 'Escape' && projOn) A.teachProjector();
});

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && projOn && route.page === 'teach') {
    projOn = false;
    rerender();
  }
});
