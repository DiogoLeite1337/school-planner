/* Classroom tools: the page. Every tool draws itself: TOOL_VIEWS.timer = (root, nav, cid) => … */
const TOOLS = () => [
  ['picker', t('Random student'), 'dice', t('Fair picking — nobody twice until everyone had a turn.')],
  ['groups', t('Group maker'), 'shuffle', t('Random groups by size or number of groups.')],
  ['timer', t('Timer'), 'timer', t('Countdown for exercises, full screen for the projector.')],
  ['seating', t('Seating plan'), 'seat', t('Arrange seats per class, print it.')],
  ['convert', t('Grade converter'), 'calc', t('Points ↔ /60 ↔ %, with a full table for any test.')],
  ['names', t('Name finder'), 'search', t('Finds your students in any text, e-mail or list of file names.')],
  ['needed', t('Points needed to pass'), 'target', t('For every student: how many points the next test needs for the period to pass.')],
  ['comments', t('Comment bank'), 'clipboard', t('Your ready-made remarks for councils, bulletins and copies — one click to copy.')],
];

const TOOL_VIEWS = {};

let toolClass = '';

function toolClassSelect(cid) {
  return `<select class="select-inline" data-c="toolClass">${teachingClasses()
    .map(c => `<option value="${c.id}" ${c.id === cid ? 'selected' : ''}>${esc(c.name)} (${studentsOf(c.id).length})</option>`)
    .join('')}</select>`;
}

C.toolClass = el => {
  toolClass = el.value;
  go(`tools/${route.args[0]}/${el.value}`);
};

function absentToday(cid) {
  const l = S.lessons.find(
    x => x.classId === cid && x.date === todayISO() && mins(x.start) <= nowMins() + 15 && mins(x.end) >= nowMins() - 5,
  );
  return new Set(
    l
      ? Object.entries(l.attendance || {})
          .filter(([, v]) => v === 'absent' || v === 'excused')
          .map(([k]) => k)
      : [],
  );
}

const shuffle = a => {
  const x = a.slice();
  for (let i = x.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [x[i], x[j]] = [x[j], x[i]];
  }
  return x;
};

PAGES.tools = {
  title: () => t('Classroom tools'),
  back: args => (args[0] ? 'tools' : null),
  render(root, [tool0, cidArg]) {
    const tool = TOOLS().some(x => x[0] === tool0) ? tool0 : '';
    const tc = teachingClasses();
    const cid = tc.some(c => c.id === cidArg)
      ? cidArg
      : tc.some(c => c.id === toolClass)
        ? toolClass
        : S.timetable.find(s =>
            occurrencesOn(todayISO()).some(o => o.slotId === s.id && mins(o.start) <= nowMins() + 10 && mins(o.end) >= nowMins()),
          )?.classId || tc[0]?.id;
    toolClass = cid || '';
    const nav = `<div class="chip-strip mb-16">${TOOLS()
      .map(
        ([k, l, ic]) =>
          `<a class="chip ${tool === k ? 'on' : ''}" href="#/tools/${k}${cid && !['timer', 'convert', 'names', 'comments'].includes(k) ? '/' + cid : ''}">${icon(ic, 'sm')}${l}</a>`,
      )
      .join('')}</div>`;
    if (!tool) {
      root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Quick helpers for the lesson itself.')}</p></div></div><div class="grid auto">${TOOLS()
        .map(
          ([k, l, ic, d]) =>
            `<a class="card class-card" style="--c:var(--accent)" href="#/tools/${k}"><span class="avatar" style="background:var(--accent-soft);color:var(--accent-text);width:42px;height:42px;border-radius:12px">${icon(ic, 'lg')}</span><div><h3>${l}</h3><div class="muted" style="font-size:13px;margin-top:4px">${d}</div></div></a>`,
        )
        .join('')}</div>`;
      return;
    }
    if (['picker', 'groups', 'seating', 'needed'].includes(tool) && !cid) {
      root.innerHTML = nav + `<div class="card">${emptyState('users', t('Create a class with students first'))}</div>`;
      return;
    }
    TOOL_VIEWS[tool](root, nav, cid);
  },
};
