/* Report for a class council */
function councilReport(k) {
  const c = classOf(k.classId),
    per = periodOf(k.start, k.classId),
    scale = G.max(),
    y = getActiveYear();
  const sts = studentsOf(k.classId);
  const exams = G.examsFor(k.classId, '', per);
  const rem = k.remarks || {};
  const rows = sts.map((s, i) => {
    const g = G.periodGrade(k.classId, s.id, '', per);
    const ab = absenceCount(s.id, y?.start, k.start);
    return [
      i + 1,
      s.name,
      ...exams.map(e => {
        const r = G.peek(e.id, s.id);
        return !G.sits(e, s.id) ? '—' : statusText(r) || (r?.status === 'written' ? (G.score(e, r) ?? '') : '');
      }),
      g ? G.rounded(g.final) : '',
      g ? g.bulletin : '',
      ab.absent,
      (rem[s.id]?.flag ? '⚑ ' : '') + (rem[s.id]?.text || ''),
    ];
  });
  const gs = sts.map(s => G.periodGrade(k.classId, s.id, '', per));
  const low = sts.filter((s, i) => gs[i] && !gs[i].pass);
  return {
    id: 'council',
    classId: k.classId,
    title: `${t('Class council')} ${c.name} — ${per}`,
    subtitle: [fmtLong(k.start), k.time, k.room].filter(Boolean).join(' · '),
    landscape: exams.length > 4,
    info: [
      [t('Students'), sts.length],
      [t('Class average'), gs.filter(Boolean).length ? round1(sum(gs.filter(Boolean).map(g => g.final)) / gs.filter(Boolean).length) : '—'],
      [t('Below pass'), low.length],
      [t('Tests'), `${exams.length}${c.mandatoryExams ? ' / ' + c.mandatoryExams : ''}`],
    ],
    sections: [
      {
        heading: t('Students'),
        table: {
          head: [
            '#',
            t('Student'),
            ...exams.map(e => `${e.title} (/${e.maxPoints})`),
            t('Average') + ' /' + scale,
            t('Bulletin'),
            t('Absent'),
            t('Remark'),
          ],
          num: [true, false, ...exams.map(() => true), true, true, true, false],
          rows,
          rowClass: gs.map(g => (g && !g.pass ? 'fail' : '')),
          wide: 4 + exams.length + 1,
        },
      },
      ...(low.length
        ? [
            {
              heading: t('Below the pass mark'),
              text: low
                .map(s => {
                  const g = G.periodGrade(k.classId, s.id, '', per);
                  return `• ${s.name}: ${G.fmt(g.final)} / ${scale}${rem[s.id]?.text ? ' — ' + rem[s.id].text : ''}`;
                })
                .join('\n'),
            },
          ]
        : []),
      ...(k.notes ? [{ heading: t('Notes'), text: k.notes }] : []),
    ],
    data: {
      class: c.name,
      period: per,
      date: k.start,
      students: sts.map((s, i) => ({
        name: s.name,
        average: gs[i] ? round1(gs[i].final) : null,
        bulletin: gs[i]?.bulletin ?? null,
        remark: rem[s.id]?.text || '',
        flag: !!rem[s.id]?.flag,
      })),
    },
  };
}
