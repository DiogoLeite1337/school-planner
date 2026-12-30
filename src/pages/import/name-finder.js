/* Name finder */
let NF = { text: '', classIds: [], hits: null };

function nameFinderHtml() {
  const tc = teachingClasses();
  if (!NF.classIds.length) NF.classIds = tc.map(c => c.id);
  const res = NF.hits;
  const byClass = new Map();
  (res || []).forEach(h => {
    const k = h.student.classId;
    if (!byClass.has(k)) byClass.set(k, []);
    byClass.get(k).push(h);
  });
  return `<div class="grid c2"><div class="card"><div class="card-body stack">
      <div class="muted" style="font-size:13px">${t('Paste an e-mail, a Teams list, an attendance note — or drop the students’ files: every student named is found (accents, order and small typos do not matter).')}</div>
      <div class="row wrap gap-4">${tc.map(c => `<label class="chip ${NF.classIds.includes(c.id) ? 'on' : ''}"><input type="checkbox" hidden data-c="nfClass" value="${c.id}" ${NF.classIds.includes(c.id) ? 'checked' : ''}>${esc(c.name)}</label>`).join('')}</div>
      <textarea rows="10" data-nf-text data-dropzone placeholder="${t('e.g. Absent today: Lea Weber, steffen tom, MULLER M.')}">${esc(NF.text)}</textarea>
      <div class="row wrap"><button class="btn primary" data-a="nfRun">${icon('search', 'sm')}${t('Find students')}</button><label class="btn">${icon('upload', 'sm')}${t('Files (names in file names)')}<input type="file" multiple hidden data-nf-files></label></div></div></div>
    <div class="card"><div class="card-head"><h3>${t('Found')}</h3>${res ? `<span class="badge">${res.length}</span>` : ''}</div>${res ? (res.length ? [...byClass].map(([cid, hs]) => `<div class="section-title" style="padding:0 16px">${esc(classOf(cid).name)} <span class="faint">${hs.length} / ${studentsOf(cid).length}</span></div><div class="list">${hs.map(h => `<div class="list-row"><span class="avatar sm" style="background:${hashColor(h.student.name)};color:#fff">${esc(initials(h.student.name))}</span><div class="grow"><div class="title">${esc(h.student.name)}</div><div class="sub ellipsis">${esc(h.line)}</div></div>${h.score < 0.9 ? `<span class="badge warn" title="${t('Check this one')}">?</span>` : ''}</div>`).join('')}</div><div class="card-foot row wrap"><button class="btn sm" data-a="nfCopy" data-cid="${cid}">${icon('copy', 'sm')}${t('Copy names')}</button><button class="btn sm" data-a="nfCopyMissing" data-cid="${cid}">${t('Copy the others')}</button><button class="btn sm" data-a="nfAbsent" data-cid="${cid}">${t('Mark absent in today’s lesson')}</button><button class="btn sm" data-a="nfHandin" data-cid="${cid}">${icon('inbox', 'sm')}${t('Mark as handed in…')}</button></div>`).join('') : emptyState('users', t('No student found'))) : emptyState('search', t('Paste a text and press Find'))}</div></div>`;
}

function bindNameFinder(root) {
  const ta = $('[data-nf-text]', root);
  if (!ta) return;
  ta.oninput = () => {
    NF.text = ta.value;
  };
  const fin = $('[data-nf-files]', root);
  fin.onchange = () => {
    NF.text = (NF.text ? NF.text + '\n' : '') + [...fin.files].map(f => f.name.replace(/\.[^.]+$/, '')).join('\n');
    A.nfRun();
  };
  fileDropZone(ta, fs => {
    NF.text =
      (NF.text ? NF.text + '\n' : '') + fs.map(f => (f.relPath || f.name).replace(/\.[^.]+$/, '').replace(/[\\/]/g, ' ')).join('\n');
    A.nfRun();
  });
}

C.nfClass = el => {
  NF.classIds = el.checked ? [...new Set([...NF.classIds, el.value])] : NF.classIds.filter(x => x !== el.value);
  NF.hits = null;
  rerender();
};

A.nfRun = () => {
  const sts = S.students.filter(s => NF.classIds.includes(s.classId));
  NF.hits = findNamesInText(NF.text, sts);
  rerender();
};

const nfIn = cid => (NF.hits || []).filter(h => h.student.classId === cid).map(h => h.student);

A.nfCopy = el => {
  const txt = nfIn(el.dataset.cid)
    .map(s => s.name)
    .join('\n');
  copyText(txt);
};

A.nfCopyMissing = el => {
  const have = new Set(nfIn(el.dataset.cid).map(s => s.id));
  const txt = studentsOf(el.dataset.cid)
    .filter(s => !have.has(s.id))
    .map(s => s.name)
    .join('\n');
  copyText(txt);
};

A.nfAbsent = el => {
  const cid = el.dataset.cid;
  const occ = occurrencesOn(todayISO()).filter(o => o.classId === cid);
  if (!occ.length) {
    toast(t('{c} has no lesson today.', { c: classOf(cid).name }));
    return;
  }
  const l = materialize(occ.find(o => mins(o.start) <= nowMins() + 20 && mins(o.end) >= nowMins()) || occ[0]);
  nfIn(cid).forEach(s => {
    l.attendance[s.id] = 'absent';
  });
  commit();
  toast(t('{n} marked absent in {c} ({t})', { n: nfIn(cid).length, c: classOf(cid).name, t: l.start }));
};

A.nfHandin = el => {
  const cid = el.dataset.cid;
  const list = S.assignments.filter(a => a.classId === cid).sort(by('due', -1));
  if (!list.length) {
    toast(t('Create a hand-in for {c} first', { c: classOf(cid).name }));
    openAssignmentForm(null, { classId: cid });
    return;
  }
  popMenu(
    el,
    list.slice(0, 12).map(a => ({
      label: `${a.title} · ${fmtShort(a.due)}`,
      icon: 'inbox',
      act: () => {
        nfIn(cid).forEach(s => {
          a.submissions[s.id] = { status: todayISO() > a.due ? 'late' : 'submitted', date: todayISO() };
        });
        commit();
        toast(t('{n} hand-ins marked', { n: nfIn(cid).length }));
        openAssignment(a.id);
      },
    })),
  );
};
