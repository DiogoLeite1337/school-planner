/* Moving a lesson or a test to another day and time: dragged in the calendar, or from its menu */
function moveOccurrence(item, isExam, date, start, end) {
  withUndo(t('Moved to {d} {t}', { d: fmtShort(date), t: start }), () => {
    if (isExam) {
      moveExamTo(item, date);
      item.start = start;
      if (item.end) item.end = end;
      return;
    }
    const l = item.virtual ? materialize(item) : item;
    if (l.slotId) {
      S.slotExceptions.push({ slotId: l.slotId, date: l.date });
      l.movedFrom = { slotId: l.slotId, date: l.date, start: l.start };
      l.slotId = '';
    }
    l.date = date;
    l.start = start;
    l.end = end;
  });
}

function openMoveForm(item, isExam) {
  formModal({
    title: t('Move'),
    sub: esc(isExam ? item.title : lessonName(item)) + ' · ' + fmtDay(item.date),
    size: 'sm',
    fields: [
      { k: 'date', label: t('Date'), type: 'date', req: true },
      { k: 'start', label: t('Start'), type: 'time', req: !isExam },
    ],
    value: { date: item.date, start: item.start || '' },
    submit: t('Move'),
    onSave(v) {
      const long = item.start && item.end ? mins(item.end) - mins(item.start) : +S.settings.period || 50;
      if (v.date !== item.date || v.start !== (item.start || ''))
        moveOccurrence(item, isExam, v.date, v.start, v.start ? hm(mins(v.start) + long) : '');
    },
  });
}
