/* IFEN & stage: documents, rules, sessions */
A.obsRules = el => {
  const o = S.training.find(x => x.id === el.dataset.id);
  const lines = String(o.feedback || '')
    .split('\n')
    .map(x => x.replace(/^\s*[-•*\d.)]+\s*/, '').trim())
    .filter(x => x.length > 6);
  const have = new Set(S.feedbackRules.map(r => ruleText(r).toLowerCase()));
  const src = o.lsNo ? 'LS' + o.lsNo : (o.title || '').slice(0, 20);
  const add = lines.filter(x => !have.has(x.toLowerCase()));
  if (!add.length) {
    toast(t('All tips are already in your rules'));
    return;
  }
  add.forEach(x => S.feedbackRules.push({ id: uid(), cat: 'lesson', source: src, text: x, active: true }));
  commit();
  toast(t('{n} tips added to your feedback rules', { n: add.length }));
};

A.docNew = () => openDossierForm(null);
A.docEdit = el => openDossierForm(el.dataset.id);
A.docSuggest = el => openDossierForm(null, { title: el.dataset.t });

C.docStatus = el => {
  const d = S.dossier.find(x => x.id === el.dataset.id);
  d.status = el.value;
  if (['sent', 'ok'].includes(el.value) && !d.sentAt) d.sentAt = todayISO();
  commit();
};

C.docDue = el => {
  if (el.value && el.value < '2000') return; // still being typed
  S.dossier.find(x => x.id === el.dataset.id).due = el.value;
  commit({ render: false });
  el.addEventListener('blur', () => setTimeout(rerender, 0), { once: true });
};

A.ruleNew = () => openRuleForm(null);
A.ruleEdit = el => openRuleForm(el.dataset.id);

C.ruleActive = el => {
  const r = S.feedbackRules.find(x => x.id === el.dataset.id);
  r.active = el.checked;
  commit();
};

A.trNewType = el =>
  el.dataset.type === 'observation'
    ? openObservationForm(null)
    : openTrainingForm(null, {
        type: el.dataset.type,
        title: el.dataset.type === 'reflection' ? t('Week {n}', { n: isoWeek(todayISO()) }) : '',
      });

A.trAction = el => {
  const it = S.training.find(x => x.id === el.dataset.item);
  const a = it?.actions.find(x => x.id === el.dataset.act);
  if (a) {
    syncStamp();
    a.done = true;
    commit();
    toastUndo(t('Action point done'));
  }
};

A.trTarget = async () => {
  const v = await promptBox(t('Target training hours'), S.settings.trainingTarget || '', { type: 'number' });
  if (v != null) {
    S.settings.trainingTarget = +v || 0;
    commit();
  }
};

C.trAttend = el => {
  if (el.dataset.src === 'lesson') {
    const l = S.lessons.find(x => x.id === el.dataset.id);
    l.attended = el.checked;
  } else {
    const x = S.training.find(k => k.id === el.dataset.id);
    x.status = el.checked ? 'done' : 'planned';
  }
  commit();
};

A.trImport = () => {
  if (!S.classes.some(c => c.training))
    S.classes.unshift({
      id: 'c-ifen',
      name: S.settings.trainingLabel || 'IFEN',
      color: '#0f766e',
      periodType: 'trimester',
      training: true,
      info: '',
      language: '',
      mandatoryExams: 0,
      room: '',
    });
  importCalendarPicker();
};

A.openTrainingEv = el => {
  const x = S.training.find(k => k.id === el.dataset.id);
  if (x?.type === 'observation') openObservationForm(x.id);
  else openTrainingForm(el.dataset.id);
};
