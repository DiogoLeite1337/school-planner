/* Forms: student, list of students (pasted or from a file) */
function openStudentForm(id, preset = {}) {
  const s = id ? S.students.find(x => x.id === id) : null;
  formModal({
    title: s ? t('Edit student') : t('New student'),
    fields: [
      { k: 'name', label: t('Full name'), req: true, span: true },
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true },
      {
        k: 'group',
        label: t('Group'),
        type: 'select',
        opts: () => [
          ['', t('No group')],
          ...[...new Set(['1', '2', ...S.classes.flatMap(c => classGroups(c.id))])].map(g => [g, groupLabel(g)]),
        ],
        show: d => classGroups(d.classId).length > 0,
      },
      { k: 'email', label: t('E-mail'), type: 'email' },
      { k: 'remarks', label: t('Remarks'), type: 'textarea', rows: 3, span: true, ph: t('e.g. PAI, dyslexia, sits in front…') },
    ],
    value: s
      ? { group: '', ...s }
      : { name: '', classId: preset.classId || teachingClasses()[0]?.id || '', group: '', email: '', remarks: '' },
    onDelete: s
      ? async () => {
          if (!(await confirmBox(t('Delete {name} with all marks and files?', { name: s.name })))) return false;
          withUndo(t('Student deleted'), () => {
            S.students = S.students.filter(x => x.id !== s.id);
            S.examResults = S.examResults.filter(r => r.studentId !== s.id);
            S.adjustments = S.adjustments.filter(a => a.studentId !== s.id);
            S.files = S.files.filter(f => f.owner !== 'student:' + s.id);
          });
        }
      : null,
    onSave(d) {
      if (!d.group || !classGroups(d.classId).length) delete d.group;
      if (s) {
        Object.assign(s, d);
        if (!d.group) delete s.group;
      } else S.students.push({ id: uid(), order: S.students.filter(x => x.classId === d.classId).length, ...d });
      commit();
      toast(t('Student saved'));
    },
  });
}

function openPasteStudents(classId) {
  formModal({
    title: t('Add several students'),
    sub: t('Paste a list — one name per line, or copy a column straight from Excel.'),
    fields: [
      { k: 'classId', label: t('Class'), type: 'select', opts: () => classOpts(false), req: true },
      { k: 'names', label: t('Names'), type: 'textarea', rows: 10, span: true, ph: 'Anna Muller\nLuc Weber\nSophie Klein' },
    ],
    value: { classId: classId || teachingClasses()[0]?.id },
    submit: t('Add students'),
    onSave(d) {
      const list = readStudents([['name'], ...d.names.split(/\r?\n/).map(x => [x.split('\t').filter(Boolean).join(' ')])]).students; // prettier-ignore
      const n = addStudents(d.classId, list);
      commit();
      toast(t('{n} students added', { n }));
    },
  });
}
