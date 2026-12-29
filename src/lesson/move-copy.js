/* Two windows: “this lesson does not take place” (move it and the following ones back) and “copy to another class or group” */

const groupTag = (cid, g) => classOf(cid).name + (g ? ' · ' + groupShort(g) : '');

/* ---------- cancelled ---------- */
A.moveBack = el => {
  const x = strandedLessons().find(s => s.classId === el.dataset.c && s.date === el.dataset.d && s.group === (el.dataset.g || ''));
  if (x) openMoveBack(x);
};

function openMoveBack(x) {
  const { moves, left } = planMoveBack(x);
  const exam = S.exams.find(e => e.classId === x.classId && e.date === x.date && !e.archived);
  const name = m => esc(m.lesson?.topic || m.item?.topic || t('Lesson'));
  const row = m =>
    `<div class="list-row"><div class="grow"><div class="title ellipsis">${name(m)}</div><div class="sub">${fmtDay(m.from)} → <strong>${fmtDay(m.to.date)}</strong> · ${m.to.start}</div></div></div>`;
  const m = modal({
    title: t('This lesson does not take place'),
    sub: `${esc(groupTag(x.classId, x.group))} · ${fmtLong(x.date)}`,
    size: 'md',
    body: `${
      moves.length
        ? `<p class="muted" style="margin-top:0">${moves.length === 1 ? t('The next lesson is still free: only this one moves.') : t('This lesson and the following ones move on by one, until the next free lesson. The year plan moves with them; tests and observed lessons stay where they are.')}</p>
      <div class="card"><div class="list">${moves.slice(0, 7).map(row).join('')}${moves.length > 7 ? `<div class="list-row faint">${t('+{n} more', { n: moves.length - 7 })}</div>` : ''}</div></div>`
        : `<p class="muted" style="margin-top:0">${t('There is no lesson left in this school year for it.')}</p>`
    }
      ${left.length && moves.length ? `<div class="callout warn mt-12">${icon('alert', 'sm')}<div>${t('No free lesson until the end of the year: {x} loses its date.', { x: `“${left.map(name).join('”, “')}”` })}</div></div>` : ''}
      ${exam ? `<div class="callout warn mt-12">${icon('flag', 'sm')}<div class="grow">${t('The test “{x}” was on this day.', { x: esc(exam.title) })}</div><button class="btn sm" data-exam>${t('New date')}</button></div>` : ''}`,
    foot: `<button class="btn" data-skip>${t('Leave it out')}</button><span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button>${moves.length ? `<button class="btn primary" data-ok>${moves.length === 1 ? t('Move') : t('Move {n} lessons', { n: moves.length })}</button>` : ''}`,
  });
  const btn = (k, fn) => $(`[data-${k}]`, m.root)?.addEventListener('click', fn);
  btn('exam', () => {
    m.close();
    openExamForm(exam.id);
  });
  btn('skip', () => {
    m.close();
    withUndo(t('Left out'), () => [...x.lessons, ...x.items].forEach(o => (o.noMove = true)));
  });
  btn('ok', () => {
    m.close('ok');
    withUndo(
      moves.length === 1 ? t('Lesson moved to {d}', { d: fmtDay(moves[0].to.date) }) : t('{n} lessons moved', { n: moves.length }),
      () => moveLessonsBack(x),
    );
  });
}

/* from the menu of a lesson: mark it as cancelled, then ask what happens with its content */
function cancelLesson(l) {
  if (!l) return;
  withUndo(t('Marked as cancelled'), () => {
    if (l.virtual) l = materialize(l);
    l.status = 'cancelled';
    delete l.noMove;
  });
  const x = strandedLessons().find(s => s.lessons.includes(l) || (s.classId === l.classId && s.date === l.date && s.group === occGroup(l)));
  if (x) openMoveBack(x);
}

/* in the list of things to do: lessons whose content needs a new day */
function strandedHtml() {
  const list = strandedLessons();
  if (!list.length) return '';
  return `<div class="todo-head late">${t('Cancelled lessons')}<span>${list.length}</span></div><div class="list">${list
    .slice(0, 4)
    .map(
      x =>
        `<button class="list-row" data-a="moveBack" data-c="${x.classId}" data-d="${x.date}" data-g="${esc(x.group)}"><span class="bar" style="background:${esc(classOf(x.classId).color)}"></span><div class="grow"><div class="title ellipsis">${esc(groupTag(x.classId, x.group))} · ${fmtDay(x.date)}</div><div class="sub ellipsis">${t('“{x}” needs another lesson', { x: esc(x.topic || t('Lesson')) })}</div></div><span class="btn sm">${t('Move')}</span></button>`,
    )
    .join('')}</div>`;
}

/* ---------- copy ---------- */
/* classes and groups that are taught the same: the other group first, then classes of the same programme or level */
function copyTargets(base) {
  const all = teachingClasses().flatMap(c => {
    const g = classGroups(c.id);
    return (g.length ? g : ['']).map(x => ({ cid: c.id, g: x }));
  });
  const prog = programmeFor(classOf(base.classId))?.id,
    level = (classOf(base.classId).name.match(/^\d+\s*[A-Z]/i) || [''])[0].toUpperCase();
  const own = occGroup(base);
  const near = x => {
    if (x.cid === base.classId) return x.g !== own || !x.g ? 0 : 3;
    if (prog && programmeFor(classOf(x.cid))?.id === prog) return 1;
    return level && classOf(x.cid).name.toUpperCase().startsWith(level) ? 2 : 4;
  };
  return all.map(x => ({ ...x, near: near(x) })).sort((a, b) => a.near - b.near);
}

/* the next lessons of a class or group after this one */
function nextLessonsOf(cid, g, from, skipId, max = 8) {
  const out = [];
  for (let d = from, i = 0; i < 90 && out.length < max; i++, d = addDaysISO(d, 1))
    occurrencesOn(d).forEach(o => {
      if (o.classId === cid && sameGroup(o, g) && o.id !== skipId && !['cancelled', 'done'].includes(o.status) && !isFixedLesson(o))
        out.push(o);
    });
  return out.slice(0, max);
}

function openCopyLesson(lesson, srcId) {
  const from = lesson.date > todayISO() ? lesson.date : todayISO();
  const rows = copyTargets(lesson)
    .map(x => ({ ...x, list: nextLessonsOf(x.cid, x.g, x.cid === lesson.classId ? addDaysISO(lesson.date, 1) : from, srcId) }))
    .filter(x => x.list.length);
  if (!rows.length) return void toast(t('No other lessons found.'));
  const free = l => !isPrepared(l);
  const row = (x, i) => {
    const pick = Math.max(0, x.list.findIndex(free));
    return `<div class="list-row copy-row"><input type="checkbox" data-row="${i}" id="cp${i}" ${x.near <= 1 && i === 0 ? 'checked' : ''}><label class="grow" for="cp${i}"><strong>${esc(groupTag(x.cid, x.g))}</strong></label><select data-day="${i}" aria-label="${t('Date')}">${x.list
      .map(
        (o, j) =>
          `<option value="${j}" ${j === pick ? 'selected' : ''}>${fmtDay(o.date)} · ${o.start}${free(o) ? '' : ' · ' + esc(crShort(o.topic || t('prepared'), 24))}</option>`,
      )
      .join('')}</select></div>`;
  };
  const m = modal({
    title: t('Copy to another class or group'),
    sub: esc(lesson.topic || t('Lesson')),
    size: 'md',
    body: `<p class="muted" style="margin-top:0">${t('Plan, F11 and files are copied; attendance and notes are not. A name behind a day means that something is already planned there: it is replaced.')}</p><div class="card"><div class="list">${rows.map(row).join('')}</div></div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Copy')}</button>`,
  });
  const ok = $('[data-ok]', m.root);
  const upd = () => (ok.disabled = !$('[data-row]:checked', m.root));
  m.root.addEventListener('change', e => {
    if (e.target.dataset.day) $(`[data-row="${e.target.dataset.day}"]`, m.root).checked = true;
    upd();
  });
  upd();
  ok.onclick = async () => {
    const to = $$('[data-row]:checked', m.root).map(c => rows[+c.dataset.row].list[+$(`[data-day="${c.dataset.row}"]`, m.root).value]);
    m.close('ok');
    syncStamp();
    for (const o of to) await copyLessonTo(lesson, o, srcId);
    commit();
    toastUndo(
      to.length === 1
        ? t('Copied to {c}', { c: `${occName(to[0])}, ${fmtDay(to[0].date)}` })
        : t('Copied to {n} lessons', { n: to.length }),
    );
  };
}
