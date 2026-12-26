/* Settings · Documents: logo, Word templates, what stands in them */
const PLACEHOLDERS = () => ({
  lesson: [
    ['ecole', t('School')],
    ['enseignant', t('Your name')],
    ['tuteur', t('Tutor')],
    ['classe', t('Class')],
    ['matiere', t('Subject')],
    ['date', t('Date')],
    ['jour', t('Weekday')],
    ['heure_debut', t('Start')],
    ['heure_fin', t('End')],
    ['duree', t('Duration')],
    ['salle', t('Room')],
    ['titre', t('Topic')],
    ['lecon', t('Lesson of the programme')],
    ['but', t('Goal said to the students')],
    ['prerequis', t('Prerequisites')],
    ['materiel', t('Material')],
    ['objectifs', t('Objectives')],
    ['objectifs_verification', t('Objectives with how they are checked')],
    ['questions', t('Prepared questions with answers')],
    ['indices', t('Graduated hints')],
    ['tache_bis', t('Extra task for fast students')],
    ['difficultes', t('Expected difficulties')],
    ['argumentation', t('Argumentation')],
    ['feedback', t('Feedback taken into account')],
    ['devoirs', t('Homework')],
    ['apres_marche', t('What worked')],
    ['apres_changer', t('What to change')],
    ['apres_eleves', t('Students to follow')],
    ['a_reprendre', t('To take up next lesson')],
    [
      'phases.heure / phases.duree / phases.titre / phases.enseignant / phases.eleves / phases.forme / phases.support',
      t('In ONE table row: the row is repeated for every phase'),
    ],
  ],
  feedback: [
    ['enseignant', t('Your name')],
    ['tuteur', t('Tutor')],
    ['classe', t('Class')],
    ['date', t('Date')],
    ['numero', t('Number')],
    ['lecon', t('Topic')],
    ['focus', t('Focus')],
    ['tops', 'Tops'],
    ['tipps', t('Tips')],
    ['remarques', t('General remarks')],
    ['actions', t('Concrete actions')],
  ],
});

SETTINGS.templates = {
  html() {
    const placeholders = PLACEHOLDERS();
    const s = S.settings;
    const logo = s.docLogo ? S.files.find(f => f.id === s.docLogo) : null;
    return `<div class="grid c2">
    <div class="card"><div class="card-head"><h3>${t('Look of Word documents')}</h3></div><div class="card-body stack">
      <div class="field"><label>${t('Logo in the header')}</label><div class="row wrap">${logo ? `<img data-logo-preview alt="" style="height:44px;border:1px solid var(--border);border-radius:6px;padding:3px;background:#fff">` : `<span class="faint">${t('No logo')}</span>`}<label class="btn sm">${icon('upload', 'sm')}${logo ? t('Replace') : t('Upload logo')}<input type="file" accept="image/png,image/jpeg" hidden data-c="logoUpload"></label>${logo ? `<button class="btn sm ghost" data-a="logoRemove">${t('Remove')}</button>` : ''}</div><div class="hint">${t('PNG or JPG. Used in every exported Word document; the footer shows the page number only.')}</div></div>
      ${setField(
        t('Font'),
        setSel('docFont', [
          ['Arial', 'Arial'],
          ['Calibri', 'Calibri'],
          ['Times New Roman', 'Times New Roman'],
          ['Verdana', 'Verdana'],
        ]),
      )}
      <button class="btn" data-a="docSample">${icon('download', 'sm')}${t('Download a sample lesson plan')}</button>
    </div></div>
    <div class="card"><div class="card-head"><h3>${t('Your own Word templates')}</h3><label class="btn sm primary">${icon('upload', 'sm')}${t('Add .docx')}<input type="file" accept=".docx" hidden data-c="tplUpload"></label></div>
      ${S.docTemplates.length ? `<div class="list">${S.docTemplates.map(tp => `<div class="list-row">${fileIcon('x.docx')}<div class="grow"><div class="title ellipsis">${esc(tp.name)}</div><div class="sub">${tp.kind === 'lesson' ? t('Lesson plan / F11') : t('Observed-lesson feedback')}${tp.keys ? ' · ' + t('{n} placeholders', { n: tp.keys.length }) : ''}</div></div><select class="cell" data-c="tplKind" data-id="${tp.id}"><option value="lesson" ${tp.kind === 'lesson' ? 'selected' : ''}>F11</option><option value="feedback" ${tp.kind === 'feedback' ? 'selected' : ''}>${t('Feedback')}</option></select><button class="icon-btn sm" data-a="tplDel" data-id="${tp.id}">${icon('trash', 'sm')}</button></div>`).join('')}</div>` : `<div class="card-body"><div class="faint" style="font-size:13px">${t('Put {{placeholders}} into your official form (e.g. the F11) where the content should go, save it as .docx and add it here. “Word” in a lesson then fills it in for you.')}</div></div>`}
      <div class="card-foot" style="justify-content:flex-start"><button class="btn sm" data-a="tplStarter" data-k="lesson">${icon('download', 'sm')}${t('Starter F11 template')}</button><button class="btn sm" data-a="tplStarter" data-k="feedback">${icon('download', 'sm')}${t('Starter feedback template')}</button></div></div>
  </div>
  <div class="grid c2 mt-16">${['lesson', 'feedback']
    .map(
      k =>
        `<div class="card"><div class="card-head"><h3>${k === 'lesson' ? t('Placeholders for lesson plans / F11') : t('Placeholders for feedback')}</h3><button class="btn sm ghost" data-a="copyPh" data-k="${k}">${icon('copy', 'sm')}</button></div><div style="max-height:360px;overflow:auto"><table class="table">${placeholders[
          k
        ]
          .map(
            ([p, l]) =>
              `<tr><td class="mono" style="font-size:12px;overflow-wrap:anywhere;min-width:110px">${
                p.includes('/')
                  ? esc(
                      p
                        .split(' / ')
                        .map(x => '{{' + x + '}}')
                        .join(' '),
                    )
                  : '{{' + esc(p) + '}}'
              }</td><td style="font-size:12.5px">${esc(l)}</td></tr>`,
          )
          .join('')}</table></div></div>`,
    )
    .join('')}</div>`;
  },
  after(root) {
    if (S.settings.docLogo)
      getBlob(S.settings.docLogo).then(b => {
        const im = $('[data-logo-preview]', root);
        if (b && im) im.src = URL.createObjectURL(b);
      });
  },
};

C.logoUpload = async el => {
  const f = el.files[0];
  if (!f) return;
  if (S.settings.docLogo) await removeFile(S.settings.docLogo);
  const [m] = await addFiles([f], { owner: 'system:logo' });
  S.settings.docLogo = m.id;
  commit();
  toast(t('Logo saved'));
};

A.logoRemove = async () => {
  await removeFile(S.settings.docLogo);
  S.settings.docLogo = '';
  commit();
};

C.tplUpload = async el => {
  const f = el.files[0];
  el.value = '';
  if (!f) return;
  if (!/\.docx$/i.test(f.name)) {
    toast(t('Please choose a .docx file'));
    return;
  }
  const [m] = await addFiles([f], { owner: 'system:template' });
  let keys = [];
  try {
    keys = await templatePlaceholders(m.id);
  } catch (e) {
    toast(errMsg(e));
  }
  const kind = keys.some(k => /tops|tipps|actions|remarques/.test(k)) ? 'feedback' : 'lesson';
  S.docTemplates.push({ id: uid(), name: f.name.replace(/\.docx$/i, ''), kind, fileId: m.id, keys });
  commit();
  toast(
    keys.length ? t('{n} placeholders found', { n: keys.length }) : t('No {{placeholders}} found in this file — add them in Word first.'),
  );
};

C.tplKind = el => {
  const tp = S.docTemplates.find(x => x.id === el.dataset.id);
  tp.kind = el.value;
  commit();
};

A.tplDel = async el => {
  const tp = S.docTemplates.find(x => x.id === el.dataset.id);
  if (!(await confirmBox(t('Remove the template {n}?', { n: tp.name })))) return;
  await removeFile(tp.fileId);
  S.docTemplates = S.docTemplates.filter(x => x !== tp);
  commit();
};

A.copyPh = el => {
  const list = PLACEHOLDERS()[el.dataset.k];
  copyText(list.map(([p, l]) => `{{${p}}} — ${l}`).join('\n'));
};

A.tplStarter = async el => {
  const k = el.dataset.k;
  let body;
  if (k === 'lesson')
    body = [
      D.p('Préparation de leçon — {{titre}}', { style: 'Title' }),
      D.table({
        head: ['Classe', 'Date', 'Horaire', 'Durée', 'Salle'],
        rows: [['{{classe}}', '{{date}}', '{{heure_debut}}–{{heure_fin}}', '{{duree}}', '{{salle}}']],
      }),
      D.kv(
        [
          ['Leçon du programme', '{{lecon}}'],
          ['Enseignant', '{{enseignant}}'],
          ['But annoncé aux élèves', '{{but}}'],
          ['Prérequis', '{{prerequis}}'],
          ['Matériel', '{{materiel}}'],
        ],
        [30, 70],
      ),
      D.h2('Objectifs'),
      D.p('{{objectifs_verification}}'),
      D.h2('Déroulement'),
      D.table({
        head: ['Horaire', 'Phase', 'Enseignant', 'Élèves', 'Forme', 'Support'],
        rows: [
          [
            '{{phases.heure}} ({{phases.duree}})',
            '{{phases.titre}}',
            '{{phases.enseignant}}',
            '{{phases.eleves}}',
            '{{phases.forme}}',
            '{{phases.support}}',
          ],
        ],
        widths: [14, 15, 25, 24, 11, 11],
        fontSize: 10,
      }),
      D.h2('Questions préparées'),
      D.p('{{questions}}'),
      D.h2('Indices gradués'),
      D.p('{{indices}}'),
      D.h2('Tâche pour les élèves rapides'),
      D.p('{{tache_bis}}'),
      D.h2('Difficultés attendues'),
      D.p('{{difficultes}}'),
      D.h2('Argumentation des choix pédagogiques'),
      D.p('{{argumentation}}'),
      D.h2('Feedback pris en compte'),
      D.p('{{feedback}}'),
    ].join('');
  else
    body = [
      D.p('Leçon suivie {{numero}} — feedback', { style: 'Title' }),
      D.kv(
        [
          ['Classe', '{{classe}}'],
          ['Date', '{{date}}'],
          ['Tuteur', '{{tuteur}}'],
          ['Leçon', '{{lecon}}'],
        ],
        [25, 75],
      ),
      D.h2('Tops'),
      D.p('{{tops}}'),
      D.h2('Tipps'),
      D.p('{{tipps}}'),
      D.h2('Remarques générales'),
      D.p('{{remarques}}'),
      D.h2('Actions concrètes prévues suite au feedback'),
      D.p('{{actions}}'),
    ].join('');
  await saveDocx(body, k === 'lesson' ? 'Modele F11 placeholders' : 'Modele feedback placeholders');
};

A.docSample = () => {
  const l = S.lessons.find(x => x.full && (x.phases || []).length) || S.lessons.find(x => (x.phases || []).length);
  if (!l) {
    toast(t('Plan a lesson with phases first'));
    return;
  }
  exportLessonDocx(l);
};
