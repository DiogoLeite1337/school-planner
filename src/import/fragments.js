/* “Fragments”: what a file contains, before it is taken over */
function newFrag(kind) {
  return {
    kind,
    settings: {},
    classes: [],
    students: [],
    exams: [],
    adjustments: [],
    events: [],
    tasks: [],
    dossier: [],
    observations: [],
    training: [],
    ifenLessons: [],
    notes: [],
    files: [],
    unread: [], // cells that could not be read, in words
  };
}

const FRAG_KEYS = [
  'classes',
  'students',
  'exams',
  'adjustments',
  'events',
  'tasks',
  'dossier',
  'observations',
  'training',
  'ifenLessons',
  'notes',
  'files',
];

function mergeFrags(list) {
  const fr = newFrag('setup');
  list.forEach(f => {
    Object.assign(fr.settings, f.settings || {});
    if (f.untis) fr.untis = f.untis;
    FRAG_KEYS.forEach(k =>
      (f[k] || []).forEach(x => {
        if (k === 'classes' && fr.classes.some(c => c.key === x.key)) {
          Object.assign(
            fr.classes.find(c => c.key === x.key),
            Object.fromEntries(Object.entries(x).filter(([, v]) => v !== '' && v != null && v !== true)),
          );
          return;
        }
        fr[k].push(x);
      }),
    );
  });
  return fr;
}

function fragSummary(fr) {
  const parts = [];
  const n = (k, one, many) => fr[k]?.length && parts.push(plural(fr[k].length, one, many));
  const nc = fr.classes.filter(c => !c.onlyMatch).length;
  if (nc) parts.push(plural(nc, 'class', 'classes'));
  n('students', 'student', 'students');
  if (fr.untis) parts.push(untisSummaryText(fr));
  if (fr.exams?.length) parts.push(t('{n} tests with {m} marks', { n: fr.exams.length, m: sum(fr.exams.map(e => e.results.length)) }));
  n('adjustments', 'adjustment', 'adjustments');
  n('events', 'class council', 'class councils');
  n('ifenLessons', 'IFEN session', 'IFEN sessions');
  n('training', 'training entry', 'training entries');
  n('observations', 'CoDi visit', 'CoDi visits');
  n('dossier', 'deadline', 'deadlines');
  n('tasks', 'task', 'tasks');
  n('notes', 'note', 'notes');
  n('files', 'file', 'files');
  return parts.join(' · ');
}

/* class key → class id: user's choice (classMap) or best match; '' = create, '-' = skip */
function resolveClassMap(fr, refresh = false) {
  fr.classMap ||= {};
  fr.userMap ||= {};
  if (refresh)
    Object.keys(fr.classMap).forEach(k => {
      if (!fr.userMap[k]) delete fr.classMap[k];
    });
  fr.classes.forEach(c => {
    if (!(c.key in fr.classMap)) {
      const m = matchClass(c.name);
      fr.classMap[c.key] = m ? m.id : c.onlyMatch ? '-' : '';
    }
  });
  /* “5G8” and “5AG8” in one file: only the one with exactly this name is my class */
  const names = new Set([...fr.classes.map(c => c.name), ...[...fr.events, ...fr.tasks].map(x => x.class)].filter(Boolean).map(normClass));
  const taken = (id, name) => {
    const own = id && id !== '-' && normClass(classOf(id).name);
    return own && own !== normClass(name) && names.has(own);
  };
  fr.classes.forEach(c => {
    if (!fr.userMap[c.key] && taken(fr.classMap[c.key], c.name)) fr.classMap[c.key] = c.onlyMatch ? '-' : '';
  });
  [...fr.events, ...fr.tasks].forEach(x => {
    if (x.class && !(x.class in fr.classMap)) {
      const m = matchClass(x.class);
      fr.classMap[x.class] = m && !taken(m.id, x.class) ? m.id : '-';
    }
  });
  return fr.classMap;
}

function nextColor() {
  const used = new Set(S.classes.map(c => (c.color || '').toLowerCase()));
  return PALETTE.find(c => !used.has(c.toLowerCase())) || PALETTE[S.classes.length % PALETTE.length];
}

/* nearly the same name (accents, one letter, a second first name) — but only when just one student fits: marks must never go to somebody else */
function sureStudent(ct, list) {
  const m = matchStudent(ct.join(' '), list);
  return m && m.score >= 0.95 ? m.student : null;
}

/* nth: the second of two students with the same name in the list is 1; nobody is taken for somebody else */
function studentByName(cid, last, first, nth = 0) {
  const list = studentsOf(cid);
  const ln = nameToks(last).join(' '),
    fn = nameToks(first).join(' ');
  const exact = list.filter(s => {
    const sp = splitStudentName(s);
    return sp.last.join(' ') === ln && sp.first.join(' ') === fn;
  });
  if (exact.length || nth) return exact[nth] || null;
  return sureStudent(nameToks(last + ' ' + first), list);
}

/* a test you already typed in by hand is recognised by its marks (no second copy of the same test) */
function sameExistingExam(cid, e, stuOf) {
  const cands = S.exams.filter(x => x.classId === cid && x.period === e.period && !x.importKey && G.thisYear(x));
  for (const x of cands) {
    let same = 0,
      cmp = 0;
    e.results.forEach(r => {
      if (r.points == null) return;
      const st = stuOf(e.class, r.last, r.first, r.nth);
      const res = st && G.peek(x.id, st.id);
      if (!res || res.status !== 'written') return;
      cmp++;
      if (Math.abs((G.score(x, res) ?? -99) - r.points) < 0.01) same++;
    });
    if (cmp >= 2 && same >= Math.max(2, cmp * 0.6)) {
      x.importKey = e.key;
      return x;
    }
  }
  return null;
}
