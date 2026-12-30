/* The menus of all other entries: notes, hand-ins, students, the stage, days, councils, slots, year plan, templates, reviews, folders.
   A kind of entry has one list here; right mouse button, holding on the phone and the “…” buttons show the same. */
const withDelete = (label, act) => ['-', { label: label || t('Delete'), icon: 'trash', danger: true, act }];

/* ---------- notes ---------- */
CONTEXT.note = id => {
  const n = S.notes.find(x => x.id === id);
  if (!n) return null;
  const set = fn => () =>
    withUndo(t('Note saved'), () => {
      fn();
      n.updated = new Date().toISOString();
    });
  return [
    { title: n.title || mdPlain(n.text, 40) },
    { label: t('Open'), icon: 'edit', act: () => openNoteForm(id) },
    { label: n.pinned ? t('Unpin') : t('Pin to top'), icon: 'pin', act: () => pinNote(n) },
    { label: `${t('Class')} …`, icon: 'users', act: () => pickClassFor(n.classId, v => Object.assign(n, { classId: v, studentId: '' })) },
    { label: `${t('Importance')} …`, icon: 'flag', act: () => chooseMenu(t('Importance'), IMPORTANCE(), n.importance, v => set(() => (n.importance = v))()) },
    { label: t('Make a task of it'), icon: 'tasks', act: () => openTaskForm(null, { title: n.title || mdPlain(n.text, 80), notes: n.title ? n.text : '', classId: n.classId }) },
    { label: t('Copy the text'), icon: 'copy', act: () => copyText(n.text) },
    pickLine('note', id),
    ...withDelete('', () => deleteNotes([n])),
  ]; // prettier-ignore
};

const IMPORTANCE = () => [
  ['critical', t('Critical')],
  ['medium', t('Medium')],
  ['low', t('Low')],
];

const pinNote = n => withUndo(n.pinned ? t('Unpinned') : t('Pinned'), () => (n.pinned = !n.pinned));

function deleteNotes(list) {
  const ids = new Set(list.map(x => x.id));
  withUndo(list.length === 1 ? t('Note deleted') : t('{n} notes deleted', { n: list.length }), () => {
    S.notes = S.notes.filter(x => !ids.has(x.id));
  });
}

/* ---------- hand-ins ---------- */
CONTEXT.assign = id => {
  const a = S.assignments.find(x => x.id === id);
  if (!a) return null;
  return [
    { title: `${classOf(a.classId).name} · ${a.title}` },
    { label: t('Who handed in'), icon: 'users', act: () => openAssignment(id) },
    { label: t('Edit'), icon: 'edit', act: () => openAssignmentForm(id) },
    { label: a.closed ? t('Reopen') : t('Close (all checked)'), icon: 'check', act: () => withUndo(a.closed ? t('Hand-in reopened') : t('Hand-in closed'), () => (a.closed = !a.closed)) },
    !a.closed && { label: `${t('Postpone')} …`, icon: 'clock', act: () => postponeMenu(a.title, d => (a.due = d)) },
    { label: t('Duplicate'), icon: 'copy', act: () => openAssignmentForm(null, { title: a.title, classId: a.classId, description: a.description, kind: a.kind }) },
    { label: t('Export list'), icon: 'download', act: () => exportAssignment(a) },
    pickLine('assign', id),
    ...withDelete('', () => deleteAssignments([a])),
  ]; // prettier-ignore
};

function deleteAssignments(list) {
  const ids = new Set(list.map(x => x.id));
  withUndo(list.length === 1 ? t('Hand-in deleted') : t('{n} hand-ins deleted', { n: list.length }), () => {
    S.assignments = S.assignments.filter(x => !ids.has(x.id));
  });
}

/* ---------- tests ---------- */
async function deleteExam(e) {
  if (!(await confirmBox(t('Delete this test and all its marks?')))) return;
  withUndo(t('Test deleted'), () => {
    S.exams = S.exams.filter(x => x.id !== e.id);
    S.examResults = S.examResults.filter(r => r.examId !== e.id);
  });
  if (route.page === 'grades' && route.args[2] === e.id) go('grades/' + e.classId);
}

/* the same test once more, without marks and without a date */
function copyExam(e) {
  const { id, date, period, untisKey, importKey, imported, parentExamId, year, ...same } = deepClone(e);
  const x = { ...same, id: uid(), title: t('{x} (copy)', { x: e.title }), date: '', period: currentPeriod(e.classId), bareme: copyBareme(e.bareme), created: new Date().toISOString(), flow: { steps: {}, versionB: false, lastLesson: e.flow?.lastLesson || '' } }; // prettier-ignore
  withUndo(t('Test duplicated — give it a date'), () => S.exams.push(x));
  openExamForm(x.id);
}

/* ---------- students ---------- */
CONTEXT.student = id => {
  const s = S.students.find(x => x.id === id);
  if (!s) return null;
  const grs = classGroups(s.classId);
  return [
    { title: s.name },
    { label: t('Open'), icon: 'user', act: () => openStudentProfile(id) },
    { label: t('Edit'), icon: 'edit', act: () => openStudentForm(id) },
    { label: t('Write a note'), icon: 'note', act: () => openNoteForm(null, { classId: s.classId, studentId: id }) },
    grs.length && { label: `${t('Group')} …`, icon: 'users', act: () => chooseGroup([s]) },
    ...studentOrder(s),
    s.email && { label: t('Copy e-mail'), icon: 'mail', act: () => copyText(s.email) },
    pickLine('student', id),
    ...withDelete('', () => deleteStudents([s])),
  ];
};

/* one line up or down, where the list of the class is on the screen (dragging does the same) */
function studentOrder(s) {
  if (route.page !== 'class' || route.args[1] !== 'students') return [];
  const list = studentsOf(s.classId),
    i = list.indexOf(s);
  return [
    i > 0 && { label: t('Move up'), icon: 'up', act: () => orderStudents(s.id, list[i - 1].id) },
    i < list.length - 1 && { label: t('Move down'), icon: 'down', act: () => orderStudents(s.id, list[i + 1].id) },
  ];
}

function chooseGroup(list) {
  const opts = [['', t('No group')], ...[...new Set(['1', '2', ...classGroups(list[0].classId)])].map(g => [g, groupLabel(g)])];
  chooseMenu(t('Group'), opts, list.length === 1 ? String(list[0].group || '') : null, g =>
    withUndo(t('Groups saved'), () => {
      list.forEach(s => {
        if (g) s.group = g;
        else delete s.group;
      });
      if (g) classOf(list[0].classId).groups = true;
      pickEnd();
    }),
  );
}

async function deleteStudents(list) {
  const one = list.length === 1;
  if (!(await confirmBox(one ? t('Delete {name} with all marks and files?', { name: list[0].name }) : t('Delete {n} students with all marks and files?', { n: list.length })))) return; // prettier-ignore
  const ids = new Set(list.map(x => x.id));
  withUndo(one ? t('Student deleted') : t('{n} students deleted', { n: list.length }), () => {
    S.students = S.students.filter(x => !ids.has(x.id));
    S.examResults = S.examResults.filter(r => !ids.has(r.studentId));
    S.adjustments = S.adjustments.filter(a => !ids.has(a.studentId));
    S.files = S.files.filter(f => !ids.has(String(f.owner || '').replace(/^student:/, '')));
  });
}

/* ---------- stage: sessions, visits, observed lessons, documents, rules ---------- */
const TRAINING_STATUS = () => [
  ['planned', t('Planned')],
  ['done', t('Done')],
  ['missed', t('Missed / excused')],
];

CONTEXT.training = id => {
  const x = S.training.find(k => k.id === id);
  if (!x) return null;
  const obs = x.type === 'observation',
    foreign = !!x.importKey; // comes back with the next update of MyIFEN
  return [
    { title: x.title },
    { label: t('Open'), icon: 'edit', act: () => A.openTrainingEv({ dataset: { id } }) },
    obs && { label: t('Prepare the F11'), icon: 'clipboard', act: () => A.obsF11({ dataset: { id } }) },
    obs && !['sent', 'ok'].includes(x.f11Status) && { label: t('F11 sent'), icon: 'check', act: ROW_SWIPE.f11(id).right.act },
    !obs && x.type !== 'reflection' && { label: `${t('Status')} …`, icon: 'checkcircle', act: () => chooseMenu(t('Status'), TRAINING_STATUS(), x.status || 'planned', v => withUndo(t('Saved'), () => (x.status = v))) },
    !foreign && x.date && { label: `${t('Another date')} …`, icon: 'calendar', act: () => postponeMenu(x.title, d => (x.date = d)) },
    !foreign && !obs && { label: t('Duplicate'), icon: 'copy', act: () => openTrainingForm(null, { ...pick(x, ['type', 'title', 'start', 'end', 'hours', 'person', 'classId', 'focus']) }) },
    ...(foreign
      ? []
      : withDelete('', async () => {
          if ((x.feedback || x.strengths || x.notes) && !(await confirmBox(t('Delete {name}?', { name: x.title })))) return;
          withUndo(t('Entry deleted'), () => {
            S.training = S.training.filter(k => k.id !== id);
          });
        })),
  ]; // prettier-ignore
};

CONTEXT.doc = id => {
  const d = S.dossier.find(x => x.id === id);
  if (!d) return null;
  return [
    { title: d.title },
    { label: t('Open'), icon: 'edit', act: () => openDossierForm(id) },
    ...DOSSIER_STATUS().map(([k, l]) => ({ label: l, icon: d.status === k ? 'check' : 'circle', on: d.status === k, act: () => setDocStatus([d], k) })),
    '-',
    { label: `${t('Postpone')} …`, icon: 'clock', act: () => postponeMenu(d.title, v => (d.due = v)) },
    pickLine('doc', id),
    ...withDelete('', () => deleteDocs([d])),
  ]; // prettier-ignore
};

const setDocStatus = (list, status) =>
  withUndo(t('Saved'), () =>
    list.forEach(d => {
      d.status = status;
      if (['sent', 'ok'].includes(status)) d.sentAt ||= todayISO();
    }),
  );

function deleteDocs(list) {
  const ids = new Set(list.map(x => x.id));
  withUndo(list.length === 1 ? t('Document deleted') : t('{n} documents deleted', { n: list.length }), () => {
    S.dossier = S.dossier.filter(x => !ids.has(x.id));
  });
}

CONTEXT.rule = id => {
  const r = S.feedbackRules.find(x => x.id === id);
  if (!r) return null;
  const on = r.active !== false;
  return [
    { label: t('Edit'), icon: 'edit', act: () => openRuleForm(id) },
    { label: on ? t('Switch off') : t('Switch on'), icon: on ? 'pause' : 'play', act: () => withUndo(t('Saved'), () => (r.active = !on)) },
    ...withDelete('', () =>
      withUndo(t('Deleted'), () => {
        S.feedbackRules = S.feedbackRules.filter(x => x.id !== id);
      }),
    ),
  ];
};

/* ---------- days off, events, class councils ---------- */
CONTEXT.day = id => {
  const d = S.customDays.find(x => x.id === id);
  if (!d) return null;
  if (d.kind === 'council') return CONTEXT.council(id);
  const off = d.type === 'noschool';
  return [
    { title: d.name },
    { label: t('Edit'), icon: 'edit', act: () => openCustomDayForm(id) },
    { label: off ? t('Lessons take place') : t('No lessons on this day'), icon: off ? 'book' : 'palm', act: () => withUndo(t('Saved'), () => (d.type = off ? 'event' : 'noschool')) },
    pickLine('day', id),
    ...withDelete('', () => deleteDays([d])),
  ]; // prettier-ignore
};

function deleteDays(list) {
  const ids = new Set(list.map(x => x.id));
  withUndo(list.length === 1 ? t('Deleted') : t('{n} entries deleted', { n: list.length }), () => {
    S.customDays = S.customDays.filter(x => !ids.has(x.id));
  });
}

CONTEXT.council = id => {
  const k = S.customDays.find(d => d.id === id);
  if (!k) return null;
  return [
    { title: `${councilTitle(k)} · ${k.time || ''}` },
    { label: t('Prepare'), icon: 'clipboard', act: () => openCouncilSheet(id) },
    { label: t('Report'), icon: 'download', act: () => go('reports/council/' + id) },
    { label: t('Edit'), icon: 'edit', act: () => openCouncilForm(id) },
    route.page !== 'councils' && { label: t('All class councils'), icon: 'users', act: () => go('councils') },
    ...withDelete('', async () => {
      if (Object.values(k.remarks || {}).some(r => r.text || r.flag) && !(await confirmBox(t('Delete {name}?', { name: councilTitle(k) })))) return; // prettier-ignore
      deleteDays([k]);
    }),
  ];
};

/* ---------- weekly slots of the timetable ---------- */
CONTEXT.slot = id => {
  const s = S.timetable.find(x => x.id === id);
  if (!s) return null;
  const c = classOf(s.classId);
  return [
    { title: `${s.label || c.name} · ${weekdayName(+s.day)} ${s.start}` },
    { label: t('Edit'), icon: 'edit', act: () => openSlotForm(id) },
    { label: t('Duplicate'), icon: 'copy', act: () => copySlot(s) },
    { label: t('Open {c}', { c: c.name }), icon: 'users', act: () => go('class/' + c.id) },
    ...withDelete('', async () => {
      if (!(await confirmBox(t('Remove this weekly slot? Lessons you already planned stay in the calendar.')))) return;
      withUndo(t('Slot removed'), () => {
        S.timetable = S.timetable.filter(x => x.id !== id);
      });
    }),
  ];
};

/* the copy is an own lesson, WebUntis does not know it */
function copySlot(s) {
  const { untisKey, source, groupDates, ...same } = deepClone(s),
    x = { ...same, id: uid() };
  withUndo(t('Slot duplicated — choose its day'), () => S.timetable.push(x));
  openSlotForm(x.id);
}

/* ---------- subjects, years, folders, lesson templates ---------- */
CONTEXT.subject = id => {
  const s = S.subjects.find(x => x.id === id);
  if (!s) return null;
  return [{ title: s.name }, { label: t('Edit'), icon: 'edit', act: () => openSubjectForm(id) }];
};

CONTEXT.year = name => {
  const y = S.years.find(x => x.name === name);
  if (!y) return null;
  return [
    { title: name },
    { label: t('Edit'), icon: 'edit', act: () => openYearForm(name) },
    name !== S.settings.activeYear && { label: t('Activate'), icon: 'check', act: () => withUndo(t('Saved'), () => (S.settings.activeYear = name)) },
  ]; // prettier-ignore
};

CONTEXT.folder = name => [
  { title: t(name) },
  { label: t('Open'), icon: 'folder', act: () => go('files/folder:' + encodeURIComponent(name)) },
  { label: t('Rename'), icon: 'edit', act: () => renameFolder(name) },
  ...withDelete(t('Delete the folder'), () => deleteFolder(name)),
];

async function renameFolder(name) {
  const to = (await promptBox(t('Folder name'), t(name)))?.trim();
  if (!to || to === name) return;
  withUndo(S.folders.includes(to) ? t('Folders put together') : t('Folder renamed'), () => {
    S.files.forEach(f => f.folder === name && (f.folder = to));
    S.folders = [...new Set(S.folders.map(x => (x === name ? to : x)))];
    if (!S.folders.includes(to)) S.folders.push(to);
  });
  if (route.page === 'files' && route.args[0] === 'folder:' + name) go('files/folder:' + encodeURIComponent(to));
}

/* the files stay, without a folder */
function deleteFolder(name) {
  const n = S.files.filter(f => f.folder === name).length;
  withUndo(n ? t('Folder deleted, its {n} files stay', { n }) : t('Folder deleted'), () => {
    S.files.forEach(f => f.folder === name && (f.folder = ''));
    S.folders = S.folders.filter(x => x !== name);
  });
  if (route.page === 'files' && route.args[0] === 'folder:' + name) go('files/all');
}

/* ---------- year plan, templates, reviews: their “…” menus ---------- */
CONTEXT.plan = id => {
  const p = S.plans.find(x => (x.items || []).some(i => i.id === id));
  return p ? [{ title: p.items.find(i => i.id === id).topic || t('Topic') }, ...planItemLines(p.classId, id)] : null;
};

CONTEXT.tpl = id => {
  const x = libById(id);
  return x ? [{ title: x.title }, { label: t('Open'), icon: 'eye', act: () => go('library/' + id) }, { label: t('Use'), icon: 'plus', act: () => A.libUse({ dataset: { id } }) }, { label: t('Edit'), icon: 'edit', act: () => openTemplateForm(id) }, ...libLines(x)] : null; // prettier-ignore
};

CONTEXT.review = id => {
  const r = reviewOf(id);
  if (!r) return null;
  return [
    { title: r.title },
    { label: t('Open'), icon: 'eye', act: () => go('code/' + id) },
    { label: t('Rename'), icon: 'edit', act: () => renameReview(r) },
    pickLine('review', id),
    ...withDelete('', () => deleteReviews([r])),
  ];
};

async function renameReview(r) {
  const v = (await promptBox(t('Title'), r.title))?.trim();
  if (v && v !== r.title) withUndo(t('Saved'), () => (r.title = v));
}

/* → true when they are gone */
async function deleteReviews(list) {
  const ask = list.length === 1 ? t('Delete this review with its comments and its file? The files that are kept with the students stay.') : t('Delete {n} reviews with their comments and files? The files that are kept with the students stay.', { n: list.length }); // prettier-ignore
  if (!(await confirmBox(ask))) return false;
  const ids = new Set(list.map(r => r.id)),
    files = new Set(list.flatMap(r => [r.fileId, r.solutionFileId]).filter(Boolean));
  withUndo(list.length === 1 ? t('Review deleted') : t('{n} reviews deleted', { n: list.length }), () => {
    S.reviews = S.reviews.filter(r => !ids.has(r.id));
    S.files = S.files.filter(f => !files.has(f.id));
  });
  return true;
}
