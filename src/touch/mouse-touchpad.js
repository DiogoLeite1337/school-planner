/* The same gestures for the touchpad, and as buttons for the mouse */
/* ---------- Computer: two fingers on the touchpad ----------
   The same two gestures as on the phone: over a row = done / postpone, over a calendar page = next or previous.
   The touchpad sends wheel steps and goes on by itself after the fingers are lifted (glide); the gesture ends when the steps
   stop, and what still comes of the glide afterwards is ignored. A mouse wheel (up and down, or with Shift) does nothing here. */
let pad = null,
  padQuiet = 0;

function padEnd() {
  const p = pad;
  pad = null;
  if (!p || !p.lock) return;
  if (p.row) return rowSwipeEnd(true);
  if (pager && !pager.done) {
    if (Math.abs(pager.x) > Math.min(150, pager.w * 0.2)) pagerGo(200);
    else pagerBack();
    padQuiet = performance.now() + 400;
  }
}

document.addEventListener(
  'wheel',
  e => {
    if (e.shiftKey || e.ctrlKey || e.metaKey || e.deltaMode !== 0) return;
    const now = performance.now(),
      ax = Math.abs(e.deltaX),
      ay = Math.abs(e.deltaY);
    if (now < padQuiet) {
      if (ax > ay) {
        padQuiet = now + 160;
        e.preventDefault();
      }
      return;
    }
    if (!pad) {
      if (ax < 2 || ax < ay * 1.5 || modalStack.length || TOUCH.dragging || document.body.classList.contains('dnd-on')) return;
      const row = e.target.closest?.('[data-swipe]'),
        P = PAGERS[route.page];
      if (openMenuEl && !openMenuEl.contains(row)) return;
      if (scrollsSideways(e.target)) return;
      if (row) {
        const [kind, ...id] = row.dataset.swipe.split(':');
        pad = { row, s: { row, kind, id: id.join(':'), w: row.offsetWidth, wheel: true } };
      } else if (P?.on() && e.target.closest('#view') && $('#view [data-page-slide]')) pad = { P };
      else return;
      Object.assign(pad, { x: 0, y: 0, n: 0 });
    }
    const p = pad;
    p.x -= e.deltaX;
    p.y += ay;
    p.n++;
    clearTimeout(p.timer);
    p.timer = setTimeout(padEnd, 130);
    if (!p.lock) {
      if (p.y > Math.abs(p.x)) {
        clearTimeout(p.timer);
        pad = null;
        return;
      }
      if (Math.abs(p.x) < 14 || p.n < 3) {
        e.preventDefault();
        return;
      }
      if (p.row) {
        rowQuickHide();
        if (!rowLock(p.s)) {
          pad = null;
          return;
        }
        rowSwipe = p.s;
      }
      p.lock = true;
      p.x = 0;
    }
    e.preventDefault();
    const dx = p.x / pageZoom();
    if (p.row) {
      if (rowSwipe !== p.s) {
        pad = null;
        return;
      }
      rowPut(p.s, dx);
      /* far enough: done at once, the glide would only pull further */
      if (p.s.ready && Math.abs(dx) > Math.min(210, p.s.w * 0.45)) {
        clearTimeout(p.timer);
        padEnd();
        padQuiet = now + 350;
      }
      return;
    }
    const dir = dx < 0 ? 1 : -1;
    if (!pager || pager.done || pager.dir !== dir) {
      if (!pagerOpen(p.P, () => p.P.step(dir), dir)) {
        clearTimeout(p.timer);
        pad = null;
        return;
      }
    }
    pagerPut(Math.max(-pager.w, Math.min(pager.w, dx)));
    if (Math.abs(dx) > Math.min(320, pager.w * 0.35)) {
      clearTimeout(p.timer);
      padEnd();
    }
  },
  { passive: false },
);

/* ---------- Computer: the same actions for the mouse ----------
   Small buttons at the end of the row the mouse is over, and the right mouse button opens them as a menu. */
let quickRow = null;

/* what the row shows itself already (tick box, round tick, button) */
const quickHas = row => !!row.querySelector('.check,.tl-done,[data-a="examStepDone"]');

function rowQuickHide() {
  quickRow?.querySelector(':scope>.row-quick')?.remove();
  quickRow?.classList.remove('has-quick');
  quickRow = null;
}

function rowActs(row) {
  const [kind, ...id] = row.dataset.swipe.split(':');
  const a = ROW_SWIPE[kind]?.(id.join(':'));
  return a ? { kind, right: a.right, left: a.left && a.left.label !== a.right?.label ? a.left : null } : null;
}

document.addEventListener('pointerover', e => {
  if (e.pointerType !== 'mouse' || TOUCH_ONLY) return;
  const row = e.target.closest?.('[data-swipe]');
  if (row === quickRow) return;
  rowQuickHide();
  if (
    !row ||
    picked ||
    ['BUTTON', 'A'].includes(row.tagName) ||
    row.classList.contains('note-card') ||
    TOUCH.dragging ||
    document.body.classList.contains('dnd-on')
  )
    return;
  const a = rowActs(row);
  if (!a) return;
  const list = [
    ['right', quickHas(row) ? null : a.right],
    ['left', a.left],
  ].filter(x => x[1]);
  if (!list.length) return;
  const box = document.createElement('div');
  box.className = 'row-quick';
  box.innerHTML = list
    .map(
      ([side, x]) => `<button type="button" class="btn sm" data-side="${side}" tabindex="-1">${icon(x.icon, 'sm')}${esc(x.label)}</button>`,
    )
    .join('');
  const tick = $('.tl-done,[data-a="entryMenu"],[data-a="examStepDone"],.btn', row);
  if (tick && getComputedStyle(tick).display !== 'none')
    box.style.right = Math.round((row.getBoundingClientRect().right - tick.getBoundingClientRect().left) / pageZoom() + 8) + 'px';
  row.append(box);
  row.classList.add('has-quick');
  quickRow = row;
});

document.addEventListener(
  'click',
  e => {
    const b = e.target.closest?.('.row-quick button');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const row = b.closest('[data-swipe]'),
      a = rowActs(row)?.[b.dataset.side];
    const at = b.getBoundingClientRect();
    rowQuickHide();
    if (a) runQuick(a, at);
  },
  true,
);

/* the postpone menu opens where the mouse is */
let quickAt = null;

function runQuick(a, at) {
  quickAt = { getBoundingClientRect: () => at };
  try {
    a.act();
  } finally {
    quickAt = null;
  }
}

document.addEventListener('contextmenu', e => {
  if (contextShow(e) || TOUCH_ONLY || e.shiftKey) return;
  const row = e.target.closest?.('[data-swipe]');
  if (!row || modalStack.length || e.target.closest('input,textarea,a[href]') || String(getSelection() || '').trim()) return;
  const a = rowActs(row);
  if (!a) return;
  if (openMenuEl?.contains(row)) return;
  e.preventDefault();
  rowQuickHide();
  const at = { left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY };
  popMenu(
    { getBoundingClientRect: () => at },
    [a.right, a.left].filter(Boolean).map(x => ({
      label: x.label + (x.cls === 'later' && x.icon === 'clock' ? ' …' : ''),
      icon: x.icon,
      act: () => setTimeout(() => runQuick(x, at), 0),
    })),
    { align: 'left' },
  );
});
