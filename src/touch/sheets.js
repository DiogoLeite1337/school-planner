/* Sheets that are pulled down; ripple of the Material look */
let pull = null;

document.addEventListener(
  'touchstart',
  e => {
    pull = null;
    const m = e.target.closest?.('.menu.sheet');
    if (!m || e.touches.length !== 1) return;
    const list = e.target.closest('.sel-list') || m;
    if (list.scrollTop > 0 || m.scrollTop > 0 || e.target.closest('input,textarea')) return; // a scrolled list scrolls first
    pull = { m, y: e.touches[0].clientY, dy: 0 };
  },
  { passive: true },
);

document.addEventListener(
  'touchmove',
  e => {
    if (!pull) return;
    const dy = e.touches[0].clientY - pull.y;
    if (dy < 6 && !pull.dy) {
      if (dy < -6) pull = null;
      return;
    }
    pull.dy = Math.max(0, dy);
    if (e.cancelable) e.preventDefault(); // the list below must not bounce
    pull.m.classList.add('pulling');
    pull.m.style.transform = `translateY(${pull.dy / pageZoom()}px)`;
  },
  { passive: false },
);

const pullEnd = () => {
  const p = pull;
  pull = null;
  if (!p || !p.dy) return;
  p.m.classList.remove('pulling');
  p.m.classList.add('pulled');
  if (p.dy > 70) {
    p.m.style.transform = 'translateY(100%)';
    setTimeout(closeMenu, 150);
  } else p.m.style.transform = '';
};

document.addEventListener('touchend', pullEnd, { passive: true });
document.addEventListener('touchcancel', pullEnd, { passive: true });

/* ---------- Material look: the ripple starts where the finger touches ---------- */
document.addEventListener(
  'pointerdown',
  e => {
    if (document.documentElement.dataset.style !== 'material') return;
    const el = e.target.closest?.('.btn,.icon-btn,.nav-item,.chip,.list-row,.menu button,.bottombar button,.subnav a,.fold summary');
    if (!el) return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', (e.clientX - r.left) / pageZoom() + 'px');
    el.style.setProperty('--ry', (e.clientY - r.top) / pageZoom() + 'px');
    el.classList.remove('ripple');
    void el.offsetWidth;
    el.classList.add('ripple');
    setTimeout(() => el.classList.remove('ripple'), 340);
  },
  { passive: true },
);
