/* Report about your own training */
REPORTS.stage = {
  icon: 'cap',
  title: () => t('Stage & training'),
  desc: () => t('Your training year: sessions and hours, training of your choice, documents with status, observed lessons.'),
  opts: [],
  build() {
    const today = todayISO();
    const tc = S.classes.find(c => c.training);
    const sess = tc ? S.lessons.filter(l => l.classId === tc.id && l.status !== 'cancelled').sort(by('date')) : [];
    const h = l => round1((mins(l.end) - mins(l.start)) / 60);
    const choice = S.training.filter(x => x.choice).sort(by('date'));
    const docs = S.dossier.slice().sort(by('due'));
    const obs = S.training.filter(x => x.type === 'observation').sort(by('date'));
    const done = sess.filter(l => l.date < today);
    return {
      id: 'stage',
      title: `${S.settings.trainingLabel || 'IFEN'} — ${t('Stage & training')}`,
      subtitle: [S.settings.teacherName, S.settings.tutorName ? t('Tutor') + ': ' + S.settings.tutorName : ''].filter(Boolean).join(' · '),
      info: [
        [t('Hours attended'), round1(sum(done.map(h)))],
        [t('Sessions planned'), sess.length - done.length],
        [t('Training of your choice'), `${numText(round1(sum(choice.map(x => +x.hours || 0))))} h / ${S.settings.choiceTarget || '—'} h`],
        [t('Documents handed in'), `${docs.filter(d => ['sent', 'ok'].includes(d.status)).length} / ${docs.length}`],
      ],
      sections: [
        {
          heading: t('Sessions'),
          table: {
            head: [t('Date'), t('Time'), t('Session'), t('Hours'), t('Status')],
            num: [false, false, false, true, false],
            rows: sess.map(l => [fmtShort(l.date), `${l.start}–${l.end}`, l.topic, h(l), l.date < today ? t('attended') : t('planned')]),
            wide: 2,
          },
        },
        {
          heading: t('Training of your choice'),
          table: {
            head: [t('Date'), t('Training'), t('Hours'), t('Status')],
            num: [false, false, true, false],
            rows: choice.map(x => [fmtShort(x.date), x.title, +x.hours || '', x.status === 'done' ? t('done') : t('planned')]),
            wide: 1,
          },
        },
        {
          heading: t('Documents to hand in'),
          table: {
            head: [t('Due'), t('Document'), t('Status')],
            num: [false, false, false],
            rows: docs.map(d => [
              d.due ? fmtShort(d.due) : '—',
              d.title,
              ['sent', 'ok'].includes(d.status) ? t('handed in') : d.due && d.due < today ? t('late') : t('to do'),
            ]),
            rowClass: docs.map(d =>
              !['sent', 'ok'].includes(d.status) && d.due && d.due < today ? 'fail' : ['sent', 'ok'].includes(d.status) ? 'ok' : '',
            ),
            wide: 1,
          },
        },
        {
          heading: t('Observed lessons'),
          table: {
            head: [t('Date'), t('Lesson'), t('Class'), t('Observer'), 'F11', t('Feedback')],
            num: [],
            rows: obs.map(o => [
              o.date ? fmtShort(o.date) : '—',
              o.title || '',
              o.classId ? classOf(o.classId).name : '',
              o.person || '',
              o.f11Status || '',
              (o.feedback || o.general || '').replace(/\s+/g, ' ').slice(0, 120),
            ]),
            wide: 5,
          },
        },
      ],
    };
  },
};
