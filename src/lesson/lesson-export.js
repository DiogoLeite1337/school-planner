/* A lesson as Word file or on paper */
const DOCL = {
  fr: {
    title: 'Préparation de leçon',
    obs: 'Leçon suivie',
    cadre: 'Cadre',
    classe: 'Classe',
    date: 'Date',
    horaire: 'Horaire',
    duree: 'Durée',
    salle: 'Salle',
    lecon: 'Leçon du programme',
    theme: 'Thème',
    ens: 'Enseignant',
    tut: 'Tuteur',
    but: 'But annoncé aux élèves',
    prereq: 'Prérequis',
    mat: 'Matériel',
    obj: 'Objectifs',
    objT: 'À la fin de la leçon, les élèves savent',
    verif: 'Vérification',
    der: 'Déroulement',
    phase: 'Phase',
    teacher: 'Enseignant',
    students: 'Élèves',
    forme: 'Forme',
    support: 'Support',
    q: 'Questions préparées',
    qT: 'À poser à un élève nommé :',
    hints: 'Indices gradués',
    bis: 'Tâche pour les élèves rapides',
    diff: 'Difficultés attendues',
    arg: 'Argumentation des choix pédagogiques',
    fb: 'Feedback pris en compte',
    hw: 'Devoirs',
    after: 'Après la leçon',
    worked: 'Ce qui a marché',
    change: 'À changer',
    follow: 'Élèves à suivre',
    reprise: 'À reprendre',
    details: 'Déroulement détaillé',
    notes: 'Notes',
  },
  de: {
    title: 'Unterrichtsvorbereitung',
    obs: 'Unterrichtsbesuch',
    cadre: 'Rahmen',
    classe: 'Klasse',
    date: 'Datum',
    horaire: 'Uhrzeit',
    duree: 'Dauer',
    salle: 'Raum',
    lecon: 'Lektion laut Programm',
    theme: 'Thema',
    ens: 'Lehrkraft',
    tut: 'Tutor',
    but: 'Ziel für die Schüler',
    prereq: 'Voraussetzungen',
    mat: 'Material',
    obj: 'Lernziele',
    objT: 'Am Ende der Stunde können die Schüler',
    verif: 'Überprüfung',
    der: 'Verlauf',
    phase: 'Phase',
    teacher: 'Lehrkraft',
    students: 'Schüler',
    forme: 'Sozialform',
    support: 'Medien',
    q: 'Vorbereitete Fragen',
    qT: 'An einen namentlich genannten Schüler:',
    hints: 'Gestufte Hilfen',
    bis: 'Zusatzaufgabe für schnelle Schüler',
    diff: 'Erwartete Schwierigkeiten',
    arg: 'Begründung der didaktischen Entscheidungen',
    fb: 'Berücksichtigtes Feedback',
    hw: 'Hausaufgabe',
    after: 'Nach der Stunde',
    worked: 'Was gut lief',
    change: 'Was ich ändere',
    follow: 'Schüler im Blick behalten',
    reprise: 'Nächstes Mal wiederholen',
    details: 'Ausführlicher Verlauf',
    notes: 'Notizen',
  },
};

function lessonDocBody(l) {
  const ctx = lessonDocCtx(l);
  const L = ctx.de ? DOCL.de : DOCL.fr;
  const obs = l.observationId ? S.training.find(x => x.id === l.observationId) : null;
  const parts = [];
  parts.push(D.p(`${L.title}${obs ? ' — ' + L.obs : ''}`, { style: 'Title' }));
  parts.push(D.p(`${ctx.lecon || ctx.titre}`, { size: 14, bold: true }));
  parts.push(
    D.table({
      head: [L.classe, L.date, L.horaire, L.duree, L.salle],
      rows: [[ctx.classe, ctx.date, `${ctx.heure_debut}–${ctx.heure_fin}`, ctx.duree, ctx.salle]],
      widths: [18, 22, 22, 16, 22],
    }),
  );
  const kv = [
    [L.theme, ctx.titre],
    [L.ens, ctx.enseignant],
  ];
  if (obs) kv.push([L.tut, obs.person || ctx.tuteur]);
  if (ctx.but) kv.push([L.but, ctx.but]);
  if (ctx.prerequis) kv.push([L.prereq, ctx.prerequis]);
  if (ctx.materiel) kv.push([L.mat, ctx.materiel]);
  parts.push(
    D.kv(
      kv.filter(x => x[1]),
      [28, 72],
    ),
  );
  const objs = (l.objList || []).filter(o => o.text?.trim());
  parts.push(D.h2(L.obj));
  if (objs.length) {
    parts.push(D.p(L.objT + ' :'));
    parts.push(D.table({ head: [L.obj, L.verif], rows: objs.map(o => [o.text, o.check || '']), widths: [58, 42] }));
  } else if (ctx.objectifs) parts.push(D.md(ctx.objectifs));
  if (ctx.phases.length) {
    parts.push(D.h2(L.der));
    parts.push(
      D.table({
        head: [L.horaire, L.phase, L.teacher, L.students, L.forme, L.support],
        rows: ctx.phases.map(p => [p.heure + (p.duree ? `\n(${p.duree})` : ''), p.titre, p.enseignant, p.eleves, p.forme, p.support]),
        widths: [13, 17, 25, 23, 11, 11],
        fontSize: 10,
      }),
    );
  }
  if (ctx.questions) {
    parts.push(D.h2(L.q));
    parts.push(D.p(L.qT));
    parts.push(D.p(ctx.questions));
  }
  if (ctx.indices) {
    parts.push(D.h2(L.hints));
    parts.push(D.p(ctx.indices));
  }
  if (ctx.tache_bis) {
    parts.push(D.h2(L.bis));
    parts.push(D.md(ctx.tache_bis));
  }
  if (ctx.difficultes) {
    parts.push(D.h2(L.diff));
    parts.push(D.bullets(ctx.difficultes.split('\n').map(x => x.replace(/^\s*[-•*]\s*/, ''))));
  }
  if (ctx.argumentation) {
    parts.push(D.h2(L.arg));
    parts.push(D.md(ctx.argumentation));
  }
  if (ctx.feedback) {
    parts.push(D.h2(L.fb));
    parts.push(D.bullets(ctx.feedback.split('\n')));
  }
  if (l.activities) {
    parts.push(D.h2(L.details));
    parts.push(D.md(l.activities));
  }
  if (ctx.devoirs) {
    parts.push(D.h2(L.hw));
    parts.push(D.md(ctx.devoirs));
  }
  parts.push(D.h2(L.after));
  parts.push(
    D.table({
      head: [L.worked, L.change, L.follow],
      rows: [[ctx.apres_marche, ctx.apres_changer, ctx.apres_eleves]],
      widths: [34, 33, 33],
    }),
  );
  if (ctx.a_reprendre) parts.push(D.p(`**${L.reprise} :** ${ctx.a_reprendre}`));
  return parts.join('');
}

async function exportLessonDocx(l) {
  const name = `${classOf(l.classId).name} ${l.date} ${l.full ? 'F11' : 'preparation'} ${l.topic || ''}`;
  try {
    await saveDocx(lessonDocBody(l), name);
    toast(t('Word file downloaded'));
  } catch (e) {
    console.error(e);
    toast(errMsg(e));
  }
}

function printLessonHtml(l) {
  const ctx = lessonDocCtx(l);
  const L = ctx.de ? DOCL.de : DOCL.fr;
  const tb = (head, rows) =>
    `<table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c).replace(/\n/g, '<br>')}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  printHtml(
    `<h1>${esc(L.title)} — ${esc(ctx.lecon || ctx.titre)}</h1>${tb([L.classe, L.date, L.horaire, L.duree, L.salle], [[ctx.classe, ctx.date, `${ctx.heure_debut}–${ctx.heure_fin}`, ctx.duree, ctx.salle]])}
    ${ctx.but ? `<p><b>${L.but}:</b> ${esc(ctx.but)}</p>` : ''}${ctx.prerequis ? `<p><b>${L.prereq}:</b> ${esc(ctx.prerequis)}</p>` : ''}${ctx.materiel ? `<p><b>${L.mat}:</b> ${esc(ctx.materiel)}</p>` : ''}
    <h3>${L.obj}</h3>${
      (l.objList || []).length
        ? tb(
            [L.obj, L.verif],
            l.objList.map(o => [o.text, o.check || '']),
          )
        : `<div class="md">${renderMarkdown(ctx.objectifs)}</div>`
    }
    ${
      ctx.phases.length
        ? `<h3>${L.der}</h3>${tb(
            [L.horaire, L.phase, L.teacher, L.students, L.forme, L.support],
            ctx.phases.map(p => [p.heure + (p.duree ? ` (${p.duree})` : ''), p.titre, p.enseignant, p.eleves, p.forme, p.support]),
          )}`
        : ''
    }
    ${ctx.questions ? `<h3>${L.q}</h3><p>${esc(ctx.questions).replace(/\n/g, '<br>')}</p>` : ''}${ctx.indices ? `<h3>${L.hints}</h3><p>${esc(ctx.indices).replace(/\n/g, '<br>')}</p>` : ''}
    ${ctx.tache_bis ? `<h3>${L.bis}</h3><p>${esc(ctx.tache_bis)}</p>` : ''}${ctx.difficultes ? `<h3>${L.diff}</h3><p>${esc(ctx.difficultes).replace(/\n/g, '<br>')}</p>` : ''}
    ${ctx.argumentation ? `<h3>${L.arg}</h3><div class="md">${renderMarkdown(ctx.argumentation)}</div>` : ''}${ctx.feedback ? `<h3>${L.fb}</h3><p>${esc(ctx.feedback).replace(/\n/g, '<br>')}</p>` : ''}
    ${ctx.devoirs ? `<h3>${L.hw}</h3><p>${esc(ctx.devoirs)}</p>` : ''}`,
    ctx.titre || 'Lesson',
  );
}
