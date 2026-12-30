/* S, the data of the planner: how it starts, how an older version of it is brought up to date */
let S = null;
const flags = { migrated: false, dirty: false, saving: false, lastSaved: null, saveError: false };
const PALETTE = ['#0f766e', '#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#475569', '#18181b'];
const ACCENTS = ['#0f766e', '#2563eb', '#4f46e5', '#7c3aed', '#be123c', '#c2410c', '#15803d', '#18181b'];

function defaultBells() {
  return [
    ['07:50', '08:40'],
    ['08:40', '09:30'],
    ['09:45', '10:35'],
    ['10:35', '11:25'],
    ['11:25', '12:15'],
    ['12:15', '13:05'],
    ['13:05', '13:55'],
    ['13:55', '14:45'],
    ['15:00', '15:50'],
    ['15:50', '16:40'],
  ].map(([s, e], i) => ({ n: i + 1, start: s, end: e }));
}

function freshState() {
  return {
    version: 7,
    settings: {
      language: 'en',
      theme: 'system',
      accent: '#0f766e',
      view: 'week',
      period: 50,
      teacherName: '',
      schoolName: '',
      tutorName: '',
      trainingLabel: 'IFEN',
      trainingTarget: 0,
      codiName: '',
      ifenIcsUrl: '',
      ifenSyncedAt: '',
      untisIcsUrl: '',
      untisSyncedAt: '',
      choiceTarget: 24,
      pointStep: 0.5,
      markView: 'points',
      bulletinRound: 'whole',
      pageHints: false,
      timeZone: 'Europe/Luxembourg',
      activeYear: '2026–2027',
      gradeAverage: 'equal',
      gradeMax: 60,
      passRatio: 0.5,
      gradeDecimals: 1,
      reminderDays: 3,
      notify: false,
      showWeekend: false,
      dayStart: 7,
      dayEnd: 18,
      bells: defaultBells(),
      schoolType: 'secondary',
      abWeeks: false,
      abRef: '',
      sidebarCollapsed: false,
      lastExport: '',
      icsFeedUrl: '',
      onboarded: false,
      weekStartsAt: 1,
    },
    years: [
      { name: '2026–2027', start: '2026-09-15', end: '2027-07-15' },
      { name: '2027–2028', start: '2027-09-15', end: '2028-07-15' },
      { name: '2028–2029', start: '2028-09-15', end: '2029-07-13' },
    ],
    classes: [
      {
        id: 'c-ifen',
        name: 'IFEN',
        color: '#0f766e',
        periodType: 'trimester',
        language: '',
        mandatoryExams: 0,
        info: 'Formation / IFEN (personal)',
        training: true,
        room: '',
        level: '',
      },
    ],
    subjects: [{ id: 's1', name: 'INFOR', color: '#2563eb' }],
    students: [],
    timetable: [],
    slotExceptions: [],
    lessons: [],
    exams: [],
    examResults: [],
    adjustments: [],
    tasks: [],
    assignments: [],
    notes: [],
    files: [],
    folders: [],
    plans: [],
    training: [],
    templates: [],
    library: [],
    customDays: [],
    importedDays: [],
    reviews: [],
    seating: {},
    pickerHistory: {},
    notified: {},
  };
}

const ARRAY_KEYS = [
  'feedbackRules',
  'dossier',
  'docTemplates',
  'years',
  'classes',
  'subjects',
  'students',
  'timetable',
  'slotExceptions',
  'lessons',
  'exams',
  'examResults',
  'adjustments',
  'tasks',
  'assignments',
  'notes',
  'files',
  'folders',
  'plans',
  'training',
  'templates',
  'library',
  'customDays',
  'importedDays',
  'reviews',
];

function normalize(st) {
  const base = freshState();
  st = st && typeof st === 'object' ? st : base;
  st.settings = { ...base.settings, ...(st.settings || {}) };
  if (!Array.isArray(st.settings.bells) || !st.settings.bells.length) st.settings.bells = defaultBells();
  ARRAY_KEYS.forEach(k => {
    if (!Array.isArray(st[k])) st[k] = deepClone(base[k] || []);
    else if (st[k].includes(null) || st[k].includes(undefined)) st[k] = st[k].filter(x => x != null);
  });
  ['seating', 'pickerHistory', 'notified'].forEach(k => {
    if (!st[k] || typeof st[k] !== 'object') st[k] = {};
  });
  if (!st.years.length) st.years = base.years;
  if (!st.years.some(y => y.name === st.settings.activeYear)) st.settings.activeYear = st.years[0].name;
  st.classes.forEach(c => {
    c.color ||= '#475569';
    c.periodType ||= 'trimester';
    c.mandatoryExams ??= 0;
    c.language ??= '';
    c.info ??= '';
    c.room ??= '';
    if (c.id === 'c-ifen' || c.name === 'IFEN') c.training = true;
  });
  /* the order chosen by dragging (app/reorder.js); two devices put their lists together in any order */
  if (st.classes.some(c => c.order != null)) st.classes = st.classes.map((c, i) => [c.order ?? 1000 + i, c]).sort((a, b) => a[0] - b[0]).map(x => x[1]); // prettier-ignore
  st.students.forEach((s, i) => {
    s.order ??= i;
  });
  repairSlotLessons(st);
  st.lessons.forEach(l => {
    l.status ||= l.date < todayISO() ? 'done' : 'planned';
    l.attendance ||= {};
    l.phases ||= [];
  });
  st.tasks.forEach(x => {
    x.checklist ||= [];
    x.priority ||= 'medium';
  });
  st.assignments.forEach(a => {
    a.submissions ||= {};
  });
  st.exams.forEach(e => {
    e.studentIds ||= [];
    e.bareme ||= [];
  });
  st.library.forEach(x => {
    ['classIds', 'bareme', 'baremeRules', 'used'].forEach(k => Array.isArray(x[k]) || (x[k] = []));
    x.title ||= '?';
    x.kind ||= 'other';
  });
  st.examResults.forEach(r => {
    r.criteria ||= {};
    r.status ||= 'pending';
  });
  // integrity: drop orphans and duplicates left by older versions
  const exIds = new Set(st.exams.map(e => e.id)),
    stIds = new Set(st.students.map(s => s.id)),
    clIds = new Set(st.classes.map(c => c.id)),
    seen = new Set();
  st.examResults = st.examResults.filter(r => {
    const k = r.examId + '|' + r.studentId;
    if (!exIds.has(r.examId) || !stIds.has(r.studentId) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  st.timetable = st.timetable.filter(s => clIds.has(s.classId));
  st.students = st.students.filter(s => clIds.has(s.classId));
  /* an import of “ATELI1 / ATELI2” used to add a third subject next to ATELI1 and ATELI2: remove it when nothing uses it */
  const subjNames = new Set(
    st.subjects.map(x =>
      String(x.name || '')
        .trim()
        .toUpperCase(),
    ),
  );
  const combos = st.subjects.filter(x => {
    const parts = String(x.name || '')
      .split(/\s*[/,;+&]\s*/)
      .filter(Boolean);
    return parts.length > 1 && parts.every(n => subjNames.has(n.trim().toUpperCase()));
  });
  if (combos.length) {
    const json = JSON.stringify(st);
    st.subjects = st.subjects.filter(x => !combos.includes(x) || json.split('"' + x.id + '"').length > 2);
  }
  LANG_OVERRIDE = st.settings.language;
  try {
    ensureStageData(st);
  } finally {
    LANG_OVERRIDE = null;
  }
  st.version = 8;
  return st;
}
