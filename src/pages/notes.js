/* Sessions of the training; notes */
function trainingSessions() {
  const fromLessons = S.lessons
    .filter(l => classOf(l.classId).training)
    .map(l => ({
      src: 'lesson',
      id: l.id,
      title: l.topic || t('Session'),
      date: l.date,
      start: l.start,
      end: l.end,
      hours: round1((mins(l.end) - mins(l.start)) / 60),
      done: l.date < todayISO() ? l.attended !== false : !!l.attended,
      attended: l.attended,
      ref: l,
    }));
  const fromItems = S.training
    .filter(x => x.type === 'course')
    .map(x => ({
      src: 'item',
      id: x.id,
      title: x.title,
      date: x.date,
      start: x.start,
      end: x.end,
      hours: +x.hours || 0,
      done: x.status === 'done',
      ref: x,
    }));
  return [...fromLessons, ...fromItems].sort(by('date'));
}

/* ---------- Notes ---------- */
function noteCard(n) {
  /* the card shows ~150 px of the note: render only its beginning */
  const preview = String(n.text || '')
    .split('\n')
    .slice(0, 14)
    .join('\n')
    .slice(0, 900);
  const nFiles = filesOf('note:' + n.id).length;
  return `<div class="card pad note-card" style="cursor:pointer;padding:14px;display:flex;flex-direction:column;gap:8px" data-a="openNote" data-id="${n.id}" data-drop="note:${n.id}" ${swipeAttr('note', n.id)} ${pickAttr('note', n.id)}>
    <div class="row between"><div class="row gap-4" style="min-width:0">${n.pinned ? `<span style="color:var(--accent-text)">${icon('pin', 'sm')}</span>` : ''}<strong class="ellipsis">${esc(n.title || mdPlain(n.text, 40))}</strong></div>${importanceBadge(n.importance)}</div>
    <div class="md" style="font-size:13px;max-height:150px;overflow:hidden;-webkit-mask-image:linear-gradient(#000 70%,transparent)">${renderMarkdown(preview)}</div>
    <div class="row wrap gap-4 faint" style="font-size:11.5px">${n.classId ? classTag(n.classId) : ''}${n.studentId ? `<span>${icon('user', 'sm')} ${esc(studentOf(n.studentId).name)}</span>` : ''}${nFiles ? `<span>${icon('clip', 'sm')} ${nFiles}</span>` : ''}<span class="grow"></span><span>${fmtShort(dayOf(n.updated || n.created))}</span></div></div>`;
}

/* hundreds of cards take long to draw on a phone: the first ones, the rest on request */
const NOTE_CAP = 60;
let noteAllAt = '';

function noteGrid(list) {
  const all = noteAllAt === location.hash || list.length <= NOTE_CAP + 12;
  return `<div class="grid auto">${(all ? list : list.slice(0, NOTE_CAP)).map(noteCard).join('')}</div>${all ? '' : `<button class="btn mt-12" data-a="noteShowAll">${t('Show all {n}', { n: list.length })}</button>`}`;
}

A.noteShowAll = () => {
  noteAllAt = location.hash;
  rerender();
};

A.openNote = el => openNoteForm(el.dataset.id);
let noteF = { q: '', classId: '', imp: '' };

PAGES.notes = {
  title: () => t('Notes'),
  render(root) {
    const list = S.notes.filter(
      n =>
        (!noteF.classId || (noteF.classId === '__general' ? !n.classId : n.classId === noteF.classId)) &&
        (!noteF.imp || n.importance === noteF.imp) &&
        (!noteF.q || [n.title, n.text, studentOf(n.studentId).name].join(' ').toLowerCase().includes(noteF.q.toLowerCase())),
    );
    list.sort(
      (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || (b.updated || b.created || '').localeCompare(a.updated || a.created || ''),
    );
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Class and student notes, meeting minutes, ideas — with Markdown and attachments.')}</p></div><div class="toolbar">${list.length ? pickButton('note') : ''}<button class="btn primary" data-a="newNote">${icon('plus', 'sm')}${t('Note')}</button></div></div>
      <div class="toolbar mb-16"><div class="search-input grow" style="max-width:340px">${icon('search', 'sm')}<input type="search" placeholder="${t('Search notes')}" value="${esc(noteF.q)}" data-i="noteQ" data-key="noteQ"></div>
        <select class="select-inline" data-c="noteClass"><option value="">${t('All')}</option><option value="__general" ${noteF.classId === '__general' ? 'selected' : ''}>${t('General')}</option>${S.classes
          .filter(c => !c.archived)
          .map(c => `<option value="${c.id}" ${noteF.classId === c.id ? 'selected' : ''}>${esc(c.name)}</option>`)
          .join('')}</select>
        <select class="select-inline" data-c="noteImp"><option value="">${t('Any importance')}</option>${[
          ['critical', t('Critical')],
          ['medium', t('Medium')],
          ['low', t('Low')],
        ]
          .map(([k, l]) => `<option value="${k}" ${noteF.imp === k ? 'selected' : ''}>${l}</option>`)
          .join('')}</select></div>
      ${list.length ? noteGrid(list) : `<div class="card">${emptyState('note', t('No notes'), '', `<button class="btn primary" data-a="newNote">${icon('plus', 'sm')}${t('Note')}</button>`)}</div>`}`;
  },
};

A.newNote = () => openNoteForm(null, { classId: noteF.classId && noteF.classId !== '__general' ? noteF.classId : '' });

I.noteQ = debounce(el => {
  noteF.q = el.value;
  rerender();
}, 200);

C.noteClass = el => {
  noteF.classId = el.value;
  rerender();
};

C.noteImp = el => {
  noteF.imp = el.value;
  rerender();
};
