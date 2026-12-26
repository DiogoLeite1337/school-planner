/* IFEN & stage: everything for a visit in one .zip */
/* ---------- Visit pack: everything the visitor (tutor, CoDi) needs, in one .zip ----------
   1 F11 (your own Word template if you have one, else the built-in layout) · 2 one PDF: lesson plan,
   class list, seating plan, list of materials · 3 the lesson's materials */
A.obsPack = async el => {
  const o = S.training.find(x => x.id === el.dataset.id);
  if (!o) return;
  if (!o.classId || !o.date) {
    toast(t('Set the class and date of the observed lesson first'));
    openObservationForm(o.id);
    return;
  }
  const l = linkObservationLesson(o);
  commit({ render: false });
  toast(t('Preparing the visit pack…'), { id: 'pack', ms: 15000 });
  const c = classOf(l.classId),
    base = safeName(`${c.name} ${l.date}`),
    files = [],
    skipped = [];
  const add = async (name, blob) => files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
  /* 1 F11 */
  try {
    const tpl = S.docTemplates.find(x => x.kind === 'lesson');
    const f11 = tpl
      ? await fillDocxTemplate(tpl.fileId, lessonDocCtx(l), 'F11', { download: false })
      : await buildDocx(lessonDocBody(l), { title: `F11 ${c.name} ${l.date}` });
    await add(`1 F11 ${base}.docx`, f11);
  } catch (e) {
    skipped.push('F11 (' + errMsg(e) + ')');
  }
  /* 2 the PDF for the visitor */
  const mats = [...filesOf('lesson:' + l.id), ...filesOf('training:' + o.id)];
  try {
    await add(`2 ${t('Visit pack')} ${base}.pdf`, await reportPdfBlob(visitPackReport(o, l, mats)));
  } catch (e) {
    skipped.push('PDF (' + errMsg(e) + ')');
  }
  /* 3 materials */
  for (const f of mats) {
    const b = await getBlob(f.id).catch(() => null);
    if (b) await add(`3 ${t('Materials')}/${safeName(f.name.replace(/\.[^.]+$/, ''))}${(f.name.match(/\.[^.]+$/) || [''])[0]}`, b);
    else skipped.push(f.name);
  }
  if (!files.length) {
    toast(t('The visit pack could not be made: {e}', { e: skipped.join(', ') }));
    return;
  }
  await downloadBlob(await zipPack(files, 'application/zip'), `${t('Visit pack')} ${base}.zip`);
  toast(
    t('Visit pack ready: F11, lesson plan with class list and seating plan, {n} materials.', {
      n: mats.length - skipped.filter(x => mats.some(f => f.name === x)).length,
    }) + (skipped.length ? ' ' + t('Missing: {m}', { m: skipped.join(', ') }) : ''),
    { id: 'pack', ms: 9000 },
  );
};

function visitPackReport(o, l, mats) {
  const c = classOf(l.classId),
    ctx = lessonDocCtx(l),
    sts = studentsOf(l.classId);
  const sections = [];
  const txt = (h, v) => {
    if (String(v || '').trim()) sections.push({ heading: h, text: String(v).trim() });
  };
  txt(
    t('Lesson'),
    [
      ctx.titre,
      ctx.lecon && ctx.lecon !== ctx.titre ? ctx.lecon : '',
      ctx.but ? t('Aim') + ': ' + ctx.but : '',
      ctx.prerequis ? t('Prerequisites') + ': ' + ctx.prerequis : '',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  txt(t('Objectives'), ctx.objectifs_verification || ctx.objectifs);
  if (ctx.phases.length)
    sections.push({
      heading: t('Lesson phases'),
      table: {
        head: [t('Time'), t('Min'), t('Phase'), t('Teacher'), t('Students'), t('Social form'), t('Material')],
        rows: ctx.phases.map(p => [p.heure, p.duree, p.titre, p.enseignant, p.eleves, p.forme, p.support]),
        wide: 3,
      },
    });
  txt(t('Comprehension questions'), ctx.questions);
  txt(t('Hints'), ctx.indices);
  txt(t('Task for fast students'), ctx.tache_bis);
  txt(t('Expected difficulties'), ctx.difficultes);
  txt(t('Focus asked for'), o.focus);
  sections.push({
    heading: t('Class list') + ` (${sts.length})`,
    pageBreak: true,
    table: {
      head: ['#', t('Student'), t('Absent / remarks')],
      rows: sts.map((s, i) => [i + 1, s.name, '']),
      num: [true],
      widths: [22, '*', 150],
    },
  });
  const sp = S.seating[l.classId];
  if (sp && Object.keys(sp.seats || {}).length)
    sections.push({
      heading: t('Seating plan'),
      info: [[t('Front'), t('Board / teacher')]],
      table: {
        head: Array.from({ length: sp.cols }, (_, k) => String(k + 1)),
        rows: Array.from({ length: sp.rows }, (_, r) =>
          Array.from({ length: sp.cols }, (_, k) => (sp.seats[r + '-' + k] ? studentOf(sp.seats[r + '-' + k]).name : '')),
        ),
        widths: Array.from({ length: sp.cols }, () => '*'),
      },
    });
  sections.push({
    heading: t('Materials'),
    text: mats.length
      ? mats.map(f => '• ' + f.name).join('\n')
      : t('No files attached to this lesson.') + (ctx.materiel ? '\n' + ctx.materiel : ''),
  });
  return {
    id: 'visit',
    title: `${o.title || t('Observed lesson')} — ${c.name}`,
    subtitle: `${fmtDate(l.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${l.start}–${l.end}${ctx.salle ? ' · ' + ctx.salle : ''}`,
    info: [
      [t('Teacher'), S.settings.teacherName || ''],
      [t('Tutor / observer'), o.person || S.settings.tutorName || ''],
      [t('Subject'), ctx.matiere || ''],
      [t('Students'), sts.length],
    ].filter(([, v]) => v !== ''),
    sections,
    file: `${t('Visit pack')} ${c.name} ${l.date}`,
  };
}
