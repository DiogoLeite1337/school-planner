/* IFEN & stage: Word files */
async function exportObsDocx(o) {
  const c = obsDocCtx(o);
  const de = /deutsch|german/i.test(classOf(o.classId).language || '') && S.settings.language === 'de';
  const L = de
    ? {
        t: 'Unterrichtsbesuch',
        cls: 'Klasse',
        date: 'Datum',
        tut: 'Tutor',
        les: 'Stunde',
        focus: 'Schwerpunkt',
        tops: 'Tops',
        tipps: 'Tipps',
        rem: 'Allgemeine Bemerkungen',
        act: 'Geplante konkrete Maßnahmen nach dem Feedback',
      }
    : {
        t: 'Leçon suivie',
        cls: 'Classe',
        date: 'Date',
        tut: 'Tuteur',
        les: 'Leçon',
        focus: 'Focus',
        tops: 'Tops',
        tipps: 'Tipps',
        rem: 'Remarques générales',
        act: 'Actions concrètes prévues suite au feedback',
      };
  const body = [
    D.p(`${L.t}${c.numero ? ' ' + c.numero : ''}`, { style: 'Title' }),
    D.kv(
      [
        [L.cls, c.classe],
        [L.date, c.date],
        [L.tut, c.tuteur],
        [L.les, c.lecon],
        [L.focus, c.focus],
      ].filter(x => x[1]),
      [25, 75],
    ),
    D.h2(L.tops),
    D.md(c.tops || '—'),
    D.h2(L.tipps),
    D.md(c.tipps || '—'),
    ...(c.remarques ? [D.h2(L.rem), D.md(c.remarques)] : []),
    D.h2(L.act),
    (o.actions || []).length ? D.bullets(o.actions.map(a => a.text)) : D.p('—'),
  ].join('');
  try {
    await saveDocx(body, `${L.t} ${c.numero || ''} ${c.classe} feedback`);
    toast(t('Word file downloaded'));
  } catch (e) {
    toast(errMsg(e));
  }
}

A.stageExport = async () => {
  const today = todayISO();
  const ses = trainingSessions();
  const obs = observations();
  const body = [
    D.p(t('Stage overview'), { style: 'Title' }),
    D.p(`${S.settings.teacherName || ''}${S.settings.schoolName ? ' · ' + S.settings.schoolName : ''} · ${fmtDate(today)}`),
    D.h2(t('Training sessions')),
    ses.length
      ? D.table({
          head: [t('Date'), t('Session'), t('Hours'), t('Attended')],
          rows: ses.map(s => [
            fmtDate(s.date, { day: '2-digit', month: '2-digit', year: 'numeric' }),
            s.title,
            String(s.hours),
            s.done ? '✓' : '',
          ]),
          widths: [18, 56, 12, 14],
        })
      : D.p('—'),
    D.p(
      `**${t('Total attended')}:** ${numText(round1(sum(ses.filter(s => s.done && s.date <= today).map(s => s.hours))))} h${S.settings.trainingTarget ? ' / ' + S.settings.trainingTarget + ' h' : ''}`,
    ),
    D.h2(t('Observed lessons')),
    obs.length
      ? D.table({
          head: [t('Date'), t('Class'), 'F11', t('Actions')],
          rows: obs.map(o => [
            o.date ? fmtDate(o.date, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
            classOf(o.classId).name,
            F11_STATUS().find(x => x[0] === o.f11Status)?.[1] || '',
            (o.actions || []).map(a => (a.done ? '✓ ' : '• ') + a.text).join('\n'),
          ]),
          widths: [16, 14, 16, 54],
        })
      : D.p('—'),
    D.h2(t('Documents to hand in')),
    S.dossier.length
      ? D.table({
          head: [t('Document'), t('Deadline'), t('Status'), t('Handed in')],
          rows: S.dossier
            .slice()
            .sort(by(d => d.due || '9999'))
            .map(d => [
              d.title,
              d.due ? fmtDate(d.due, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
              DOSSIER_STATUS().find(x => x[0] === d.status)?.[1] || '',
              d.sentAt ? fmtDate(d.sentAt, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
            ]),
          widths: [46, 18, 18, 18],
        })
      : D.p('—'),
  ].join('');
  try {
    await saveDocx(body, t('Stage overview') + ' ' + today);
    toast(t('Word file downloaded'));
  } catch (e) {
    toast(errMsg(e));
  }
};
