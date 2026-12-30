/* Settings · Calendar & bell times */
SETTINGS.bells = {
  html() {
    const s = S.settings;
    return `<div class="grid c2">
    <div class="card"><div class="card-head"><h3>${t('Bell times')}</h3><button class="btn sm" data-a="bellAdd">${icon('plus', 'sm')}${t('Period')}</button></div><div class="card-body">
      <div class="stack">${s.bells.map((b, i) => `<div class="row"><span class="badge" style="min-width:34px;justify-content:center">${i + 1}.</span><input type="time" value="${b.start}" data-c="bellSet" data-i="${i}" data-f="start" aria-label="${i + 1}. ${t('Start')}"><span class="faint">–</span><input type="time" value="${b.end}" data-c="bellSet" data-i="${i}" data-f="end" aria-label="${i + 1}. ${t('End')}"><button class="icon-btn sm" data-a="bellDel" data-i="${i}">${icon('x', 'sm')}</button></div>`).join('')}</div>
      <div class="hint mt-12">${t('Used by the timetable, and to snap new lessons to the right time.')}</div></div></div>
    <div class="card"><div class="card-head"><h3>${t('Calendar')}</h3></div><div class="card-body form-grid">
      ${setField(
        t('Lesson length (minutes)'),
        setCombo(
          'period',
          [
            [45, '45'],
            [50, '50'],
            [55, '55'],
            [60, '60'],
          ],
          { min: 10, max: 240, unit: 'min' },
        ),
      )}
      ${setField(
        t('Default view'),
        setSel('view', [
          ['week', t('Week')],
          ['day', t('Day')],
          ['month', t('Month')],
          ['agenda', t('Agenda')],
        ]),
      )}
      ${setField(t('Day starts at'), setInp('dayStart', 'number', 'min="0" max="12"'))}${setField(t('Day ends at'), setInp('dayEnd', 'number', 'min="12" max="23"'))}
      ${setField(t('Time zone'), combo2tz(s), t('Dates, “today” and the red now-line follow this clock, even if the computer is set to another zone.'))}
      <div class="field span2">${clockCard()}</div>
      <div class="field span2"><label class="check-row"><input type="checkbox" data-c="setCheck" data-k="showWeekend" ${s.showWeekend ? 'checked' : ''}> ${t('Show weekends in week view')}</label></div>
      <div class="field span2"><label class="check-row"><input type="checkbox" data-c="setCheck" data-k="abWeeks" ${s.abWeeks ? 'checked' : ''}> ${t('Alternating A/B weeks')}</label></div>
      ${s.abWeeks ? setField(t('A date in an “A” week'), setInp('abRef', 'date'), s.abRef ? t('This week is week {w}.', { w: abWeekOf(todayISO()) }) : '') : ''}
    </div></div></div>`;
  },
};

C.bellSet = el => {
  /* fires while the time is still being typed (“1” of 13:45): stored only once both times make sense, never redrawn under the cursor */
  const b = S.settings.bells[+el.dataset.i],
    row = el.closest('.row');
  const [start, end] = ['start', 'end'].map(f => $(`[data-f=${f}]`, row).value);
  const ok = start && end && mins(end) > mins(start);
  $$('[data-f]', row).forEach(x => x.classList.toggle('invalid', !ok));
  if (ok) {
    Object.assign(b, { start, end });
    commit({ render: false });
  }
};

A.bellAdd = () => {
  const last = S.settings.bells[S.settings.bells.length - 1];
  const st = last ? last.end : '08:00';
  S.settings.bells.push({ n: S.settings.bells.length + 1, start: st, end: hm(mins(st) + (+S.settings.period || 50)) });
  commit();
};

A.bellDel = el => {
  withUndo(t('Period deleted'), () => {
    S.settings.bells = S.settings.bells.filter((b, i) => i !== +el.dataset.i).map((b, i) => ({ ...b, n: i + 1 }));
  });
};
