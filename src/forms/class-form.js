/* Forms: class, subject */
function openClassForm(id) {
  const c = id ? S.classes.find(x => x.id === id) : null;
  const v = c
    ? { ...c }
    : {
        name: '',
        color: PALETTE[S.classes.length % PALETTE.length],
        periodType: 'trimester',
        mandatoryExams: 2,
        language: '',
        info: '',
        room: '',
        level: '',
        training: false,
        archived: false,
      };
  formModal({
    title: c ? t('Edit class') : t('New class'),
    fields: [
      { k: 'name', label: t('Name'), req: true, ph: '3GIG' },
      { k: 'level', label: t('Track / level'), ph: t('e.g. Informatique, 3e') },
      { k: 'color', label: t('Colour'), type: 'color', span: true },
      {
        k: 'periodType',
        label: t('Periods'),
        type: 'select',
        opts: [
          ['trimester', t('Trimesters')],
          ['semester', t('Semesters')],
        ],
      },
      { k: 'mandatoryExams', label: t('Required tests per period'), type: 'number', min: 0, max: 10, step: 1 },
      { k: 'language', label: t('Language of instruction'), list: ['Deutsch', 'Français', 'English', 'Lëtzebuergesch', 'Português'] },
      { k: 'room', label: t('Usual room') },
      {
        k: 'info',
        label: t('Important info'),
        type: 'md',
        span: true,
        rows: 3,
        ph: t('e.g. 2 tests per trimester, a student with a PAI…'),
      },
      {
        k: 'noTestWeeks',
        label: t('No tests in the last … weeks of a period'),
        type: 'number',
        min: 0,
        max: 8,
        step: 1,
        hint: t('e.g. 2. The test workflow warns you.'),
      },
      {
        k: 'competences',
        label: t('Points per competence (optional)'),
        ph: 'K1:20, K2:20, K3:10, K4:10',
        hint: t('Barème rows can then be tagged with a competence and the split is checked.'),
      },
      { k: 'training', label: t('This is my own training (not a class I teach)'), type: 'check', span: true },
      { k: 'archived', label: t('Archived (hide everywhere)'), type: 'check', span: true, show: () => !!c },
    ],
    value: v,
    onDelete: c
      ? async () => {
          const n = S.students.filter(s => s.classId === c.id).length + S.lessons.filter(l => l.classId === c.id).length;
          if (
            !(await confirmBox(
              n
                ? t('Delete {name} with its students, lessons, timetable slots, tests and marks?', { name: c.name })
                : t('Delete {name}?', { name: c.name }),
            ))
          )
            return false;
          withUndo(t('Class deleted'), () => {
            const sids = new Set(S.students.filter(s => s.classId === c.id).map(s => s.id));
            const eids = new Set(S.exams.filter(e => e.classId === c.id).map(e => e.id));
            S.classes = S.classes.filter(x => x.id !== c.id);
            S.students = S.students.filter(s => !sids.has(s.id));
            S.lessons = S.lessons.filter(l => l.classId !== c.id);
            S.timetable = S.timetable.filter(s => s.classId !== c.id);
            S.exams = S.exams.filter(e => !eids.has(e.id));
            S.examResults = S.examResults.filter(r => !eids.has(r.examId) && !sids.has(r.studentId));
            S.assignments = S.assignments.filter(a => a.classId !== c.id);
            S.plans = S.plans.filter(p => p.classId !== c.id);
            S.files = S.files.filter(f => !sids.has(handInStudent(f)) && !(f.handin && f.classId === c.id));
            S.adjustments = S.adjustments.filter(a => a.classId !== c.id);
            S.customDays = S.customDays.filter(k => !(k.kind === 'council' && k.classId === c.id));
            delete S.seating[c.id];
            delete S.pickerHistory[c.id];
          });
          if (route.page === 'class') go('classes');
        }
      : null,
    onSave(d) {
      d.mandatoryExams = +d.mandatoryExams || 0;
      d.noTestWeeks = +d.noTestWeeks || 0;
      if (S.classes.some(x => x.name.toLowerCase() === d.name.toLowerCase() && x.id !== c?.id)) {
        toast(t('A class with this name already exists'));
        return false;
      }
      if (c) Object.assign(c, d);
      else {
        const nc = { id: uid(), ...d };
        S.classes.push(nc);
        setTimeout(() => go('class/' + nc.id), 30);
      }
      commit();
      toast(t('Class saved'));
    },
  });
}

function openSubjectForm(id) {
  const s = id ? S.subjects.find(x => x.id === id) : null;
  formModal({
    title: s ? t('Edit subject') : t('New subject'),
    size: 'sm',
    fields: [
      { k: 'name', label: t('Name'), req: true, ph: 'INFOR' },
      { k: 'color', label: t('Colour'), type: 'color', span: true },
    ],
    value: s ? { ...s } : { name: '', color: PALETTE[(S.subjects.length + 3) % PALETTE.length] },
    onDelete: s
      ? () => {
          withUndo(t('Subject deleted'), () => {
            S.subjects = S.subjects.filter(x => x.id !== s.id);
          });
        }
      : null,
    onSave(d) {
      if (s) Object.assign(s, d);
      else S.subjects.push({ id: uid(), ...d });
      commit();
    },
  });
}
