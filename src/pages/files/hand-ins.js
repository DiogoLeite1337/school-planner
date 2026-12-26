/* Files of the students: upload them for a class, see who has what, and open them again (storage: domain/hand-in-files.js) */

const byStudent = id => {
  const n = new Set(handInFiles(id).map(handInStudent));
  n.delete('');
  return n.size;
};

const handInLine = files => {
  const open = files.filter(f => f.handin.check).length,
    who = new Set(files.map(handInStudent).filter(Boolean)).size;
  return [t('{n} files', { n: files.length }), t('{n} students', { n: who }), open ? t('{n} to check', { n: open }) : ''].filter(Boolean).join(' · '); // prettier-ignore
};

/* ---------- upload ---------- */
/* ctx: { classId, to, title } */
async function uploadHandIns(files, ctx = {}) {
  if (!files.length) return null;
  toast(t('Reading…'));
  let set = null;
  try {
    set = await storeHandIns(files, ctx);
  } catch (e) {
    console.error(e);
    toast(t('Could not store {name}', { name: files[0].name }));
    return null;
  }
  if (!set) {
    toast(t('No files found.'));
    return null;
  }
  markHandedIn(set.id);
  commit();
  openHandIns(set.id);
  return set;
}

/* a window to choose or drop the files, for a class, a hand-in or a test */
function openHandInUpload(ctx = {}) {
  const m = modal({
    title: t('Files of the students'),
    sub: ctx.title ? esc(ctx.title) : ctx.classId ? classTag(ctx.classId) : '',
    size: 'md',
    body: `<div class="dropzone" data-hi-drop role="button" tabindex="0">${icon('upload', 'lg')}<strong>${TOUCH_ONLY ? t('Choose the files or a zip') : t('Drop files, folders or a zip here')}</strong><span class="faint">${t('The name of the file, the folder or the zip says whose it is. First name, last name or both.')}</span><span class="row wrap" style="justify-content:center"><label class="btn sm">${t('Choose files')}<input type="file" multiple hidden data-hi-files></label><label class="btn sm">${t('Choose folder')}<input type="file" webkitdirectory multiple hidden data-hi-folder></label></span></div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button>`,
  });
  const take = fs => {
    if (!fs.length) return;
    m.close('ok');
    uploadHandIns(fs, ctx);
  };
  $('[data-hi-files]', m.root).onchange = e => take([...e.target.files]);
  $('[data-hi-folder]', m.root).onchange = e => take([...e.target.files]);
  fileDropZone($('[data-hi-drop]', m.root), take);
}

A.hiUpload = el => {
  const to = el.dataset.to || '',
    [k, id] = to.split(':'),
    x = k === 'exam' ? S.exams.find(e => e.id === id) : k === 'assign' ? S.assignments.find(a => a.id === id) : null;
  hiLeave(el);
  openHandInUpload({ classId: x?.classId || el.dataset.id || '', to, title: x ? mdPlain(x.title, 80) : '' });
};

/* ---------- who has what ---------- */
/* from the window of a hand-in: that one closes, it would show the old state afterwards */
const hiLeave = el => el.closest('.modal') && modalStack.at(-1)?.close('ok');

A.hiOpen = el => {
  hiLeave(el);
  openHandIns(el.dataset.id);
};

function openHandIns(id) {
  const first = handInFiles(id)[0];
  if (!first) return;
  const files = () => handInFiles(id);
  const row = (f, sts) => {
    const sid = handInStudent(f);
    if (sid && !sts.some(s => s.id === sid)) sts = [...sts, studentOf(sid)].filter(s => s.id); // is in another class now
    const { base, check, maybe = [], paths } = f.handin,
      opt = s => `<option value="${s.id}" ${s.id === sid ? 'selected' : ''}>${esc(s.name)}</option>`,
      near = sts.filter(s => maybe.includes(s.id)),
      where = paths[0].split('/').slice(0, -1).join(' / ');
    const right = base
      ? `<span class="badge">${t('Starter file of {n} students', { n: paths.length })}</span>`
      : `<select data-hi-who="${f.id}" aria-label="${esc(t('Student') + ': ' + f.name)}"><option value="">${near.length ? t('Which one?') : '—'}</option>${near.map(opt).join('')}${near.length ? '<option disabled>──</option>' : ''}${sts.filter(s => !near.includes(s)).map(opt).join('')}</select>`; // prettier-ignore
    return `<div class="list-row hi-row ${check ? 'check' : ''}"><button type="button" class="hi-file" data-hi-view="${f.id}">${fileIcon(f.name, f.type)}<span class="grow"><span class="title ellipsis">${esc(f.name)}</span>${where ? `<span class="sub ellipsis">${esc(where)}</span>` : ''}</span></button>${right}</div>`;
  };
  const draw = () => {
    const list = files(),
      { title, to = '' } = list[0].handin,
      cid = list[0].classId,
      sts = cid ? studentsOf(cid) : [],
      name = f => (handInStudent(f) ? studentOf(handInStudent(f)).name : ''),
      rank = f => (f.handin.check ? 0 : f.handin.base ? 3 : handInStudent(f) ? 2 : 1);
    const have = new Set(list.map(handInStudent)),
      half = classGroups(cid).filter(g => list.some(f => String(studentOf(handInStudent(f)).group) === g)), // one half of the class only
      without = (half.length === 1 ? groupStudents(cid, half[0]) : sts).filter(s => !have.has(s.id)),
      todo = list.filter(f => f.handin.check).length,
      other = todo * 2 >= list.length ? classOfPaths(list.filter(f => !f.handin.base).map(f => f.handin.paths[0]), cid) : cid; // prettier-ignore
    const sorted = [...list].sort((a, b) => rank(a) - rank(b) || name(a).localeCompare(name(b)) || a.name.localeCompare(b.name, undefined, { numeric: true })); // prettier-ignore
    const opts = (l, v) => l.map(([k, x]) => `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(x)}</option>`).join('');
    return `<div class="form-grid"><div class="field span2"><label>${t('Title')}</label><input data-hi-title value="${esc(title)}"></div>
        <div class="field"><label>${t('Class')}</label><select data-hi-class>${opts([['', '—'], ...classOpts(false)], cid)}</select></div>
        <div class="field"><label>${t('Belongs to')}</label><select data-hi-to>${opts([['', t('Nothing in particular')], ...handInTargets(cid)], to)}</select></div></div>
      ${other !== cid ? `<div class="callout warn mt-12">${icon('alert', 'sm')}<div class="grow">${t('These names fit {c} better.', { c: esc(classOf(other).name) })}</div><button type="button" class="btn sm" data-hi-other="${other}">${t('Take {c}', { c: esc(classOf(other).name) })}</button></div>` : ''}
      <div class="row wrap mt-12 mb-8"><strong>${handInLine(list)}</strong>${todo ? `<span class="badge warn">${t('Please look at these first')}</span>` : ''}</div>
      <div class="card"><div class="list">${sorted.map(f => row(f, sts)).join('')}</div></div>
      ${without.length && sts.length ? `<div class="faint mt-8" style="font-size:12.5px">${t('Without a file:')} ${without.map(s => esc(s.name)).join(', ')}</div>` : ''}`;
  };
  const scratch = files().some(handInScratch);
  const m = modal({
    title: t('Files of the students'),
    size: 'wide',
    onClose: () => {
      if (SBX.handin !== id) return;
      if (!files().length)
        sbReset(); // the files are deleted
      else sbMatch();
      if (route.page === 'scratch') rerender();
    },
    body: draw(),
    foot: `<button class="btn danger" data-hi-del>${icon('trash', 'sm')}<span class="hide-xs">${t('Delete')}</span></button><button class="btn" data-hi-zip>${icon('download', 'sm')}<span class="hide-xs">${t('Download')}</span></button><span class="spacer"></span>${scratch ? `<button class="btn" data-hi-scratch>${icon('grid', 'sm')}${t('Scratch viewer')}</button>` : ''}<button class="btn primary" data-hi-ok>${t('Done')}</button>`,
  });
  const redraw = () => {
    if (!files().length) return m.close('ok');
    const top = m.body.scrollTop;
    m.body.innerHTML = draw();
    nameControls(m.body);
    bind();
    m.body.scrollTop = top;
  };
  const change = fn => {
    fn();
    commit();
    redraw();
  };
  const all = patch => files().forEach(f => (f.handin = { ...f.handin, ...patch }));
  const bind = () => {
    const q = x => $(x, m.body);
    q('[data-hi-title]').onchange = e => {
      const title = e.target.value.trim();
      if (!title) return;
      all({ title });
      files().forEach(f => (f.label = title));
      commit();
    };
    q('[data-hi-class]').onchange = e => change(() => handInsToClass(id, e.target.value));
    q('[data-hi-to]').onchange = e =>
      change(() => {
        all({ to: e.target.value });
        const n = markHandedIn(id);
        if (n) toast(t('{n} hand-ins marked', { n }));
      });
    if (q('[data-hi-other]')) q('[data-hi-other]').onclick = e => change(() => handInsToClass(id, e.currentTarget.dataset.hiOther));
    $$('[data-hi-who]', m.body).forEach(s => (s.onchange = () => change(() => giveHandIn(S.files.find(f => f.id === s.dataset.hiWho), s.value)))); // prettier-ignore
    $$('[data-hi-view]', m.body).forEach(b => (b.onclick = () => openViewer(b.dataset.hiView)));
  };
  /* what is shown and not changed is right */
  const settle = () => {
    const open = files().filter(f => f.handin.check && handInStudent(f));
    open.forEach(f => giveHandIn(f, handInStudent(f)));
    if (markHandedIn(id) || open.length) commit();
    m.close('ok');
  };
  bind();
  $('[data-hi-ok]', m.root).onclick = settle;
  if (scratch)
    $('[data-hi-scratch]', m.root).onclick = () => {
      settle();
      openHandInsInScratch(id);
    };
  $('[data-hi-zip]', m.root).onclick = async () => downloadBlob(await handInZip(id), safeName(files()[0].handin.title) + '.zip');
  $('[data-hi-del]', m.root).onclick = async () => {
    if (!(await confirmBox(t('Delete these {n} files?', { n: files().length })))) return;
    m.close('ok');
    withUndo(t('Files deleted'), () => (S.files = S.files.filter(f => f.handin?.id !== id)));
  };
}

/* one folder per student, whatever the files were called */
async function handInZip(id) {
  const out = [],
    used = new Set();
  for (const f of handInFiles(id)) {
    const b = await getBlob(f.id),
      sid = handInStudent(f);
    if (!b) continue;
    const dir = (sid ? studentOf(sid).name : f.handin.base ? t('Starter file') : t('No student')).replace(/[\\/:]+/g, ' ');
    let name = `${dir}/${f.name}`;
    for (let i = 2; used.has(name); i++) name = `${dir}/${f.name.replace(/(\.[^.]+)?$/, ` (${i})$1`)}`;
    used.add(name);
    out.push({ name, data: new Uint8Array(await b.arrayBuffer()) });
  }
  return zipStore(out);
}

/* ---------- lists on other pages ---------- */
const handInSetRow = (s, act = 'hiOpen') =>
  `<div class="list-row click" data-a="${act}" data-id="${s.id}" role="button" tabindex="0"><span class="avatar sm" style="background:var(--surface-2)">${icon('inbox', 'sm')}</span><div class="grow"><div class="title ellipsis">${esc(s.title)}</div><div class="sub ellipsis">${s.classId ? esc(classOf(s.classId).name) + ' · ' : ''}${fmtShort(dayOf(s.added))} · ${handInLine(s.files)}</div></div>${act === 'hiOpen' ? icon('right', 'sm') : `<button class="btn sm" data-a="hiOpen" data-id="${s.id}">${icon('users', 'sm')}<span class="hide-xs">${t('Who has what')}</span></button>`}</div>`;

const handInSetsHtml = sets => sets.length ? `<div class="section-title">${t('Files of the students')}</div><div class="card mb-16"><div class="list">${sets.map(s => handInSetRow(s)).join('')}</div></div>` : ''; // prettier-ignore

/* on the page of a test, a copy or a hand-in: the files that belong to it */
function handInChips(to, sid = '') {
  const list = handInsFor(to, sid);
  if (!list.length) return '';
  if (sid) return `<div class="row wrap mb-12">${list.map(f => `<button class="chip" data-a="viewFile" data-id="${f.id}">${icon('file', 'sm')}${esc(f.name)}</button>`).join('')}</div>`; // prettier-ignore
  return [...new Set(list.map(f => f.handin.id))].map(id => `<button class="chip" data-a="hiOpen" data-id="${id}">${icon('users', 'sm')}${t('Files of {n} students', { n: byStudent(id) })}</button>`).join(''); // prettier-ignore
}
