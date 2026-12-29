/* Actions of the top bar, search (Ctrl K), keyboard */
A.nav = el => go(el.dataset.to);
A.go = el => go(el.dataset.to);

A.toggleTheme = () => {
  S.settings.theme = currentTheme() === 'dark' ? 'light' : 'dark';
  applyTheme();
  commit();
};

A.collapseSidebar = () => {
  S.settings.sidebarCollapsed = !S.settings.sidebarCollapsed;
  $('#app').classList.toggle('collapsed', S.settings.sidebarCollapsed);
  renderSidebar();
  commit({ render: false });
};

A.goBack = el => {
  const to = el.dataset.to || 'today';
  goingBack = location.hash !== '#/' + to;
  go(to);
};

A.yearMenu = el =>
  popMenu(
    el,
    [
      { title: t('School year') },
      ...S.years.map(y => ({
        label: (y.name === S.settings.activeYear ? '✓ ' : '   ') + y.name,
        act: () => {
          S.settings.activeYear = y.name;
          commit();
        },
      })),
      '-',
      { label: t('Manage school years'), icon: 'settings', act: () => go('settings/years') },
    ],
    { align: 'left' },
  );

/* ---------- Command palette ---------- */
function paletteActions() {
  return [
    ...navPages().map(n => ({ g: t('Go to'), t: n.label, ic: n.icon, run: () => go(n.id) })),
    { g: t('Go to'), t: t('Settings'), ic: 'settings', run: () => go('settings') },
    ...(HIST.undo.length
      ? [
          {
            g: t('Edit'),
            t: t('Undo') + ': ' + histLabel(HIST.undo[HIST.undo.length - 1]),
            s: TOUCH_ONLY ? '' : 'Ctrl Z',
            ic: 'undo',
            run: A.undo,
          },
        ]
      : []),
    ...(HIST.redo.length
      ? [
          {
            g: t('Edit'),
            t: t('Redo') + ': ' + histLabel(HIST.redo[HIST.redo.length - 1]),
            s: TOUCH_ONLY ? '' : 'Ctrl Y',
            ic: 'redo',
            run: A.redo,
          },
        ]
      : []),
    { g: t('View'), t: t('Bigger content'), s: TOUCH_ONLY ? '' : 'Ctrl +', ic: 'plus', run: A.zoomIn },
    { g: t('View'), t: t('Smaller content'), s: TOUCH_ONLY ? '' : 'Ctrl −', ic: 'minus', run: A.zoomOut },
    { g: t('View'), t: t('Automatic size'), s: TOUCH_ONLY ? '' : 'Ctrl 0', ic: 'refresh', run: A.zoomReset },
    ...(TOUCH_ONLY
      ? []
      : [
          {
            g: t('View'),
            t: uiLayout() === 'fill' ? t('Content centred') : t('Content uses the whole width'),
            ic: 'layers',
            run: () => setLayout(uiLayout() === 'fill' ? 'center' : 'fill'),
          },
        ]),
    ...STYLES()
      .filter(x => x.id !== uiStyle())
      .map(x => ({ g: t('View'), t: t('Style: {s}', { s: x.label }), ic: 'sparkle', run: () => setStyle(x.id) })),
    { g: t('Create'), t: t('New lesson'), ic: 'plus', run: () => openLessonEditor(null, { date: todayISO() }) },
    { g: t('Create'), t: t('New test'), ic: 'plus', run: () => openExamForm(null) },
    { g: t('Create'), t: t('New task'), ic: 'plus', run: () => openTaskForm(null) },
    { g: t('Create'), t: t('New hand-in'), ic: 'plus', run: () => openAssignmentForm(null) },
    { g: t('Create'), t: t('New note'), ic: 'plus', run: () => openNoteForm(null) },
    { g: t('Create'), t: t('New observed lesson'), ic: 'eye', run: () => openObservationForm(null) },
    { g: t('Create'), t: t('Document to hand in'), ic: 'flag', run: () => openDossierForm(null) },
    { g: t('Go to'), t: t('Guide'), ic: 'book', run: () => go('help') },
    { g: t('Create'), t: t('New class'), ic: 'plus', run: () => openClassForm(null) },
    { g: t('Create'), t: t('Upload files'), ic: 'upload', run: () => pickAndUpload({}) },
    { g: t('Tools'), t: t('Random student picker'), ic: 'dice', run: () => go('tools/picker') },
    { g: t('Tools'), t: t('Timer'), ic: 'timer', run: () => go('tools/timer') },
    { g: t('Tools'), t: t('Group maker'), ic: 'shuffle', run: () => go('tools/groups') },
    { g: t('Tools'), t: t('Seating plan'), ic: 'seat', run: () => go('tools/seating') },
    { g: t('Tools'), t: t('Find student names in a text'), ic: 'search', run: () => go('tools/names') },
    { g: t('Tools'), t: t('Update WebUntis and MyIFEN'), ic: 'refresh', run: () => A.calSync(document.body) },
    { g: t('Tools'), t: t('Import files'), ic: 'upload', run: () => go('import') },
    { g: t('Tools'), t: t('New code review'), ic: 'code', run: () => go('code') },
    { g: t('Data'), t: t('Export full backup'), ic: 'download', run: () => exportBackup(true) },
    { g: t('Data'), t: t('Toggle dark mode'), ic: 'moon', run: A.toggleTheme },
  ];
}

function searchAll(q) {
  q = q.toLowerCase().trim();
  if (!q) return [];
  const hit = (...xs) => xs.join(' ').toLowerCase().includes(q);
  const out = [];
  S.classes.forEach(
    c =>
      hit(c.name, c.info) &&
      out.push({ g: t('Classes'), t: c.name, s: c.info ? mdPlain(c.info, 60) : '', ic: 'users', run: () => go('class/' + c.id) }),
  );
  S.students.forEach(
    s =>
      hit(s.name) && out.push({ g: t('Students'), t: s.name, s: classOf(s.classId).name, ic: 'user', run: () => openStudentProfile(s.id) }),
  );
  S.lessons
    .filter(l => hit(l.topic, l.objectives, l.activities, classOf(l.classId).name))
    .sort(by('date', -1))
    .slice(0, 12)
    .forEach(l =>
      out.push({
        g: t('Lessons'),
        t: l.topic || t('Lesson'),
        s: `${classOf(l.classId).name} · ${fmtDay(l.date)}`,
        ic: 'book',
        run: () => openLessonEditor(l.id),
      }),
    );
  S.exams
    .filter(e => hit(e.title, classOf(e.classId).name))
    .forEach(e =>
      out.push({
        g: t('Tests'),
        t: e.title,
        s: `${classOf(e.classId).name} · ${fmtDate(e.date)}`,
        ic: 'award',
        run: () => go('grades/' + e.classId + '/exam/' + e.id),
      }),
    );
  S.library
    .filter(x => hit(x.title, x.note))
    .forEach(x => out.push({ g: t('Templates'), t: x.title, s: libClasses(x).map(c => c.name).join(', '), ic: 'layers', run: () => go('library/' + x.id) })); // prettier-ignore
  S.tasks
    .filter(x => hit(x.title, x.notes))
    .slice(0, 10)
    .forEach(x => out.push({ g: t('Tasks'), t: x.title, s: x.due ? relDay(x.due) : '', ic: 'tasks', run: () => openTaskForm(x.id) }));
  S.assignments
    .filter(a => hit(a.title, a.description))
    .forEach(a => out.push({ g: t('Hand-ins'), t: a.title, s: classOf(a.classId).name, ic: 'inbox', run: () => openAssignment(a.id) }));
  S.files
    .filter(f => !String(f.owner || '').startsWith('system:') && hit(f.name, f.label, f.folder))
    .slice(0, 12)
    .forEach(f =>
      out.push({
        g: t('Files'),
        t: f.name,
        s: [f.label, classOf(f.classId).name].filter(Boolean).join(' · '),
        ic: 'file',
        run: () => openViewer(f.id),
      }),
    );
  (S.reviews || [])
    .filter(r => hit(r.title))
    .forEach(r => out.push({ g: t('Code review'), t: r.title, s: classOf(r.classId).name, ic: 'code', run: () => go('code/' + r.id) }));
  S.notes
    .filter(n => hit(n.title, n.text))
    .slice(0, 10)
    .forEach(n =>
      out.push({
        g: t('Notes'),
        t: n.title || mdPlain(n.text, 50),
        s: n.classId ? classOf(n.classId).name : '',
        ic: 'note',
        run: () => openNoteForm(n.id),
      }),
    );
  S.training
    .filter(x => hit(x.title, x.feedback, x.notes))
    .forEach(x =>
      out.push({
        g: S.settings.trainingLabel || t('Training'),
        t: x.title,
        s: fmtDate(x.date),
        ic: 'cap',
        run: () => openTrainingForm(x.id),
      }),
    );
  S.plans.forEach(p =>
    (p.items || [])
      .filter(i => hit(i.topic))
      .slice(0, 5)
      .forEach(i =>
        out.push({
          g: t('Year plans'),
          t: i.topic,
          s: `${classOf(p.classId).name} · ${i.date ? fmtShort(i.date) : ''}`,
          ic: 'map',
          run: () => go('plans/' + p.classId),
        }),
      ),
  );
  return out;
}

A.palette = () => {
  const m = modal({
    size: '',
    className: 'palette',
    top: true,
    body: `<div class="palette-input">${icon('search')}<input type="text" placeholder="${isMobile() ? t('Search…') : t('Search lessons, students, files… or type a command')}" aria-label="${t('Search')}" autofocus></div><div class="palette-list"></div>`,
  });
  m.body.style.padding = '0';
  const inp = $('input', m.root),
    list = $('.palette-list', m.root);
  let items = [],
    sel = 0;
  const draw = () => {
    const q = inp.value.trim().toLowerCase();
    const acts = paletteActions().filter(a => !q || a.t.toLowerCase().includes(q));
    items = [...(q ? searchAll(q) : recentItems()), ...acts].slice(0, 60);
    sel = clamp(sel, 0, Math.max(0, items.length - 1));
    let lastG = null;
    list.innerHTML = items.length
      ? items
          .map((it, i) => {
            const g = it.g !== lastG ? `<div class="palette-group">${esc(it.g)}</div>` : '';
            lastG = it.g;
            return `${g}<button class="palette-item ${i === sel ? 'on' : ''}" data-i="${i}"><span class="ic">${icon(it.ic, 'sm')}</span><span class="grow"><div class="t ellipsis">${esc(it.t)}</div>${it.s ? `<div class="s ellipsis">${esc(it.s)}</div>` : ''}</span></button>`;
          })
          .join('')
      : `<div class="empty sm">${t('Nothing found')}</div>`;
    $$('[data-i]', list).forEach(
      b =>
        (b.onclick = () => {
          m.close();
          items[+b.dataset.i].run();
        }),
    );
  };
  inp.focus();
  inp.oninput = () => {
    sel = 0;
    draw();
  };
  inp.onkeydown = e => {
    if (e.key === 'ArrowDown') {
      sel = Math.min(items.length - 1, sel + 1);
      draw();
      $('.on', list)?.scrollIntoView({ block: 'nearest' });
      e.preventDefault();
    }
    if (e.key === 'ArrowUp') {
      sel = Math.max(0, sel - 1);
      draw();
      $('.on', list)?.scrollIntoView({ block: 'nearest' });
      e.preventDefault();
    }
    if (e.key === 'Enter' && items[sel]) {
      e.preventDefault();
      m.close();
      items[sel].run();
    }
  };
  draw();
};

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.altKey && ['+', '=', '-', '_', '0'].includes(e.key) && !(e.key === '0' && e.shiftKey)) {
    e.preventDefault();
    zoomStep(e.key === '0' ? 0 : ['+', '='].includes(e.key) ? 1 : -1);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    if (!modalStack.length) A.palette();
  }
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === 'b' &&
    !modalStack.length &&
    innerWidth > 820 &&
    !['input', 'textarea'].includes((e.target.tagName || '').toLowerCase()) &&
    !e.target.isContentEditable
  ) {
    e.preventDefault();
    A.collapseSidebar();
  }
  const tag = (e.target.tagName || '').toLowerCase();
  if (
    ['input', 'textarea', 'select'].includes(tag) ||
    e.target.isContentEditable ||
    modalStack.length ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  if (e.key === '/') {
    e.preventDefault();
    A.palette();
  } else if (e.key === 'n') {
    e.preventDefault();
    A.quickAdd($$('[data-a=quickAdd]').find(x => x.offsetParent) || document.body);
  } else if (e.key === 'g') {
    const next = ev => {
      const map = { t: 'today', c: 'calendar', k: 'tasks', g: 'grades', f: 'files', l: 'lessons', s: 'settings' };
      if (map[ev.key]) go(map[ev.key]);
      document.removeEventListener('keydown', next, true);
    };
    document.addEventListener('keydown', next, true);
  }
});
