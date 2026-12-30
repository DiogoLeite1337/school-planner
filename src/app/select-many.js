/* Several entries of a list at once: “Select”, or Ctrl / Shift and a click on the computer. What can be done with them (app/select-acts.js)
   stands in a bar at the bottom. */
let picked = null; // {kind, ids, last, page}

const pickAttr = (kind, id) => `data-pick="${kind}:${esc(id)}"`;

/* the button “Select” above a list */
const pickButton = (kind, cls = '') =>
  `<button type="button" class="btn ${cls}" data-a="pickStart" data-kind="${kind}" title="${TOUCH_ONLY ? t('Select several') : t('Select several (Ctrl or Shift and a click)')}">${icon('checkcircle', 'sm')}<span class="hide-xs">${t('Select')}</span></button>`;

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
  const there = PICK_THERE[p.kind];
  if (there) {
    const ids = new Set(there().map(x => x.id));
    p.ids.forEach(id => ids.has(id) || p.ids.delete(id));
  }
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
