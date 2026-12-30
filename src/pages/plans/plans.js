/* Year plans: the page */
const KINDS = () => [
  ['lesson', t('Lesson')],
  ['test', t('Test')],
  ['project', t('Project')],
  ['revision', t('Revision')],
];

const kindBadge = k =>
  k && k !== 'lesson' ? `<span class="badge kind-${k}">${esc((KINDS().find(x => x[0] === k) || ['', k])[1])}</span>` : '';

function planFor(cid) {
  return S.plans.find(p => p.classId === cid) || null;
}

PAGES.plans = {
  title: () => t('Year plans'),
  render(root, [cidArg]) {
    const tc = teachingClasses();
    if (!tc.length) {
      root.innerHTML = `<div class="card">${emptyState('map', t('No classes yet'), '', `<button class="btn primary" data-a="newClass">${icon('plus', 'sm')}${t('New class')}</button>`)}</div>`;
      return;
    }
    const cid = tc.some(c => c.id === cidArg) ? cidArg : S.plans.find(p => tc.some(c => c.id === p.classId))?.classId || tc[0].id;
    const c = classOf(cid);
    const plan = planFor(cid);
    const y = getActiveYear();
    const today = todayISO();
    const picker = `<div class="toolbar mb-16"><div class="row wrap gap-4">${tc
      .map(x => {
        const p = planFor(x.id);
        const pr = p ? planProgress(p) : null;
        return `<a class="chip ${x.id === cid ? 'on' : ''}" href="#/plans/${x.id}"><span class="dot" style="background:${esc(x.color)}"></span>${esc(x.name)}${pr ? ` <span class="faint">${pr.pct}%</span>` : ''}</a>`;
      })
      .join('')}</div></div>`;
    if (!plan) {
      root.innerHTML =
        picker +
        `<div class="card">${emptyState('map', t('No year plan for {c} yet', { c: esc(c.name) }), t('Import your plan (.md, Excel or CSV), paste it, or build it from your timetable — every lesson date of the year is filled in for you.'), `<div class="row wrap" style="justify-content:center"><button class="btn primary" data-a="planImport" data-id="${cid}">${icon('upload', 'sm')}${t('Import file')}</button><button class="btn" data-a="planPaste" data-id="${cid}">${icon('copy', 'sm')}${t('Paste text')}</button><button class="btn" data-a="planGenerate" data-id="${cid}">${icon('calendar', 'sm')}${t('Build from timetable')}</button></div>`)}</div>`;
      return;
    }
    const pr = planProgress(plan);
    const items = (plan.items || []).slice().sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
    const remainingLessons = y.end >= today ? lessonDates(cid, today > y.start ? today : y.start, y.end).length : 0;
    const remainingItems = items.filter(i => !i.done && (!i.date || i.date >= today)).length + pr.behind;
    const undated = items.filter(i => !i.date && !i.done).length;
    const capOk = remainingLessons >= remainingItems;
    const periods = yearPeriods(y, c.periodType);
    let lastPer = null,
      todayMarked = false;
    const rows = items
      .map(it => {
        const per = it.date ? periods.find(p => it.date >= p.start && it.date <= p.end)?.key || '' : '';
        let sep = '';
        if (per && per !== lastPer) {
          sep = `<tr class="pl-sep"><td colspan="7" style="background:var(--surface-2);font-weight:700;font-size:12px;color:var(--text-2)">${per}</td></tr>`;
          lastPer = per;
        }
        const isToday = !todayMarked && it.date && it.date >= today;
        if (isToday) todayMarked = true;
        const occ = it.date ? occurrencesOn(it.date).find(o => o.classId === cid) : null;
        const off = it.date && !dayInfo(it.date).school;
        const cls = [it.done ? 'done' : '', it.date && it.date < today && !it.done ? 'past-open' : '', isToday ? 'today-row' : ''].join(
          ' ',
        );
        return (
          sep +
          `<tr class="${cls} pl-row" data-item="${it.id}" data-entry="plan:${it.id}" data-drag-row data-drop="plan:${it.id}" ${pickAttr('plan', it.id)}><td class="center" style="width:40px"><input type="checkbox" ${it.done ? 'checked' : ''} data-pi-done="${it.id}" aria-label="${t('Done')}"></td>
        <td style="width:150px"><input type="date" class="pdate" aria-label="${t('Date')}" value="${it.date || ''}" data-pi-date="${it.id}">${off ? `<div style="font-size:11px;color:var(--danger-text)">${icon('alert', 'sm')} ${t('no school')}</div>` : ''}</td>
        <td class="hide-xs faint" style="width:56px">${it.date ? t('W{n}', { n: isoWeek(it.date) }) : ''}</td>
        <td><input class="topic" aria-label="${t('Topic')}" value="${esc(it.topic)}" data-pi-topic="${it.id}" data-key="pt:${it.id}">${it.notes ? `<div class="faint ellipsis" style="font-size:11.5px;padding-left:6px">${esc(it.notes)}</div>` : ''}</td>
        <td style="width:100px">${kindBadge(it.kind)}</td>
        <td class="center hide-xs" style="width:70px">${occ ? `<button class="icon-btn sm" data-a="openLesson" data-id="${esc(occ.id)}" title="${t('Open lesson')}">${occ.virtual ? icon('circle', 'sm') : occ.status === 'done' ? `<span style="color:var(--ok-text)">${icon('checkcircle', 'sm')}</span>` : icon('book', 'sm')}</button>` : ''}</td>
        <td class="pl-end">${dragGrip('plan', it.id)}<button class="icon-btn sm" data-a="planItemMenu" data-id="${it.id}" data-cid="${cid}">${icon('more', 'sm')}</button></td></tr>`
        );
      })
      .join('');
    root.innerHTML =
      picker +
      `
      <div class="page-head"><div><h2>${esc(c.name)} — ${esc(plan.title || t('Year plan'))}</h2><p class="intro">${t('Tick topics as you teach them. The line in the bar shows where you should be today.')}</p></div>
        <div class="toolbar"><button class="btn" data-a="planMore" data-id="${cid}">${icon('more', 'sm')}<span class="hide-xs">${t('Actions')}</span></button>${items.length ? pickButton('plan') : ''}<button class="btn primary" data-a="planAddItem" data-id="${cid}">${icon('plus', 'sm')}${t('Topic')}</button></div></div>
      <div class="grid c4 mb-16">
        <div class="card kpi"><span class="label">${t('Progress')}</span><span class="value">${pr.pct}%</span><div class="progress mt-8"><span style="width:${pr.pct}%"></span><i class="marker" style="left:${pr.expectedPct}%"></i></div></div>
        <div class="card kpi"><span class="label">${t('Done')}</span><span class="value">${pr.done} / ${pr.total}</span><span class="meta">${t('topics')}</span></div>
        <div class="card kpi"><span class="label">${t('Behind schedule')}</span><span class="value" style="${pr.behind ? 'color:var(--warn-text)' : 'color:var(--ok-text)'}">${pr.behind}</span><span class="meta">${pr.behind ? t('past dates not ticked') : t('on track')}</span></div>
        <div class="card kpi"><span class="label">${t('Lessons left / topics left')}</span><span class="value" style="${capOk ? '' : 'color:var(--danger-text)'}">${remainingLessons} / ${remainingItems}</span><span class="meta">${S.timetable.some(s => s.classId === cid) ? (capOk ? t('enough time') : t('{n} lessons short', { n: remainingItems - remainingLessons })) : t('add timetable for this')}</span></div>
      </div>
      ${pr.behind ? `<div class="callout warn mb-12">${icon('alert', 'sm')}<div class="grow">${t('{n} topics with past dates are not ticked. Tick them if done, or shift the plan.', { n: pr.behind })}</div><button class="btn sm" data-a="planShift" data-id="${cid}">${t('Shift plan…')}</button></div>` : ''}
      ${undated > 2 && remainingLessons ? `<div class="callout mb-12">${icon('calendar', 'sm')}<div class="grow">${t('{n} topics have no date yet.', { n: undated })}</div><button class="btn sm primary" data-a="planUndated" data-id="${cid}">${t('Put them onto the lessons')}</button></div>` : ''}
      <div class="table-wrap"><table class="table plan-table"><thead><tr><th class="center">✓</th><th>${t('Date')}</th><th class="hide-xs">${t('Week')}</th><th>${t('Topic')}</th><th>${t('Type')}</th><th class="center hide-xs">${t('Lesson')}</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="7">${emptyState('map', t('Empty plan'))}</td></tr>`}</tbody></table></div>
      ${plan.md ? `<details class="mt-16"><summary class="btn sm ghost">${icon('file', 'sm')}${t('Original document')}</summary><div class="card pad mt-8 md">${renderMarkdown(plan.md)}</div></details>` : ''}`;
    $$('[data-pi-done]', root).forEach(
      cb =>
        (cb.onchange = () => {
          const it = plan.items.find(i => i.id === cb.dataset.piDone);
          it.done = cb.checked;
          commit();
        }),
    );
    $$('[data-pi-topic]', root).forEach(
      inp =>
        (inp.onchange = () => {
          const it = plan.items.find(i => i.id === inp.dataset.piTopic);
          it.topic = inp.value.trim();
          it.kind = it.kind === 'lesson' ? detectKind(it.topic) : it.kind;
          commit({ render: false });
        }),
    );
    $$('[data-pi-date]', root).forEach(inp => {
      /* typed by hand the date changes digit by digit: keep it, and sort the list when the field is left */
      let changed = false;
      inp.onchange = () => {
        if (inp.value && inp.value < '2000') return;
        const it = plan.items.find(i => i.id === inp.dataset.piDate);
        it.date = inp.value;
        changed = true;
        commit({ render: false });
      };
      inp.onblur = () => {
        if (changed) {
          changed = false;
          setTimeout(rerender, 0);
        }
      };
    });
  },
};
