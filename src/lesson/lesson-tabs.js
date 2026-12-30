/* The lesson editor: the tabs “Check” and “Attendance” */

/* the plan against the rules of your tutor; checked = the ticks of your own checklist (a Set) */
function drawLessonCheck(box, lesson, checked, openActions) {
  const res = checkPlan(lesson);
  const rules = S.feedbackRules.filter(r => r.active !== false && !r.auto);
  box.innerHTML = `
    <div class="grid c2"><div><div class="section-title" style="margin-top:0">${t('Automatic checks')}</div><div class="card"><div class="list">${res.map(x => `<div class="list-row" style="min-height:44px"><span style="color:${x.ok ? 'var(--ok-text)' : x.level === 'info' ? 'var(--text-3)' : 'var(--warn-text)'}">${icon(x.ok ? 'checkcircle' : 'alert', 'sm')}</span><div class="grow"><div class="title" style="font-weight:550">${esc(x.label)}</div>${!x.ok && x.detail ? `<div class="sub">${esc(x.detail)}</div>` : ''}</div></div>`).join('')}</div></div></div>
    <div><div class="section-title" style="margin-top:0">${t('Your feedback checklist')}</div><div class="card"><div class="list">${rules.map(r => `<label class="list-row" style="cursor:pointer;min-height:44px"><input type="checkbox" data-chk="${r.id}" ${checked.has(r.id) ? 'checked' : ''}><div class="grow"><div style="font-size:13.5px">${esc(ruleText(r))}</div><div class="sub">${esc((RULE_CATS().find(c => c[0] === r.cat) || ['', ''])[1])}${r.source ? ' · ' + esc(r.source) : ''}</div></div></label>`).join('') || `<div class="empty sm">${t('No manual rules')}</div>`}</div></div>
    ${openActions.length ? `<div class="section-title">${t('Open action points')}</div><div class="card"><div class="list">${openActions.map(a => `<div class="list-row"><span class="faint">${icon('target', 'sm')}</span><div class="grow">${esc(a.action.text)}<div class="sub">${esc(a.item.title)}</div></div></div>`).join('')}</div></div>` : ''}</div></div>`;
  $$('[data-chk]', box).forEach(
    cb =>
      (cb.onchange = () => {
        if (cb.checked) checked.add(cb.dataset.chk);
        else checked.delete(cb.dataset.chk);
      }),
  );
}

/* att = { student id: 'absent' | 'late' | 'excused' }, changed in place */
function drawLessonAttendance(box, cid, group, att) {
  const g = classGroups(cid).length ? group || '' : '';
  const redraw = () => drawLessonAttendance(box, cid, group, att);
  const sts = groupStudents(cid, g);
  const opts = [
    ['', t('Present'), '✓'],
    ['absent', t('Absent'), 'A'],
    ['late', t('Late'), 'L'],
    ['excused', t('Excused'), 'E'],
  ]; // phone: ✓ A L E, the letters of the attendance table
  const nAbs = sts.filter(s => ['absent', 'excused'].includes(att[s.id])).length;
  box.innerHTML = sts.length
    ? `<div class="row between mb-12"><div class="muted">${t('{p} present · {a} absent', { p: sts.length - nAbs, a: nAbs })}</div><button type="button" class="btn sm" data-att-all>${t('All present')}</button></div><div class="faint mb-8 att-key">${opts.map(([, l, sh]) => `${sh} ${l}`).join(' · ')}</div><div class="list card">${sts.map(s => `<div class="list-row"><span class="avatar sm" style="background:${hashColor(s.name)};color:#fff">${esc(initials(s.name))}</span><div class="grow title">${esc(s.name)}</div><div class="seg att-seg">${opts.map(([k, l, sh]) => `<button type="button" class="${(att[s.id] || '') === k ? 'on' : ''}" data-att="${s.id}" data-v="${k}"><span class="lg">${esc(l)}</span><span class="sm">${sh}</span></button>`).join('')}</div></div>`).join('')}</div>`
    : emptyState(
        'users',
        t('No students in this class yet.'),
        '',
        `<button type="button" class="btn sm" data-a="go" data-to="class/${cid}/students">${t('Add students')}</button>`,
      );
  $$('[data-att]', box).forEach(
    b =>
      (b.onclick = () => {
        if (b.dataset.v) att[b.dataset.att] = b.dataset.v;
        else delete att[b.dataset.att];
        redraw();
      }),
  );
  const all = $('[data-att-all]', box);
  if (all)
    all.onclick = () => {
      Object.keys(att).forEach(k => delete att[k]);
      redraw();
    };
}
