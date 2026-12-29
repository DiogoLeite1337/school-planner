/* Several tasks or files at once: “Select”, or Ctrl / Shift and a click on the computer. What can be done with them stands in a bar at the bottom. */
let picked = null; // {kind, ids, last, page}

const pickAttr = (kind, id) => `data-pick="${kind}:${esc(id)}"`;

const PICK_ACTS = {
  task: ids => {
    const list = S.tasks.filter(x => ids.has(x.id)),
      open = list.filter(x => !x.done);
    return [
      open.length && {
        label: t('Done'),
        icon: 'check',
        act: () => withUndo(t('{n} tasks completed', { n: open.length }), () => open.forEach(x => flipTask(x.id))),
      },
      open.length && {
        label: t('Postpone'),
        icon: 'clock',
        stay: true,
        act: () =>
          postponeMenu(t('{n} selected', { n: open.length }), d => {
            open.forEach(x => (x.due = d));
            pickEnd();
          }),
      },
      {
        label: t('Delete'),
        icon: 'trash',
        danger: true,
        act: () =>
          withUndo(t('{n} tasks deleted', { n: list.length }), () => {
            S.tasks = S.tasks.filter(x => !ids.has(x.id));
          }),
      },
    ];
  },
  file: ids => {
    const list = S.files.filter(x => ids.has(x.id));
    return [
      { label: t('Move'), icon: 'folder', stay: true, act: () => moveFiles(list) },
      { label: t('Download'), icon: 'download', act: () => downloadFiles(list) },
      {
        label: t('Delete'),
        icon: 'trash',
        danger: true,
        act: () =>
          withUndo(t('{n} files deleted', { n: list.length }), () => {
            S.files = S.files.filter(x => !ids.has(x.id));
          }),
      },
    ];
  },
};

/* what is left empty stays as it is */
function moveFiles(list) {
  const same = '=';
  formModal({
    title: t('Move {n} files', { n: list.length }),
    size: 'sm',
    fields: [
      { k: 'classId', label: t('Class'), type: 'select', opts: () => [[same, t('Leave as it is')], ...classOpts(t('No class'), true)] },
      {
        k: 'folder',
        label: t('Folder'),
        type: 'select',
        opts: () => [
          [same, t('Leave as it is')],
          ['', t('No folder')],
          ...[...new Set([...S.folders, ...S.files.map(f => f.folder).filter(Boolean)])].sort().map(f => [f, t(f)]),
        ],
      },
    ],
    value: { classId: same, folder: same },
    submit: t('Move'),
    onSave(v) {
      withUndo(t('{n} files moved', { n: list.length }), () =>
        list.forEach(f => {
          if (v.classId !== same) f.classId = v.classId;
          if (v.folder !== same) f.folder = v.folder;
        }),
      );
      pickEnd();
    },
  });
}

/* one file as it is, several as .zip; files with the same name get a number */
async function downloadFiles(list) {
  if (list.length === 1) return downloadBlob(await getBlob(list[0].id), list[0].name);
  const used = new Set(),
    out = [];
  let gone = 0;
  for (const f of list) {
    const b = await getBlob(f.id);
    if (!b) {
      gone++;
      continue;
    }
    let name = f.name;
    for (let i = 2; used.has(name.toLowerCase()); i++) name = f.name.replace(/(\.[^.]*)?$/, ` (${i})$1`);
    used.add(name.toLowerCase());
    out.push({ name, data: new Uint8Array(await b.arrayBuffer()) });
  }
  if (gone) toast(t('{n} files could not be read.', { n: gone }));
  if (out.length) await downloadBlob(zipStore(out), `${t('Files')} ${todayISO()}.zip`);
}

function pickStart(kind, id = '') {
  picked = { kind, ids: new Set(id ? [id] : []), last: id, page: location.hash };
  rowQuickHide();
  pickDraw();
}

function pickEnd() {
  if (!picked) return;
  picked = null;
  pickDraw();
}

const pickRows = () => (picked ? $$(`#view [data-pick^="${picked.kind}:"]`) : []);
const pickId = el => el.dataset.pick.slice(el.dataset.pick.indexOf(':') + 1);

function pickToggle(id, range) {
  const p = picked,
    all = pickRows().map(pickId);
  const a = all.indexOf(p.last),
    b = all.indexOf(id);
  if (range && a >= 0 && b >= 0) all.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(x => p.ids.add(x));
  else if (p.ids.has(id)) p.ids.delete(id);
  else p.ids.add(id);
  p.last = id;
  pickDraw();
}

/* marks the chosen rows and writes the bar; also after the page was drawn again */
function pickDraw() {
  if (picked && picked.page !== location.hash) picked = null;
  const p = picked;
  document.documentElement.classList.toggle('picking', !!p);
  $$('#view [data-pick]').forEach(el => {
    const on = !!p && p.ids.has(pickId(el));
    el.classList.toggle('picked', on);
    if (p) el.setAttribute('aria-selected', on);
    else el.removeAttribute('aria-selected');
  });
  let bar = $('#pickbar');
  if (!p) return void bar?.remove();
  /* what was deleted meanwhile (another device, undo) is not counted any more */
  const there = new Set((p.kind === 'task' ? S.tasks : S.files).map(x => x.id));
  p.ids.forEach(id => there.has(id) || p.ids.delete(id));
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'pickbar';
    bar.className = 'pickbar';
    bar.setAttribute('role', 'toolbar');
    bar.setAttribute('aria-label', t('Selection'));
    document.body.append(bar);
  }
  const rows = pickRows(),
    all = rows.length > 0 && rows.every(x => p.ids.has(pickId(x)));
  const acts = p.ids.size ? PICK_ACTS[p.kind](p.ids).filter(Boolean) : [];
  bar.innerHTML = `<button type="button" class="icon-btn" data-a="pickEnd" aria-label="${t('Cancel')}">${icon('x', 'sm')}</button><strong>${p.ids.size ? t('{n} selected', { n: p.ids.size }) : t('Tap what you want to select')}</strong><button type="button" class="btn sm ghost" data-a="pickAll">${all ? t('None') : t('All')}</button><span class="pick-acts">${acts.map((x, i) => `<button type="button" class="btn sm ${x.danger ? 'danger' : ''}" data-a="pickDo" data-n="${i}">${icon(x.icon, 'sm')}<span>${esc(x.label)}</span></button>`).join('')}</span>`;
}

A.pickStart = el => pickStart(el.dataset.kind);
A.pickEnd = pickEnd;

A.pickAll = () => {
  const ids = pickRows().map(pickId),
    all = ids.every(x => picked.ids.has(x));
  picked.ids = new Set(all ? [] : ids);
  pickDraw();
};

A.pickDo = el => {
  const x = PICK_ACTS[picked.kind](picked.ids).filter(Boolean)[+el.dataset.n];
  if (!x) return;
  if (x.stay) return void runQuick(x, el.getBoundingClientRect());
  picked = null;
  const r = x.act();
  pickDraw();
  return r;
};

/* while something is being selected, a click anywhere on a row only selects it */
document.addEventListener(
  'click',
  e => {
    const el = e.target.closest?.('#view [data-pick]');
    if (!el || modalStack.length) return;
    const kind = el.dataset.pick.split(':')[0],
      key = e.ctrlKey || e.metaKey || e.shiftKey;
    if (!picked && !key) return;
    if (picked && picked.kind !== kind) return;
    e.preventDefault();
    e.stopPropagation();
    if (picked) pickToggle(pickId(el), e.shiftKey);
    else pickStart(kind, pickId(el));
  },
  true,
);

/* Shift and a click would select the text in between */
document.addEventListener('mousedown', e => {
  if (e.shiftKey && e.target.closest?.('#view [data-pick]')) e.preventDefault();
});

document.addEventListener('keydown', e => {
  if (!picked || modalStack.length || openMenuEl) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
  if (e.key === 'Escape') pickEnd();
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    picked.ids = new Set(pickRows().map(pickId));
    pickDraw();
  }
});
