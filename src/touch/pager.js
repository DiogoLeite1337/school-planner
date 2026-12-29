/* From day to day or week to week: the page follows the finger.

   Going from day to day (or week, month) in Timetable, Calendar and My week.
   Only the part marked data-page-slide moves: the neighbour is drawn aside, placed next to it, and both follow the finger.
   Title and date strip are updated in place; the bars around the page are not touched. */
const PAGERS = {
  timetable: {
    on: () => ttView === 'week',
    get: () => [ttCursor, ttDay, ttShown],
    set: v => {
      [ttCursor, ttDay, ttShown] = v;
    },
    at: () => ttShown || ttCursor,
    step: d => ttMove(d),
  },
  calendar: {
    on: () => true,
    get: () => calCursor,
    set: v => {
      calCursor = v;
    },
    at: () => calCursor,
    step: d => calMove(d),
  },
  week: {
    on: () => true,
    get: () => weekCursor,
    set: v => {
      weekCursor = v;
    },
    at: () => weekCursor,
    step: d => weekMove(d * 7),
  },
};

let ASIDE = false; // true while a neighbour is drawn: no strip, no hints
let pager = null; // { P, box, now, next, dir, state, w, x, done }
const pagerMoves = () => TOUCH_ONLY || innerWidth <= 820;
const noMotion = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* draw the page as it is after change(), without showing it */
function drawAside(P, change) {
  const old = P.get(),
    from = P.at(),
    tmp = document.createElement('div');
  ASIDE = true;
  try {
    change();
    PAGES[route.page].render(tmp, route.args);
    return { tmp, state: P.get(), dir: Math.sign(P.at().localeCompare(from)) };
  } catch (e) {
    console.error(e);
    return null;
  } finally {
    ASIDE = false;
    P.set(old);
  }
}

function pagerOpen(P, change, dir = 0) {
  pagerClose();
  const now = $('#view [data-page-slide]');
  if (!now) return null;
  const a = drawAside(P, change);
  const next = a && $('[data-page-slide]', a.tmp);
  if (!next) return null;
  const box = now.parentElement;
  dir ||= a.dir;
  pager = { P, box, now, next, dir, state: a.state, tmp: a.tmp, w: box.clientWidth, x: 0 };
  if (!dir) return pager;
  next.classList.add('page-next');
  box.classList.add('paging');
  box.append(next);
  pagerPut(0);
  return pager;
}

function pagerPut(x) {
  const p = pager;
  p.x = x;
  p.now.style.transform = `translate3d(${x}px,0,0)`;
  p.next.style.transform = `translate3d(${x + p.dir * p.w}px,0,0)`;
}

/* leave the state as it is: the neighbour goes away */
function pagerClose() {
  const p = pager;
  if (!p) return;
  pager = null;
  clearTimeout(p.timer);
  const stay = p.done ? p.next : p.now,
    go = p.done ? p.now : p.next;
  go.remove();
  p.box.classList.remove('paging', 'page-run');
  stay.classList.remove('page-next');
  stay.style.transform = '';
}

/* title, buttons of the header and strip get the texts of the new day */
function pagerHead(p) {
  const heads = $$('#view [data-page-head]'),
    news = $$('[data-page-head]', p.tmp);
  heads.forEach((h, i) => {
    if (news[i] && h.innerHTML !== news[i].innerHTML) h.innerHTML = news[i].innerHTML;
  });
  const strip = $('#view [data-strip]'),
    sel = $('[data-strip-sel]', p.tmp)?.dataset.stripSel;
  if (strip && sel) stripSelect(strip, sel);
}

function pagerGo(ms = 240) {
  const p = pager;
  p.done = true;
  p.P.set(p.state);
  pagerHead(p);
  if (!p.dir || noMotion()) {
    if (!p.dir) {
      p.now.replaceWith(p.next);
      p.now = document.createElement('i');
    }
    return pagerClose();
  }
  void p.box.offsetWidth;
  p.box.style.setProperty('--page-ms', ms + 'ms');
  p.box.classList.add('page-run');
  pagerPut(-p.dir * p.w);
  p.timer = setTimeout(pagerClose, ms + 30);
}

function pagerBack() {
  const p = pager;
  p.box.style.setProperty('--page-ms', '180ms');
  p.box.classList.add('page-run');
  pagerPut(0);
  p.timer = setTimeout(pagerClose, 210);
}

/* arrows, “Today” and the date strip */
function pageTo(change) {
  const P = PAGERS[route.page];
  if (P?.on() && pagerMoves() && pagerOpen(P, change)) return pagerGo();
  change();
  rerender();
}

/* ---------- The finger ---------- */
let swipe = null;

const scrollsSideways = el => {
  for (let p = el; p && p.id !== 'view'; p = p.parentElement)
    if (p.scrollWidth > p.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(p).overflowX)) return true;
  return false;
};

document.addEventListener(
  'touchstart',
  e => {
    const p = e.touches[0],
      P = PAGERS[route.page];
    if (swipe?.lock) {
      if (e.touches.length > 1) {
        swipe = null;
        if (pager) pagerBack();
      }
      return;
    }
    swipe = null;
    if (e.touches.length !== 1 || !P?.on() || modalStack.length || openMenuEl || !e.target.closest?.('#view')) return;
    if (
      p.clientX < 28 ||
      p.clientX > innerWidth - 28 ||
      e.target.closest('input,select,textarea,[data-swipe]') ||
      scrollsSideways(e.target)
    )
      return;
    swipe = { P, x: p.clientX, y: p.clientY, track: [] };
  },
  { passive: true },
);

document.addEventListener(
  'touchmove',
  e => {
    const s = swipe;
    if (!s) return;
    const p = e.touches[0],
      dy = p.clientY - s.y;
    let dx = p.clientX - s.x;
    if (!s.lock) {
      if (TOUCH.dragging || (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx))) {
        swipe = null;
        return;
      }
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      s.lock = true;
      s.x += dx > 0 ? 10 : -10;
      dx = p.clientX - s.x;
    }
    if (e.cancelable) e.preventDefault(); // the page does not scroll up or down meanwhile
    dx /= pageZoom();
    s.track.push([e.timeStamp, dx]);
    if (s.track.length > 6) s.track.shift();
    const dir = dx < 0 ? 1 : -1;
    if (!pager || pager.done || pager.dir !== dir) {
      if (!pagerOpen(s.P, () => s.P.step(dir), dir)) {
        swipe = null;
        return;
      }
    }
    pagerPut(Math.max(-pager.w, Math.min(pager.w, dx)));
  },
  { passive: false },
);

const swipeEnd = (ok, now) => {
  const s = swipe;
  swipe = null;
  if (!s?.lock || !pager || pager.done) return;
  const [t0, x0] = s.track[0],
    [t1, x1] = s.track[s.track.length - 1],
    v = t1 > t0 && now - t1 < 90 ? (x1 - x0) / (t1 - t0) : 0; // px per ms, 0 when the finger rested before letting go
  const far = Math.abs(pager.x) > pager.w * 0.25,
    flick = Math.abs(v) > 0.2 && Math.abs(pager.x) > 20 && Math.sign(v) === -pager.dir,
    turned = Math.abs(v) > 0.3 && Math.sign(v) === pager.dir;
  if (ok && (far || flick) && !turned) pagerGo(Math.round(Math.max(130, 240 * (1 - Math.abs(pager.x) / pager.w))));
  else pagerBack();
};

document.addEventListener('touchend', e => swipeEnd(true, e.timeStamp), { passive: true });
document.addEventListener('touchcancel', e => swipeEnd(false, e.timeStamp), { passive: true });
