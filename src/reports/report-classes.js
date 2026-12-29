/* Reports about a class: student, attendance, class council, overview, hand-ins */
REPORTS.student = {
  icon: 'user',
  title: () => t('Student reports'),
  desc: () => t('One page per student: every test with points and %, averages per period, absences, missing hand-ins and notes.'),
  opts: ['class', 'period', 'student'],
  build({ classId, period, studentId }) {
    const c = classOf(classId),
      y = getActiveYear(),
      scale = G.max();
    const list = studentId && studentId !== 'all' ? S.students.filter(s => s.id === studentId) : studentsOf(classId);
    const sections = list.map((s, i) => {
      const exams = G.examsFor(classId, '', period).filter(e => G.sits(e, s.id));
      const rows = exams.map(e => {
        const r = G.peek(e.id, s.id);
        const sc = r?.status === 'written' ? G.score(e, r) : null;
        return [
          e.date ? fmtShort(e.date) : '—',
          e.title,
          e.period || '',
          statusText(r) || (sc ?? '—'),
          +e.maxPoints,
          sc != null ? Math.round((sc / e.maxPoints) * 100) + ' %' : '',
          r?.comment || '',
        ];
      });
      const rc = exams.map(e => {
        const r = G.peek(e.id, s.id);
        const sc = r?.status === 'written' ? G.score(e, r) : null;
        return sc != null && sc < G.passMark(+e.maxPoints) ? 'fail' : '';
      });
      const pers = periodKeys(c.periodType).map(k => {
        const g = G.periodGrade(classId, s.id, '', k);
        return [k, g ? round1(g.final) : '—', g ? g.bulletin : '—'];
      });
      const ab = absenceCount(s.id, y?.start, y?.end);
      const miss = S.assignments
        .filter(
          a =>
            a.classId === classId &&
            G.sits(a, s.id) &&
            !['submitted', 'late', 'excused'].includes(a.submissions?.[s.id]?.status) &&
            a.due &&
            a.due < todayISO(),
        )
        .map(a => a.title);
      const notes = S.notes
        .filter(n => n.studentId === s.id)
        .map(n => `• ${n.title}${n.text ? ': ' + n.text.replace(/\s+/g, ' ').slice(0, 160) : ''}`)
        .join('\n');
      return {
        heading: s.name,
        pageBreak: true,
        info: [
          [t('Class'), c.name],
          ...pers.map(([k, f, b]) => [k, `${f} / ${scale}` + (b !== '—' ? ` (${t('Bulletin')} ${b})` : '')]),
          [t('Absences'), `${ab.absent} · ${t('late')} ${ab.late} · ${t('excused')} ${ab.excused}`],
          ...(miss.length ? [[t('Missing hand-ins'), miss.join(', ')]] : []),
        ],
        text: notes || '',
        table: {
          head: [t('Date'), t('Test'), t('Period'), t('Points'), t('Max'), '%', t('Comment')],
          num: [false, false, false, true, true, true, false],
          rows,
          rowClass: rc,
          wide: 6,
        },
      };
    });
    return {
      id: 'student',
      classId,
      title: list.length === 1 ? `${list[0].name} — ${c.name}` : `${c.name} — ${t('Student reports')} ${perLabel(period)}`,
      subtitle: perLabel(period),
      info: [
        [t('Class'), c.name],
        [t('Period'), perLabel(period)],
        [t('Students'), list.length],
      ],
      sections,
      data: {
        class: c.name,
        period,
        students: list.map(s => ({
          name: s.name,
          periods: Object.fromEntries(
            periodKeys(c.periodType).map(k => {
              const g = G.periodGrade(classId, s.id, '', k);
              return [k, g ? { average: round1(g.final), bulletin: g.bulletin, pass: g.pass } : null];
            }),
          ),
          absences: absenceCount(s.id, y?.start, y?.end),
        })),
      },
    };
  },
};

REPORTS.attendance = {
  icon: 'checkcircle',
  title: () => t('Attendance'),
  desc: () => t('Absences, late arrivals and excused absences per student for any period, with the dates.'),
  opts: ['class', 'from', 'to'],
  build({ classId, from, to }) {
    const c = classOf(classId);
    const sts = studentsOf(classId);
    const lessons = S.lessons
      .filter(l => l.classId === classId && l.date >= from && l.date <= to && l.status !== 'cancelled')
      .sort(by('date'));
    const rows = sts.map((s, i) => {
      const ab = absenceCount(s.id, from, to);
      const dates = lessons
        .filter(l => ['absent', 'late', 'excused'].includes(l.attendance?.[s.id]))
        .map(
          l =>
            fmtShort(l.date) +
            (l.attendance[s.id] === 'late' ? ' (' + t('late') + ')' : l.attendance[s.id] === 'excused' ? ' (' + t('excused') + ')' : ''),
        );
      return [i + 1, s.name, ab.absent, ab.late, ab.excused, dates.join(', ')];
    });
    return {
      id: 'attendance',
      classId,
      title: `${c.name} — ${t('Attendance')}`,
      subtitle: `${fmtDate(from)} – ${fmtDate(to)}`,
      info: [[t('Lessons with attendance'), lessons.filter(l => Object.keys(l.attendance || {}).length).length]],
      sections: [
        {
          table: {
            head: ['#', t('Student'), t('Absent'), t('Late'), t('Excused'), t('Dates')],
            num: [true, false, true, true, true, false],
            rows,
            rowClass: rows.map(r => (r[2] >= 3 ? 'fail' : '')),
            foot: ['', t('Total'), sum(rows.map(r => r[2])), sum(rows.map(r => r[3])), sum(rows.map(r => r[4])), ''],
            wide: 5,
          },
        },
      ],
    };
  },
};

REPORTS.council = {
  icon: 'users',
  title: () => t('Class council'),
  desc: () => t('For the class council: averages, bulletin grades, absences, students below the pass mark and your remarks.'),
  opts: ['council'],
  build({ councilId }) {
    const k = S.customDays.find(d => d.id === councilId);
    if (!k) return null;
    return councilReport(k);
  },
};

REPORTS.overview = {
  icon: 'grid',
  title: () => t('All classes'),
  desc: () =>
    t('One line per class: students, average, students below the pass mark, tests written / required, lessons left, next council.'),
  opts: [],
  build() {
    const today = todayISO();
    const rows = teachingClasses().map(c => {
      const per = currentPeriod(c.id);
      const gs = studentsOf(c.id)
        .map(s => G.periodGrade(c.id, s.id, '', per))
        .filter(Boolean);
      const st = classStats(c);
      const k = S.customDays.filter(d => d.kind === 'council' && d.classId === c.id && d.start >= today).sort(by('start'))[0];
      return [
        c.name,
        studentsOf(c.id).length,
        per,
        gs.length ? round1(sum(gs.map(g => g.final)) / gs.length) : '—',
        gs.filter(g => !g.pass).length,
        `${st.exPer}${c.mandatoryExams ? ' / ' + c.mandatoryExams : ''}`,
        st.lessonsLeftPeriod,
        st.lessonsLeftYear,
        k ? fmtShort(k.start) + (k.time ? ' ' + k.time : '') : '—',
      ];
    });
    return {
      id: 'overview',
      title: t('All classes — overview'),
      subtitle: fmtLong(today),
      sections: [
        {
          table: {
            head: [
              t('Class'),
              t('Students'),
              t('Period'),
              t('Average'),
              t('Below pass'),
              t('Tests'),
              t('Lessons left (period)'),
              t('Lessons left (year)'),
              t('Next council'),
            ],
            num: [false, true, false, true, true, true, true, true, false],
            rows,
            rowClass: rows.map(r => (r[4] > 0 ? 'fail' : '')),
          },
        },
      ],
    };
  },
};

REPORTS.handins = {
  icon: 'inbox',
  title: () => t('Hand-ins'),
  desc: () => t('Who handed in what: every assignment of a class with on time / late / missing per student.'),
  opts: ['class'],
  build({ classId }) {
    const c = classOf(classId);
    const as = S.assignments.filter(a => a.classId === classId).sort(by('due'));
    const sts = studentsOf(classId);
    const mark = (a, s) => {
      const st = a.submissions?.[s.id]?.status;
      return st === 'submitted'
        ? '✓'
        : st === 'late'
          ? t('late')
          : st === 'excused'
            ? t('excused')
            : st === 'missing' || (a.due && a.due < todayISO())
              ? '✗'
              : '';
    };
    const rows = sts.map((s, i) => [i + 1, s.name, ...as.map(a => mark(a, s)), as.filter(a => mark(a, s) === '✗').length]);
    return {
      id: 'handins',
      classId,
      title: `${c.name} — ${t('Hand-ins')}`,
      landscape: as.length > 6,
      sections: [
        {
          table: {
            head: ['#', t('Student'), ...as.map(a => `${a.title}${a.due ? ' (' + fmtShort(a.due) + ')' : ''}`), t('Missing')],
            num: [true, false, ...as.map(() => false), true],
            rows,
            rowClass: rows.map(r => (r[r.length - 1] >= 2 ? 'fail' : '')),
            wide: 1,
          },
        },
      ],
    };
  },
};
