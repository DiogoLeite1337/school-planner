/* made-up data for the tests: 4 classes, 67 students, a timetable, marks, tasks, notes, stage */
window.seedMock = () => {
  const st = freshState();
  S = normalize(st);
  Object.assign(S.settings, {
    onboarded: true,
    teacherName: 'Laura Steffen',
    tutorName: 'Marc Weber',
    schoolName: 'Lycée Test',
    lastExport: new Date(Date.now()).toISOString(),
    backupNag: todayISO(),
    language: window.__lang || S.settings.language,
  });
  S.library = [
    { id: 'tp1', title: 'Test 2 : boucles et décisions', kind: 'test', lang: 'fr', classIds: ['c1'], wanted: ['2X'], note: 'while, for, if', maxPoints: 30, baremeRules: [], added: '2026-10-01', modified: '2026-10-01',
      bareme: [{ id: 'tb1', q: 'Question 1', label: 'a Boucle', max: 12 }, { id: 'tb2', q: 'Question 1', label: 'b Condition', max: 18, answer: 'i < {{n}}' }], used: [{ on: '2026-10-12', classId: 'c1', className: '6C8', title: 'Test 1' }] },
    { id: 'tp2', title: 'Übungsblatt: Schleifen', kind: 'sheet', lang: 'de', classIds: [], wanted: [], note: '', maxPoints: 0, bareme: [], baremeRules: [], used: [], added: '2026-10-01', modified: '2026-10-01' },
  ]; // prettier-ignore
  const part = (code, title, hours, ...texts) => ({ code, title, hours, items: texts.map((x, i) => [`${code}.${i + 1}`, x]), notes: [] });
  S.settings.reference = {
    programmes: [
      { id: '3GIG-INFOR', match: '^3G?IG', pdf: 'PROG_3GIG', title: '3GIG · INFOR', lang: 'fr', lessonsPerWeek: 2, minTests: { trimester: 1, semester: 2 }, intro: 'Programme inventé pour les tests.', sections: [part('1', 'Premiers pas', 10, 'Classes', 'Attributs', 'Méthodes'), part('2', 'Décisions', 12, 'if', 'else'), part('3', 'Boucles', 14, 'while', 'for')] },
      { id: '5G-INFOR', match: '^5G', pdf: 'PROG_5G', title: '5G · INFOR', lang: 'de', lessonsPerWeek: 1, minTests: { trimester: 1, semester: 1 }, intro: 'Für die Tests erfunden.', sections: [part('1', 'Figuren', 0, 'Bewegen', 'Sprechen'), part('2', 'Schleifen', 0, 'Wiederholen')] },
    ],
    forms: [{ code: 'F1', name: 'Fiche inventée', who: 'stagiaire', when: 'Nov', where: '—', rx: 'F1_Fiche' }],
    codes: [['^ES-M7', 'M7', 'Klasse führen']],
    windows: [],
    sessions: [],
  }; // prettier-ignore
  S.settings.bells = [
    ['08:00', '08:50'],
    ['08:50', '09:40'],
    ['10:00', '10:50'],
    ['10:50', '11:40'],
    ['11:50', '12:40'],
    ['13:30', '14:20'],
    ['14:30', '15:20'],
    ['15:20', '16:10'],
  ].map(([start, end], i) => ({ n: i + 1, start, end }));
  const C = (id, name, color, x = {}) =>
    S.classes.push({
      id,
      name,
      color,
      periodType: 'trimester',
      language: 'Français',
      mandatoryExams: 2,
      info: '',
      room: 'B204',
      level: '',
      ...x,
    });
  C('c1', '6C8', '#2563eb');
  C('c2', '5G8', '#7c3aed', { language: 'Deutsch', groups: 2 });
  C('c3', '3GIG', '#db2777');
  C('c4', '1TPEL', '#ea580c', { periodType: 'semester', competences: 'K1:20, K2:20, K3:10, K4:10' });
  C('cd', 'Duties & substitutions', '#475569', { duty: true });
  S.subjects.push({ id: 's2', name: 'SCNAT', color: '#16a34a' }, { id: 's3', name: 'ATELI1', color: '#ca8a04' });
  const F = [
      'Lea',
      'Tom',
      'Mia',
      'Noah',
      'Zoé',
      'Jean-Luc',
      'Aïcha',
      'Müller',
      'Sven',
      'Inês',
      'Çelik',
      'Björn',
      'Anna',
      'Paul',
      'Emma',
      'Luc',
      'Nina',
      'Oskar',
      'Rita',
      'Sam',
      'Tim',
      'Uta',
      'Vera',
      'Yann',
    ],
    N = [
      'Steffen',
      'Weber',
      'van Dalen Olsen',
      'Müller-Hoffmann',
      'Kieffer',
      'Pinto',
      'Wagner',
      'Thill',
      "O'Brien",
      'Reuter',
      'Lopes',
      'Mertz',
    ];
  [
    ['c1', 24],
    ['c2', 20],
    ['c3', 14],
    ['c4', 9],
  ].forEach(([c, n], ci) => {
    for (let i = 0; i < n; i++)
      S.students.push({
        id: c + '-s' + i,
        classId: c,
        name: F[(i + ci * 3) % 24] + ' ' + N[(i * 5 + ci) % 12],
        order: i,
        notes: '',
        group: c === 'c2' ? (i < 10 ? '1' : '2') : '',
      });
  });
  const T = (id, c, s, day, b, x = {}) =>
    S.timetable.push({
      id,
      classId: c,
      subjectId: s,
      day,
      start: S.settings.bells[b].start,
      end: S.settings.bells[x.b2 ?? b].end,
      room: 'B204',
      week: 'all',
      label: '',
      ...x,
    });
  T('t1', 'c1', 's2', 1, 0);
  T('t2', 'c1', 's2', 2, 2, { b2: 3 });
  T('t3', 'c2', 's1', 2, 5, { groupAlt: { ref: '2026-12-14', even: '1', odd: '2' } });
  T('t4', 'c3', 's1', 1, 2);
  T('t5', 'c3', 's1', 3, 3);
  T('t6', 'c3', 's1', 5, 0);
  T('t7', 'c4', 's3', 3, 5, { b2: 7 });
  T('t8', 'c4', 's3', 5, 2, { b2: 3 });
  T('t9', 'cd', '', 4, 4, { label: 'Supervision · YARD 2' });
  T('t10', 'c1', 's2', 5, 6);
  const today = todayISO();
  // lessons in the past written, some planned
  for (let k = 60; k >= -7; k--) {
    const d = addDaysISO(today, -k);
    occurrencesOn(d)
      .slice()
      .forEach((o, i) => {
        if (k < 0 && k % 3) return;
        if (k >= 0 && k < 4) return;
        const l = materialize(o);
        if (classOf(o.classId).duty) return;
        l.topic = ['Boucles et conditions', 'Tabellen formatieren', 'Introduction aux objets', 'HTML: formulaires'][(k + i + 600) % 4];
        l.objectives = 'Comprendre la notion';
        l.homework = 'Ex. 3';
        if (k > 0) {
          l.status = 'done';
          studentsOf(l.classId).forEach((s, j) => {
            if ((j + k) % 11 === 0) l.attendance[s.id] = ['absent', 'late', 'excused'][(j + k) % 3];
          });
        }
      });
  }
  const E = (id, c, s, title, off, x = {}) => {
    const date = addDaysISO(today, off);
    S.exams.push({
      id,
      classId: c,
      subjectId: s,
      title,
      date,
      start: '10:50',
      end: '11:40',
      room: 'B204',
      period: periodOf(date, c),
      maxPoints: 60,
      weight: 1,
      importance: 'high',
      bareme: [],
      studentIds: [],
      created: addDaysISO(today, -90),
      flow: { steps: {} },
      notes: '',
      ...x,
    });
  };
  E('e1', 'c1', 's2', 'Test 1: Sécurité', -40, {
    baremeRules: ['La même erreur ne coûte des points qu’une seule fois.'],
    bareme: [
      {
        id: 'a',
        label: 'Question 1',
        max: 20,
        q: 'Question 1 : Sécurité des mots de passe et des comptes',
        answer: 'Au moins trois critères',
        rules: [
          { id: 'ra', text: 'longueur et caractères spéciaux', pts: 12 },
          { id: 'rb', text: 'double authentification', pts: 8 },
          { id: 'rc', text: 'exemple manquant', pts: -1 },
          { id: 'rd', text: 'autre réponse possible', pts: null, dec: '2026-12-10' },
        ],
      },
      { id: 'b', label: 'Question 2', max: 25 },
      { id: 'c', label: 'Question 3', max: 15 },
    ],
  });
  E('e2', 'c1', 's2', 'Test 2', -5);
  E('e3', 'c2', 's1', 'Klassenarbeit Scratch', -20, {
    studentIds: S.students.filter(s => s.classId === 'c2' && s.group === '1').map(s => s.id),
  });
  E('e4', 'c3', 's1', 'Devoir en classe Java', 9);
  E('e5', 'c4', 's3', 'Test ATELI', 2, { end: '' });
  E('e6', 'c3', 's1', 'Test sans date', 0, { date: '', start: '', end: '', period: 'T1' });
  E('e7', 'c3', 's1', 'Test T1', -30, { maxPoints: 40 });
  S.students
    .filter(s => s.classId === 'c1')
    .forEach((s, i) => {
      const r = G.result('e1', s.id);
      r.status = i === 3 ? 'absent' : i === 4 ? 'ill' : 'written';
      if (r.status === 'written') {
        r.criteria = { a: 8 + (i % 12), b: 10 + (i % 15), c: 5 + (i % 10) };
        r.points = r.criteria.a + r.criteria.b + r.criteria.c;
      }
      if (i < 10) {
        const q = G.result('e2', s.id);
        q.status = 'written';
        q.points = 25 + i * 3;
      }
    });
  S.students
    .filter(s => s.classId === 'c3')
    .forEach((s, i) => {
      const r = G.result('e7', s.id);
      r.status = 'written';
      r.points = 12 + i * 2;
      r.comment = 'Revoir les boucles.';
    });
  S.tasks.push(
    {
      id: 'k1',
      title: 'Correct tests 6C8',
      due: today,
      priority: 'high',
      done: false,
      checklist: [
        { text: 'a', done: true },
        { text: 'b', done: false },
      ],
      category: 'other',
      notes: '',
      classId: 'c1',
      created: today,
    },
    { id: 'k2', title: 'Overdue: print copies', due: addDaysISO(today, -2), priority: 'critical', done: false, checklist: [], notes: '' },
    {
      id: 'k3',
      title: 'No date task with a rather long title that has to wrap on a phone screen without breaking the layout',
      due: '',
      priority: 'low',
      done: false,
      checklist: [],
      notes: 'x',
    },
    {
      id: 'k4',
      title: 'Done one',
      due: addDaysISO(today, -3),
      priority: 'medium',
      done: true,
      doneAt: addDaysISO(today, -3),
      checklist: [],
      notes: '',
    },
    {
      id: 'k5',
      title: 'Weekly repeat',
      due: addDaysISO(today, 1),
      repeat: 'weekly',
      priority: 'medium',
      done: false,
      checklist: [],
      notes: '',
    },
  );
  S.assignments.push(
    {
      id: 'a1',
      classId: 'c3',
      title: 'Exercices Java leçon 6',
      description: '',
      due: addDaysISO(today, -3),
      submissions: {},
      created: today,
    },
    { id: 'a2', classId: 'c4', title: 'Projet HTML', description: '', due: addDaysISO(today, 4), submissions: {}, created: today },
  );
  S.notes.push(
    {
      id: 'n1',
      title: 'Réunion parents',
      text: '# Titre\n- point **gras**\n- [ ] à faire\n\n| a | b |\n|---|---|\n| 1 | 2 |',
      classId: 'c1',
      studentId: '',
      importance: 'medium',
      pinned: true,
      created: today,
      updated: today,
    },
    {
      id: 'n2',
      title: '',
      text: 'Kurze Notiz <script>alert(1)</script>',
      classId: '',
      studentId: 'c1-s2',
      importance: 'low',
      pinned: false,
      created: today,
      updated: today,
    },
  );
  S.training.push(
    {
      id: 'o1',
      type: 'observation',
      title: 'LS3',
      date: addDaysISO(today, 8),
      start: '10:00',
      end: '11:40',
      classId: 'c1',
      f11Status: 'draft',
      person: 'Marc Weber',
      actions: [],
      status: 'planned',
      created: today,
    },
    {
      id: 'o2',
      type: 'observation',
      title: 'LS2',
      date: addDaysISO(today, -30),
      start: '10:00',
      end: '11:40',
      classId: 'c1',
      f11Status: 'ok',
      person: 'Marc Weber',
      strengths: 'Calm',
      feedback: 'Shorter phases',
      general: '',
      actions: [{ id: 'x1', text: 'Cut phases', done: false }],
      status: 'done',
      created: today,
    },
    {
      id: 'o3',
      type: 'module',
      title: 'M2 Stimme und Auftritt',
      date: addDaysISO(today, 1),
      start: '14:00',
      end: '17:00',
      location: 'Mersch',
      hours: 3,
      status: 'planned',
      actions: [],
      created: today,
    },
  );
  S.dossier.push(
    { id: 'd1', title: 'Validation of the training path', due: addDaysISO(today, 3), status: 'todo', notes: '', created: today },
    {
      id: 'd2',
      title: 'Praxisaufgabe 1',
      due: addDaysISO(today, -20),
      status: 'sent',
      sentAt: addDaysISO(today, -22),
      notes: '',
      created: today,
    },
  );
  S.customDays.push(
    {
      id: 'cc1',
      kind: 'council',
      type: 'event',
      name: 'Council 6C8',
      classId: 'c1',
      start: addDaysISO(today, 1),
      end: addDaysISO(today, 1),
      time: '13:30',
      endTime: '13:53',
      room: 'A101',
      remarks: {},
    },
    { id: 'cd1', name: 'Journée pédagogique', start: addDaysISO(today, 16), end: addDaysISO(today, 16), type: 'noschool' },
  );
  S.plans.push({
    id: 'p1',
    classId: 'c3',
    title: 'Year plan 3GIG',
    items: Array.from({ length: 20 }, (_, i) => ({
      id: 'pi' + i,
      date: addDaysISO(today, -70 + i * 7),
      topic: 'Chapitre ' + (i + 1),
      kind: i % 6 === 5 ? 'test' : 'lesson',
      hours: 2,
      done: i < 8,
      section: '',
      notes: '',
    })),
    created: today,
  });
  S.reviews = [];
};
