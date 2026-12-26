/* Menu, tabs and bottom bar.

   Navigation: about ten areas in the menu, each with its pages as tabs.
   Page addresses (#/exams, #/grades …) are the same as ever — an area only groups them. */
const PAGE_DEFS = () => ({
  today: { icon: 'today', label: t('Today') },
  week: { icon: 'list', label: t('My week') },
  calendar: { icon: 'calendar', label: t('Calendar') },
  timetable: { icon: 'clock', label: t('Timetable') },
  tasks: {
    icon: 'tasks',
    label: t('Tasks'),
    count: () => {
      const c = counts();
      return c.overdue ? { n: c.overdue, alert: true } : c.tasksOpen ? { n: c.tasksOpen } : null;
    },
  },
  classes: { icon: 'users', label: t('Classes') },
  lessons: { icon: 'book', label: t('Lesson plans') },
  plans: { icon: 'map', label: t('Year plans') },
  programme: { icon: 'layers', label: t('Programmes') },
  exams: {
    icon: 'flag',
    label: t('Tests'),
    count: () => {
      const n = S.exams.filter(e => {
        const x = examNext(e);
        return x && x.due && x.due < todayISO();
      }).length;
      return n ? { n, alert: true } : null;
    },
  },
  grades: {
    icon: 'award',
    label: t('Gradebook'),
    count: () => {
      const n = correctionQueue().filter(x => x.kind === 'exam').length;
      return n ? { n } : null;
    },
  },
  library: { icon: 'layers', label: t('Templates') },
  councils: {
    icon: 'users',
    label: t('Class councils'),
    count: () => {
      const n = S.customDays.filter(d => d.kind === 'council' && d.start >= todayISO() && d.start <= addDaysISO(todayISO(), 7)).length;
      return n ? { n } : null;
    },
  },
  reports: { icon: 'chart', label: t('Reports') },
  assignments: { icon: 'inbox', label: t('Hand-ins') },
  code: {
    icon: 'code',
    label: t('Code review'),
    count: () => {
      const n = (S.reviews || []).filter(r => Object.values(r.projects || {}).some(p => !p.done)).length;
      return n ? { n } : null;
    },
  },
  scratch: { icon: 'grid', label: t('Scratch viewer') },
  files: { icon: 'folder', label: t('Files') },
  notes: { icon: 'note', label: t('Notes') },
  training: {
    icon: 'cap',
    label: t('{l} & stage', { l: S.settings.trainingLabel || 'IFEN' }),
    count: () => {
      const due = stageDueItems(7).filter(x => x.kind !== 'examStep');
      return due.length ? { n: due.length, alert: due.some(x => x.date < todayISO()) } : null;
    },
  },
  tools: { icon: 'wand', label: t('Classroom tools') },
  import: { icon: 'upload', label: t('Import') },
});

const AREAS = () => [
  { id: 'today', pages: ['today'] },
  { id: 'cal', icon: 'calendar', label: t('Calendar'), pages: ['week', 'calendar', 'timetable'] },
  { id: 'tasks', pages: ['tasks'] },
  { id: 'classes', pages: ['classes'] },
  { id: 'planning', icon: 'book', label: t('Planning'), pages: ['lessons', 'plans', 'programme'] },
  { id: 'marks', icon: 'award', label: t('Tests & marks'), pages: ['exams', 'grades', 'library', 'councils', 'reports'] },
  { id: 'correcting', icon: 'inbox', label: t('Correcting'), pages: ['assignments', 'code', 'scratch'] },
  { id: 'docs', icon: 'folder', label: t('Files & notes'), pages: ['files', 'notes'] },
  { id: 'training', pages: ['training'] },
  { id: 'tools', icon: 'wand', label: t('Tools & import'), pages: ['tools', 'import'] },
];

/* pages always shown; every other one can be switched off in Settings → Menu */
const NAV_FIXED = ['today', 'calendar', 'classes'];

const pageHidden = id => (S.settings.hideNav || []).includes(id) && !NAV_FIXED.includes(id);

/* the menu as shown: areas without a visible page disappear, an area with one page is called like that page */
function navAreas() {
  const P_ = PAGE_DEFS();
  return AREAS()
    .map(a => {
      const pages = a.pages.filter(id => !pageHidden(id)).map(id => ({ id, ...P_[id] }));
      return pages.length
        ? { id: a.id, pages, icon: pages.length > 1 ? a.icon : pages[0].icon, label: pages.length > 1 ? a.label : pages[0].label }
        : null;
    })
    .filter(Boolean);
}

const navPages = () => navAreas().flatMap(a => a.pages);

const areaOf = page => {
  const p = page === 'class' ? 'classes' : page;
  return navAreas().find(a => a.pages.some(x => x.id === p)) || null;
};

/* an area opens on the page used last in it (per device) */
const areaLast = {
  get: () => {
    try {
      return JSON.parse(localStorage.getItem('sp-area') || '{}') || {};
    } catch {
      return {};
    }
  },
  set: (a, p) => {
    try {
      const o = areaLast.get();
      if (o[a] !== p) {
        o[a] = p;
        localStorage.setItem('sp-area', JSON.stringify(o));
      }
    } catch {}
  },
};

const areaHome = a => {
  const last = areaLast.get()[a.id];
  return a.pages.some(p => p.id === last) ? last : a.pages[0].id;
};

/* the menu shows a number only when something is late; what is merely open is counted on the tabs */
function areaAlert(a) {
  return sum(
    a.pages.map(p => {
      const c = p.count && p.count();
      return c?.alert ? c.n : 0;
    }),
  );
}

/* the bars keep their elements when nothing in them changed: writing them again makes glass flicker */
function setHtml(el, html) {
  if (el._html === html && el.firstChild) return false;
  el._html = html;
  el.innerHTML = html;
  return true;
}

function setText(el, x) {
  if (el.textContent !== x) el.textContent = x;
}

function renderSidebar() {
  const sb = $('#sidebar');
  if (!sb) return;
  const y = getActiveYear();
  const navY = $('nav', sb)?.scrollTop || 0;
  const cur = areaOf(route.page);
  const small = S.settings.sidebarCollapsed ? t('Expand sidebar') : t('Collapse sidebar');
  const link = a => {
    const n = areaAlert(a);
    const tip = a.pages.length > 1 ? a.label + ': ' + a.pages.map(p => p.label).join(' · ') : a.label;
    return `<a href="#/${areaHome(a)}" class="nav-item ${cur?.id === a.id ? 'active' : ''}" data-area="${a.id}" title="${esc(tip)}">${icon(a.icon)}<span>${esc(a.label)}</span>${n ? `<span class="count alert">${n}</span>` : ''}</a>`;
  };
  setHtml(
    sb,
    `
    <div class="brand"><div class="brand-mark">SP</div><div class="brand-text"><div class="brand-name">${APP_NAME}</div><div class="brand-sub">${esc(S.settings.schoolName || t('Teacher workspace'))}</div></div><button class="icon-btn collapse-btn" data-a="collapseSidebar" title="${small} (Ctrl B)" aria-label="${small}">${icon('sidebar')}</button></div>
    <nav aria-label="${t('Menu')}">${navAreas().map(link).join('')}</nav>
    <div class="sidebar-foot">
      <a href="#/help" class="nav-item ${route.page === 'help' ? 'active' : ''}" title="${t('Guide')}">${icon('help')}<span>${t('Guide')}</span></a>
      <a href="#/settings" class="nav-item ${route.page === 'settings' ? 'active' : ''}" title="${t('Settings')}">${icon('settings')}<span>${t('Settings')}</span></a>
      <button class="year-switch" data-a="yearMenu" title="${t('School year')}">${icon('calendar', 'sm')}<span class="label grow"><small>${t('School year')}</small><strong>${esc(y?.name || '')}</strong></span></button>
    </div>`,
  );
  const nav = $('nav', sb);
  nav.scrollTop = navY;
  const on = $('.nav-item.active', nav); // on a low window the menu scrolls, Guide / Settings / school year always stay in sight
  if (
    on &&
    (on.offsetTop - nav.offsetTop < nav.scrollTop || on.offsetTop - nav.offsetTop + on.offsetHeight > nav.scrollTop + nav.clientHeight)
  )
    on.scrollIntoView({ block: 'nearest' });
}

/* the pages of the current area as tabs under the title; not on a detail page (one test, one review), which has its Back button */
function subnavArea() {
  const a = areaOf(route.page);
  return a && a.pages.length > 1 && route.page !== 'class' && !PAGES[route.page].back?.(route.args) ? a : null;
}

function renderSubnav() {
  const el = $('#subnav');
  if (!el) return;
  const a = subnavArea();
  el.hidden = !a;
  if (!a) {
    setHtml(el, '');
    return;
  }
  setHtml(
    el,
    `<div class="subnav-row">${a.pages
      .map(p => {
        const c = p.count && p.count();
        const on = p.id === route.page;
        return `<a ${on ? 'aria-current="page"' : ''} class="${on ? 'on' : ''}" href="#/${p.id}">${icon(p.icon, 'sm')}<span>${esc(p.label)}</span>${c ? `<b class="${c.alert ? 'alert' : ''}">${c.n}</b>` : ''}</a>`;
      })
      .join('')}</div>`,
  );
  centerInRow($('.on', el));
}

function renderBottombar() {
  const bb = $('#bottombar');
  if (!bb) return;
  const c = counts();
  const cur = areaOf(route.page)?.id;
  const cal = navAreas().find(a => a.id === 'cal');
  const items = [
    ['today', 'today', t('Today'), 'today'],
    ['cal', 'calendar', t('Calendar'), areaHome(cal)],
    ['__add', 'plus', ''],
    ...(pageHidden('tasks') ? [] : [['tasks', 'tasks', t('Tasks'), 'tasks']]),
    ['__more', 'menu', t('More')],
  ];
  const on = id => (id === '__more' ? !items.some(i => i[0] === cur) : id === cur);
  setHtml(
    bb,
    items
      .map(([id, ic, label, to]) =>
        id === '__add'
          ? `<button class="fab" data-a="quickAdd" aria-label="${t('New')}"><span class="c">${icon('plus')}</span></button>`
          : `<button class="${on(id) ? 'on' : ''}" data-a="${id === '__more' ? 'moreMenu' : 'nav'}" data-to="${to || ''}"><i class="ic">${icon(ic)}</i><span>${label}</span>${id === 'tasks' && c.overdue ? `<span class="badge-dot">${c.overdue}</span>` : ''}</button>`,
      )
      .join(''),
  );
}

A.moreMenu = el => {
  const areas = navAreas().filter(a => !['today', 'cal', 'tasks'].includes(a.id));
  const cur = areaOf(route.page)?.id;
  const items = areas.map(a => ({
    label: a.label,
    icon: a.icon,
    on: a.id === cur,
    badge: areaAlert(a),
    sub: a.pages.length > 1 ? a.pages.map(p => p.label).join(' · ') : '',
    act: () => go(areaHome(a)),
  }));
  popMenu(
    el,
    [
      ...items,
      '-',
      { label: t('Guide'), icon: 'help', act: () => go('help') },
      { label: t('Settings'), icon: 'settings', act: () => go('settings') },
      {
        label: currentTheme() === 'dark' ? t('Light mode') : t('Dark mode'),
        icon: currentTheme() === 'dark' ? 'sun' : 'moon',
        act: A.toggleTheme,
      },
    ],
    { className: 'more-menu' },
  );
};

A.quickAdd = el =>
  popMenu(el, [
    { title: t('Create') },
    { label: t('Lesson'), icon: 'book', act: () => openLessonEditor(null, { date: todayISO() }) },
    { label: t('Test'), icon: 'award', act: () => openExamForm(null) },
    { label: t('Task'), icon: 'tasks', act: () => openTaskForm(null) },
    { label: t('Hand-in'), icon: 'inbox', act: () => openAssignmentForm(null) },
    { label: t('Note'), icon: 'note', act: () => openNoteForm(null) },
    ...(pageHidden('training')
      ? []
      : [
          { title: t('Stage') },
          { label: t('Observed lesson'), icon: 'eye', act: () => openObservationForm(null) },
          { label: t('Document to hand in'), icon: 'flag', act: () => openDossierForm(null) },
          { label: (S.settings.trainingLabel || t('Training')) + ' · ' + t('entry'), icon: 'cap', act: () => openTrainingForm(null) },
        ]),
    { title: t('Files') },
    { label: t('Upload files'), icon: 'upload', act: () => pickAndUpload({}) },
    { label: t('Import (detect)'), icon: 'zap', act: () => go('import') },
  ]);
