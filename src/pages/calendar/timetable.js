/* Timetable: the real week and the usual week */
/* ---------- Timetable: the real week (lessons, IFEN, tests, councils, holidays) or the usual week (the template) ---------- */
let ttView = 'week',
  ttCursor = '',
  ttDay = '',
  ttShown = '';

/* on a free weekend the coming week is the interesting one */
function ttStart() {
  const d = todayISO();
  return weekdayOf(d) >= 6 && !dayItems(d).timed.length ? addDaysISO(iso(startOfWeek(d)), 7) : d;
}

function ttWeekHtml(bells) {
  if (!ttCursor) ttCursor = ttStart();
  const mon = iso(startOfWeek(ttCursor));
  const today = todayISO();
  const all = [1, 2, 3, 4, 5, 6].map(i => addDaysISO(mon, i - 1));
  const items = Object.fromEntries(all.map(d => [d, dayItems(d)]));
  const week = all.filter((d, i) => i < 5 || items[d].timed.length);
  /* phone: one day at a time, the days of the week as chips */
  const mob = isMobile();
  const sel = week.includes(ttDay) ? ttDay : week.includes(today) ? today : week[0];
  const dates = mob ? [sel] : week;
  ttShown = mob ? sel : '';
  const dayChips = mob ? dayStrip(sel, 'ttDay') : '';
  const inBell = (x, b) => mins(x.start) < mins(b.end) && mins(x.end) > mins(b.start);
  const timedOf = d =>
    items[d].timed
      .map(x => {
        const o = x.item || {};
        return { x, start: o.start || '', end: endOf(o) };
      })
      .filter(y => y.start && y.end);
  const chip = (y, b) => {
    const x = y.x,
      o = x.item || {};
    const first = !b || bells.find(bb => inBell(y, bb)) === b;
    const tm = first ? `<span class="tt-time">${y.start}–${y.end}</span>` : '';
    if (x.type === 'lesson' || x.type === 'training') {
      const c = classOf(o.classId);
      const name = lessonName(o);
      return `<button class="ev tt-ev ${o.status === 'cancelled' ? 'cancelled' : ''} ${o.status === 'done' ? 'done' : ''} ${x.type === 'training' ? 'training' : ''} ${c.duty ? 'duty' : ''} ${first ? '' : 'cont'}" style="--c:${esc(c.color)}" data-a="openLesson" data-id="${esc(o.id)}" data-drop="lesson:${esc(o.id)}" ${o.status === 'done' ? '' : dragAttr('lesson', o.id)}><strong class="ellipsis">${esc(name)}</strong>${first ? `<span class="ellipsis faint">${esc(c.duty ? (name.includes(o.room) ? '' : o.room || '') : [o.topic, o.room].filter(Boolean).join(' · '))}</span>` : ''}${tm}</button>`;
    }
    if (x.type === 'exam')
      return `<button class="ev tt-ev exam ${first ? '' : 'cont'}" data-a="openExamEv" data-id="${o.id}" ${dragAttr('exam', o.id)}><strong class="ellipsis">${icon('award', 'sm')} ${esc(classOf(o.classId).name)}</strong>${first ? `<span class="ellipsis faint">${esc(o.title)}</span>` : ''}${tm}</button>`;
    if (x.type === 'trainingItem')
      return `<button class="ev tt-ev training ${first ? '' : 'cont'}" style="--c:#0f766e" data-a="openTrainingEv" data-id="${o.id}"><strong class="ellipsis">${esc(o.title)}</strong>${first && o.location ? `<span class="ellipsis faint">${esc(o.location)}</span>` : ''}${tm}</button>`;
    if (x.type === 'council') {
      const k = x.item,
        c = classOf(k.classId);
      return `<button class="ev tt-ev council ${first ? '' : 'cont'}" style="--c:${esc(c.color || '#7c3aed')}" data-a="openCouncil" data-id="${k.id}"><strong class="ellipsis">${icon('users', 'sm')} ${esc(councilTitle(k.k))}</strong>${tm}</button>`;
    }
    return '';
  };
  const head = dates
    .map(d => {
      const di = items[d].info;
      const off = items[d].allday.filter(a => a.type === 'holiday');
      const ad = items[d].allday.filter(a => a.type === 'exam' || a.type === 'trainingItem' || a.type === 'council');
      return `<th class="tt-day ${d === today ? 'today' : ''} ${di.school ? '' : 'off'}"><div>${weekdayName(weekdayOf(d), isMobile() ? 'short' : 'long')} <span class="faint">${fmtDate(d, { day: 'numeric', month: 'numeric' })}</span></div>${off.map(h => `<div class="tt-off">${icon('palm', 'sm')} ${esc(h.title)}</div>`).join('')}${ad.map(a => (a.type === 'exam' ? `<button class="tt-allday exam" data-a="openExamEv" data-id="${a.item.id}">${icon('award', 'sm')} ${esc(classOf(a.item.classId).name)} · ${esc(a.title)}</button>` : a.type === 'council' ? `<button class="tt-allday" data-a="openCouncil" data-id="${a.item.id}">${icon('users', 'sm')} ${esc(a.title)}</button>` : `<button class="tt-allday training" data-a="openTrainingEv" data-id="${a.item.id}">${esc(a.title)}</button>`)).join('')}</th>`;
    })
    .join('');
  const label = (n, from, to) =>
    `<th class="sticky-col tt-bell">${n ? `<div style="font-weight:700">${n}.</div>` : ''}<div class="faint"><span>${from}</span><span class="dash">–</span><span>${to}</span></div></th>`;
  const bellRow = b =>
    `<tr>${label(b.n, b.start, b.end)}${dates
      .map(
        d =>
          `<td class="tt-cell ${d === today ? 'today' : ''} ${items[d].info.school ? '' : 'off'}" data-drop="when:${d}|${b.start}">${timedOf(
            d,
          )
            .filter(y => inBell(y, b))
            .map(y => chip(y, b))
            .join('')}</td>`,
      )
      .join('')}</tr>`;
  /* between two bells, before the first or after the last one (break supervisions, IFEN afternoons, evening councils): a row of its own at the right place */
  const outside = Object.fromEntries(dates.map(d => [d, timedOf(d).filter(y => !bells.some(b => inBell(y, b)))]));
  const gapRow = i => {
    const here = y => (i === 0 || mins(y.start) >= mins(bells[i - 1].end)) && (i === bells.length || mins(y.start) < mins(bells[i].start));
    const list = dates.map(d => outside[d].filter(here));
    const all = list.flat();
    if (!all.length) return '';
    return `<tr class="tt-gap">${label(
      '',
      all.map(y => y.start).sort()[0],
      all
        .map(y => y.end)
        .sort()
        .pop(),
    )}${dates.map((d, k) => `<td class="tt-cell ${d === today ? 'today' : ''}">${list[k].map(y => chip(y, null)).join('')}</td>`).join('')}</tr>`;
  };
  const rows = bells.map((b, i) => gapRow(i) + bellRow(b)).join('') + gapRow(bells.length);
  const ab = abWeekOf(mon);
  const title = `<div class="cal-title grow ellipsis" data-page-head data-strip-title>${esc(fmtRange(week[0], week[week.length - 1]))} <span class="faint" style="font-weight:500;font-size:13px">· ${t('Week')} ${isoWeek(mon)}${ab ? ' ' + ab : ''}</span></div>`;
  return `${
    mob
      ? `<div class="strip-head">${title}<button class="btn sm" data-a="ttToday">${t('Today')}</button></div>`
      : `<div class="cal-toolbar mb-12"><div class="row"><button class="icon-btn bordered" data-a="ttNav" data-dir="-1" aria-label="${t('Previous week')}">${icon('left')}</button><button class="btn" data-a="ttToday">${t('This week')}</button><button class="icon-btn bordered" data-a="ttNav" data-dir="1" aria-label="${t('Next week')}">${icon('right')}</button></div>${title}</div>`
  }
    ${dayChips}<div class="pager"><div data-page-slide><div class="table-wrap tt-week" data-tt-week><table class="table tt-table" style="--ttn:${dates.length}"><thead><tr><th class="sticky-col"></th>${head}</tr></thead><tbody>${rows}</tbody></table></div></div></div>`;
}

/* phone: one day on or back, over the weekend into the next week; wide screens: a week */
function ttMove(dir) {
  if (!isMobile()) {
    ttCursor = addDaysISO(ttCursor || todayISO(), 7 * dir);
    ttDay = ttDay ? addDaysISO(ttDay, 7 * dir) : '';
    return;
  }
  let d = addDaysISO(ttShown || ttCursor || todayISO(), dir);
  while (weekdayOf(d) >= 6 && !dayItems(d).timed.length) d = addDaysISO(d, dir);
  ttDay = ttCursor = d;
}

A.ttNav = el => pageTo(() => ttMove(+el.dataset.dir));

A.ttToday = () =>
  pageTo(() => {
    ttCursor = ttStart();
    ttDay = '';
  });

A.ttDay = el =>
  pageTo(() => {
    ttDay = ttCursor = el.dataset.d;
  });

A.ttView = el => {
  ttView = el.dataset.v;
  rerender();
};

PAGES.timetable = {
  title: () => t('Timetable'),
  render(root) {
    const bells = S.settings.bells || [];
    const seg = `<div class="seg"><button class="${ttView === 'week' ? 'on' : ''}" data-a="ttView" data-v="week">${t('Week')}</button><button class="${ttView === 'usual' ? 'on' : ''}" data-a="ttView" data-v="usual">${t('Usual week')}</button></div>`;
    if (ttView === 'week') {
      const rowH = rowFill(bells.length, 334, 52, 92);
      root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Your real week: lessons from WebUntis, IFEN sessions, tests and class councils. Change the weekly lessons under “Usual week”.')}</p></div>
        <div class="toolbar">${seg}${calSyncBtn()}</div></div>${calNotice()}<div style="--tt-h:${rowH}px">${ttWeekHtml(bells)}</div>`;
      bindStrips(root);
      const wrap = $('[data-tt-week]', root),
        td = $('th.today', root);
      if (wrap && td && wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft = Math.max(0, td.offsetLeft - 90);
      return;
    }
    const days = [1, 2, 3, 4, 5, ...(S.timetable.some(s => +s.day === 6) ? [6] : [])];
    const live = s => !s.to || s.to >= todayISO(); /* ended slots (e.g. replaced by WebUntis) stay in the past only */
    const slotsFor = d => S.timetable.filter(s => +s.day === d && !classOf(s.classId).archived && live(s));
    const load = S.classes
      .filter(c => !c.archived && !c.duty)
      .map(c => ({ c, n: S.timetable.filter(s => s.classId === c.id && live(s)).length, m: weeklyMinutes(c.id) }))
      .filter(x => x.n);
    const totalUnits = round1(sum(load.map(x => x.m)) / (+S.settings.period || 50));
    const uH = rowFill(bells.length, 330, 52, 88);
    // grid rows by bell periods
    const rows = bells
      .map(
        b =>
          `<tr><th class="sticky-col" style="width:84px"><div style="font-weight:700">${b.n}.</div><div class="faint" style="font-weight:500;font-size:11px">${b.start}–${b.end}</div></th>${days
            .map(d => {
              const here = slotsFor(d).filter(s => mins(s.start) < mins(b.end) && mins(s.end) > mins(b.start));
              return `<td data-drop="cell:${d}|${b.start}" style="padding:3px;vertical-align:top;min-width:120px;height:${uH}px" ${here.length ? '' : `data-a="newSlot" data-day="${d}" data-start="${b.start}" data-end="${b.end}" class="click"`}>${here
                .map(s => {
                  const c = classOf(s.classId);
                  const first = bells.find(bb => mins(s.start) < mins(bb.end) && mins(s.end) > mins(bb.start)) === b;
                  return `<button class="ev" style="position:relative;display:block;width:100%;height:auto;min-height:44px;--c:${esc(c.color)};text-align:left${first ? '' : ';opacity:.55'}" data-a="editSlot" data-id="${s.id}" ${dragAttr('slot', s.id)}><div class="t">${esc(s.label || c.name)}${s.week && s.week !== 'all' ? ` <span class="badge" style="height:16px;font-size:10px">${s.week}</span>` : ''}${s.from && s.from > todayISO() ? ` <span class="badge outline" style="height:16px;font-size:10px">${t('from {d}', { d: fmtShort(s.from) })}</span>` : ''}${s.to ? ` <span class="badge outline" style="height:16px;font-size:10px">${t('until {d}', { d: fmtShort(s.to) })}</span>` : ''}</div><div class="s">${esc([subjectOf(s.subjectId).name, s.room].filter(Boolean).join(' · '))}</div></button>`;
                })
                .join('')}</td>`;
            })
            .join('')}</tr>`,
      )
      .join('');
    const offGrid = S.timetable.filter(s => live(s) && !bells.some(b => mins(s.start) < mins(b.end) && mins(s.end) > mins(b.start)));
    root.innerHTML = `
      <div class="page-head"><div><p class="intro">${t('Enter each weekly lesson once. The calendar repeats it all year and skips holidays.')}</p></div>
        <div class="toolbar">${seg}${calSyncBtn()}<a class="btn" href="#/settings/bells">${icon('clock', 'sm')}${t('Bell times')}</a><button class="btn primary" data-a="newSlot">${icon('plus', 'sm')}${t('Add slot')}</button></div></div>
      ${load.length ? `<div class="row wrap mb-16">${load.map(x => `<span class="chip" style="cursor:default">${classTag(x.c.id)} <span class="faint">${numText(round1(x.m / (+S.settings.period || 50)))} ${t('lessons/wk')}</span></span>`).join('')}<span class="chip on" style="cursor:default">${t('Total')}: ${totalUnits} ${t('lessons/wk')}</span></div>` : ''}
      <div class="table-wrap"><table class="table"><thead><tr><th class="sticky-col"></th>${days.map(d => `<th style="text-align:center">${weekdayName(d, 'long')}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>
      ${offGrid.length ? `<div class="section-title">${t('Outside the bell times')}</div><div class="row wrap">${offGrid.map(s => `<button class="chip" data-a="editSlot" data-id="${s.id}">${classTag(s.classId)} ${weekdayName(+s.day)} ${s.start}–${s.end}</button>`).join('')}</div>` : ''}
      <div class="callout mt-16">${icon('sparkle', 'sm')}<div>${t('Tip: click an empty cell to add a lesson there, drag a lesson to another day or period. Double periods: choose “from period” and “to period”.')} ${S.settings.abWeeks ? '' : t('Alternating weeks (A/B) can be switched on in Settings.')}</div></div>`;
  },
};

A.newSlot = el => openSlotForm(null, el.dataset.day ? { day: +el.dataset.day, start: el.dataset.start, end: el.dataset.end } : {});
A.editSlot = el => openSlotForm(el.dataset.id);
