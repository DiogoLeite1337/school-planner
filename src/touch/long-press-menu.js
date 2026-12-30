/* Phone: holding an entry opens its menu (what the right mouse button does on the computer).
   What can be dragged is lifted by the same gesture: held and let go = the menu, held and moved = it moves (touch/long-press-drag.js,
   touch/calendar-drag.js call holdMenu() themselves). */
let hold = null;

const HOLD_MS = 450;

function holdEnd() {
  if (!hold) return;
  clearTimeout(hold.timer);
  hold = null;
}

/* a field in which something is being typed keeps the phone's own menu (paste, select); one that is only touched does not */
const typing = el => !!el.closest('[contenteditable]') || (el.matches('input,textarea') && el === document.activeElement);

/* the finger is still down: letting go must not click what is under it */
function holdMenu(el, x, y) {
  const block = e => {
    e.stopPropagation();
    e.preventDefault();
  };
  document.addEventListener('click', block, { capture: true, once: true });
  document.addEventListener('pointerup', () => setTimeout(() => document.removeEventListener('click', block, { capture: true }), 80), {
    once: true,
  });
  return entryMenu(el, x, y);
}

document.addEventListener('pointerdown', e => {
  holdEnd();
  if (e.pointerType === 'mouse' || !e.isPrimary || picked || modalStack.length || openMenuEl || TOUCH.held === e.pointerId) return;
  const el = e.target;
  if (!el.closest?.('#view') || typing(el) || el.closest('select,[data-drag],[data-strip]') || !contextOf(el)) return;
  hold = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    timer: setTimeout(() => {
      const h = hold;
      hold = null;
      if (!h || TOUCH.dragging || !el.isConnected) return;
      try {
        navigator.vibrate?.(15);
      } catch {}
      rowSwipe = null; // a finger that has opened the menu does not swipe any more
      holdMenu(el, h.x, h.y);
    }, HOLD_MS),
  };
});

document.addEventListener(
  'pointermove',
  e => {
    if (hold && e.pointerId === hold.id && Math.hypot(e.clientX - hold.x, e.clientY - hold.y) > 9) holdEnd();
  },
  true,
);

document.addEventListener('pointerup', holdEnd, true);
document.addEventListener('pointercancel', holdEnd, true);

/* the phone's own menu for links and texts would open on top */
document.addEventListener(
  'contextmenu',
  e => {
    if (TOUCH.coarse.matches && e.target.closest?.('#view') && !typing(e.target) && contextOf(e.target)) e.preventDefault();
  },
  true,
);
