/* Calendar: week, month and agenda */
function timeGrid(dates) {
  let h0 = +S.settings.dayStart || 7,
    h1 = +S.settings.dayEnd || 18;
  const perDay = dates.map(d => dayItems(d));
  perDay.forEach(p =>
    p.timed.forEach(x => {
      const st = mins(x.item.start),
        en = mins(endOf(x.item));
      h0 = Math.min(h0, Math.floor(st / 60));
      h1 = Math.max(h1, Math.ceil(en / 60));
    }),
  );
  const allRows = Math.max(0, ...perDay.map(p => Math.min(3, p.allday.length)));
  const hh = isMobile() ? 46 : rowFill(h1 - h0, 292 + allRows * 28, 54, 84);
  const totalH = (h1 - h0) * hh;
  const today = todayISO();
  const head = `<div class="week-head" style="--days:${dates.length}"><div></div>${dates
    .map(d => {
      const di = dayInfo(d);
      return `<div class="wd ${d === today ? 'today' : ''} ${!di.school && !di.weekend ? 'off' : ''}" data-a="calDay" data-d="${d}"><small>${weekdayName(weekdayOf(d))}</small><strong>${parseISO(d).getDate()}</strong></div>`;
    })
    .join('')}</div>`;
  const allMax = Math.max(0, ...perDay.map(p => p.allday.length));
  const allday = allMax
    ? `<div class="allday" style="--days:${dates.length}"><div class="lbl">${t('All day')}</div>${perDay
        .map((p, i) => {
          const lim = dates.length > 1 && p.allday.length > 3 ? 2 : 99;
          return `<div class="cell" data-drop="day:${dates[i]}">${p.allday.slice(0, lim).map(alldayPill).join('')}${p.allday.length > lim ? `<button class="pill more" data-a="calDay" data-d="${dates[i]}">${t('+{n} more', { n: p.allday.length - lim })}</button>` : ''}</div>`;
        })
        .join('')}</div>`
    : '';
  const hours = Array.from({ length: h1 - h0 }, (_, i) => `<div class="hr" style="--hh:${hh}px">${pad2(h0 + i)}:00</div>`).join('');
  const cols = dates
    .map((d, i) => {
      const di = dayInfo(d);
      const items = perDay[i].timed.map(x => ({ ...x, s: mins(x.item.start), e: Math.max(mins(endOf(x.item)), mins(x.item.start) + 15) }));
      const laid = layoutCols(items);
      const evs = laid.map(x => evHtml(x, ((x.s - h0 * 60) / 60) * hh, ((x.e - x.s) / 60) * hh, x.left, x.width)).join('');
      const nowLine =
        d === today && nowMins() >= h0 * 60 && nowMins() <= h1 * 60
          ? `<div class="now-line" style="top:${((nowMins() - h0 * 60) / 60) * hh}px"></div>`
          : '';
      return `<div class="day-col ${di.school ? '' : 'off'} ${d === today ? 'today' : ''}" style="--hh:${hh}px;height:${totalH}px" data-day="${d}" data-drop="day:${d}" data-h0="${h0}" data-hh="${hh}">${evs}${nowLine}</div>`;
    })
    .join('');
  return `<div class="cal">${head}${allday}<div class="time-grid" style="--days:${dates.length}"><div class="time-col">${hours}</div>${cols}</div></div>`;
}

function monthGrid() {
  const c = parseISO(calCursor);
  const first = new Date(c.getFullYear(), c.getMonth(), 1);
  const start = startOfWeek(first);
  const today = todayISO();
  const cells = [];
  for (let i = 0; i < 42; i++) cells.push(iso(addDays(start, i)));
  const lastNeeded = cells.findLastIndex(d => parseISO(d).getMonth() === c.getMonth());
  const rows = Math.ceil((lastNeeded + 1) / 7);
  const maxShow = isMobile() ? 4 : 4;
  return `<div class="cal"><div class="month">${[1, 2, 3, 4, 5, 6, 7].map(i => `<div class="mh">${weekdayName(i)}</div>`).join('')}${cells
    .slice(0, rows * 7)
    .map(d => {
      const di = dayItems(d);
      const other = parseISO(d).getMonth() !== c.getMonth();
      const items = [...di.allday.map(x => ({ x, all: true })), ...di.timed.map(x => ({ x }))];
      const pills = items
        .slice(0, maxShow)
        .map(({ x, all }) => {
          if (x.type === 'holiday')
            return `<div class="mpill" style="color:var(--ok-text)">${icon('palm', 'sm')}<span>${esc(x.title)}</span></div>`;
          if (x.type === 'lesson' || x.type === 'training') {
            const o = x.item,
              cl = classOf(o.classId);
            return `<button class="mpill ${o.virtual ? 'virtual' : ''}" data-a="openLesson" data-id="${esc(o.id)}"><span class="dot" style="background:${esc(cl.color)}"></span><span>${o.start} ${esc(lessonName(o))}</span></button>`;
          }
          if (x.type === 'council')
            return `<button class="mpill" data-a="openCouncil" data-id="${x.item.id}" style="color:#7c3aed">${icon('users', 'sm')}<span>${x.item.start ? x.item.start + ' ' : ''}${esc(t('Council') + ' ' + classOf(x.item.classId).name)}</span></button>`;
          if (x.type === 'exam')
            return `<button class="mpill" data-a="openExamEv" data-id="${x.item.id}" draggable="true" data-drag="exam:${x.item.id}" style="color:var(--danger-text)">📝<span>${esc(x.title)}</span></button>`;
          if (x.type === 'task')
            return `<button class="mpill" data-a="openTask" data-id="${x.item.id}" draggable="true" data-drag="task:${x.item.id}" style="color:var(--info-text)">${icon('tasks', 'sm')}<span>${esc(x.title)}</span></button>`;
          if (x.type === 'assign')
            return `<button class="mpill" data-a="openAssign" data-id="${x.item.id}" draggable="true" data-drag="assign:${x.item.id}" style="color:var(--warn-text)">${icon('inbox', 'sm')}<span>${esc(x.title)}</span></button>`;
          return `<div class="mpill"><span>${esc(x.title || '')}</span></div>`;
        })
        .join('');
      return `<div class="md-cell ${other ? 'other' : ''} ${d === today ? 'today' : ''} ${!di.info.school && !di.info.weekend && di.info.inYear ? 'off' : ''}" data-a="calDay" data-d="${d}" data-drop="day:${d}"><span class="dn">${parseISO(d).getDate()}</span>${pills}${items.length > maxShow ? `<span class="more">+${items.length - maxShow}</span>` : ''}</div>`;
    })
    .join('')}</div></div>`;
}

function agendaList(from, days = 14) {
  const out = [];
  const today = todayISO();
  for (let i = 0; i < days; i++) {
    const d = addDaysISO(from, i);
    const di = dayItems(d);
    if (!di.timed.length && !di.allday.length) continue;
    const rows = [
      ...di.allday
        .map(x =>
          x.type === 'council'
            ? `<button class="list-row" data-a="openCouncil" data-id="${x.item.id}"><span class="avatar sm" style="background:#ede9fe;color:#7c3aed">${icon('users', 'sm')}</span><div class="grow title">${esc(x.title)}</div></button>`
            : x.type === 'holiday'
              ? `<div class="list-row"><span class="avatar sm" style="background:var(--ok-soft);color:var(--ok-text)">${icon('palm', 'sm')}</span><div class="grow title">${esc(x.title)}</div></div>`
              : x.type === 'event'
                ? `<div class="list-row click" data-a="${x.custom ? 'editCustomDay' : 'openImportedDay'}" data-id="${esc(x.id)}"><span class="avatar sm">${icon('flag', 'sm')}</span><div class="grow title">${esc(x.title)}</div></div>`
                : x.type === 'task'
                  ? taskRow(x.item, true)
                  : x.type === 'assign'
                    ? `<button class="list-row" data-a="openAssign" data-id="${x.item.id}"><span class="avatar sm" style="background:var(--warn-soft);color:var(--warn-text)">${icon('inbox', 'sm')}</span><div class="grow"><div class="title">${esc(x.title)}</div><div class="sub">${t('Hand-in due')} · ${esc(classOf(x.item.classId).name)}</div></div></button>`
                    : x.type === 'exam'
                      ? `<button class="list-row" data-a="openExamEv" data-id="${x.item.id}"><span class="avatar sm" style="background:var(--danger-soft);color:var(--danger-text)">${icon('award', 'sm')}</span><div class="grow"><div class="title">${esc(x.title)}</div><div class="sub">${esc(classOf(x.item.classId).name)}</div></div></button>`
                      : x.type === 'trainingItem'
                        ? `<button class="list-row" data-a="openTrainingEv" data-id="${x.item.id}"><span class="avatar sm">${icon('cap', 'sm')}</span><div class="grow title">${esc(x.title)}</div></button>`
                        : '',
        )
        .filter(Boolean),
      ...di.timed.map(x => {
        if (x.type === 'council')
          return `<button class="list-row" data-a="openCouncil" data-id="${x.item.id}"><span class="bar" style="background:#7c3aed"></span><div class="when" style="text-align:left;min-width:44px">${x.item.start}</div><div class="grow"><div class="title">${esc(x.title)}</div><div class="sub">${x.item.start}–${x.item.end}${x.item.room ? ' · ' + esc(x.item.room) : ''}</div></div></button>`;
        if (x.type === 'exam')
          return `<button class="list-row" data-a="openExamEv" data-id="${x.item.id}"><span class="bar" style="background:var(--danger)"></span><div class="when" style="text-align:left;min-width:44px">${x.item.start}</div><div class="grow"><div class="title">📝 ${esc(x.item.title)}</div><div class="sub">${esc(classOf(x.item.classId).name)}</div></div></button>`;
        if (x.type === 'trainingItem')
          return `<button class="list-row" data-a="openTrainingEv" data-id="${x.item.id}"><span class="bar" style="background:#0f766e"></span><div class="when" style="text-align:left;min-width:44px">${x.item.start}</div><div class="grow"><div class="title">${esc(x.item.title)}</div></div></button>`;
        const o = x.item,
          c = classOf(o.classId);
        return `<button class="list-row" data-a="openLesson" data-id="${esc(o.id)}" style="${o.status === 'cancelled' ? 'opacity:.5;text-decoration:line-through' : ''}"><span class="bar" style="background:${esc(c.color)};${o.virtual ? 'opacity:.45' : ''}"></span><div class="when" style="text-align:left;min-width:44px;color:var(--text-2)">${o.start}<br>${o.end}</div><div class="grow"><div class="title">${esc(lessonName(o))}${o.room && !lessonName(o).includes(o.room) ? ` <span class="faint" style="font-weight:500">· ${esc(o.room)}</span>` : ''}</div>${c.duty ? '' : `<div class="sub ellipsis">${o.topic ? esc(o.topic) : `<span class="faint">${t('not planned')}</span>`}</div>`}</div>${o.virtual ? '' : statusBadge(o.status)}</button>`;
      }),
    ];
    out.push(
      `<div class="agenda-day"><div class="agenda-date ${d === today ? 'today' : ''}"><small>${weekdayName(weekdayOf(d))}</small><strong>${parseISO(d).getDate()}</strong><small>${fmtDate(d, { month: 'short' })}</small></div><div class="agenda-items list">${rows.join('')}</div></div>`,
    );
  }
  return out.length
    ? `<div class="cal">${out.join('')}</div>`
    : `<div class="card">${emptyState('calendar', t('Nothing in the next two weeks'))}</div>`;
}
