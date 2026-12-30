/* Popover menus: popMenu(). On phones a sheet from the bottom (touch/) */
/* ---------- Popover menu ----------
   Computer / tablet: a popover next to the button. Phone: a bottom sheet with big rows (touch.js has the details).
   Tapping the same button again closes it. */
let openMenuEl = null;

// CSS zoom of the page (browser / Android content size); screen coordinates are divided by it before they are used as CSS lengths
function pageZoom() {
  return parseFloat(document.documentElement.style.zoom) || 1;
}

function closeMenu() {
  if (!openMenuEl) return;
  const m = openMenuEl;
  openMenuEl = null;
  document.removeEventListener('pointerdown', m._outside, true);
  m._select?.removeAttribute('aria-expanded');
  m._anchor?.classList?.remove('menu-open');
  m._backdrop?.remove();
  m.remove();
}

function popMenu(anchor, items, { align = 'right', className = '', html = '', width = 0, title = '' } = {}) {
  if (openMenuEl && openMenuEl._anchor === anchor && anchor !== document.body) {
    closeMenu();
    return null;
  }
  closeMenu();
  const sheet = typeof useSheet === 'function' && useSheet();
  const m = document.createElement('div');
  m.className = 'menu ' + className + (sheet ? ' sheet' : '');
  m.setAttribute('role', 'menu');
  const body =
    html ||
    items
      .map((it, i) =>
        it === '-'
          ? '<div class="sep"></div>'
          : it.title
            ? `<div class="menu-title">${esc(it.title)}</div>`
            : `<button type="button" data-i="${i}" class="${it.danger ? 'danger' : ''}${it.on ? ' on' : ''}">${it.icon ? icon(it.icon, 'sm') : ''}<span>${esc(it.label)}${it.sub ? `<small>${esc(it.sub)}</small>` : ''}</span>${it.badge ? `<b class="count alert">${it.badge}</b>` : ''}</button>`,
      )
      .join('');
  m.innerHTML = sheet
    ? `<div class="sheet-grip" aria-hidden="true"></div>${title ? `<div class="sheet-title">${esc(title)}</div>` : ''}${body}`
    : body;
  if (sheet) {
    const bd = document.createElement('div');
    bd.className = 'menu-backdrop';
    bd.addEventListener('click', e => {
      e.preventDefault();
      e.stopPropagation();
      closeMenu();
    });
    document.body.appendChild(bd);
    m._backdrop = bd;
  }
  document.body.appendChild(m);
  openMenuEl = m;
  m._anchor = anchor;
  anchor.classList?.add('menu-open');
  if (!sheet) {
    if (width) m.style.minWidth = Math.max(width, 180) + 'px';
    const z = pageZoom(),
      rr = anchor.getBoundingClientRect(),
      r = { left: rr.left / z, right: rr.right / z, top: rr.top / z, bottom: rr.bottom / z };
    const vw = innerWidth / z,
      vh = innerHeight / z;
    // room below or above the button, whichever is larger; long lists scroll inside the menu
    const sT = safeEdge('t') / z,
      sB = safeEdge('b') / z,
      below = vh - sB - r.bottom - 14,
      above = r.top - sT - 14;
    if (m.offsetHeight > below && above > below) m.style.maxHeight = above + 'px';
    else if (m.offsetHeight > below) m.style.maxHeight = Math.max(160, below) + 'px';
    const mw = m.offsetWidth,
      mh = m.offsetHeight;
    let left = align === 'right' ? r.right - mw : r.left;
    left = clamp(left, 8 + safeEdge('l') / z, vw - mw - 8 - safeEdge('r') / z);
    let top = r.bottom + 6;
    if (top + mh > vh - sB - 8) top = Math.max(8 + sT, r.top - mh - 6);
    m.style.left = left + 'px';
    m.style.top = top + 'px';
  }
  if (!html)
    $$('[data-i]', m).forEach(
      b =>
        (b.onclick = e => {
          e.stopPropagation();
          const it = items[+b.dataset.i];
          closeMenu();
          it.act && it.act();
        }),
    );
  // a press outside closes it (not the button that opened it: its click toggles)
  m._outside = e => {
    if (m.contains(e.target) || e.target === m._backdrop || (anchor !== document.body && anchor.contains?.(e.target))) return;
    closeMenu();
  };
  setTimeout(() => {
    if (openMenuEl === m) document.addEventListener('pointerdown', m._outside, true);
  }, 0);
  if (typeof layerOpened === 'function') layerOpened();
  return m;
}

// close on a real size change (rotation, window resize) — not when the phone keyboard opens or the address bar hides
let _menuW = innerWidth;

window.addEventListener('resize', () => {
  if (Math.abs(innerWidth - _menuW) > 40) closeMenu();
  _menuW = innerWidth;
});
