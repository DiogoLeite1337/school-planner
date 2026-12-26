/* Drop-down lists in the style of the planner */
const selectEligible = s =>
  s && s.tagName === 'SELECT' && !s.multiple && !(s.size > 1) && !s.disabled && s.options.length > 0 && !s.closest('[data-native-select]');

const foldText = s =>
  String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();

function selectEntries(sel) {
  const out = [];
  const add = (o, group) => {
    if (o.hidden || o.style.display === 'none') return;
    out.push({ o, label: o.label || o.textContent, group });
  };
  for (const ch of sel.children) {
    if (ch.tagName === 'OPTGROUP') {
      if (ch.hidden) continue;
      out.push({ title: ch.label });
      [...ch.children].forEach(o => add(o, ch.label));
    } else if (ch.tagName === 'OPTION') add(ch, '');
  }
  return out;
}

function openSelectMenu(sel, viaKey = false) {
  if (openMenuEl && openMenuEl._select === sel) {
    closeMenu();
    return;
  }
  const entries = selectEntries(sel);
  if (!entries.some(e => e.o)) return;
  const searchable = entries.filter(e => e.o).length > 12;
  const field = sel.closest('.field');
  const title =
    sel.getAttribute('aria-label') ||
    $(':scope > label', field || document.createElement('div'))?.textContent?.replace(/\s*\*$/, '') ||
    sel.title ||
    '';
  const html = `${searchable ? `<div class="sel-search">${icon('search', 'sm')}<input type="search" placeholder="${esc(t('Search…'))}" aria-label="${esc(t('Search…'))}" autocomplete="off"></div>` : ''}
    <div class="sel-list" role="listbox">${entries
      .map((e, i) =>
        e.title != null
          ? `<div class="menu-title" data-grp="${esc(e.title)}">${esc(e.title)}</div>`
          : `<button type="button" role="option" data-oi="${i}" class="${e.o.selected ? 'on' : ''}" aria-selected="${e.o.selected}" ${e.o.disabled ? 'disabled' : ''}><span class="grow">${esc(e.label.trim() || '—')}</span>${e.o.selected ? icon('check', 'sm') : ''}</button>`,
      )
      .join('')}</div>`;
  const m = popMenu(sel, [], {
    html,
    align: 'left',
    className: 'sel-menu' + (searchable ? ' searchable' : ''),
    width: sel.getBoundingClientRect().width / pageZoom(),
    title,
  });
  if (!m) return;
  m._select = sel;
  sel.setAttribute('aria-expanded', 'true');
  const pick = i => {
    const o = entries[i]?.o;
    closeMenu();
    if (!o || o.disabled) return;
    if (!TOUCH.coarse.matches) sel.focus({ preventScroll: true });
    if (!o.selected) {
      o.selected = true;
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  $$('[data-oi]', m).forEach(
    b =>
      (b.onclick = e => {
        e.stopPropagation();
        pick(+b.dataset.oi);
      }),
  );
  const opts = () => $$('[data-oi]:not([hidden]):not([disabled])', m);
  const cur = $('[data-oi].on', m) || opts()[0];
  if (cur) {
    const list = $('.sel-list', m);
    list.scrollTop = Math.max(0, cur.offsetTop - list.clientHeight / 2 + cur.offsetHeight / 2);
  }
  const inp = $('.sel-search input', m);
  if (inp) {
    inp.oninput = () => {
      const q = foldText(inp.value).trim();
      entries.forEach((e, i) => {
        if (!e.o) return;
        const b = $(`[data-oi="${i}"]`, m);
        b.hidden = !!q && !foldText(e.label + ' ' + e.group).includes(q);
      });
      $$('[data-grp]', m).forEach(h => {
        let n = h.nextElementSibling,
          any = false;
        while (n && !n.dataset.grp) {
          if (!n.hidden) any = true;
          n = n.nextElementSibling;
        }
        h.hidden = !any;
      });
    };
    inp.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const f = opts()[0];
        if (f) pick(+f.dataset.oi);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        opts()[0]?.focus();
      }
    };
  }
  // keyboard: arrows move, Enter picks, Esc closes, letters jump (computer)
  let typed = '',
    typedAt = 0;
  m.addEventListener('keydown', e => {
    const list = opts();
    let i = list.indexOf(document.activeElement);
    if (i < 0 && document.activeElement === m && cur) i = list.indexOf(cur); // opened with the mouse: arrows start from the chosen row
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = e.key === 'ArrowDown' ? Math.min(list.length - 1, i + 1) : i <= 0 ? -1 : i - 1;
      if (n < 0 && inp) inp.focus();
      else list[Math.max(0, n)]?.focus();
    } else if (e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      (e.key === 'Home' ? list[0] : list[list.length - 1])?.focus();
    } else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault();
      closeMenu();
      sel.focus({ preventScroll: true });
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && document.activeElement !== inp) {
      typed = Date.now() - typedAt > 700 ? e.key : typed + e.key;
      typedAt = Date.now();
      const hit = list.find(b => foldText(b.textContent).startsWith(foldText(typed)));
      if (hit) {
        e.preventDefault();
        hit.focus();
      }
    }
  });
  // keyboard: straight onto the chosen row; mouse: the list takes the keys without showing a focus ring
  m.tabIndex = -1;
  if (!TOUCH.coarse.matches) setTimeout(() => (inp || (viaKey ? cur : m))?.focus({ preventScroll: true }), 0);
}

// touch: a tap (not a scroll) on a dropdown opens the sheet; preventing the touchend stops the system picker
let selTouch = null;

document.addEventListener(
  'touchstart',
  e => {
    const s = e.target.closest?.('select');
    selTouch = selectEligible(s) && e.touches.length === 1 ? { s, x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
  },
  { passive: true, capture: true },
);

document.addEventListener(
  'touchmove',
  e => {
    if (selTouch && e.touches[0] && Math.hypot(e.touches[0].clientX - selTouch.x, e.touches[0].clientY - selTouch.y) > 10) selTouch = null;
  },
  { passive: true, capture: true },
);

document.addEventListener(
  'touchend',
  e => {
    const st = selTouch;
    selTouch = null;
    if (!st) return;
    if (e.target.closest?.('select') !== st.s) return;
    e.preventDefault();
    openSelectMenu(st.s);
  },
  { passive: false, capture: true },
);

// mouse: replace the system list
document.addEventListener(
  'mousedown',
  e => {
    const s = e.target.closest?.('select');
    if (!selectEligible(s) || e.button !== 0) return;
    e.preventDefault();
    if (document.activeElement !== s) s.focus({ preventScroll: true });
    openSelectMenu(s);
  },
  true,
);

// keyboard on a focused dropdown: Space, Enter, F4 or Alt+↓ open the list (arrows still change it directly)
document.addEventListener(
  'keydown',
  e => {
    const s = e.target;
    if (!selectEligible(s) || e.ctrlKey || e.metaKey) return;
    if (e.key === ' ' || e.key === 'Enter' || e.key === 'F4' || (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))) {
      e.preventDefault();
      e.stopPropagation();
      openSelectMenu(s, true);
    }
  },
  true,
);
