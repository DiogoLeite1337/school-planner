/* Caches and indexes, dropped with every commit(); what kind of day a date is */
let _dayCache = new Map();
const CACHE = { memo: new Map(), res: null, resArr: null, resLen: -1, les: null, lesArr: null, lesLen: -1 };

function invalidateCaches() {
  CACHE.memo.clear();
  CACHE.res = null;
  CACHE.les = null;
  _dayCache = new Map();
}

listeners.add(invalidateCaches);

function memo(key, fn) {
  if (CACHE.memo.has(key)) return CACHE.memo.get(key);
  const v = fn();
  CACHE.memo.set(key, v);
  return v;
}

function resultIndex() {
  if (!CACHE.res || CACHE.resArr !== S.examResults || CACHE.resLen !== S.examResults.length) {
    CACHE.res = new Map(S.examResults.map(r => [r.examId + '|' + r.studentId, r]));
    CACHE.resArr = S.examResults;
    CACHE.resLen = S.examResults.length;
  }
  return CACHE.res;
}

function lessonsOn(date) {
  if (!CACHE.les || CACHE.lesArr !== S.lessons || CACHE.lesLen !== S.lessons.length) {
    const m = new Map();
    for (const l of S.lessons) {
      let a = m.get(l.date);
      if (!a) m.set(l.date, (a = []));
      a.push(l);
    }
    CACHE.les = m;
    CACHE.lesArr = S.lessons;
    CACHE.lesLen = S.lessons.length;
  }
  return CACHE.les.get(date) || [];
}

function dayInfo(s) {
  if (_dayCache.has(s)) return _dayCache.get(s);
  const wd = weekdayOf(s);
  const hol = activeHolidays().find(h => s >= h.start && s <= h.end);
  const custom = S.customDays.filter(d => s >= d.start && s <= (d.end || d.start));
  const off = custom.find(d => d.type === 'noschool');
  const year = S.years.find(y => s >= y.start && s <= y.end);
  const info = {
    weekend: wd >= 6,
    holiday: hol || null,
    offDay: off || null,
    events: custom.filter(d => d.type !== 'noschool'),
    inYear: !!year,
    year,
  };
  info.school = !info.weekend && !info.holiday && !info.offDay && info.inYear;
  _dayCache.set(s, info);
  return info;
}

const isSchoolDay = s => dayInfo(s).school;

function getActiveYear() {
  return S.years.find(y => y.name === S.settings.activeYear) || S.years[0];
}

function yearOf(s) {
  return S.years.find(y => s >= y.start && s <= y.end) || null;
}

function importedOn(s) {
  return S.importedDays.filter(d => s >= d.start && s <= (d.end || d.start));
}

function nextBreak(from = todayISO()) {
  return (
    activeHolidays()
      .filter(h => daysBetween(h.start, h.end) >= 2 && h.end >= from)
      .sort(by('start'))[0] || null
  );
}
