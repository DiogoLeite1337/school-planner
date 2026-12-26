/* “Share → School Planner” on the phone: a file from Teams, a photo, a text. The app has copied it (MainActivity.kt),
   this window asks where it belongs. */
let shareBusy = false;

async function shareTake() {
  if (!IS_ANDROID || !window.SPAndroid?.shared || shareBusy || !S) return;
  let o = null;
  try {
    o = JSON.parse(window.SPAndroid.shared() || 'null');
  } catch {}
  if (!o) return;
  shareBusy = true;
  try {
    const files = o.files?.length ? await filesFromPaths(o.files) : [];
    if (o.failed) toast(t('{n} files could not be read.', { n: o.failed }));
    if (files.length || o.text) openShareIn({ files, text: o.text || '' });
  } finally {
    shareBusy = false;
    window.SPAndroid.sharedDone();
  }
}

/* what is in it: decides which places are offered first */
async function shareKinds(files) {
  const names = [];
  for (const f of files) {
    names.push(f.name);
    if (/\.zip$/i.test(f.name))
      try {
        names.push(...(await zipDeep(new Uint8Array(await f.arrayBuffer()))).entries.map(e => e.name));
      } catch {}
  }
  const has = rx => names.some(n => rx.test(n));
  return {
    code: has(/\.(umz|java)$/i),
    scratch: has(/\.sb3$/i),
    data: files.some(f => /\.(xlsx|xlsm|xls|csv|ics|docx|md|json)$/i.test(f.name)),
  };
}

async function openShareIn({ files, text }) {
  const kinds = await shareKinds(files);
  const words = files.map(f => f.name).join(' ') + ' ' + text.slice(0, 300);
  const known = matchStudent(
    files.map(f => titleOfFile(f.name)).join(' '),
    teachingClasses().flatMap(c => studentsOf(c.id)),
  );
  let cid = known?.student.classId || classInText(words)?.cls?.id || '',
    sid = known?.student.id || '';
  const m = modal({
    title:
      files.length === 1
        ? t('Where does this file go?')
        : files.length
          ? t('Where do these {n} files go?', { n: files.length })
          : t('Where does this text go?'),
    size: 'md',
    body: `<div class="share-what">${
      files.length
        ? files
            .slice(0, 4)
            .map(
              f =>
                `<div class="row">${fileIcon(f.name, f.type)}<span class="ellipsis grow">${esc(f.name)}</span><span class="faint">${formatBytes(f.size)}</span></div>`,
            )
            .join('') + (files.length > 4 ? `<div class="faint">${t('+{n} more', { n: files.length - 4 })}</div>` : '')
        : `<div class="share-text">${esc(text.slice(0, 400))}</div>`
    }</div>
      <div class="form-grid mt-12"><div class="field"><label>${t('Class')}</label><select data-cid></select></div><div class="field"><label>${t('Student')}</label><select data-sid></select></div></div>
      <div class="card mt-12"><div class="list" data-places></div></div>`,
    foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button>`,
  });
  const opt = (v, l, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(l)}</option>`;
  const lessonLine = o => `${occName(o)} · ${o.date === todayISO() ? t('Today') : fmtDay(o.date)} ${o.start}`;
  /* [icon, title, text below, what to do] */
  const places = () => {
    const c = cid ? classOf(cid) : null,
      st = sid ? studentOf(sid) : null;
    const lessons = c ? nextLessonsOf(cid, '', todayISO(), '', 2) : [dockLesson()].filter(Boolean);
    const drop =
      (to, d = { files, text }) =>
      () =>
        handleDrop(to, d);
    return [
      kinds.code && ['code', t('Code review'), t('Read and correct the Java code'), () => newReviewFrom(files, { classId: cid })],
      kinds.scratch && ['grid', t('Scratch viewer'), t('Show the blocks'), () => (go('scratch'), sbFromFiles(files))],
      kinds.data &&
        files.length && [
          'upload',
          t('Read into the planner'),
          t('Students, marks, year plan, timetable …'),
          () => (go('import'), queueImport(files)),
        ],
      ...lessons.map(o => ['book', t('To the lesson'), lessonLine(o) + (o.topic ? ' · ' + o.topic : ''), drop('lesson:' + o.id)]),
      !st && files.length && (files.length > 1 || /\.zip$/i.test(files[0].name)) && ['users', t('To the students'), t('Every file goes to the student whose name it has'), () => uploadHandIns(files, { classId: cid })], // prettier-ignore
      st && files.length && ['user', t('To {n}', { n: st.name }), t('Shown on the page of the student'), () => shareToStudent(st, files)],
      st &&
        !files.length && [
          'user',
          t('Note about {n}', { n: st.name }),
          '',
          () => {
            noteFromText(text, { classId: cid, studentId: sid });
            commit();
            toast(t('Note created'));
          },
        ],
      files.length && ['folder', c ? t('Files of {c}', { c: c.name }) : t('Save in Files'), '', drop(c ? 'files:class:' + cid : 'files')],
      [
        'note',
        t('New note'),
        files.length ? t('With the file attached') : '',
        !files.length && c
          ? () => {
              noteFromText(text, { classId: cid });
              commit();
              toast(t('Note created'));
            }
          : drop('note:new'),
      ],
      text &&
        !files.length && [
          'tasks',
          t('New task'),
          '',
          () =>
            openTaskForm(null, {
              title: crShort(text.split('\n').find(x => x.trim()) || '', 90),
              notes: text.includes('\n') || text.length > 90 ? text : '',
              classId: cid,
            }),
        ],
    ].filter(Boolean);
  };
  const draw = () => {
    $('[data-cid]', m.root).innerHTML =
      opt('', '—', !cid) +
      classOpts(false)
        .map(([v, l]) => opt(v, l, v === cid))
        .join('');
    const sts = cid ? studentsOf(cid) : [];
    $('[data-sid]', m.root).innerHTML = opt('', '—', !sid) + sts.map(s => opt(s.id, s.name, s.id === sid)).join('');
    $('[data-sid]', m.root).disabled = !sts.length;
    const list = places();
    const box = $('[data-places]', m.root);
    box.innerHTML = list
      .map(
        ([ic, title, sub], i) =>
          `<button type="button" class="list-row" data-i="${i}"><span class="avatar sm" style="background:var(--accent-soft);color:var(--accent-text)">${icon(ic, 'sm')}</span><div class="grow"><div class="title ellipsis">${esc(title)}</div>${sub ? `<div class="sub ellipsis">${esc(sub)}</div>` : ''}</div>${icon('right', 'sm')}</button>`,
      )
      .join('');
    $$('[data-i]', box).forEach(
      b =>
        (b.onclick = () => {
          m.close('ok');
          safely(list[+b.dataset.i][3]);
        }),
    );
  };
  $('[data-cid]', m.root).onchange = e => {
    cid = e.target.value;
    sid = '';
    draw();
  };
  $('[data-sid]', m.root).onchange = e => {
    sid = e.target.value;
    draw();
  };
  draw();
}

async function shareToStudent(st, files) {
  await addFiles(files, { owner: 'student:' + st.id, classId: st.classId });
  commit();
  toast(t('{n} files saved for {x}', { n: files.length, x: st.name }), { action: t('Open'), onAction: () => openStudentProfile(st.id) });
}
