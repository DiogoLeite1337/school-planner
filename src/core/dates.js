/* Dates and times. “Today” and “now” are always the clock of the school, not the one of the device */
const pad2 = n => String(n).padStart(2, '0');
const iso = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

const parseISO = s => {
  const [y, m, d] = String(s).split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

const addDays = (d, n) => {
  const x = typeof d === 'string' ? parseISO(d) : new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

const addDaysISO = (s, n) => iso(addDays(s, n));

/* ---------- School clock ----------
   Every “today / now” in the planner is the wall clock of the school (Europe/Luxembourg by default), not whatever
   time zone the computer happens to be set to — so dates, the red now-line and “in 9 min” are right everywhere. */
const SCHOOL_TZ = 'Europe/Luxembourg';

function schoolTZ() {
  try {
    return S?.settings?.timeZone || SCHOOL_TZ;
  } catch {
    return SCHOOL_TZ;
  }
}

const _tzFmt = {};

function zoned(date, tz) {
  const f = (_tzFmt[tz] ||= new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }));
  const p = {};
  f.formatToParts(date).forEach(x => (p[x.type] = x.value));
  return new Date(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
}

/* wall-clock time in a zone → the real moment */
function wallToDate(y, mo, d, h, mi, s, tz) {
  let guess = Date.UTC(y, mo - 1, d, h, mi, s || 0);
  for (let i = 0; i < 2; i++) {
    const z = zoned(new Date(guess), tz);
    const off = Date.UTC(z.getFullYear(), z.getMonth(), z.getDate(), z.getHours(), z.getMinutes(), z.getSeconds()) - guess;
    guess = Date.UTC(y, mo - 1, d, h, mi, s || 0) - off;
  }
  return new Date(guess);
}

/* school time, worked out at most every 0.5 s (a page shows hundreds of dates; Intl is slow on phones) */
let _nowCache = { at: 0, tz: '', d: null };

function schoolNow() {
  const now = Date.now(),
    tz = schoolTZ();
  /* abs: the clock of the device can also be set back */
  if (_nowCache.d && Math.abs(now - _nowCache.at) < 500 && _nowCache.tz === tz) return new Date(_nowCache.d);
  try {
    const d = zoned(new Date(now), tz);
    _nowCache = { at: now, tz, d };
    return new Date(d);
  } catch {
    return new Date();
  }
}

function deviceTZ() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

/* minutes the computer clock is off from school time (time zone, not clock accuracy) */
function deviceOffsetMins() {
  const a = schoolNow(),
    b = new Date();
  return Math.round((b - a) / 60000);
}

const todayISO = () => iso(schoolNow());

/* a stored moment (“2026-12-15T22:30:00Z”) on the clock of the school: its day, its time; a plain day stays what it is */
const momentOf = at => (at ? zoned(new Date(at), schoolTZ()) : null);

function dayOf(at) {
  if (!at || /^\d{4}-\d\d-\d\d$/.test(at)) return at || '';
  const d = new Date(at);
  return isNaN(d) ? String(at).slice(0, 10) : iso(momentOf(at));
}

function clockOf(at) {
  if (!at || isNaN(new Date(at))) return '';
  const d = momentOf(at);
  return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
}

const startOfWeek = d => {
  const x = typeof d === 'string' ? parseISO(d) : new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
};

const weekdayOf = s => ((parseISO(s).getDay() + 6) % 7) + 1; // 1 = Monday … 7 = Sunday
const daysBetween = (a, b) => Math.round((parseISO(b) - parseISO(a)) / 864e5);

const mins = tm => {
  if (!tm) return 0;
  const [h, m] = String(tm).split(':').map(Number);
  return h * 60 + (m || 0);
};

const hm = m => {
  m = Math.round(m);
  return pad2(Math.floor(m / 60)) + ':' + pad2(m % 60);
};

/* “8:00”, “8h30”, “08.30”, “14:05:00”, “2:05 PM” → 08:00 …; '' when it is no time */
function parseLooseTime(v) {
  /* “14:05”, “14h05”, “14.05 Uhr”, “2:05:00 PM”, “14 h”, “14 Uhr”, “2 pm”; “15.09.2026” is no time */
  const s = String(v ?? '');
  const m =
    s.match(/(\d{1,2})\s*[:h.]\s*(\d{2})(?!\d|\.\d)(?::\d{2})?\s*([ap](?=\.?m))?/i) ||
    s.match(/^\s*(\d{1,2})()\s*(?:h|uhr|([ap])\.?m)(?!\p{L})/iu);
  if (!m) return '';
  let h = +m[1];
  if (m[3]) h = (h % 12) + (m[3].toLowerCase() === 'p' ? 12 : 0);
  return h < 24 && +(m[2] || 0) < 60 ? pad2(h) + ':' + (m[2] || '00') : '';
}

const nowMins = () => {
  const d = schoolNow();
  return d.getHours() * 60 + d.getMinutes();
};

const isoWeek = s => {
  const d = parseISO(s);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const w1 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d - w1) / 864e5 - 3 + ((w1.getDay() + 6) % 7)) / 7);
};

/* “14–18 Dec 2026”, “28 Dec 2026 – 1 Jan 2027” */
function fmtRange(a, b) {
  try {
    return dateFmt({ day: 'numeric', month: 'short', year: 'numeric' }).formatRange(parseISO(a), parseISO(b));
  } catch {
    return fmtDate(a) + ' – ' + fmtDate(b);
  }
}

function locale() {
  const l = S?.settings?.language || 'en';
  return l === 'de' ? 'de-LU' : l === 'fr' ? 'fr-LU' : 'en-GB';
}

/* one formatter per language + format, made once (creating an Intl.DateTimeFormat costs ~0.1 ms — 400 tasks = 40 ms) */
const _dateFmts = new Map();

function dateFmt(opt) {
  const key = locale() + JSON.stringify(opt);
  let f = _dateFmts.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat(locale(), opt);
    _dateFmts.set(key, f);
  }
  return f;
}

function fmtDate(s, opt = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!s) return '—';
  try {
    return dateFmt(opt).format(typeof s === 'string' ? parseISO(s) : s);
  } catch {
    return s;
  }
}

const fmtShort = s => fmtDate(s, { day: 'numeric', month: 'short' });
const fmtDay = s => fmtDate(s, { weekday: 'short', day: 'numeric', month: 'short' });
const fmtLong = s => fmtDate(s, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const weekdayName = (i, len = 'short') => new Intl.DateTimeFormat(locale(), { weekday: len }).format(new Date(2024, 0, i)); // 2024-01-01 is Monday

function relDay(s) {
  if (!s) return '';
  const d = daysBetween(todayISO(), s);
  if (d === 0) return t('Today');
  if (d === 1) return t('Tomorrow');
  if (d === -1) return t('Yesterday');
  if (d > 1 && d < 7) return t('in {n} days', { n: d });
  if (d < -1 && d > -14) return t('{n} days ago', { n: -d });
  return fmtShort(s);
}

function dueClass(s, done) {
  if (!s || done) return '';
  const d = daysBetween(todayISO(), s);
  return d < 0 ? 'overdue' : d <= (S.settings.reminderDays ?? 3) ? 'soon' : '';
}

function parseLooseDate(v) {
  if (v == null || v === '') return null;
  if (v instanceof Date && !isNaN(v)) return iso(v);
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 864e5));
    return iso(new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  }
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return realDate(+m[1], +m[2], +m[3]);
  const year = y => (+y < 100 ? 2000 + +y : +y);
  /* “14.09.-18.09.2026”, “14.–18.09.2026”: the first day, the year is only written at the end */
  m = s.match(
    /^\D{0,14}(\d{1,2})\.?(?:([./])(\d{1,2})\.?)?\s*(?:[-–—]|bis|au|to)\s*\p{L}{0,10}\.?\s*(\d{1,2})[./](\d{1,2})[./](\d{4}|\d{2})(?!\d)/iu,
  );
  if (m) {
    const month = +(m[3] || m[5]);
    return realDate(year(m[6]) - (month > +m[5] ? 1 : 0), month, +m[1]);
  }
  m = s.match(/(\d{1,2})([./-])(\d{1,2})\2(\d{4}|\d{2})(?!\d)/);
  if (m) return realDate(year(m[4]), +m[3], +m[1]);
  /* “15. September 2026”, “1er octobre 2026”, “6 Oct 2026” */
  m = s.match(/(?:^|[^\d])(\d{1,2})(?:er|st|nd|rd|th|\.)?\s+(\p{L}{3,9})\.?,?\s+(\d{4})(?!\d)/iu);
  const mo = m ? monthNumber(m[2]) : 0;
  return mo ? realDate(+m[3], mo, +m[1]) : null;
}

/* the months in German, French and English, also cut short (“sept”, “févr”, “Mär”) */
function monthNumber(word) {
  const w = word.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); // prettier-ignore
  const names = [
    ['januar', 'janvier', 'january', 'jan', 'janv'],
    ['februar', 'fevrier', 'february', 'feb', 'febr', 'fev', 'fevr'],
    ['marz', 'maerz', 'mars', 'march', 'mar', 'mrz'],
    ['april', 'avril', 'apr', 'avr'],
    ['mai', 'may'],
    ['juni', 'juin', 'june', 'jun'],
    ['juli', 'juillet', 'july', 'jul', 'juil'],
    ['august', 'aout', 'aug'],
    ['september', 'septembre', 'sep', 'sept'],
    ['oktober', 'octobre', 'october', 'okt', 'oct'],
    ['november', 'novembre', 'nov'],
    ['dezember', 'decembre', 'december', 'dez', 'dec'],
  ];
  return names.findIndex(n => n.includes(w)) + 1;
}

/* “2026-02-31” or month 13 → null: a date that does not exist must never be stored */
function realDate(y, mo, d) {
  const x = new Date(y, mo - 1, d);
  return x.getFullYear() === y && x.getMonth() === mo - 1 && x.getDate() === d ? iso(x) : null;
}
