/* Classroom tools: random student, groups */
let lastPick = null,
  groupsCache = null,
  picking = false;

TOOL_VIEWS.picker = (root, nav, cid) => {
  const sts = studentsOf(cid);
  const absent = absentToday(cid);
  const hist = S.pickerHistory[cid] || [];
  const pool = sts.filter(s => !absent.has(s.id));
  const left = pool.filter(s => !hist.includes(s.id));
  root.innerHTML =
    nav +
    `<div class="toolbar mb-16">${toolClassSelect(cid)}<span class="faint">${t('{n} of {m} still to pick this round', { n: left.length, m: pool.length })}${absent.size ? ' · ' + t('{n} absent today skipped', { n: absent.size }) : ''}</span><span class="grow"></span><button class="btn" data-a="pickReset">${icon('reset', 'sm')}${t('New round')}</button></div>
    <div class="tool-hero mb-16"><div><div class="faint mb-8">${esc(classOf(cid).name)}</div><div class="picked-name" id="pickName">${lastPick && lastPick.cid === cid ? esc(studentOf(lastPick.sid).name) : '—'}</div><button class="btn primary lg mt-24" data-a="pickOne" ${pool.length ? '' : 'disabled'}>${icon('dice')}${t('Pick a student')}</button>${TOUCH_ONLY ? '' : `<div class="faint mt-8" style="font-size:12px">${t('Space bar works too')}</div>`}</div></div>
    ${pool.length ? `<div class="row wrap gap-4">${pool.map(s => `<span class="chip" style="cursor:default;${hist.includes(s.id) ? 'opacity:.45;text-decoration:line-through' : ''}">${esc(s.name)}</span>`).join('')}</div>` : emptyState('users', t('No students in this class'))}`;
};

TOOL_VIEWS.groups = (root, nav, cid) => {
  const mode = S.settings.groupMode || 'size';
  const n = S.settings.groupN || 3;
  const absent = absentToday(cid);
  const g = groupsCache && groupsCache.cid === cid ? groupsCache.groups : null;
  root.innerHTML =
    nav +
    `<div class="toolbar mb-16">${toolClassSelect(cid)}<div class="seg"><button class="${mode === 'size' ? 'on' : ''}" data-a="grpMode" data-v="size">${t('Students per group')}</button><button class="${mode === 'count' ? 'on' : ''}" data-a="grpMode" data-v="count">${t('Number of groups')}</button></div><input type="number" min="1" max="30" value="${n}" class="select-inline" style="width:80px" data-c="grpN" aria-label="${mode === 'size' ? t('Students per group') : t('Number of groups')}"><label class="check-row"><input type="checkbox" data-c="grpSkip" ${S.settings.groupSkipAbsent !== false ? 'checked' : ''}> ${t('Skip absent ({n})', { n: absent.size })}</label><span class="grow"></span><button class="btn primary" data-a="grpMake">${icon('shuffle', 'sm')}${t('Make groups')}</button>${g ? `<button class="btn" data-a="grpCopy">${icon('copy', 'sm')}${t('Copy')}</button><button class="btn" data-a="grpFull">${icon('max', 'sm')}</button>` : ''}</div>
    ${g ? `<div class="grid auto" id="grpOut">${g.map((grp, i) => `<div class="group-card"><h4>${t('Group')} ${i + 1}</h4>${grp.map(s => `<div style="padding:3px 0;font-weight:550">${esc(s.name)}</div>`).join('')}</div>`).join('')}</div>` : `<div class="card">${emptyState('shuffle', t('Choose the size and press “Make groups”'))}</div>`}`;
};

A.pickOne = () => {
  if (picking) return; // space bar held down: one draw at a time
  const cid = toolClass;
  const absent = absentToday(cid);
  const pool = studentsOf(cid).filter(s => !absent.has(s.id));
  if (!pool.length) return;
  let hist = S.pickerHistory[cid] || [];
  let left = pool.filter(s => !hist.includes(s.id));
  if (!left.length) {
    hist = [];
    left = pool;
  }
  const pick = left[Math.floor(Math.random() * left.length)];
  const el = $('#pickName');
  let n = 0;
  picking = true;
  const spin = setInterval(() => {
    if (el) el.textContent = pool[Math.floor(Math.random() * pool.length)].name;
    if (++n > 14) {
      clearInterval(spin);
      picking = false;
      S.pickerHistory[cid] = [...hist, pick.id];
      lastPick = { cid, sid: pick.id };
      commit();
    }
  }, 55);
};

A.pickReset = () => {
  S.pickerHistory[toolClass] = [];
  lastPick = null;
  commit();
};

document.addEventListener('keydown', e => {
  if (
    e.code === 'Space' &&
    route.page === 'tools' &&
    route.args[0] === 'picker' &&
    !modalStack.length &&
    !['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
  ) {
    e.preventDefault();
    A.pickOne();
  }
});

A.grpMode = el => {
  S.settings.groupMode = el.dataset.v;
  commit();
};

C.grpN = el => {
  S.settings.groupN = clamp(+el.value || 2, 1, 30);
  commit({ render: false });
};

C.grpSkip = el => {
  S.settings.groupSkipAbsent = el.checked;
  commit({ render: false });
};

A.grpMake = () => {
  const cid = toolClass;
  const absent = S.settings.groupSkipAbsent !== false ? absentToday(cid) : new Set();
  const sts = shuffle(studentsOf(cid).filter(s => !absent.has(s.id)));
  const n = S.settings.groupN || 3;
  const count = Math.max(1, S.settings.groupMode === 'count' ? Math.min(n, sts.length) : Math.round(sts.length / n) || 1);
  const groups = Array.from({ length: count }, () => []);
  sts.forEach((s, i) => groups[i % count].push(s));
  groupsCache = { cid, groups };
  rerender();
};

A.grpCopy = () => {
  const txt = groupsCache.groups.map((g, i) => `${t('Group')} ${i + 1}: ${g.map(s => s.name).join(', ')}`).join('\n');
  copyText(txt);
};

A.grpFull = () => {
  const ov = document.createElement('div');
  ov.className = 'full-tool';
  ov.innerHTML = `<button class="icon-btn bordered" style="position:fixed;top:16px;right:16px" data-x aria-label="${t('Close')}">${icon('x')}</button><div class="grid auto" style="width:min(1200px,94vw);font-size:22px">${groupsCache.groups.map((g, i) => `<div class="group-card" style="padding:18px"><h4 style="font-size:18px">${t('Group')} ${i + 1}</h4>${g.map(s => `<div style="padding:4px 0;font-weight:600">${esc(s.name)}</div>`).join('')}</div>`).join('')}</div>`;
  document.body.appendChild(ov);
  $('[data-x]', ov).onclick = () => ov.remove();
  ov.requestFullscreen?.().catch(() => {});
};
