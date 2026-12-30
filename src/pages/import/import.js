/* Import.

   Import page: drop any school file — it is recognised and merged.
   Name finder: students named in a text, an e-mail or file names. */
let IMPQ = [];

async function queueImport(files) {
  for (const f of files) {
    if (isJunkPath(f.relPath || f.webkitRelativePath || f.name)) continue;
    const it = { id: uid(), name: f.name, file: f, status: 'reading' };
    IMPQ.push(it);
  }
  if (route.page !== 'import') go('import');
  else rerender();
  for (const it of IMPQ.filter(x => x.status === 'reading')) {
    const d = await detectFile(it.file);
    Object.assign(it, d, { status: d.error ? 'error' : 'ready' });
    if (it.frag) {
      resolveClassMap(it.frag);
      it.summary = fragSummary(it.frag);
    }
    rerender();
  }
  /* on a phone the list is below the calendars */
  const list = $('#impList');
  if (list && list.getBoundingClientRect().top > innerHeight * 0.6) list.scrollIntoView({ block: 'start', behavior: 'smooth' });
}

PAGES.import = {
  title: () => t('Import'),
  render(root) {
    const ifenAt = S.settings.ifenSyncedAt;
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Drop any school file here. The planner recognises it by its content and shows what it will add — nothing is duplicated when you import the same file again.')}</p></div></div>
    <div class="grid c2 mb-16">
      <div class="dropzone" data-dropzone data-imp-drop role="button" tabindex="0">${icon('upload', 'lg')}<strong>${TOUCH_ONLY ? t('Choose your school files') : t('Drop files or folders here')}</strong><span class="faint">${t('Gradebook / class lists (Excel), barèmes (Excel, Word, PDF), class councils, stage plan, MyIFEN .ics, IFEN forms (Parcours zip), programmes (PDF), training form (.docx), Scratch and Java hand-ins, backups')}</span><span class="row wrap" style="justify-content:center"><label class="btn sm">${t('Choose files')}<input type="file" multiple hidden data-imp-files></label><label class="btn sm">${t('Choose folder')}<input type="file" webkitdirectory multiple hidden data-imp-folder></label></span></div>
      <div class="card"><div class="card-head"><h3>${icon('refresh', 'sm')}${t('Calendars')}</h3></div><div class="card-body stack">
        <div class="section-title" style="margin:0">${icon('cap', 'sm')} ${t('MyIFEN calendar')}</div>
        <div class="muted" style="font-size:13px">${S.settings.ifenIcsUrl ? t('Linked. Last update: {d}', { d: ifenAt ? fmtShort(dayOf(ifenAt)) + ' ' + clockOf(ifenAt) : t('never') }) : t('Link your MyIFEN calendar once; then one click keeps your sessions and deadlines up to date.')}</div>
        <div class="row wrap"><button class="btn primary" data-a="ifenSync">${icon('refresh', 'sm')}${t('Update now')}</button><button class="btn" data-a="ifenLink">${icon('link', 'sm')}${S.settings.ifenIcsUrl ? t('Change link') : t('Add link')}</button></div>
        <div class="section-title" style="margin:10px 0 0">${icon('clock', 'sm')} ${t('WebUntis timetable')}</div>
        <div class="muted" style="font-size:13px">${S.settings.untisIcsUrl ? t('Linked. Last update: {d}', { d: S.settings.untisSyncedAt ? fmtShort(dayOf(S.settings.untisSyncedAt)) + ' ' + clockOf(S.settings.untisSyncedAt) : t('never') }) : t('Your lessons, duties and changes from WebUntis build your timetable.')}</div>
        <div class="row wrap"><button class="btn primary" data-a="untisSync">${icon('refresh', 'sm')}${t('Update now')}</button><button class="btn" data-a="untisLink">${icon('link', 'sm')}${S.settings.untisIcsUrl ? t('Change link') : t('Add link')}</button></div></div></div>
    </div>
    ${
      IMPQ.length
        ? `<div class="row mb-8" id="impList" style="scroll-margin-top:72px"><div class="section-title grow" style="margin:0">${t('Recognised files')}</div>${impForStudents().length > 1 ? `<button class="btn" data-a="impStudents">${icon('users', 'sm')}${t('To the students')}</button>` : ''}${IMPQ.some(x => x.status === 'ready') ? `<button class="btn primary" data-a="impAll">${icon('check', 'sm')}${t('Import all')}</button>` : ''}<button class="btn ghost" data-a="impClear">${t('Clear list')}</button></div>
    <div class="stack gap-12">${IMPQ.map(impCard).join('')}</div>`
        : `<div class="card pad"><div class="section-title" style="margin-top:0">${t('What can be imported')}</div><div class="grid c2" style="gap:6px 24px;font-size:13.5px">${Object.entries(
            DET,
          )
            .map(([, d]) => `<div class="row">${icon(d.icon, 'sm')}<span>${esc(d.label())}</span></div>`)
            .join('')}</div></div>`
    }`;
    const dz = $('[data-imp-drop]', root);
    $('[data-imp-files]', root).onchange = e => queueImport([...e.target.files]);
    $('[data-imp-folder]', root).onchange = e => queueImport([...e.target.files]);
    fileDropZone(dz, fs => queueImport(fs));
  },
};

function impCard(it) {
  const d = DET[it.type] || DET.file;
  const fr = it.frag;
  const classRows =
    fr && fr.classes.length
      ? `<div class="table-wrap mt-8"><table class="table compact"><thead><tr><th>${t('In the file')}</th><th>${t('In the planner')}</th></tr></thead><tbody>${fr.classes
          .map(
            c =>
              `<tr><td><strong>${esc(c.name)}</strong>${c.subject ? ` <span class="faint">${esc(c.subject)}</span>` : ''}</td><td><select class="cell" data-c="impMap" data-id="${it.id}" data-k="${esc(c.key)}">${c.onlyMatch ? '' : `<option value="" ${!fr.classMap[c.key] ? 'selected' : ''}>${t('New class')}</option>`}<option value="-" ${fr.classMap[c.key] === '-' ? 'selected' : ''}>${t('Skip')}</option>${S.classes
                .filter(x => !x.training)
                .map(x => `<option value="${x.id}" ${fr.classMap[c.key] === x.id ? 'selected' : ''}>${esc(x.name)}</option>`)
                .join('')}</select></td></tr>`,
          )
          .join('')}</tbody></table></div>`
      : '';
  const extra =
    it.type === 'programme'
      ? t('Filed in the class(es) using “{p}”, folder Programme.', { p: it.prog.title })
      : it.type === 'parcours'
        ? t('{n} forms and guides are filed under Files → IFEN, linked to the stage deadlines.', { n: it.count })
        : it.type === 'ifenDoc'
          ? t('Filed under Files → IFEN ({c}).', { c: it.code })
          : it.type === 'scratch'
            ? t('Opens in the Scratch viewer.')
            : it.type === 'code'
              ? t('Opens in Code review.')
              : it.type === 'backup'
                ? t('A full backup replaces all data (after asking).')
                : it.type === 'yearplan'
                  ? t('Opens the year-plan import.')
                  : it.type === 'bareme'
                    ? t('Goes into a test: you choose which one and see everything first.')
                    : it.type === 'templates'
                      ? t('Goes to Tests & marks → Templates.')
                      : it.type === 'ics'
                        ? t('Opens the calendar import.')
                        : it.type === 'file'
                          ? t('Saved in Files.')
                          : '';
  const btn =
    it.status === 'done'
      ? `<span class="badge ok">${icon('check', 'sm')}${t('Imported')}</span>`
      : it.status === 'ready'
        ? `${it.type === 'doc' ? `<button class="btn sm" data-a="impPreview" data-id="${it.id}">${icon('eye', 'sm')}${t('Preview')}</button>${/\.(md|markdown|txt)$/i.test(it.name) ? `<button class="btn sm" data-a="impNote" data-id="${it.id}">${icon('note', 'sm')}${t('As note')}</button>` : ''}` : ''}<button class="btn sm primary" data-a="impOne" data-id="${it.id}">${['scratch', 'code', 'yearplan', 'bareme', 'ics', 'backup'].includes(it.type) ? t('Open') : t('Import')}</button>${it.type === 'file' && /\.zip$/i.test(it.name) ? `<button class="btn sm" data-a="impStudents" data-id="${it.id}">${icon('users', 'sm')}${t('To the students')}</button>` : ''}`
        : it.status === 'reading'
          ? `<span class="faint">${t('Reading…')}</span>`
          : `<span class="badge danger">${t('Error')}</span>`;
  return `<div class="card"><div class="card-body"><div class="row gap-12"><span class="avatar" style="background:var(--accent-soft);color:var(--accent-text)">${icon(d.icon)}</span><div class="grow"><div class="title" style="font-weight:650">${esc(d.label())}</div><div class="faint ellipsis" style="font-size:12.5px">${esc(it.name)}</div></div>${btn}<button class="icon-btn sm" data-a="impDrop" data-id="${it.id}" title="${t('Remove')}">${icon('x', 'sm')}</button></div>
    ${it.summary ? `<div class="mt-8" style="font-size:13.5px">${esc(it.summary)}</div>` : ''}${extra ? `<div class="muted mt-8" style="font-size:13px">${esc(extra)}</div>` : ''}${it.error ? `<div class="callout danger mt-8">${icon('alert', 'sm')}<div>${esc(it.error)}</div></div>` : ''}${it.result ? `<div class="callout ok mt-8">${icon('checkcircle', 'sm')}<div>${esc(it.result)}</div></div>` : ''}
    ${
      fr?.unread?.length && it.status !== 'error'
        ? `<div class="callout warn mt-8">${icon('alert', 'sm')}<div>${t('Please check these cells of the file:')}<ul style="margin:4px 0 0;padding-left:18px">${fr.unread
            .slice(0, 12)
            .map(x => `<li>${esc(x)}</li>`)
            .join('')}</ul>${fr.unread.length > 12 ? `+${fr.unread.length - 12}` : ''}</div></div>`
        : ''
    }
    ${it.status === 'ready' ? classRows : ''}</div></div>`;
}

C.impMap = el => {
  const it = IMPQ.find(x => x.id === el.dataset.id);
  it.frag.classMap[el.dataset.k] = el.value;
  (it.frag.userMap ||= {})[el.dataset.k] = true;
};

/* files that can be the work of students, dropped here one by one or as a folder */
const impForStudents = () => IMPQ.filter(x => x.status === 'ready' && ['file', 'doc', 'scratch', 'code'].includes(x.type));

/* a zip with the files of a class (its button), or all of them (the button at the top) */
A.impStudents = async el => {
  const list = el.dataset.id ? IMPQ.filter(x => x.id === el.dataset.id) : impForStudents();
  if (!(await uploadHandIns(list.map(x => x.file)))) return;
  list.forEach(it => Object.assign(it, { status: 'done', result: t('Saved with the students.') }));
  rerender();
};

A.impDrop = el => {
  IMPQ = IMPQ.filter(x => x.id !== el.dataset.id);
  rerender();
};

A.impClear = () => {
  IMPQ = [];
  rerender();
};

A.impAll = async () => {
  const order = [
    'setup',
    'gradebook',
    'classlist',
    'untis',
    'councils',
    'ifen',
    'stage',
    'choice',
    'parcours',
    'programme',
    'ifenDoc',
    'doc',
    'file',
  ];
  for (const k of order) for (const it of IMPQ.filter(x => x.status === 'ready' && x.type === k)) await impRun(it, true);
  rerender();
};

A.impOne = el => impRun(IMPQ.find(x => x.id === el.dataset.id));

A.impPreview = el => {
  const it = IMPQ.find(x => x.id === el.dataset.id);
  if (it) previewTextDoc(it.name, it.text);
};

A.impNote = el => {
  const it = IMPQ.find(x => x.id === el.dataset.id);
  if (it) {
    it.asNote = true;
    impRun(it);
  }
};

async function impRun(it, batch = false) {
  if (!it) return;
  try {
    if (it.frag) {
      await maybeSnapshot(t('before import'));
      const n = applyFrag(it.frag);
      it.result = impResultText(n);
    } else if (it.type === 'parcours') {
      const n = await fileParcours(it.file);
      it.result = t('{n} files filed under Files → IFEN.', { n });
    } else if (it.type === 'programme') {
      const cls = await fileProgramme(it.file, it.prog);
      it.result = cls.length
        ? t('Filed in {c}.', { c: cls.map(c => c.name).join(', ') })
        : t('Saved in Files (no class with this programme yet).');
    } else if (it.type === 'doc') {
      if (it.asNote) {
        S.notes.push({
          id: uid(),
          title: it.name.replace(/\.\w+$/, ''),
          text: it.text,
          classId: '',
          studentId: '',
          importance: 'medium',
          pinned: false,
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
        });
        it.result = t('Saved as a note.');
      } else {
        await addFiles([it.file], { folder: t('Documents') });
        it.result = t('Saved in Files → Documents — open it there to preview, edit or print.');
      }
    } else if (it.type === 'ifenDoc' || it.type === 'file') {
      const trc = it.type === 'ifenDoc' ? trainingClass() : null;
      await addFiles([it.file], trc ? { classId: trc.id, folder: 'IFEN · ' + t('Documents'), label: it.code, formCode: it.code } : {});
      it.result = t('Saved in Files.');
    } else if (batch) return;
    else if (it.type === 'scratch') {
      go('scratch');
      await sbFromFiles([it.file]);
      return;
    } else if (it.type === 'code') {
      await newReviewFrom([it.file]);
      return;
    } else if (it.type === 'yearplan') {
      if (it.text) importPlanFromText(it.text, it.name);
      else await importPlanFile(it.file, it.name);
      return;
    } else if (it.type === 'bareme') {
      importBareme(it.file);
      return;
    } else if (it.type === 'templates') {
      if (!(await libImportFile(it.file))) return;
    } else if (it.type === 'ics') {
      importCalendarText(it.text, it.name);
      return;
    } else if (it.type === 'backup') {
      await importBackupFile(it.file);
      return;
    }
    it.status = 'done';
    commit();
  } catch (e) {
    console.error(e);
    it.status = 'error';
    it.error = errMsg(e);
    rerender();
  }
}

function impResultText(n) {
  const p = [];
  const add = (v, s) => v && p.push(t(s, { n: v }));
  add(n.classes, '{n} new classes');
  add(n.students, '{n} new students');
  add(n.exams, '{n} new tests');
  add(n.marks, '{n} marks');
  add(n.replaced, '{n} marks changed');
  add(n.events, '{n} class councils');
  add(n.ifen, '{n} IFEN sessions');
  add(n.training, '{n} training entries');
  add(n.dossier, '{n} deadlines');
  add(n.tasks, '{n} tasks');
  add(n.notes, '{n} notes');
  add(n.updated, '{n} updated');
  add(n.skipped, '{n} averages skipped (tests already entered)');
  add(n.slots, '{n} weekly lessons added');
  add(n.off, '{n} lessons that do not take place');
  add(n.oneoff, '{n} single events');
  add(n.ended, '{n} old timetable slots ended');
  add(n.bells, '{n} bell times');
  return p.join(' · ') || t('Nothing new — everything was already there.');
}
