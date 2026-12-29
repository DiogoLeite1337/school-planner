/* Trimesters and semesters */
function periodKeys(type) {
  return type === 'semester' ? ['S1', 'S2'] : ['T1', 'T2', 'T3'];
}

function yearPeriods(year, type = 'trimester') {
  if (!year) return [];
  if (year.periods && Array.isArray(year.periods[type]) && year.periods[type].length) return year.periods[type];
  const hs = HOLIDAYS.filter(h => h.start >= year.start && h.start <= year.end);
  const find = p => hs.find(h => h.id.startsWith(p));
  const xmas = find('xmas'),
    east = find('east'),
    carn = find('carn');
  if (type === 'semester') {
    const split = carn ? carn.start : addDaysISO(year.start, 150);
    return [
      { key: 'S1', start: year.start, end: addDaysISO(split, -1) },
      { key: 'S2', start: carn ? addDaysISO(carn.end, 1) : split, end: year.end },
    ];
  }
  const len = daysBetween(year.start, year.end);
  const a = xmas ? addDaysISO(xmas.start, -1) : addDaysISO(year.start, Math.round(len / 3));
  const b = east ? addDaysISO(east.start, -1) : addDaysISO(year.start, Math.round((2 * len) / 3));
  return [
    { key: 'T1', start: year.start, end: a },
    { key: 'T2', start: xmas ? addDaysISO(xmas.end, 1) : addDaysISO(a, 1), end: b },
    { key: 'T3', start: east ? addDaysISO(east.end, 1) : addDaysISO(b, 1), end: year.end },
  ];
}

function periodTypeOf(classId) {
  return classOf(classId).periodType || 'trimester';
}

function periodOf(s, classId) {
  const y = yearOf(s) || getActiveYear();
  const ps = yearPeriods(y, periodTypeOf(classId));
  return (ps.find(p => s >= p.start && s <= p.end) || ps.find(p => s < p.start) || ps[ps.length - 1] || {}).key || '';
}

function periodRange(classId, key, year = getActiveYear()) {
  return yearPeriods(year, periodTypeOf(classId)).find(p => p.key === key) || null;
}

function currentPeriod(classId) {
  return periodOf(todayISO(), classId);
}
