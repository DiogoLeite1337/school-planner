/* The lesson editor: plan, F11, check, attendance, after the lesson */
A.openLesson = el => openLessonEditor(el.dataset.id);

function blankLesson(preset) {
  const st = preset.start || (S.settings.bells || [])[0]?.start || '08:00';
  return {
    date: preset.date || todayISO(),
    start: st,
    end: preset.end || hm(mins(st) + (+S.settings.period || 50)),
    classId: preset.classId || teachingClasses()[0]?.id || S.classes[0].id,
    subjectId: preset.subjectId || S.subjects[0]?.id || '',
    topic: '',
    status: 'planned',
    phases: [],
    attendance: {},
    objList: [],
    questions: [],
    hints: [],
    feedbackUsed: [],
    checked: [],
    after: {},
  };
}

function openLessonEditor(idOrNull, preset = {}, opts = {}) {
  recordRecent('lesson', idOrNull);
  const occ = idOrNull ? findOccurrence(idOrNull) : null;
  if (idOrNull && !occ) {
    toast(t('This lesson no longer exists'));
    return;
  }
  if (!S.classes.length) {
    toast(t('Create a class first'));
    openClassForm(null);
    return;
  }
  const isNew = !occ || occ.virtual;
  const base = occ ? { ...blankLesson({}), ...deepClone(occ) } : blankLesson(preset);
  if (occ?.virtual) {
    ['id', 'virtual', 'planHint'].forEach(k => delete base[k]);
    base.status = 'planned';
    Object.assign(base, planContent(planItemOn(base.classId, base.date)));
  } // an unplanned slot only lends its time and class, never its “v:…” name
  const draftKey = 'lesson:' + (occ?.id || 'new');
  if (opts.draft)
    Object.assign(base, opts.draft, {
      after: { worked: opts.draft.aWorked, change: opts.draft.aChange, follow: opts.draft.aFollow, reprise: opts.draft.aReprise },
    });
  const draft = opts.draft ? null : getDraft(draftKey);
  let dirty = !!opts.draft;
  if (occ?.virtual || !occ)
    ['topic', 'objectives', 'notes', 'full', 'goal'].forEach(k => {
      if (preset[k] != null && !base[k]) base[k] = preset[k];
    });
  base.group = occ ? occGroup(occ) : preset.group || '';
  const v = { ...base, files: occ && !occ.virtual ? filesOf('lesson:' + occ.id).map(f => f.id) : [] };
  const cls = classOf(base.classId);
  const obs = base.observationId ? S.training.find(x => x.id === base.observationId) : null;
  const prev = occ && !occ.virtual ? previousLesson(occ) : previousLesson({ ...base, id: '__new' });
  const openActions = openActionPoints();
  const att = { ...(base.attendance || {}) };
  const checked = new Set(base.checked || []);

  const F = lessonFields(v);
  v.aWorked = base.after?.worked || '';
  v.aChange = base.after?.change || '';
  v.aFollow = base.after?.follow || '';
  v.aReprise = base.after?.reprise || '';

  const tabs = [
    ['plan', t('Plan'), 'book'],
    ['f11', t('F11 / full preparation'), 'clipboard'],
    ['check', t('Check'), 'checkcircle'],
    ...(nonTeaching(cls) ? [] : [['att', t('Attendance'), 'users']]),
    ['after', t('After the lesson'), 'reset'],
  ];
  const m = modal({
    title: (isNew ? t('New lesson') : t('Edit lesson')) + (obs ? ` <span class="badge accent">${t('Observed lesson')}</span>` : ''),
    sub: `${classTag(base.classId)} · ${fmtLong(base.date)} · ${base.start}–${base.end}`,
    size: 'xl',
    sticky: true,
    guard: () => dirty,
    onDiscard: () => setDraft(draftKey, null),
    body: `<div data-lesson-root><div class="tabs lesson-tabs" style="margin:0 -20px 14px;padding:0 12px;position:sticky;top:-6px;background:var(--glass-solid,var(--surface));z-index:4">${tabs.map(([k, l, ic], i) => `<button type="button" class="tab ${i === 0 ? 'on' : ''}" data-ltab="${k}">${icon(ic, 'sm')}${l}${k === 'check' ? '<span class="badge" data-score></span>' : ''}</button>`).join('')}</div>
      <div data-pane="plan">${draft ? draftBanner(draft) : ''}${carryHtml(prev, openActions, cls)}<form class="form-grid" data-form="plan" novalidate>${F.plan.map(f => fieldHtml(f, v)).join('')}</form></div>
      <div data-pane="f11" class="hidden"><div class="callout mb-12">${icon('sparkle', 'sm')}<div>${t('Everything an F11 needs. The Check tab tests it against your tutor’s feedback; “Word” exports it (built-in layout or your own F11 template).')}</div></div><form class="form-grid" data-form="f11" novalidate>${F.f11.map(f => fieldHtml(f, v)).join('')}</form></div>
      <div data-pane="check" class="hidden"></div>
      <div data-pane="att" class="hidden"></div>
      <div data-pane="after" class="hidden"><form class="form-grid" data-form="after" novalidate>${F.after.map(f => fieldHtml(f, v)).join('')}</form></div></div>`,
    foot: `${isNew ? '' : `<button type="button" class="btn danger" data-del>${icon('trash', 'sm')}<span class="hide-xs">${t('Delete')}</span></button><button type="button" class="btn" data-more>${icon('more', 'sm')}</button>`}<button type="button" class="btn" data-word>${icon('download', 'sm')}<span>${t('Word')}</span></button><span class="spacer"></span><button type="button" class="btn" data-close>${t('Cancel')}</button><button type="button" class="btn primary" data-ok>${t('Save')}</button>`,
  });
  const root = $('[data-lesson-root]', m.root);
  const forms = { plan: $('[data-form=plan]', root), f11: $('[data-form=f11]', root), after: $('[data-form=after]', root) };
  Object.entries(forms).forEach(([k, form]) =>
    F[k].forEach(f => {
      if (FIELD_TYPES[f.type]?.mount) FIELD_TYPES[f.type].mount($(`[data-field="${f.k}"]`, form), f, v, m);
    }),
  );
  $$('[data-close]', m.root).forEach(b => (b.onclick = () => m.close('cancel')));
  const rawDraft = () => {
    const d = {};
    Object.entries(forms).forEach(([k, form]) => Object.assign(d, readFields(form, F[k], {})));
    delete d.files;
    d.attendance = { ...att };
    d.checked = [...checked];
    return d;
  };
  const saveDraft = debounce(() => {
    if (!dirty || !m.root.isConnected) return;
    setDraft(draftKey, {
      title: (isNew ? t('New lesson') : t('Edit lesson')) + ' · ' + classOf(base.classId).name,
      at: new Date().toISOString(),
      data: rawDraft(),
      lessonId: occ?.id || '',
      preset,
    });
  }, 600);
  ['input', 'change', 'click'].forEach(ev =>
    root.addEventListener(ev, e => {
      if (e.type === 'click' && (!e.target.closest('button') || e.target.closest('[data-ltab]'))) return;
      dirty = true;
      saveDraft();
    }),
  );
  if (draft) {
    $('[data-draft-restore]', root).onclick = () => {
      m.close();
      openLessonEditor(idOrNull, preset, { ...opts, draft: draft.data });
    };
    $('[data-draft-discard]', root).onclick = () => {
      setDraft(draftKey, null);
      $('[data-draft-banner]', root).remove();
    };
  }
  const current = () => {
    const d = { ...base };
    Object.entries(forms).forEach(([k, form]) => Object.assign(d, readFields(form, F[k], {})));
    d.after = { worked: d.aWorked, change: d.aChange, follow: d.aFollow, reprise: d.aReprise };
    ['aWorked', 'aChange', 'aFollow', 'aReprise'].forEach(k => delete d[k]);
    if (!classGroups(d.classId).length) delete d.group;
    d.attendance = att;
    d.checked = [...checked];
    return d;
  };
  const showF11Tab = () => {
    const full = $('[name=full]', forms.plan).checked;
    $('[data-ltab=f11]', root).classList.toggle('hidden', !full);
    $('[data-field=objectives]', forms.plan).classList.toggle('hidden', full);
  };
  /* the group field only for a class taught in groups */
  const showGroup = () =>
    $('[data-field=group]', forms.plan)?.classList.toggle('hidden', !classGroups($('[name=classId]', forms.plan).value).length);
  forms.plan.addEventListener('change', e => {
    if (e.target.name === 'full') showF11Tab();
    if (e.target.name === 'classId') showGroup();
    pairFields(forms.plan);
    updScore();
  });
  showF11Tab();
  showGroup();
  Object.values(forms).forEach(pairFields);
  const updScore = () => {
    const c = checkPlan({ ...current(), id: occ?.id || '' });
    const ok = c.filter(x => x.ok).length;
    const b = $('[data-score]', root);
    b.textContent = `${ok}/${c.length}`;
    b.className = 'badge ' + (ok === c.length ? 'ok' : ok >= c.length * 0.7 ? 'warn' : 'danger');
  };
  const updLater = debounce(updScore, 200);
  ['change', 'input', 'click'].forEach(ev => root.addEventListener(ev, updLater));
  updScore();
  const switchTab = k => {
    updScore();
    $$('[data-ltab]', root).forEach(x => {
      x.classList.toggle('on', x.dataset.ltab === k);
      if (x.dataset.ltab === k) centerInRow(x);
    });
    $$('[data-pane]', root).forEach(p => p.classList.toggle('hidden', p.dataset.pane !== k));
    if (k === 'check') drawLessonCheck($('[data-pane=check]', root), { ...current(), id: occ?.id || '' }, checked, openActions);
    if (k === 'att')
      drawLessonAttendance($('[data-pane=att]', root), $('[name=classId]', forms.plan).value, $('[name=group]', forms.plan)?.value, att);
    m.body.scrollTop = 0;
  };
  $$('[data-ltab]', root).forEach(b => (b.onclick = () => switchTab(b.dataset.ltab)));
  if (opts.tab) switchTab(opts.tab);

  /* the lesson itself: a slot of the timetable becomes a real lesson, a new one is added */
  const toLesson = () => {
    let l = occ?.virtual ? materialize(occ) : occ;
    if (!l) {
      l = { id: uid(), created: new Date().toISOString() };
      S.lessons.push(l);
    }
    return l;
  };
  const save = () => {
    const d = current();
    if (!d.date || !d.start || !d.end || !d.classId) {
      toast(t('Please fill in: {f}', { f: t('Date') + ' / ' + t('Start') + ' / ' + t('End') }));
      switchTab('plan');
      return;
    }
    if (mins(d.end) <= mins(d.start)) {
      toast(t('End time must be after start time.'));
      switchTab('plan');
      return;
    }
    const l = toLesson();
    const { files, id: _id, ...rest } = d; // the id of a lesson never changes
    const moved = l.slotId && l.date && d.date !== l.date;
    Object.assign(l, rest, { updated: new Date().toISOString() });
    /* planned on another day: the old slot is free again, and the lesson belongs to the slot of the new day (if there is one) */
    if (moved) l.slotId = slotsOn(l.date).find(sl => sl.classId === l.classId && sl.start === l.start)?.id || '';
    if (l.icsUid) l.userClassSet = true;
    if (l.status === 'planned' && l.topic && (l.objectives || (l.objList || []).length || (l.phases || []).length)) l.status = 'ready';
    applyAttachments('lesson:' + l.id, l.classId, files);
    if (l.status === 'done') {
      const p = planItemOn(l.classId, l.date);
      if (p) p.done = true;
    }
    if (obs) {
      obs.lessonId = l.id;
      if (obs.f11Status === 'todo' && l.full && (l.phases || []).length) obs.f11Status = 'draft';
    }
    dirty = false;
    setDraft(draftKey, null);
    commit();
    toast(t('Lesson saved'));
    m.close('saved');
    return l;
  };
  $('[data-ok]', m.root).onclick = save;
  m.root.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      save();
    }
  });
  const del = $('[data-del]', m.root);
  if (del)
    del.onclick = async () => {
      if (
        !(await confirmBox(
          occ.slotId ? t('Delete this lesson plan? The timetable slot stays and shows as “not planned”.') : t('Delete this lesson?'),
        ))
      )
        return;
      dirty = false;
      setDraft(draftKey, null);
      m.close();
      withUndo(t('Lesson deleted'), () => {
        S.lessons = S.lessons.filter(x => x.id !== occ.id);
      });
    };
  /* what is typed has been taken over: no “unsaved changes” the next time */
  const close = () => {
    dirty = false;
    setDraft(draftKey, null);
    m.close();
  };
  const ed = { base, cls, current, save, toLesson, close };
  const word = $('[data-word]', m.root);
  word.onclick = () => lessonWordMenu(word, ed);
  const more = $('[data-more]', m.root);
  if (more) more.onclick = () => lessonMoreMenu(more, ed);
  // templates button in the header
  const tplBtn = document.createElement('button');
  tplBtn.type = 'button';
  tplBtn.className = 'btn sm ghost';
  tplBtn.innerHTML = icon('layers', 'sm') + `<span class="hide-xs">${t('Templates')}</span>`;
  $('.modal-head', m.root).insertBefore(tplBtn, $('[data-close]', m.root));
  tplBtn.onclick = () => lessonTemplateMenu(tplBtn, ed);
  return m;
}
