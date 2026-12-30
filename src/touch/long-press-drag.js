/* Dragging with a long press */
/* ---------- Long-press drag on touch screens ----------
   The same moves as with a mouse: tasks, hand-ins and tests onto another day, files onto folders, classes,
   lessons and notes; students, classes and topics into another order. Hold an item for half a second, then drag it.
   Held and let go without moving: its menu (touch/long-press-menu.js). */
let lp = null;

const LP_MS = 420;

function lpEnd(drop) {
  if (!lp) return;
  const s = lp;
  lp = null;
  clearTimeout(s.timer);
  cancelAnimationFrame(s.raf || 0);
  TOUCH.dragging = false;
  if (!s.drag) return;
  s.ghost?.remove();
  s.row.classList.remove('dragging-src');
  $$('.drop-over').forEach(x => x.classList.remove('drop-over'));
  dndClean();
  const block = e => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener('click', block, { capture: true, once: true });
  setTimeout(() => document.removeEventListener('click', block, { capture: true }), 60);
  if (drop && !s.moved) return void entryMenu(s.el, s.x, s.y); // held and let go: its menu
  if (drop && s.target) {
    try {
      moveInternal(...splitDrop(s.target.dataset.drop), s.item);
    } catch (e) {
      console.error(e);
    }
  }
}

const splitDrop = d => {
  const [k, ...r] = d.split(':');
  return [k, r.join(':')];
};

document.addEventListener(
  'pointerdown',
  e => {
    if (e.pointerType === 'mouse' || !e.isPrimary || lp) return;
    const el = e.target.closest?.('[data-drag]');
    if (!el || picked || modalStack.length) return;
    const inner = e.target.closest('button,input,select,textarea,a[href],.check');
    if (inner && inner !== el && el.contains(inner)) return;
    const [kind, ...rest] = el.dataset.drag.split(':');
    lp = { el, x: e.clientX, y: e.clientY, id: e.pointerId, item: { kind, id: rest.join(':') }, drag: false, row: dragRow(el) };
    lp.timer = setTimeout(() => {
      if (!lp || lp.el !== el) return;
      lp.drag = true;
      TOUCH.dragging = true;
      try {
        navigator.vibrate?.(15);
      } catch {}
      const r = lp.row.getBoundingClientRect(),
        z = pageZoom();
      const g = dragGhost(el);
      g.className += ' touch-ghost';
      g.removeAttribute('data-drag');
      g.removeAttribute('data-drop');
      g.style.width = Math.min(r.width / z, 320) + 'px';
      g.style.left = lp.x / z - Math.min(r.width / z, 320) / 2 + 'px';
      g.style.top = lp.y / z - 24 + 'px';
      document.body.appendChild(g);
      lp.ghost = g;
      lp.row.classList.add('dragging-src');
      document.body.classList.add('dnd-on', 'dnd-internal', 'dnd-' + kind, 'touch-dragging');
      // scroll the page when the finger is near the top or bottom edge
      const edge = () => {
        if (!lp?.drag) return;
        const y = lp.cy ?? lp.y,
          h = innerHeight;
        const d = y < 90 ? -10 : y > h - 110 ? 10 : 0;
        if (d) window.scrollBy(0, d);
        lp.raf = requestAnimationFrame(edge);
      };
      lp.raf = requestAnimationFrame(edge);
    }, LP_MS);
  },
  true,
);

document.addEventListener(
  'pointermove',
  e => {
    if (!lp || e.pointerId !== lp.id) return;
    if (!lp.drag) {
      if (Math.hypot(e.clientX - lp.x, e.clientY - lp.y) > 8) lpEnd(false);
      return;
    }
    if (!lp.moved && Math.hypot(e.clientX - lp.x, e.clientY - lp.y) < 10) return;
    lp.moved = true;
    const z = pageZoom();
    lp.cy = e.clientY;
    lp.ghost.style.left = e.clientX / z - lp.ghost.offsetWidth / 2 + 'px';
    lp.ghost.style.top = e.clientY / z - 24 + 'px';
    lp.ghost.style.display = 'none';
    const under = document.elementFromPoint(e.clientX, e.clientY);
    lp.ghost.style.display = '';
    const tgt = dropTarget(under, { internal: lp.item });
    $$('.drop-over').forEach(x => x !== tgt && x.classList.remove('drop-over'));
    if (tgt) tgt.classList.add('drop-over');
    lp.target = tgt;
  },
  true,
);

document.addEventListener(
  'pointerup',
  e => {
    if (lp && e.pointerId === lp.id) lpEnd(true);
  },
  true,
);

document.addEventListener(
  'pointercancel',
  e => {
    if (lp && e.pointerId === lp.id) lpEnd(false);
  },
  true,
);

// while dragging the page must not scroll, and the long press must not open the text menu
document.addEventListener(
  'touchmove',
  e => {
    if (TOUCH.dragging && e.cancelable) e.preventDefault();
  },
  { passive: false },
);

document.addEventListener(
  'contextmenu',
  e => {
    if (lp || TOUCH.dragging || (TOUCH.coarse.matches && e.target.closest?.('[data-drag],.time-grid .ev'))) e.preventDefault();
  },
  true,
);

// the browser's own touch drag (Android Chrome) would fight with ours
document.addEventListener(
  'dragstart',
  e => {
    if (lp) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  },
  true,
);
