/* Calendar: entries and how they share the width */
let calCursor = todayISO();
const isMobile = () => innerWidth <= 820;

function calView() {
  return isMobile() ? S.settings.viewMobile || 'agenda' : S.settings.view || 'week';
}

function setCalView(v) {
  if (isMobile()) S.settings.viewMobile = v;
  else S.settings.view = v;
  commit();
}

/* Overlapping events: events that start together sit side by side; an event that starts clearly later inside a longer one
   is drawn on top of it, indented (like a supervision during a double lesson), so the long one keeps its full width. */
function layoutCols(items) {
  const sorted = items.slice().sort((a, b) => a.s - b.s || b.e - a.e);
  const placed = [];
  let gid = 0;
  sorted.forEach(it => {
    const over = placed.filter(o => o.s < it.e && it.s < o.e);
    const near = over.filter(o => it.s - o.s < 25 && o.level === Math.max(...over.map(x => x.level)));
    if (!over.length) {
      it.level = 0;
      it.group = ++gid;
    } else if (near.length) {
      it.level = near[0].level;
      it.group = near[0].group;
    } else {
      it.level = Math.min(3, Math.max(...over.map(o => o.level)) + 1);
      it.group = ++gid;
    }
    placed.push(it);
  });
  const groups = {};
  placed.forEach(it => (groups[it.group] ||= []).push(it));
  Object.values(groups).forEach(g => {
    const cols = [];
    g.forEach(it => {
      let c = cols.findIndex(end => end <= it.s);
      if (c < 0) {
        c = cols.length;
        cols.push(it.e);
      } else cols[c] = it.e;
      it.col = c;
    });
    const left = g[0].level * 28,
      width = 100 - left;
    g.forEach(it => {
      it.left = left + (it.col * width) / cols.length;
      it.width = width / cols.length;
    });
  });
  return placed;
}

function evHtml(x, top, height, leftPct, widthPct) {
  const style = `top:${top}px;height:${Math.max(height - 2, 16)}px;left:calc(${leftPct}% + 2px);width:calc(${widthPct}% - 4px)${x.level ? `;z-index:${2 + x.level}` : ''}`;
  const tiny = height < 30,
    extra = (x.level ? ' nested' : '') + (tiny ? ' tiny' : '');
  if (x.type === 'lesson' || x.type === 'training') {
    const o = x.item,
      c = classOf(o.classId);
    /* duties: the label (Supervision · COUR 4, PERMA …) says more than the class name */
    const name = lessonName(o),
      sub = c.duty ? '' : o.topic;
    const cls =
      [
        'ev',
        o.virtual ? 'virtual' : '',
        o.status === 'done' ? 'done' : '',
        o.status === 'cancelled' ? 'cancelled' : '',
        x.type === 'training' ? 'training' : '',
        c.duty ? 'duty' : '',
      ].join(' ') + extra;
    const tip = `${o.start}–${o.end} · ${c.duty ? name : name + (o.topic ? ' · ' + o.topic : '')}${o.room ? ' · ' + o.room : ''}`;
    if (tiny)
      return `<div class="${cls}" style="--c:${esc(c.color)};${style}" data-a="openLesson" data-id="${esc(o.id)}" data-drop="lesson:${esc(o.id)}" title="${esc(tip)}"><div class="t"><span class="tm">${o.start}</span> ${esc(name)}</div></div>`;
    return `<div class="${cls}" style="--c:${esc(c.color)};${style}" data-a="openLesson" data-id="${esc(o.id)}" data-drop="lesson:${esc(o.id)}" title="${esc(tip)}"><div class="t">${esc(name)}${o.status === 'ready' ? ' ✓' : ''}</div>${height > 34 ? `<div class="s">${sub ? esc(sub) : o.virtual && !c.duty ? `<i>${t('not planned')}</i>` : `${o.start}–${o.end}${o.room ? ' · ' + esc(o.room) : ''}`}</div>` : ''}${height > 54 && (sub || (o.virtual && !c.duty)) ? `<div class="s">${o.start}–${o.end}${o.room ? ' · ' + esc(o.room) : ''}</div>` : ''}</div>`;
  }
  if (x.type === 'council') {
    const k = x.item,
      c = classOf(k.classId);
    return `<div class="ev council${extra}" style="--c:${esc(c.color || '#7c3aed')};${style}" data-a="openCouncil" data-id="${k.id}" title="${esc(councilTitle(k.k) + ' · ' + k.start + '–' + k.end + (k.room ? ' · ' + k.room : ''))}"><div class="t">${tiny ? `<span class="tm">${k.start}</span> ` : ''}${icon('users', 'sm')} ${esc(t('Council') + ' ' + c.name)}</div>${tiny ? '' : `<div class="s">${k.start}–${k.end}${k.room ? ' · ' + esc(k.room) : ''}</div>`}</div>`;
  }
  if (x.type === 'exam') {
    const e = x.item;
    return `<div class="ev exam${extra}" style="${style}" data-a="openExamEv" data-id="${e.id}" data-drop="exam:${e.id}" title="${esc(classOf(e.classId).name + ' · ' + e.title)}"><div class="t">📝 ${esc(classOf(e.classId).name)}</div>${tiny ? '' : `<div class="s">${esc(e.title)}</div>`}</div>`;
  }
  if (x.type === 'trainingItem') {
    const e = x.item;
    return `<div class="ev training${extra}" style="--c:#0f766e;${style}" data-a="openTrainingEv" data-id="${e.id}" title="${esc(e.title)}"><div class="t">${esc(e.title)}</div>${tiny ? '' : `<div class="s">${esc(TR_TYPES().find(k => k[0] === e.type)?.[1] || '')}</div>`}</div>`;
  }
  return '';
}

function alldayPill(x) {
  if (x.type === 'holiday')
    return `<div class="pill holiday" ${x.custom ? `data-a="editCustomDay" data-id="${x.id}"` : ''}>${icon('palm', 'sm')}<span>${esc(x.title)}</span></div>`;
  if (x.type === 'council')
    return `<button class="pill council" data-a="openCouncil" data-id="${x.item.id}">${icon('users', 'sm')}<span>${esc(x.title)}</span></button>`;
  if (x.type === 'event')
    return `<div class="pill event" data-a="${x.custom ? 'editCustomDay' : 'openImportedDay'}" data-id="${esc(x.id)}"><span>${esc(x.title)}</span></div>`;
  if (x.type === 'task')
    return `<button class="pill task ${x.item.done ? 'done' : ''}" data-a="openTask" data-id="${x.item.id}" draggable="true" data-drag="task:${x.item.id}">${icon('tasks', 'sm')}<span>${esc(x.title)}</span></button>`;
  if (x.type === 'assign')
    return `<button class="pill assign" data-a="openAssign" data-id="${x.item.id}" draggable="true" data-drag="assign:${x.item.id}">${icon('inbox', 'sm')}<span>${esc(classOf(x.item.classId).name)} · ${esc(x.title)}</span></button>`;
  if (x.type === 'exam')
    return `<button class="pill exam" data-a="openExamEv" data-id="${x.item.id}" draggable="true" data-drag="exam:${x.item.id}">📝 <span>${esc(classOf(x.item.classId).name)} · ${esc(x.title)}</span></button>`;
  if (x.type === 'trainingItem')
    return `<button class="pill" style="background:var(--accent-soft);color:var(--accent-text)" data-a="openTrainingEv" data-id="${x.item.id}">${icon('cap', 'sm')}<span>${esc(x.title)}</span></button>`;
  return '';
}

A.openExamEv = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  if (e)
    popMenu(el, [
      { label: t('Enter marks'), icon: 'award', act: () => go(`grades/${e.classId}/exam/${e.id}`) },
      { label: t('Edit test'), icon: 'edit', act: () => openExamForm(e.id) },
    ]);
};

A.editCustomDay = el =>
  S.customDays.find(d => d.id === el.dataset.id)?.kind === 'council' ? openCouncilForm(el.dataset.id) : openCustomDayForm(el.dataset.id);

/* an all-day entry from an imported calendar: it can be taken out again (one entry or the whole calendar file) */
A.openImportedDay = el => {
  const x = S.importedDays.find(e => e.uid === el.dataset.id);
  if (!x) return;
  const same = S.importedDays.filter(e => e.source === x.source);
  popMenu(el, [
    { title: x.name || x.en || '' },
    {
      label: t('Remove'),
      icon: 'trash',
      danger: true,
      act: () =>
        withUndo(t('Deleted'), () => {
          S.importedDays = S.importedDays.filter(e => e.uid !== x.uid);
        }),
    },
    ...(same.length > 1
      ? [
          {
            label: t('Remove all {n} from “{s}”', { n: same.length, s: x.source || '?' }),
            icon: 'trash',
            danger: true,
            act: () =>
              withUndo(t('Deleted'), () => {
                S.importedDays = S.importedDays.filter(e => e.source !== x.source);
              }),
          },
        ]
      : []),
  ]);
};
