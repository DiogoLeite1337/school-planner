/* IFEN & stage: the page */
PAGES.training = {
  title: () => t('{l} & stage', { l: S.settings.trainingLabel || 'IFEN' }),
  render(root, [tab]) {
    if (['overview', 'observed', 'documents', 'rules', 'sessions', 'forms', 'journal'].includes(tab)) stTab = tab;
    const today = todayISO();
    const sessions = trainingSessions();
    const doneH = round1(sum(sessions.filter(s => s.done && s.date <= today).map(s => s.hours)));
    const plannedH = round1(sum(sessions.filter(s => s.date > today).map(s => s.hours)));
    const target = +S.settings.trainingTarget || 0;
    const obsList = observations();
    const actions = openActionPoints();
    const docs = S.dossier.slice().sort(by(d => d.due || '9999'));
    const ch = S.training.filter(x => x.choice);
    const choiceH = {
      planned: round1(sum(ch.map(x => +x.hours || 0))),
      done: round1(sum(ch.filter(x => x.status === 'done' || x.date < today).map(x => +x.hours || 0))),
    };
    const tabs = [
      ['overview', t('Overview')],
      ['observed', t('Observed lessons')],
      ['documents', t('Documents to hand in')],
      ['rules', t('Feedback rules')],
      ['sessions', t('Sessions & hours')],
      ['forms', t('Forms & guides')],
      ['journal', t('Reflection journal')],
    ];
    const head = `<div class="page-head"><div><p class="intro">${t('Everything for your stage: observed lessons with F11 and feedback, documents to hand in, training hours and reflections.')}</p></div>
      <div class="toolbar"><button class="btn" data-a="stageExport">${icon('download', 'sm')}<span class="hide-xs">${t('Stage overview (Word)')}</span></button><button class="btn primary" data-a="stageNew">${icon('plus', 'sm')}${t('New')}</button></div></div>
      <div class="tabs">${tabs.map(([k, l]) => `<a class="tab ${stTab === k ? 'on' : ''}" href="#/training/${k}">${l}${k === 'documents' && docs.filter(d => !['sent', 'ok'].includes(d.status)).length ? `<span class="badge">${docs.filter(d => !['sent', 'ok'].includes(d.status)).length}</span>` : ''}${k === 'observed' && actions.length ? `<span class="badge warn">${actions.length}</span>` : ''}</a>`).join('')}</div>`;
    let body = '';
    if (stTab === 'overview') {
      const nextObs = obsList.find(o => o.date >= today) || obsList.filter(o => obsStage(o) !== 'done').slice(-1)[0];
      const due = stageDueItems(30).filter(x => ['f11', 'obsActions', 'dossier'].includes(x.kind));
      const trDeadlines = S.training
        .filter(x => x.type === 'deadline' && x.status !== 'done' && x.date >= addDaysISO(today, -7))
        .sort(by('date'));
      const nextS = sessions.filter(s => s.date >= today).slice(0, 4);
      const docsDone = docs.filter(d => ['sent', 'ok'].includes(d.status)).length;
      body = `<div class="grid c4 mb-16">
        <div class="card kpi click" data-a="trTarget" title="${t('Set target hours')}"><span class="label">${t('Hours attended')}</span><span class="value">${doneH}${target ? ' / ' + target : ''}</span>${target ? `<div class="progress mt-8"><span style="width:${clamp((doneH / target) * 100, 0, 100)}%"></span></div>` : `<button class="btn sm ghost" style="align-self:flex-start;padding:0" data-a="trTarget">${t('Set target hours')}</button>`}${choiceH.planned ? `<span class="meta">${t('Training of your choice: {a} h planned / {b} h', { a: choiceH.planned, b: S.settings.choiceTarget || 24 })}</span>` : ''}</div>
        <div class="card kpi"><span class="label">${t('Observed lessons')}</span><span class="value">${obsList.filter(o => o.date < today).length}</span><span class="meta">${obsList.filter(o => o.date >= today).length ? t('{n} planned', { n: obsList.filter(o => o.date >= today).length }) : t('none planned')}</span></div>
        <div class="card kpi"><span class="label">${t('Documents handed in')}</span><span class="value">${docsDone} / ${docs.length}</span><span class="meta">${docs.length - docsDone ? t('{n} open', { n: docs.length - docsDone }) : t('all done')}</span></div>
        <div class="card kpi"><span class="label">${t('Open action points')}</span><span class="value" style="${actions.length ? 'color:var(--warn-text)' : ''}">${actions.length}</span><span class="meta">${t('from feedback')}</span></div></div>
      <div class="grid c2">
        <div>${nextObs ? `<div class="section-title" style="margin-top:0">${nextObs.date >= today ? t('Next observed lesson') : t('Latest observed lesson')}</div>${obsCard(nextObs)}` : `<div class="card mb-16">${emptyState('eye', t('No observed lesson planned'), t('Add it as soon as you know the date: the app counts down to the F11, links the lesson and keeps the feedback.'), `<button class="btn primary" data-a="obsNew">${icon('plus', 'sm')}${t('Observed lesson')}</button>`)}</div>`}
          <div class="card mb-16"><div class="card-head"><h3>${icon('calendar', 'sm')}${t('Next sessions')}</h3><button class="btn sm ghost" data-a="ifenSync" title="${S.settings.ifenSyncedAt ? t('Last update: {d}', { d: fmtShort(dayOf(S.settings.ifenSyncedAt)) }) : ''}">${icon('refresh', 'sm')}<span class="hide-xs">MyIFEN</span></button><a class="btn sm ghost" href="#/training/sessions">${t('All')} ${icon('right', 'sm')}</a></div>${nextS.length ? `<div class="list">${nextS.map(s => `<button class="list-row" data-a="${s.src === 'lesson' ? 'openLesson' : 'openTrainingEv'}" data-id="${s.id}"><div style="min-width:60px"><strong>${fmtDate(s.date, { day: 'numeric', month: 'short' })}</strong><div class="faint" style="font-size:11.5px">${s.start || ''}</div></div><div class="grow"><div class="title ellipsis">${esc(s.title)}</div><div class="sub">${s.hours} h</div></div><span class="when">${relDay(s.date)}</span></button>`).join('')}</div>` : emptyState('calendar', t('No sessions planned'), t('Import your IFEN calendar (.ics) or add sessions by hand.'), `<button class="btn sm" data-a="trImport">${icon('upload', 'sm')}${t('Import calendar (.ics)')}</button>`)}</div></div>
        <div>${ifenChecksCard()}<div class="card mb-16"><div class="card-head"><h3>${icon('flag', 'sm')}${t('Deadlines')}</h3><button class="btn sm" data-a="docNew">${icon('plus', 'sm')}</button></div>${due.length + trDeadlines.length ? `<div class="list">${due.map(reminderRow).join('')}${trDeadlines.map(d => `<button class="list-row" data-a="openTrainingEv" data-id="${d.id}" ${swipeAttr('training', d.id)}><span class="avatar sm">${icon('flag', 'sm')}</span><div class="grow title ellipsis">${esc(d.title)}</div><span class="when ${dueClass(d.date)}">${relDay(d.date)}</span></button>`).join('')}</div>` : emptyState('flag', t('No deadlines in the next 30 days'))}</div>
          <div class="card mb-16"><div class="card-head"><h3>${icon('target', 'sm')}${t('Action points from feedback')}</h3></div>${actions.length ? `<div>${actions.map(({ item, action }) => `<div class="task"><button class="check" data-a="trAction" data-item="${item.id}" data-act="${action.id}">${icon('check', 'sm')}</button><div class="grow"><div class="title">${esc(action.text)}</div><div class="meta"><span>${esc(item.title)}</span><span>${fmtShort(item.date)}</span></div></div></div>`).join('')}</div>` : emptyState('checkcircle', t('No open action points'), t('Add them after each feedback — they show in every lesson you plan until done.'))}</div></div></div>`;
    } else if (stTab === 'observed') {
      body = `<div class="row mb-12 wrap"><button class="btn primary" data-a="obsNew">${icon('plus', 'sm')}${t('Observed lesson')}</button><button class="btn" data-a="trNewType" data-type="visit">${icon('plus', 'sm')}${t('Meeting with tutor')}</button><span class="grow"></span><span class="faint" style="font-size:12.5px">${t('F11 due {n} days before the lesson', { n: S.settings.f11DaysBefore })}</span></div>
        ${obsList.length ? `<div class="pair-rows">${obsList.slice().reverse().map(obsCard).join('')}</div>` : `<div class="card">${emptyState('eye', t('No observed lessons yet'), t('Each one goes: F11 → lesson → feedback (Tops, Tipps, remarks) → concrete actions → applied in the next lessons.'))}</div>`}
        ${
          S.training.filter(x => x.type === 'visit').length
            ? `<div class="section-title">${t('Meetings with the tutor')}</div><div class="card"><div class="list">${S.training
                .filter(x => x.type === 'visit')
                .sort(by('date', -1))
                .map(trCardRow)
                .join('')}</div></div>`
            : ''
        }`;
    } else if (stTab === 'documents') {
      const done = new Set(docs.map(d => d.title.toLowerCase()));
      body = `<div class="row mb-12 wrap"><button class="btn primary" data-a="docNew">${icon('plus', 'sm')}${t('Document')}</button>${docs.length > 1 ? pickButton('doc') : ''}${DOSSIER_SUGGESTIONS()
        .filter(s => !done.has(s.toLowerCase()))
        .map(s => `<button class="chip" data-a="docSuggest" data-t="${esc(s)}">${icon('plus', 'sm')}${esc(s)}</button>`)
        .join('')}</div>
        ${
          docs.length
            ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Document')}</th><th>${t('Due')}</th><th>${t('Status')}</th><th class="hide-xs">${t('Handed in')}</th><th class="hide-xs">${t('Files')}</th><th></th></tr></thead><tbody>${docs
                .map(
                  d =>
                    `<tr class="click" data-a="docEdit" data-id="${d.id}" ${pickAttr('doc', d.id)}><td><strong>${esc(d.title)}</strong>${formChips(d.title + ' ' + (d.notes || ''))}${d.notes ? `<div class="faint ellipsis" style="font-size:12px;max-width:340px">${esc(mdPlain(d.notes, 80))}</div>` : ''}</td><td class="nowrap"><input type="date" class="cell-date hide-xs" value="${d.due || ''}" data-c="docDue" data-id="${d.id}" aria-label="${t('Due')}"><div class="when ${['sent', 'ok'].includes(d.status) ? '' : dueClass(d.due)}" style="text-align:left">${d.due ? relDay(d.due) : ''}</div></td><td><select class="cell" data-c="docStatus" data-id="${d.id}">${DOSSIER_STATUS()
                      .map(([k, l]) => `<option value="${k}" ${d.status === k ? 'selected' : ''}>${l}</option>`)
                      .join(
                        '',
                      )}</select></td><td class="hide-xs nowrap">${d.sentAt ? fmtShort(d.sentAt) : ''}</td><td class="hide-xs">${filesOf('dossier:' + d.id).length || ''}</td><td><button class="icon-btn sm" data-a="entryMenu" data-entry="doc:${d.id}" aria-label="${t('Actions')}">${icon('more', 'sm')}</button></td></tr>`,
                )
                .join('')}</tbody></table></div>`
            : `<div class="card">${emptyState('flag', t('No documents yet'), t('List what you must hand in (with deadline) — reminders appear on Today and in Tasks.'))}</div>`
        }
        <div class="callout mt-12">${icon('sparkle', 'sm')}<div>${t('The suggestions are only a starting point — keep the list exactly as your programme requires.')}</div></div>`;
    } else if (stTab === 'rules') {
      body = `<div class="row mb-12 wrap"><button class="btn primary" data-a="ruleNew">${icon('plus', 'sm')}${t('Rule')}</button><span class="grow"></span><span class="faint" style="font-size:12.5px">${t('Rules with ⚙ are checked automatically in every lesson plan; the others appear as a checklist.')}</span></div>
        <div class="flow-cols">${RULE_CATS()
          .map(([c, l]) => {
            const rs = S.feedbackRules.filter(r => r.cat === c);
            return rs.length
              ? `<section><div class="section-title">${esc(l)}</div><div class="card mb-8"><div class="list">${rs.map(r => `<div class="list-row" style="${r.active === false ? 'opacity:.5' : ''}"><input type="checkbox" ${r.active !== false ? 'checked' : ''} data-c="ruleActive" data-id="${r.id}" title="${t('Active')}"><div class="grow click" data-a="ruleEdit" data-id="${r.id}"><div style="font-size:13.5px">${esc(ruleText(r))}</div><div class="sub">${r.source ? esc(r.source) : ''}${r.auto ? ' · ⚙ ' + t('automatic check') : ''}</div></div><button class="icon-btn sm" data-a="ruleEdit" data-id="${r.id}">${icon('edit', 'sm')}</button></div>`).join('')}</div></div></section>`
              : '';
          })
          .join('')}</div>`;
    } else if (stTab === 'sessions') {
      body = `<div class="row mb-12 wrap"><button class="btn" data-a="trNewType" data-type="course">${icon('plus', 'sm')}${t('Session')}</button><button class="btn" data-a="trImport">${icon('upload', 'sm')}${t('Import calendar (.ics)')}</button><span class="grow"></span><span class="muted">${t('{h} h attended · {p} h planned', { h: doneH, p: plannedH })}</span></div>
        ${sessions.length ? `<div class="table-wrap"><table class="table"><thead><tr><th>${t('Date')}</th><th>${t('Session')}</th><th class="num">${t('Hours')}</th><th class="center">${t('Attended')}</th></tr></thead><tbody>${sessions.map(s => `<tr class="click"><td class="nowrap" data-a="${s.src === 'lesson' ? 'openLesson' : 'openTrainingEv'}" data-id="${s.id}">${fmtDay(s.date)} <span class="faint">${s.start || ''}</span></td><td data-a="${s.src === 'lesson' ? 'openLesson' : 'openTrainingEv'}" data-id="${s.id}"><strong>${esc(s.title)}</strong>${s.src === 'lesson' && s.ref.imported ? ` <span class="badge outline">${t('imported')}</span>` : ''}</td><td class="num">${s.hours}</td><td class="center"><input type="checkbox" ${s.done ? 'checked' : ''} data-c="trAttend" data-src="${s.src}" data-id="${s.id}" aria-label="${t('Attended')}"></td></tr>`).join('')}</tbody><tfoot><tr><td></td><td>${t('Total attended')}</td><td class="num">${doneH}</td><td></td></tr></tfoot></table></div>` : `<div class="card">${emptyState('calendar', t('No sessions yet'))}</div>`}`;
    } else if (stTab === 'forms') {
      const files = S.files.filter(f => f.formCode);
      body = `<div class="row mb-12 wrap"><span class="muted grow" style="font-size:13px">${t('The forms and guides of your Parcours. Drop the Parcours zip on the Import page to file every document here.')}</span><a class="btn" href="#/import">${icon('upload', 'sm')}${t('Import')}</a></div>
        <div class="table-wrap"><table class="table"><thead><tr><th>${t('Form / guide')}</th><th>${t('Who fills it')}</th><th class="hide-xs">${t('When')}</th><th class="hide-xs">${t('Where it goes')}</th><th>${t('Files')}</th></tr></thead><tbody>${refData()
          .forms.map(fm => {
            const fs = files.filter(f => f.formCode === fm.code);
            return `<tr><td><strong>${fm.code}</strong> ${esc(fm.name)}</td><td>${esc(fm.who)}</td><td class="hide-xs">${esc(fm.when)}</td><td class="hide-xs">${esc(fm.where)}</td><td>${fs.map(f => `<button class="chip" data-a="openFile" data-id="${f.id}" title="${esc(f.folder + ' / ' + f.name)}">${fileIcon(f.name, f.type)}${formLabel(f, fs.length)}</button>`).join(' ') || '<span class="faint">—</span>'}</td></tr>`;
          })
          .join('')}</tbody></table></div>`;
    } else {
      const refl = S.training.filter(x => x.type === 'reflection').sort(by('date', -1));
      body = `<div class="row mb-12"><button class="btn primary" data-a="trNewType" data-type="reflection">${icon('plus', 'sm')}${t('Reflection')}</button></div>
        ${refl.length ? `<div class="card pad">${refl.map(r => `<div class="journal-entry" style="cursor:pointer" data-a="openTrainingEv" data-id="${r.id}"><div class="row between"><strong>${esc(r.title)}</strong><span class="faint" style="font-size:12px">${fmtLong(r.date)}</span></div><div class="md mt-8" style="font-size:13.5px">${renderMarkdown(r.notes || r.feedback || '')}</div></div>`).join('')}</div>` : `<div class="card">${emptyState('note', t('No reflections yet'), t('Short weekly reflections make the final report much easier.'))}</div>`}`;
    }
    root.innerHTML = head + body;
  },
};

function formLang(f) {
  const s = f.name + ' | ' + f.folder;
  return /(^|[\s_-])DE([\s_.-]|\d|$)|\bdeutsch/.test(s) ? 'DE' : /(^|[\s_-])FR([\s_.-]|\d|$)|fran[cç]ais/.test(s) ? 'FR' : '';
}

function formLabel(f, n) {
  const l = formLang(f) || extOf(f.name).toUpperCase();
  const part = n > 2 ? (f.name.match(/Titelblatt|Titre|Stundenverlauf|mineur|apprenant/i) || [''])[0] : '';
  return part ? `${l} · ${part}` : l;
}

function formChips(text) {
  const codes = [...new Set(String(text).match(/\b([FGC]\d{1,2})\b/g) || [])].filter(c => refData().forms.some(f => f.code === c));
  const fs = codes
    .map(c => S.files.find(f => f.formCode === c && /DE|deutsch/i.test(f.name + f.folder)) || S.files.find(f => f.formCode === c))
    .filter(Boolean);
  return fs.length
    ? ' ' +
        fs
          .map(f => `<button class="chip xs" data-a="openFile" data-id="${f.id}">${icon('file', 'sm')}${esc(f.formCode)}</button>`)
          .join(' ')
    : '';
}

function trCardRow(o) {
  return `<button class="list-row" data-a="${o.type === 'observation' ? 'obsEdit' : 'openTrainingEv'}" data-id="${o.id}"><div class="grow"><div class="title ellipsis">${esc(o.title)}</div><div class="sub ellipsis">${fmtShort(o.date)}${o.person ? ' · ' + esc(o.person) : ''} — ${esc(mdPlain(o.feedback || o.strengths || o.notes || '', 90))}</div></div>${(o.actions || []).filter(a => !a.done).length ? `<span class="badge warn">${(o.actions || []).filter(a => !a.done).length}</span>` : ''}</button>`;
}

A.stageNew = el =>
  popMenu(el, [
    { label: t('Observed lesson'), icon: 'eye', act: () => openObservationForm(null) },
    { label: t('Document to hand in'), icon: 'flag', act: () => openDossierForm(null) },
    { label: t('Session / module'), icon: 'calendar', act: () => openTrainingForm(null, { type: 'course' }) },
    { label: t('Meeting with tutor'), icon: 'users', act: () => openTrainingForm(null, { type: 'visit' }) },
    {
      label: t('Reflection'),
      icon: 'note',
      act: () => openTrainingForm(null, { type: 'reflection', title: t('Week {n}', { n: isoWeek(todayISO()) }) }),
    },
    { label: t('Feedback rule'), icon: 'layers', act: () => openRuleForm(null) },
  ]);

A.obsNew = () => openObservationForm(null);
A.obsEdit = el => openObservationForm(el.dataset.id);

A.obsF11 = el => {
  const o = S.training.find(x => x.id === el.dataset.id);
  if (!o.classId || !o.date) {
    toast(t('Set the class and date of the observed lesson first'));
    openObservationForm(o.id);
    return;
  }
  const l = linkObservationLesson(o);
  commit({ render: false });
  openLessonEditor(l.id, {}, { tab: 'f11' });
};

A.obsSent = el => {
  const o = S.training.find(x => x.id === el.dataset.id);
  o.f11Status = 'sent';
  o.f11SentAt = todayISO();
  commit();
  toast(t('F11 marked as sent'));
};

A.obsToggleAction = el => {
  const o = S.training.find(x => x.id === el.dataset.id);
  const a = o.actions.find(x => x.id === el.dataset.act);
  a.done = !a.done;
  commit();
};

A.obsWord = el => {
  const o = S.training.find(x => x.id === el.dataset.id);
  const l = obsLesson(o);
  const tf = S.docTemplates.filter(x => x.kind === 'feedback'),
    tl = S.docTemplates.filter(x => x.kind === 'lesson');
  popMenu(
    el,
    [
      { title: 'F11' },
      l
        ? { label: t('F11 — built-in layout'), icon: 'file', act: () => exportLessonDocx(l) }
        : { label: t('Prepare the F11 first'), act: () => A.obsF11(el) },
      ...(l
        ? tl.map(tp => ({
            label: 'F11 — ' + tp.name,
            icon: 'file',
            act: () =>
              fillDocxTemplate(tp.fileId, lessonDocCtx(l), `F11 ${classOf(l.classId).name} ${l.date}`).catch(e => toast(errMsg(e))),
          }))
        : []),
      { title: t('Feedback') },
      { label: t('Feedback & actions — built-in layout'), icon: 'file', act: () => exportObsDocx(o) },
      ...tf.map(tp => ({
        label: t('Feedback') + ' — ' + tp.name,
        icon: 'file',
        act: () => fillDocxTemplate(tp.fileId, obsDocCtx(o), `${o.title} feedback`).catch(e => toast(errMsg(e))),
      })),
    ],
    { align: 'left' },
  );
};
