/* The bar at the bottom of the phone: three places that everybody fills as he likes (per device), “+” in the middle, “More” at the end.
   A place holds an area ('tasks') or one page of it ('p:grades'). */
const BAR_USUAL = ['today', 'cal', 'tasks'];

function barOptions() {
  return navAreas().flatMap(a => [
    { id: a.id, area: a.id, label: a.label, icon: a.icon, to: areaHome(a) },
    ...(a.pages.length > 1
      ? a.pages
          .filter(p => p.label !== a.label)
          .map(p => ({ id: 'p:' + p.id, area: a.id, page: p.id, label: p.label, icon: p.icon, to: p.id }))
      : []),
  ]);
}

function barPlaces() {
  let own = [];
  try {
    own = JSON.parse(localStorage.getItem('sp-bar') || '[]') || [];
  } catch {}
  const all = barOptions(),
    out = [];
  BAR_USUAL.forEach((usual, i) => {
    /* hidden in the settings meanwhile: what usually stands there, or the first thing that is not in the bar yet */
    const free = x => x && !out.includes(x);
    out.push([own[i], usual].map(id => all.find(x => x.id === id)).find(free) || all.find(free));
  });
  return out.filter(Boolean);
}

function barSet(i, id) {
  const now = barPlaces().map(x => x.id),
    at = now.indexOf(id);
  if (at >= 0) now[at] = now[i]; // it is in the bar already: the two change places
  now[i] = id;
  try {
    if (now.join() === BAR_USUAL.join()) localStorage.removeItem('sp-bar');
    else localStorage.setItem('sp-bar', JSON.stringify(now));
  } catch {}
  renderBottombar();
  if (route.page === 'settings') rerender();
}

function renderBottombar() {
  const bb = $('#bottombar');
  if (!bb) return;
  const places = barPlaces(),
    page = route.page === 'class' ? 'classes' : route.page,
    area = areaOf(route.page)?.id,
    on = places.find(x => x.page === page) || places.find(x => !x.page && x.area === area);
  const button = (x, i) => {
    const n =
      x.id === 'tasks'
        ? counts().overdue
        : x.page
          ? (c => (c?.alert ? c.n : 0))(PAGE_DEFS()[x.page].count?.())
          : areaAlert(navAreas().find(a => a.id === x.area));
    return `<button class="${x === on ? 'on' : ''}" data-a="nav" data-to="${x.to}" data-place="${i}"><i class="ic">${icon(x.icon)}</i><span>${esc(x.label)}</span>${n ? `<span class="badge-dot">${n}</span>` : ''}</button>`;
  };
  setHtml(
    bb,
    [
      ...places.slice(0, 2).map(button),
      `<button class="fab" data-a="quickAdd" aria-label="${t('New')}"><span class="c">${icon('plus')}</span></button>`,
      ...places.slice(2).map((x, i) => button(x, i + 2)),
      `<button class="${on ? '' : 'on'}" data-a="moreMenu"><i class="ic">${icon('menu')}</i><span>${t('More')}</span></button>`,
    ].join(''),
  );
}

/* hold a button of the bar: put something else there */
document.addEventListener('contextmenu', e => {
  const b = e.target.closest?.('#bottombar [data-place]');
  if (!b) return;
  e.preventDefault();
  const i = +b.dataset.place,
    now = barPlaces();
  popMenu(b, [
    { title: t('What should stand here?') },
    ...barOptions().map(x => ({ label: x.label, icon: x.icon, on: now[i]?.id === x.id, act: () => barSet(i, x.id) })),
  ]);
});

function barCard() {
  if (!TOUCH_ONLY && !isMobile()) return '';
  const all = barOptions(),
    now = barPlaces();
  return `<div class="card" id="barCard"><div class="card-head"><h3>${icon('phone', 'sm')}${t('Bar at the bottom')}</h3></div><div class="card-body"><div class="bar-pick">${now
    .map(
      (x, i) =>
        `<select data-c="barPlace" data-n="${i}" aria-label="${t('Place {n}', { n: i + 1 })}">${all.map(o => `<option value="${o.id}" ${o.id === x.id ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}</select>`,
    )
    .join(
      '',
    )}</div><div class="hint mt-8">${t('Three pages that you reach with one tap. You can also hold a button of the bar. Saved for this device.')}</div></div></div>`;
}

C.barPlace = el => barSet(+el.dataset.n, el.value);
