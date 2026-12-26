/* Scratch viewer: the page */
PAGES.scratch = {
  title: () => t('Scratch viewer'),
  render(root) {
    const tc = teachingClasses();
    if (!SBX.classId) SBX.classId = tc.find(c => isLevel(c, '5G-INFOR'))?.id || '';
    if (SBX.group == null) SBX.group = SBX.classId ? latestGroup(SBX.classId) : '';
    const grs = SBX.classId ? classGroups(SBX.classId) : [];
    const has = SBX.students.length || SBX.loose.length;
    const sols = sbSolFiles();
    sbSolLoad();
    const solBad = sols.map(f => sbSols.get(f.id)).filter(x => x?.error);
    root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Open .sb3 projects as readable block lists (German Scratch labels) and print them. One folder per student: the starter project is recognised and mentioned only once.')}</p></div>
      <div class="toolbar"><select class="select-inline" data-c="sbClass"><option value="">${t('Class (optional)')}</option>${tc.map(c => `<option value="${c.id}" ${c.id === SBX.classId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>${grs.length ? `<select class="select-inline" data-c="sbGroup"><option value="">${t('Whole class')}</option>${grs.map(g => `<option value="${esc(g)}" ${g === SBX.group ? 'selected' : ''}>${esc(groupLabel(g))}</option>`).join('')}</select>` : ''}<button class="btn ${sols.length ? '' : 'primary'}" data-a="sbSolution" title="${esc(sols.map(f => f.name).join(', '))}">${icon(sols.length ? 'checkcircle' : 'plus', 'sm')}${t('Correct version')}${sols.length > 1 ? ` (${sols.length})` : ''}</button>${sbPointsTools()}${sols.length ? `<label class="check-row"><input type="checkbox" data-c="sbDuo" ${SBX.duo === false ? '' : 'checked'}> ${t('Side by side')}</label>` : ''}<label class="check-row" title="${t('Light blocks with black text: easier to read without colours')}"><input type="checkbox" data-c="sbPaper" ${SBX.paper ? 'checked' : ''}> ${t('For paper')}</label>${has ? `<button class="btn" data-a="sbClear">${t('Clear')}</button><button class="btn" data-a="sbReview">${icon('award', 'sm')}${t('Correct')}</button><button class="btn primary" data-a="sbPrint">${icon('print', 'sm')}${t('Print')}</button>` : ''}</div></div>
      ${SBX.handin && has ? sbStoredHtml() : ''}<div class="dropzone mb-16 ${has ? 'compact' : ''}" data-dropzone data-sb-drop role="button" tabindex="0">${icon('upload', 'lg')}<strong>${IS_ANDROID ? t('Choose .sb3 files or a zip') : TOUCH_ONLY ? t('Choose .sb3 files, a folder or a zip') : t('Drop .sb3 files, a folder or a zip here')}</strong><span class="faint">${t('A folder per student: the starter project is detected.')}</span><span class="row wrap" style="justify-content:center"><label class="btn sm">${t('Choose files')}<input type="file" multiple accept=".sb3,.zip" hidden data-sb-files></label><label class="btn sm">${t('Choose folder')}<input type="file" webkitdirectory multiple hidden data-sb-folder></label></span></div>
      ${solBad.length ? `<div class="callout warn mb-12">${icon('alert', 'sm')}<div>${solBad.map(x => `${esc(x.name)}: ${esc(x.error)}`).join('<br>')}</div></div>` : ''}${sols.length && !has ? `<div class="callout mb-12">${icon('checkcircle', 'sm')}<div>${t('Correct version: {n}. Now open the students’ projects.', { n: esc(sols.map(f => f.name).join(', ')) })}</div></div>` : ''}
      ${has && sols.length && SBX.duo !== false ? `<div class="cr-legend sb-legend"><span><i class="l-same"></i>gleich</span><span><i class="l-mod"></i>anders</span><span><i class="l-lack"></i>fehlt beim Schüler</span><span><i class="l-extra"></i>nur beim Schüler</span></div>` : ''}
      ${SBX.busy ? `<div class="empty">${t('Loading…')}</div>` : ''}
      ${SBX.unknown?.size ? `<div class="callout warn mb-12">${icon('alert', 'sm')}<div>${t('Unknown block types (shown in red):')} ${[...SBX.unknown].map(([o, f]) => `<code>${esc(o)}</code> <span class="faint">${esc(f)}</span>`).join(', ')}</div></div>` : ''}
      <div data-sbptstate></div>
      <div class="sb3 ${SBX.paper ? 'so-paper' : ''}" id="sbOut"></div>${has || SBX.busy ? '' : sbStoredSets()}`;
    const out = $('#sbOut', root);
    if (SBX.students.length) {
      sbAllRecords().forEach(r => {
        r.cmp = null;
      });
      const arts = SBX.students.map(s => {
        const art = el('article', 'sb-student');
        const h = el('header', 'sb-student-head');
        h.append(
          el(
            'h2',
            '',
            s.studentId && normName(studentOf(s.studentId).name) !== normName(s.folder)
              ? `${studentOf(s.studentId).name} (${s.folder})`
              : s.folder,
          ),
        );
        art.append(h);
        const recs = [...s.records].sort((a, b) => ({ own: 0, duplicate: 1, base: 2 })[a.kind] - { own: 0, duplicate: 1, base: 2 }[b.kind]);
        if (!recs.some(r => r.kind !== 'base')) art.append(el('p', 'no-submission', 'Keine eigene Abgabe.'));
        recs.forEach(r => {
          if (r.kind === 'own')
            art.append(
              r.project
                ? sbShow(
                    r.baseName ? `${r.name} (!) — trägt den Namen der Vorlage` : r.name,
                    r,
                    r.sameAs ? `identisch mit ${r.sameAs.join(', ')}` : '',
                  )
                : el('p', 'sb-error', `${r.name}: ${r.error}`),
            );
          else
            art.append(
              el('p', 'sb-note', r.kind === 'duplicate' ? `${r.name}: gleich wie ${r.duplicateOf}` : `Vorlage: ${r.name}, unverändert`),
            );
        });
        return art;
      });
      /* only the students of the chosen group are expected (a half class hands in half the folders) */
      const sts = SBX.classId ? groupStudents(SBX.classId, grs.length ? SBX.group : '') : [];
      const who = SBX.classId ? `${classOf(SBX.classId).name}${grs.length && SBX.group ? ' · Gruppe ' + SBX.group : ''} — ` : '';
      out.append(sbOverview(who, sts));
      arts.forEach(x => out.append(x));
    }
    if (SBX.loose.length && sols.length) out.append(sbLooseTable());
    SBX.loose.forEach(r => out.append(r.project ? sbShow(r.name, r) : el('p', 'sb-error', `${r.name}: ${r.error}`)));
    soFill(out);
    sbPointsWork();
    sbPointsShow();
    const dz = $('[data-sb-drop]', root);
    $('[data-sb-files]', root).onchange = e => sbFromFiles([...e.target.files]);
    $('[data-sb-folder]', root).onchange = e => sbFromFiles([...e.target.files]);
    fileDropZone(dz, fs => sbFromFiles(fs));
  },
};

/* the opened files are stored: how many, and for whom */
function sbStoredHtml() {
  const files = handInFiles(SBX.handin),
    open = files.some(f => f.handin.check);
  if (!files.length) return '';
  return `<div class="callout ${open ? 'warn' : 'ok'} mb-12">${icon(open ? 'alert' : 'checkcircle', 'sm')}<div class="grow"><strong>${t('Saved')}:</strong> ${handInLine(files)}</div><button class="btn sm" data-a="hiOpen" data-id="${SBX.handin}">${icon('users', 'sm')}${t('Who has what')}</button></div>`;
}

/* nothing is open: the hand-ins from before, the latest first */
function sbStoredSets() {
  const sets = handInSets().filter(s => s.files.some(handInScratch));
  return sets.length
    ? `<div class="section-title">${t('Saved hand-ins')}</div><div class="card"><div class="list">${sets
        .slice(0, 40)
        .map(s => handInSetRow(s, 'sbStored'))
        .join('')}</div></div>`
    : '';
}

A.sbStored = el => openHandInsInScratch(el.dataset.id);

/* the table at the top: who handed in what. A column is only there when it says something */
function sbOverview(who, sts) {
  const all = sbAllRecords();
  const lines = list => list.map(x => `<span>${x}</span>`).join('') || '—';
  const warn = text => `<span class="warn">${text}</span>`;
  const ofKind = (s, ...kinds) => kinds.flatMap(k => s.records.filter(r => r.kind === k));
  const own = s => ofKind(s, 'own', 'duplicate');
  const file = r =>
    esc(r.name) +
    (r.kind === 'duplicate' ? ` (gleich wie ${esc(r.duplicateOf)})` : '') +
    (r.baseName ? ' (!)' : '') +
    (r.sameAs ? ` <b class="warn">= ${esc(r.sameAs.join(', '))}</b>` : '') +
    (r.error ? ' — nicht lesbar' : '');
  const cols = [
    { head: 'Ordner', cell: s => esc(s.folder) },
    sts.length && { head: 'Schüler', cell: s => (s.studentId ? esc(studentOf(s.studentId).name) : warn('?')), missing: s => esc(s.name) },
    {
      head: 'Eigene Dateien',
      cell: s => (own(s).length ? lines(own(s).map(file)) : warn('keine eigene Abgabe')),
      missing: () => warn('kein Ordner'),
    },
    sbSolFiles().length > 1 && {
      head: 'Punkte pro Datei',
      cell: s => own(s).map(r => (r.kind === 'own' && r.project ? `<span data-sbfile="${r.key}">${sbFilePoints(r)}</span>` : '<span>—</span>')).join('') || '—', // prettier-ignore
    },
    sbSolFiles().length > 0 && {
      head: 'Punkte (ungefähr)',
      cell: s => `<span data-sbwho="${esc(s.folder)}">${sbWhoPoints(s.folder)}</span>`,
    },
    all.some(r => r.kind === 'base') && { head: 'Vorlage', cell: s => lines(ofKind(s, 'base').map(r => `${esc(r.name)}: unverändert`)) },
  ].filter(Boolean);
  const matched = new Set(SBX.students.map(s => s.studentId).filter(Boolean));
  const row = (cells, cls = '') => `<tr${cls && ` class="${cls}"`}>${cells.map(c => `<td>${c}</td>`).join('')}</tr>`;
  const table = el('table');
  table.innerHTML = `<thead><tr>${cols.map(c => `<th>${c.head}</th>`).join('')}</tr></thead><tbody>${SBX.students
    .map(s => row(cols.map(c => c.cell(s))))
    .join('')}${sts
    .filter(s => !matched.has(s.id))
    .map(s =>
      row(
        cols.map(c => (c.missing ? c.missing(s) : '—')),
        'sb-missing',
      ),
    )
    .join('')}</tbody>`;
  const ov = el('section', 'sb-overview');
  ov.append(el('h2', '', `Übersicht — ${who}${SBX.students.length} Ordner`), el('p', 'sb-meta', SBX.base), table);
  return ov;
}

/* from looking to correcting: the same files as a review, with the saved correct versions as solution */
A.sbReview = async () => {
  if (!SBX.files?.length) return;
  const solution = [];
  for (const f of sbSolFiles()) {
    const b = await getBlob(f.id);
    if (b) solution.push(new File([b], f.name));
  }
  const checks = SBX.pts?.done && SBX.pts.key === sbPointsKey() ? deepClone(SBX.pts.checks) : [];
  await newReviewFrom(SBX.files, {
    classId: SBX.classId,
    title: handInFiles(SBX.handin)[0]?.handin.title,
    stored: true,
    solution,
    examId: sbExam()?.id,
    outOf: SBX.outOf,
    checks,
  });
};

C.sbGroup = elx => {
  SBX.group = elx.value;
  rerender();
};

C.sbClass = elx => {
  SBX.classId = elx.value;
  SBX.classPicked = true;
  if (SBX.handin && SBX.classId && handInFiles(SBX.handin)[0]?.classId !== SBX.classId) {
    handInsToClass(SBX.handin, SBX.classId);
    commit({ render: false });
  }
  if (sbExam() && SBX.classId && sbExam().classId !== SBX.classId) SBX.examId = '';
  SBX.group = SBX.classId ? latestGroup(SBX.classId) : '';
  sbMatch();
  rerender();
};

/* whose folder it is: as it is stored (there it can be changed by hand), otherwise by the name of the folder */
function sbMatch() {
  const owner = new Map(handInFiles(SBX.handin).flatMap(f => f.handin.paths.map(p => [p, handInStudent(f)])));
  const given = s => s.records.map(r => owner.get(r.path) || owner.get(r.path?.split('/').slice(0, -1).join('/') + '.zip')).find(Boolean);
  const sts = SBX.classId ? studentsOf(SBX.classId) : [];
  const ids = sts.length
    ? matchFolders(
        SBX.students.map(s => s.folder),
        sts,
      )
    : [];
  SBX.students.forEach((s, i) => {
    s.studentId = given(s) || ids[i] || '';
  });
}

C.sbPaper = elx => {
  SBX.paper = elx.checked;
  rerender();
};

A.sbClear = () => {
  sbReset();
  rerender();
};

A.sbPrint = async () => {
  await soAll();
  document.body.classList.add('print-sb3');
  const off = () => {
    document.body.classList.remove('print-sb3');
    window.removeEventListener('afterprint', off);
  };
  window.addEventListener('afterprint', off);
  if (IS_ANDROID) setTimeout(off, 120000);
  setTimeout(() => {
    soRest();
    window.print();
  }, 50);
};
