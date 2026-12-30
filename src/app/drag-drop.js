/* Drag & drop of files, texts and cards.

   Drag & drop
   - files or text from the computer: drop on a lesson, class, note, test, hand-in, folder,
     or on the dock at the bottom (Files · New note · current lesson)
   - inside the app: file cards → folders / classes / lessons / notes;
     tasks, hand-ins and tests → another day in the calendar
   - stray drops never open the file in the tab (the app stays open) */
const DND_TYPE = 'application/x-planner';

let dnd = null,
  dndTimer = null,
  dndInternal = null;

const TEXT_EXT = /\.(md|markdown|txt)$/i;

function dropCtxFromRoute() {
  if (route.page === 'class' && route.args[0]) return { classId: route.args[0], label: classOf(route.args[0]).name };
  if (route.page === 'files' && route.args[0]?.startsWith('class:')) {
    const c = route.args[0].slice(6);
    return { classId: c, label: classOf(c).name };
  }
  if (route.page === 'files' && route.args[0]?.startsWith('folder:')) {
    const f = route.args[0].slice(7);
    return { folder: f, label: f };
  }
  return {};
}

function dockLesson() {
  const today = todayISO(),
    now = nowMins();
  const occ = occurrencesOn(today).filter(o => !nonTeaching(classOf(o.classId)) && o.status !== 'cancelled');
  return occ.find(o => mins(o.start) - 10 <= now && mins(o.end) + 10 >= now) || occ.find(o => mins(o.start) > now) || null;
}

function dockHtml() {
  const ctx = dropCtxFromRoute();
  const l = dockLesson();
  const z = (drop, ic, title, sub) =>
    `<div class="dock-zone" data-drop="${esc(drop)}">${icon(ic)}<div><strong>${esc(title)}</strong>${sub ? `<small>${esc(sub)}</small>` : ''}</div></div>`;
  return `<div class="dnd-dock">${z(ctx.classId ? 'files:class:' + ctx.classId : ctx.folder ? 'files:folder:' + ctx.folder : 'files', 'folder', t('Save in Files'), ctx.label || t('Upload & keep'))}${z('note:new', 'note', t('New note'), t('Text, .md or .txt becomes a note'))}${l ? z('lesson:' + l.id, 'book', t('Attach to lesson'), `${classOf(l.classId).name} · ${l.start}`) : ''}${dnd?.external === 'files' ? z('import', 'zap', t('Import (detect)'), t('Recognised by content')) : ''}</div>`;
}

function dragPayload(e) {
  const types = [...(e.dataTransfer?.types || [])];
  if (types.includes(DND_TYPE)) return { internal: dndInternal || { kind: '?' } };
  if (types.includes('Files')) return { external: 'files' };
  if (types.includes('text/plain') || types.includes('text/uri-list')) return { external: 'text' };
  return null;
}

function accepts(drop, p) {
  const [k, ...rest] = drop.split(':');
  const arg = rest.join(':');
  if (p.external)
    return (
      ['files', 'note', 'lesson', 'class', 'exam', 'assign'].includes(k) ||
      (k === 'tpl' && p.external === 'files') ||
      (k === 'import' && p.external === 'files')
    );
  const ik = p.internal.kind;
  if (ik === 'file') return (k === 'files' && arg) || (k === 'note' && arg !== 'new') || ['lesson', 'class', 'exam', 'assign'].includes(k);
  if (ik === 'note') return k === 'class';
  if (['student', 'plan', 'class'].includes(ik)) return k === ik && arg !== p.internal.id;
  if (ik === 'slot') return k === 'cell';
  if (ik === 'lesson') return k === 'when';
  if (['task', 'assign', 'exam'].includes(ik)) return k === 'day' || (ik === 'exam' && k === 'when');
  return false;
}

function dropTarget(el, p) {
  let x = el?.closest?.('[data-drop]');
  while (x) {
    if (accepts(x.dataset.drop, p)) return x;
    x = x.parentElement?.closest('[data-drop]');
  }
  return null;
}

function startDnd(p) {
  dnd = { ...p };
  document.body.classList.add('dnd-on');
  if (dnd.external && !modalStack.length && !$('.dnd-dock')) document.body.insertAdjacentHTML('beforeend', dockHtml());
}

function endDnd() {
  clearTimeout(dndTimer);
  dnd = null;
  document.body.classList.remove('dnd-on');
  $$('.drop-over').forEach(x => x.classList.remove('drop-over'));
  $('.dnd-dock')?.remove();
}

/* the marks of a drag on the page: dnd-internal, dnd-task … */
const dndClean = () => document.body.classList.remove(...[...document.body.classList].filter(x => /^dnd-/.test(x)), 'touch-dragging');

document.addEventListener('dragstart', e => {
  const el = e.target.closest?.('[data-drag]');
  if (!el) return;
  const [kind, ...rest] = el.dataset.drag.split(':');
  dndInternal = { kind, id: rest.join(':') };
  e.dataTransfer.setData(DND_TYPE, JSON.stringify(dndInternal));
  e.dataTransfer.setData('text/plain', el.textContent.trim().slice(0, 80));
  e.dataTransfer.effectAllowed = 'move';
  const row = dragRow(el);
  if (row !== el) e.dataTransfer.setDragImage(row, 20, 16);
  row.classList.add('dragging-src');
  setTimeout(() => {
    document.body.classList.add('dnd-on', 'dnd-internal', 'dnd-' + kind);
  }, 0);
});

document.addEventListener('dragend', e => {
  dndInternal = null;
  $$('.dragging-src').forEach(x => x.classList.remove('dragging-src'));
  dndClean();
  endDnd();
});

document.addEventListener('dragover', e => {
  const p = dragPayload(e);
  if (!p) return;
  if (!document.body.classList.contains('dnd-on') || (p.external && !dnd)) startDnd(p);
  clearTimeout(dndTimer);
  dndTimer = setTimeout(endDnd, nativeDrag ? 60000 : 250); // the Linux app keeps the dock while the system drag lasts
  if (e.target.closest?.('.drop,[data-dropzone]')) return; // the form's own drop zone handles it
  if (p.external === 'text' && e.target.closest?.('input,textarea,[contenteditable]')) return; // normal text drop into a field
  e.preventDefault();
  const tgt = modalStack.length ? null : dropTarget(e.target, p);
  $$('.drop-over').forEach(x => x !== tgt && x.classList.remove('drop-over'));
  if (tgt) {
    tgt.classList.add('drop-over');
    e.dataTransfer.dropEffect = p.internal ? 'move' : 'copy';
  } else e.dataTransfer.dropEffect = 'none';
});

document.addEventListener('drop', async e => {
  if (e.target.closest?.('.drop,[data-dropzone]')) {
    endDnd();
    return;
  }
  const p0 = dragPayload(e);
  if (p0?.external === 'text' && e.target.closest?.('input,textarea,[contenteditable]')) {
    endDnd();
    return;
  }
  e.preventDefault();
  let internal = null;
  try {
    internal = JSON.parse(e.dataTransfer.getData(DND_TYPE) || 'null');
  } catch {}
  const p = internal ? { internal } : p0;
  const tgt = modalStack.length || !p ? null : dropTarget(e.target, p);
  const files = [...(e.dataTransfer.files || [])];
  const text = (e.dataTransfer.getData('text/plain') || e.dataTransfer.getData('text/uri-list') || '').trim();
  endDnd();
  if (!tgt) return;
  try {
    await handleDrop(tgt.dataset.drop, internal ? { internal } : { files, text });
  } catch (err) {
    console.error(err);
    toast(t('Could not store {name}', { name: files[0]?.name || '' }));
  }
});
