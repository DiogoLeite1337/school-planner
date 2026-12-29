/* Reports about marks: gradebook, list of tests, one test */
REPORTS.gradebook = {
  icon: 'award',
  title: () => t('Class gradebook'),
  desc: () => t('All students with every test, average, bulletin grade and pass / fail — plus statistics per test.'),
  opts: ['class', 'period'],
  build({ classId, period }) {
    const c = classOf(classId),
      sts = studentsOf(classId),
      exams = G.examsFor(classId, '', period),
      scale = G.max(),
      pm = G.passMark(scale);
    const rows = [],
      rc = [];
    sts.forEach((s, i) => {
      const g = G.periodGrade(classId, s.id, '', period);
      rows.push([
        i + 1,
        s.name,
        ...exams.map(e => {
          if (!G.sits(e, s.id)) return '—';
          const r = G.peek(e.id, s.id);
          return statusText(r) || (r?.status === 'written' ? (G.score(e, r) ?? '') : '');
        }),
        g ? G.rounded(g.final) : '',
        g ? g.bulletin : '',
        g ? (g.pass ? t('pass') : t('fail')) : '',
      ]);
      rc.push(g && !g.pass ? 'fail' : '');
    });
    const avgOf = e => {
      const st = G.stats(e);
      return st.mean != null ? round1(st.mean) : '';
    };
    const gs = sts.map(s => G.periodGrade(classId, s.id, '', period)).filter(Boolean);
    return {
      id: 'gradebook',
      classId,
      title: `${c.name} — ${t('Gradebook')} ${perLabel(period)}`,
      subtitle: [c.level, S.subjects.find(x => x.id === exams[0]?.subjectId)?.name].filter(Boolean).join(' · '),
      landscape: exams.length > 5,
      info: [
        [t('Class'), c.name],
        [t('Period'), perLabel(period)],
        [t('Students'), sts.length],
        [t('Tests'), exams.length],
        [t('Pass mark'), `${pm} / ${scale}`],
        [t('Class average'), gs.length ? round1(sum(gs.map(g => g.final)) / gs.length) : '—'],
        [t('Below pass'), gs.filter(g => !g.pass).length],
      ],
      sections: [
        {
          heading: t('Marks'),
          table: {
            head: [
              '#',
              t('Student'),
              ...exams.map(e => `${e.title} (/${e.maxPoints})`),
              t('Average') + ' /' + scale,
              t('Bulletin'),
              t('Result'),
            ],
            num: [true, false, ...exams.map(() => true), true, true, false],
            rows,
            rowClass: rc,
            foot: ['', t('Average'), ...exams.map(avgOf), gs.length ? round1(sum(gs.map(g => g.final)) / gs.length) : '', '', ''],
            wide: 1,
          },
        },
        {
          heading: t('Tests'),
          table: {
            head: [t('Date'), t('Test'), t('Max'), t('Average'), t('Median'), t('Lowest'), t('Highest'), t('Below pass'), t('Absent')],
            num: [false, false, true, true, true, true, true, true, true],
            rows: exams.map(examStatsRow),
            wide: 1,
          },
        },
      ],
      data: {
        class: c.name,
        period,
        scale,
        passMark: pm,
        tests: exams.map(e => ({ title: e.title, date: e.date, max: +e.maxPoints })),
        students: sts.map(s => {
          const g = G.periodGrade(classId, s.id, '', period);
          return {
            name: s.name,
            marks: Object.fromEntries(
              exams.map(e => [e.title, G.sits(e, s.id) ? statusText(G.peek(e.id, s.id)) || G.score(e, G.peek(e.id, s.id)) : null]),
            ),
            average: g ? round1(g.final) : null,
            bulletin: g ? g.bulletin : null,
            pass: g ? g.pass : null,
          };
        }),
      },
    };
  },
};

REPORTS.examlist = {
  icon: 'award',
  title: () => t('Tests overview'),
  desc: () =>
    t(
      'All tests of one class or of every class in a date range: date, time, class, period, status, average, below the pass mark — and a count per class.',
    ),
  opts: ['classAll', 'exFrom', 'exTo'],
  build({ examClass, exFrom, exTo }) {
    const lines = examsInRange({ classId: examClass, from: exFrom, to: exTo }).map(examLine);
    const rows = lines.map(l => [
      l.date ? fmtDate(l.date, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—',
      l.day,
      l.time,
      l.cls,
      l.title,
      l.period,
      l.max,
      l.state.label,
      l.mean ?? '',
      l.pct != null ? l.pct : '',
      l.below ?? '',
      l.absent || '',
    ]);
    const cls = examClass ? [classOf(examClass)] : teachingClasses().filter(c => lines.some(l => l.e.classId === c.id));
    const per = cls.map(c => {
      const ls = lines.filter(l => l.e.classId === c.id && !l.e.parentExamId);
      const keys = periodKeys(c.periodType);
      const ms = ls.map(l => l.pct).filter(x => x != null);
      return [
        c.name,
        ...['T1', 'T2', 'T3'].map((k, i) =>
          keys[i] ? `${ls.filter(l => l.period === keys[i]).length}${c.mandatoryExams ? ' / ' + c.mandatoryExams : ''}` : '—',
        ),
        ls.filter(l => l.state.k === 'planned').length,
        ls.filter(l => ['written', 'marking'].includes(l.state.k)).length,
        ms.length ? numText(round1(sum(ms) / ms.length)) + ' %' : '—',
      ];
    });
    const next = lines.find(l => l.date && l.date >= todayISO());
    return {
      id: 'examlist',
      classId: examClass || '',
      title: (examClass ? classOf(examClass).name + ' — ' : '') + t('Tests overview'),
      subtitle: `${fmtShort(exFrom)} – ${fmtShort(exTo)}`,
      landscape: true,
      info: [
        [t('Tests'), lines.length],
        [t('Planned'), lines.filter(l => l.state.k === 'planned').length],
        [t('To mark'), lines.filter(l => ['written', 'marking'].includes(l.state.k)).length],
        [t('Next test'), next ? `${fmtShort(next.date)} · ${next.cls}` : '—'],
      ],
      sections: [
        {
          heading: t('Tests'),
          table: {
            head: [
              t('Date'),
              t('Day'),
              t('Time'),
              t('Class'),
              t('Test'),
              t('Period'),
              t('Max'),
              t('Status'),
              t('Average'),
              '%',
              t('Below pass'),
              t('Absent'),
            ],
            num: [false, false, false, false, false, false, true, false, true, true, true, true],
            rows,
          },
        },
        ...(per.length
          ? [
              {
                heading: t('Per class'),
                table: {
                  head: [t('Class'), 'T1 / S1', 'T2 / S2', 'T3', t('Planned'), t('To mark'), t('Average %')],
                  num: [false, false, false, false, true, true, false],
                  rows: per,
                },
              },
            ]
          : []),
      ],
      data: {
        from: exFrom,
        to: exTo,
        tests: lines.map(l => ({
          date: l.date,
          time: l.time,
          class: classOf(l.e.classId).name,
          group: examGroup(l.e),
          test: l.e.title,
          period: l.period,
          room: l.room,
          max: l.max,
          status: l.state.k,
          students: l.students,
          marked: l.written,
          average: l.mean,
          percent: l.pct,
          belowPass: l.below,
          absent: l.absent,
        })),
      },
    };
  },
};

REPORTS.exam = {
  icon: 'flag',
  title: () => t('Test results'),
  desc: () => t('One test: points per criterion (barème), total, %, absent / ill, statistics and what most students missed.'),
  opts: ['exam'],
  build({ examId }) {
    const e = S.exams.find(x => x.id === examId);
    if (!e) return null;
    const c = classOf(e.classId);
    const crit = G.bareme(e);
    const multi = G.usesBareme(e);
    const max = +e.maxPoints || G.max();
    const pm = G.passMark(max);
    const sts = studentsOf(e.classId).filter(s => G.sits(e, s.id));
    const rc = [];
    const rows = sts.map((s, i) => {
      const r = G.peek(e.id, s.id);
      const sc = r?.status === 'written' ? G.score(e, r) : null;
      rc.push(sc != null && sc < pm ? 'fail' : '');
      return [
        i + 1,
        s.name,
        ...(multi ? crit.map(b => r?.criteria?.[b.id] ?? '') : []),
        statusText(r) || (sc ?? ''),
        sc != null ? Math.round((sc / max) * 100) : '',
        r?.comment || '',
      ];
    });
    const st = G.stats(e);
    const critAvg = multi
      ? crit.map(b => {
          const v = sts.map(s => +G.peek(e.id, s.id)?.criteria?.[b.id]).filter(x => !isNaN(x));
          return v.length ? round1(sum(v) / v.length) : '';
        })
      : [];
    const weak = multi
      ? crit
          .map((b, j) => ({ b, pct: critAvg[j] !== '' ? (critAvg[j] / b.max) * 100 : null }))
          .filter(x => x.pct != null)
          .sort((a, b) => a.pct - b.pct)
          .slice(0, 3)
      : [];
    return {
      id: 'exam',
      classId: e.classId,
      title: `${c.name} — ${e.title}`,
      subtitle: [e.date ? fmtLong(e.date) : '', e.period].filter(Boolean).join(' · '),
      landscape: crit.length > 6,
      info: [
        [t('Max'), max],
        [t('Pass mark'), pm],
        [t('Average'), st.mean != null ? round1(st.mean) : '—'],
        [t('Median'), st.median != null ? round1(st.median) : '—'],
        [t('Below pass'), st.n - st.pass || 0],
        [t('Absent'), st.absent || 0],
      ],
      sections: [
        {
          heading: t('Results'),
          table: {
            head: [
              '#',
              t('Student'),
              ...(multi ? crit.map(b => `${b.label} (/${b.max})`) : []),
              t('Points') + ' /' + max,
              '%',
              t('Comment'),
            ],
            num: [true, false, ...crit.map(() => multi), true, true, false].filter((_, j) => multi || j < 2 || j >= 2 + crit.length),
            rows,
            rowClass: rc,
            foot: multi
              ? ['', t('Average'), ...critAvg, st.mean != null ? round1(st.mean) : '', '', '']
              : ['', t('Average'), st.mean != null ? round1(st.mean) : '', '', ''],
            wide: 1,
          },
        },
        ...(weak.length
          ? [{ heading: t('Most missed'), text: weak.map(w => `• ${w.b.label}: ${Math.round(w.pct)} % ${t('on average')}`).join('\n') }]
          : []),
      ],
      data: {
        class: c.name,
        test: e.title,
        date: e.date,
        max,
        criteria: crit.map(b => ({ label: b.label, max: b.max })),
        results: sts.map(s => {
          const r = G.peek(e.id, s.id);
          return {
            name: s.name,
            status: r?.status || 'pending',
            points: r?.status === 'written' ? G.score(e, r) : null,
            criteria: r?.criteria || {},
          };
        }),
      },
    };
  },
};
