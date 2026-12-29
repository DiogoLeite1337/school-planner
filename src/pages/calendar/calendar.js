/* Calendar: the page */
PAGES.calendar = {
  title: () => t('Calendar'),
  render(root) {
    const v = calView();
    let dates = [],
      title = '';
    if (v === 'week') {
      const s = startOfWeek(calCursor);
      const n = S.settings.showWeekend ? 7 : 5;
      dates = Array.from({ length: n }, (_, i) => iso(addDays(s, i)));
      if (!S.settings.showWeekend) {
        [5, 6].forEach(i => {
          const d = iso(addDays(s, i));
          if (dayItems(d).timed.length) dates.push(d);
        });
      }
      title = fmtRange(dates[0], dates[dates.length - 1]);
    } else if (v === 'day') {
      dates = [calCursor];
      title = fmtLong(calCursor);
    } else if (v === 'month') title = fmtDate(calCursor, { month: 'long', year: 'numeric' });
    else title = fmtRange(calCursor, addDaysISO(calCursor, 13));
    const views = [
      ['day', t('Day')],
      ['week', t('Week')],
      ['month', t('Month')],
      ['agenda', t('Agenda')],
    ].filter(([k]) => !(isMobile() && k === 'week'));
    const body = v === 'month' ? monthGrid() : v === 'agenda' ? agendaList(calCursor) : timeGrid(dates);
    const di = dayInfo(calCursor);
    const strip = isMobile() && (v === 'day' || v === 'agenda');
    root.innerHTML = `${calNotice()}
      <div class="cal-toolbar ${strip ? 'with-strip' : ''}">
        <div class="row"><button class="icon-btn bordered" data-a="calNav" data-dir="-1" aria-label="${t('Previous')}">${icon('left')}</button><button class="btn" data-a="calToday">${t('Today')}</button><button class="icon-btn bordered" data-a="calNav" data-dir="1" aria-label="${t('Next')}">${icon('right')}</button></div>
        <div class="cal-title grow ellipsis" data-page-head ${strip ? 'data-strip-title' : ''}>${esc(title)}${v === 'week' ? ` <span class="faint" style="font-weight:500;font-size:13px">· ${t('Week')} ${isoWeek(dates[0])}${abWeekOf(dates[0]) ? ' ' + abWeekOf(dates[0]) : ''}</span>` : ''}</div>
        <input type="date" class="select-inline desktop-only" value="${calCursor}" data-c="calJump" style="width:150px" aria-label="${t('Jump to date')}">
        <div class="seg">${views.map(([k, l]) => `<button class="${v === k ? 'on' : ''}" data-a="calView" data-v="${k}">${l}</button>`).join('')}</div>
        <button class="icon-btn bordered" data-a="calMore" aria-label="${t('More')}">${icon('more')}</button>
      </div>
      ${strip ? dayStrip(calCursor, 'calPick') : ''}
      <div class="pager"><div data-page-slide>${v === 'day' && (di.holiday || di.offDay) ? `<div class="callout ok mb-12">${icon('palm', 'sm')}<div>${esc(di.holiday ? holidayName(di.holiday) : di.offDay.name)}</div></div>` : ''}
      ${body}</div></div>
      ${!S.timetable.length ? `<div class="callout info mt-16">${icon('sparkle', 'sm')}<div class="grow">${t('Tip: enter your weekly timetable once — every lesson of the year then appears here automatically, holidays skipped.')} <a href="#/timetable">${t('Set up timetable')}</a></div></div>` : ''}`;
    enableCalDrag(root);
    bindStrips(root);
    swipeTip(root);
    // click on empty time-grid area → new lesson at that time
    $$('.day-col', root).forEach(col =>
      col.addEventListener('click', e => {
        if (e.target !== col) return;
        const r = col.getBoundingClientRect();
        const hh = +col.dataset.hh,
          h0 = +col.dataset.h0;
        let m = h0 * 60 + ((e.clientY - r.top) / pageZoom() / hh) * 60;
        m = Math.floor(m / 15) * 15;
        const bell = (S.settings.bells || []).find(b => m >= mins(b.start) - 10 && m < mins(b.end));
        const start = bell ? bell.start : hm(m);
        const end = bell ? bell.end : hm(m + (+S.settings.period || 50));
        popMenu(
          { getBoundingClientRect: () => ({ left: e.clientX, right: e.clientX, top: e.clientY, bottom: e.clientY }) },
          [
            { title: `${fmtDay(col.dataset.day)} · ${start}` },
            { label: t('New lesson'), icon: 'book', act: () => openLessonEditor(null, { date: col.dataset.day, start, end }) },
            { label: t('New test'), icon: 'award', act: () => openExamForm(null, { date: col.dataset.day }) },
            { label: t('New task'), icon: 'tasks', act: () => openTaskForm(null, { due: col.dataset.day, dueTime: start }) },
            {
              label: S.settings.trainingLabel + ' · ' + t('entry'),
              icon: 'cap',
              act: () => openTrainingForm(null, { date: col.dataset.day, start, end }),
            },
          ],
          { align: 'left' },
        );
      }),
    );
  },
};

function calMove(d) {
  const v = calView();
  if (v === 'month') {
    const c = parseISO(calCursor);
    c.setDate(1);
    c.setMonth(c.getMonth() + d);
    calCursor = iso(c);
  } else calCursor = addDaysISO(calCursor, d * (v === 'week' ? 7 : v === 'agenda' ? 14 : 1));
}

A.calNav = el => pageTo(() => calMove(+el.dataset.dir));

A.calToday = () =>
  pageTo(() => {
    calCursor = todayISO();
  });

A.calPick = el =>
  pageTo(() => {
    calCursor = el.dataset.d;
  });

A.calView = el => setCalView(el.dataset.v);

A.calDay = el => {
  calCursor = el.dataset.d;
  setCalView('day');
};

C.calJump = el => {
  if (el.value >= '2000' && el.value !== calCursor) {
    calCursor = el.value;
    rerender();
  }
};

A.calMore = el =>
  popMenu(el, [
    {
      label: S.settings.showWeekend ? t('Hide weekends') : t('Show weekends'),
      icon: 'calendar',
      act: () => {
        S.settings.showWeekend = !S.settings.showWeekend;
        commit();
      },
    },
    { label: t('Add day off / school event'), icon: 'flag', act: () => openCustomDayForm(null, { start: calCursor }) },
    '-',
    { label: t('Import calendar (.ics / .csv)'), icon: 'upload', act: importCalendarPicker },
    { label: t('Update WebUntis and MyIFEN'), icon: 'refresh', act: () => A.calSync(el) },
    { label: t('Export to phone calendar (.ics)'), icon: 'download', act: exportIcsDialog },
    { label: t('Print this view'), icon: 'print', act: () => window.print() },
  ]);
