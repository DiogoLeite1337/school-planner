/* Settings · School years & holidays */
SETTINGS.years = {
  html() {
    const s = S.settings;
    const y = getActiveYear();
    return `<div class="grid c2">
    <div><div class="card mb-16"><div class="card-head"><h3>${t('School years')}</h3><div class="row"><button class="btn sm primary" data-a="newYear">${icon('sparkle', 'sm')}${t('Start new year')}</button><button class="btn sm" data-a="yearAdd">${icon('plus', 'sm')}${t('Year')}</button></div></div><div class="list">${S.years.map(yr => `<div class="list-row click" data-a="yearEdit" data-n="${esc(yr.name)}" data-entry="year:${esc(yr.name)}"><div class="grow"><div class="title">${esc(yr.name)} ${yr.name === s.activeYear ? `<span class="badge accent">${t('active')}</span>` : ''}</div><div class="sub">${fmtDate(yr.start)} – ${fmtDate(yr.end)}</div></div>${yr.name !== s.activeYear ? `<button class="btn sm" data-a="yearActivate" data-n="${esc(yr.name)}">${t('Activate')}</button>` : ''}<button class="icon-btn sm" data-a="yearEdit" data-n="${esc(yr.name)}">${icon('edit', 'sm')}</button></div>`).join('')}</div></div>
      <div class="card mb-16"><div class="card-head"><h3>${t('Periods {y}', { y: esc(y.name) })}</h3><button class="btn sm" data-a="periodsEdit">${icon('edit', 'sm')}</button></div><div class="card-body stack">${[
        'trimester',
        'semester',
      ]
        .map(
          tp =>
            `<div><div class="faint" style="font-size:12px;font-weight:600">${tp === 'trimester' ? t('Trimesters') : t('Semesters')}</div>${yearPeriods(
              y,
              tp,
            )
              .map(
                p =>
                  `<div class="row between" style="font-size:13px"><strong>${p.key}</strong><span>${fmtShort(p.start)} – ${fmtShort(p.end)}</span></div>`,
              )
              .join('')}</div>`,
        )
        .join('')}</div></div>
      <div class="card"><div class="card-head"><h3>${t('Your own days off & events')}</h3><div class="row">${S.customDays.length > 1 ? pickButton('day', 'sm') : ''}<button class="btn sm" data-a="customDayAdd" aria-label="${t('New')}">${icon('plus', 'sm')}</button></div></div><div class="list">${
        S.customDays
          .sort(by('start'))
          .map(
            d =>
              `<button class="list-row" data-a="editCustomDay" data-id="${d.id}" ${swipeAttr('day', d.id)} ${pickAttr('day', d.id)}><div class="grow"><div class="title">${esc(d.name)}</div><div class="sub">${fmtShort(d.start)}${d.end && d.end !== d.start ? ' – ' + fmtShort(d.end) : ''}</div></div><span class="badge ${d.type === 'noschool' ? 'ok' : ''}">${d.type === 'noschool' ? t('no lessons') : t('event')}</span></button>`,
          )
          .join('') || `<div class="empty sm">${t('e.g. Journée pédagogique, school trip, exam days')}</div>`
      }</div></div></div>
    <div class="card"><div class="card-head"><h3>${t('Official school holidays (Luxembourg)')}</h3><a class="btn sm ghost" href="https://men.public.lu/en/vacances-scolaires.html" target="_blank" rel="noopener">${t('Source')} ${icon('ext', 'sm')}</a></div><div class="list">${activeHolidays()
      .filter(h => h.end >= y.start && h.start <= y.end)
      .map(
        h =>
          `<div class="list-row"><span class="avatar sm" style="background:var(--ok-soft);color:var(--ok-text)">${icon('palm', 'sm')}</span><div class="grow"><div class="title">${esc(holidayName(h))}</div><div class="sub">${h.start === h.end ? fmtDay(h.start) : fmtShort(h.start) + ' – ' + fmtDate(h.end)}</div></div>${h.end >= todayISO() ? `<span class="when">${h.start > todayISO() ? relDay(h.start) : t('now')}</span>` : `<span class="faint">✓</span>`}</div>`,
      )
      .join('')}</div></div></div>`;
  },
};

A.yearActivate = el => {
  S.settings.activeYear = el.dataset.n;
  commit();
};

A.yearAdd = () => openYearForm(null);

A.yearEdit = el => openYearForm(el.dataset.n);

function openYearForm(name) {
  const y = name ? S.years.find(x => x.name === name) : null;
  const last = S.years[S.years.length - 1];
  const sy = last ? +last.start.slice(0, 4) + 1 : schoolNow().getFullYear();
  formModal({
    title: y ? t('Edit school year') : t('New school year'),
    fields: [
      { k: 'name', label: t('Name'), req: true, span: true },
      { k: 'start', label: t('First day'), type: 'date', req: true },
      { k: 'end', label: t('Last day'), type: 'date', req: true },
    ],
    value: y ? { ...y } : { name: `${sy}–${sy + 1}`, start: `${sy}-09-15`, end: `${sy + 1}-07-15` },
    onDelete:
      y && S.years.length > 1
        ? () => {
            withUndo(t('Deleted'), () => {
              S.years = S.years.filter(x => x !== y);
              if (S.settings.activeYear === y.name) S.settings.activeYear = S.years[0].name;
            });
          }
        : null,
    onSave(d) {
      if (d.end <= d.start) {
        toast(t('The last day must be after the first day'));
        return false;
      }
      if (S.years.some(x => x !== y && x.name === d.name)) {
        toast(t('This school year already exists'));
        return false;
      }
      if (y) {
        if (S.settings.activeYear === y.name) S.settings.activeYear = d.name;
        Object.assign(y, d);
      } else S.years.push({ ...d });
      S.years.sort(by('start'));
      commit();
    },
  });
}

A.periodsEdit = () => {
  const y = getActiveYear();
  const tri = yearPeriods(y, 'trimester'),
    sem = yearPeriods(y, 'semester');
  const fields = [
    { k: 'h1', type: 'heading', label: t('Trimesters') },
    ...tri.flatMap(p => [
      { k: p.key + 's', label: p.key + ' ' + t('from'), type: 'date' },
      { k: p.key + 'e', label: p.key + ' ' + t('to'), type: 'date' },
    ]),
    { k: 'h2', type: 'heading', label: t('Semesters') },
    ...sem.flatMap(p => [
      { k: p.key + 's', label: p.key + ' ' + t('from'), type: 'date' },
      { k: p.key + 'e', label: p.key + ' ' + t('to'), type: 'date' },
    ]),
  ];
  const v = {};
  [...tri, ...sem].forEach(p => {
    v[p.key + 's'] = p.start;
    v[p.key + 'e'] = p.end;
  });
  formModal({
    title: t('Periods {y}', { y: esc(y.name) }),
    sub: t('Filled in from the holidays — change them if your school uses other dates.'),
    fields,
    value: v,
    extraFoot: `<button type="button" class="btn ghost" data-reset>${t('Reset to default')}</button>`,
    onMount(m) {
      $('[data-reset]', m.root).onclick = () => {
        delete y.periods;
        commit();
        m.close();
      };
    },
    onSave(d) {
      y.periods = {
        trimester: tri.map(p => ({ key: p.key, start: d[p.key + 's'], end: d[p.key + 'e'] })),
        semester: sem.map(p => ({ key: p.key, start: d[p.key + 's'], end: d[p.key + 'e'] })),
      };
      commit();
    },
  });
};

A.customDayAdd = () => openCustomDayForm(null);
