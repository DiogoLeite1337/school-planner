/* Frame of the page, addresses (#/…), drawing a page */
let route = { page: 'today', args: [] };

function parseHash() {
  const part = x => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x; // a damaged link must not stop the planner from starting
    }
  };
  /* split first: the name of a folder may contain “/” */
  const [page, ...args] = location.hash.replace(/^#\/?/, '').split('/').map(part);
  return Object.hasOwn(PAGES, page) ? { page, args } : { page: 'today', args: [] };
}

function go(path) {
  const h = '#/' + path;
  if (location.hash === h) rerender();
  else location.hash = h;
}

/* Going back returns to the place where the page was left; a page opened from a menu or a link begins at the top.
   Every new entry of the history gets a mark, so an entry that has one already was reached by going back (or forward again). */
const placeOf = new Map(); // page → how far it was scrolled down
let goingBack = false;

try {
  history.scrollRestoration = 'manual';
} catch {}

function markEntry() {
  if (history.state?.spPage || isLayerState(history.state)) return false;
  try {
    history.replaceState({ ...history.state, spPage: 1 }, '');
  } catch {}
  return true;
}

window.addEventListener('hashchange', () => {
  if (lastPage) placeOf.set(lastPage, window.scrollY);
  const back = !markEntry() || goingBack;
  goingBack = false;
  route = parseHash();
  closeMenu();
  $$('.toast[data-here]').forEach(x => x.remove());
  syncModals();
  renderPage(true);
  const y = back && placeOf.get(lastPage);
  if (y) window.scrollTo(0, y);
});

/* the sidebar as icons only: chosen by the teacher, or a phone held sideways */
const narrowSidebar = () => S.settings.sidebarCollapsed || (innerHeight <= 500 && TOUCH.coarse.matches);

function shellHtml() {
  return `
  <div class="app ${narrowSidebar() ? 'collapsed' : ''}" id="app">
    <aside class="sidebar" id="sidebar"></aside>
    <div class="main">
      <header class="topbar" id="topbar">
        <button class="icon-btn bordered back-btn" data-a="goBack" id="backBtn" hidden aria-label="${t('Back')}">${icon('left')}</button>
        <div class="topbar-title"><a class="crumb" id="crumb"></a><h1 id="pageTitle"></h1></div>
        <div class="hist-btns"><button class="icon-btn" data-a="undo" id="undoBtn" disabled title="${t('Undo')}${TOUCH_ONLY ? '' : ' (Ctrl Z)'}" aria-label="${t('Undo')}">${icon('undo')}</button><button class="icon-btn" data-a="redo" id="redoBtn" disabled title="${t('Redo')}${TOUCH_ONLY ? '' : ' (Ctrl Y)'}" aria-label="${t('Redo')}">${icon('redo')}</button></div>
        <button class="search-btn" data-a="palette" aria-label="${t('Search or jump to…')}${TOUCH_ONLY ? '' : ' Ctrl K'}">${icon('search', 'sm')}<span class="label">${t('Search or jump to…')}</span><span class="kbd">Ctrl K</span></button>
        <div class="save-state desktop-only" id="saveState" title="${t('Saved automatically in this browser')}"><span class="dot"></span><span class="label">${t('All changes saved')}</span></div>
        <button class="icon-btn" data-a="notifs" id="bellBtn" aria-label="${t('Reminders')}">${icon('bell')}</button>
        <button class="icon-btn desktop-only" data-a="toggleTheme" aria-label="${t('Theme')}" id="themeBtn">${icon('moon')}</button>
        <button class="btn primary desktop-only" data-a="quickAdd">${icon('plus', 'sm')}<span>${t('New')}</span></button>
      </header>
      <nav class="subnav" id="subnav" aria-label="${t('Pages')}" hidden></nav>
      <main class="content" id="view"></main>
    </div>
    <nav class="bottombar" id="bottombar" aria-label="${t('Menu')}"></nav>
  </div>`;
}

/* rebuild the whole layout (language change, onboarding) without leaving dead dialogs behind */
function rebuildShell() {
  modalStack.slice().forEach(m => m.close('rebuild'));
  closeMenu();
  document.body.innerHTML = shellHtml();
  syncModals();
}

function renderTopbar() {
  const p = PAGES[route.page];
  setText($('#pageTitle'), subnavArea()?.label || (p.title ? p.title(route.args) : '')); // with tabs, the title names the area and the tab the page
  const back = p.back ? p.back(route.args) : null;
  const cr = $('#crumb');
  setText(cr, p.crumb ? p.crumb(route.args) : '');
  cr.hidden = !cr.textContent;
  if (back) cr.setAttribute('href', '#/' + back);
  else cr.removeAttribute('href');
  $('#backBtn').hidden = !back;
  $('#backBtn').dataset.to = back || '';
  document.title = ((p.title && p.title(route.args)) || APP_NAME) + ' · ' + APP_NAME;
  const due = dueItems().filter(x => x.date <= todayISO() || x.kind !== 'exam').length + correctionQueue().length;
  setHtml($('#bellBtn'), icon('bell') + (due || calLog.all().length ? '<span class="badge-dot"></span>' : ''));
  setHtml($('#themeBtn'), icon(currentTheme() === 'dark' ? 'sun' : 'moon'));
  updateSaveState();
  histButtons();
}

let lastPage = null;

/* rows that scroll sideways (tabs, class chips) show the chosen one */
function centerInRow(el) {
  const box = el.parentElement;
  if (box && box.scrollWidth > box.clientWidth)
    box.scrollLeft = Math.max(0, el.offsetLeft - box.offsetLeft - box.clientWidth / 2 + el.offsetWidth / 2);
}

function renderPage(scrollTop = false) {
  const view = $('#view');
  if (!view) return;
  pagerClose();
  const p = PAGES[route.page];
  const keepScroll = !scrollTop && lastPage === route.page + route.args.join('/');
  const y = window.scrollY;
  const active = document.activeElement;
  const activeKey = active && active.dataset && active.dataset.key;
  const caret = activeKey && 'selectionStart' in active ? [active.value, active.selectionStart, active.selectionEnd] : null;
  $('#app')?.classList.toggle('teach-on', route.page === 'teach');
  try {
    p.render(view, route.args);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<div class="callout danger">${icon('alert')}<div><strong>${t('Something went wrong on this page.')}</strong><div class="mono" style="font-size:12px">${esc(errMsg(e))}</div></div></div>`;
  }
  nameControls(view);
  if (route.page !== 'teach') screenOn(false);
  lastPage = route.page + route.args.join('/');
  lastRoom = roomKey();
  $$('.class-switch .on, .tabs .on, .chip-strip .on, .rep-list .on, .seg > .on', view).forEach(centerInRow);
  if (route.page !== 'teach') {
    const area = areaOf(route.page);
    if (area && area.pages.some(x => x.id === route.page)) areaLast.set(area.id, route.page);
    if (innerWidth > 820) renderSidebar();
    else renderBottombar();
    renderTopbar();
    renderSubnav();
  }
  if (keepScroll) window.scrollTo(0, y);
  else window.scrollTo(0, 0);
  pickDraw();
  if (activeKey) {
    const el = $(`[data-key="${CSS.escape(activeKey)}"]`, view);
    if (el) {
      el.focus();
      if (el.select && el.type !== 'checkbox')
        try {
          if (caret && caret[0] === el.value) el.setSelectionRange(caret[1], caret[2]);
          else el.setSelectionRange(el.value.length, el.value.length);
        } catch {}
    }
  }
}

/* somebody is in the middle of a word: what arrives from another device waits, a new page would lose the text */
function typingNow() {
  const a = document.activeElement;
  if (!a) return false;
  if (a.isContentEditable) return true;
  return (
    /^(INPUT|TEXTAREA)$/.test(a.tagName) &&
    !['checkbox', 'radio', 'button', 'range', 'color', 'file'].includes(a.type) &&
    a.value !== a.defaultValue
  );
}

function rerender() {
  if ($('#view')) renderPage(false);
}
