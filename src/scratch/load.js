/* Scratch: loading files, folders and zips */
function sbReset() {
  SBX.urls.forEach(u => URL.revokeObjectURL(u));
  SBX = { ...SBX, files: null, handin: '', pts: null, students: [], loose: [], urls: [], base: '', unknown: new Map() };
}

async function sbLoad(items, handin = '') {
  /* items: [{path, data: Uint8Array}] — path keeps folders */
  sbReset();
  SBX.handin = handin;
  SBX.busy = true;
  rerender();
  const sb = items.filter(i => /\.sb3$/i.test(i.path) && !isJunkPath(i.path));
  const withFolder = sb.some(i => i.path.includes('/'));
  if (!withFolder) {
    for (const it of sb) {
      const rec = { key: uid(), name: it.path.split('/').pop(), hidden: false };
      try {
        rec.project = await sbRead(it.data);
        sbUnknown(rec.project).forEach(o => SBX.unknown.set(o, rec.name));
      } catch (e) {
        rec.error = errMsg(e);
      }
      SBX.loose.push(rec);
    }
    SBX.busy = false;
    rerender();
    return;
  }
  // group by the first folder below what all paths share
  const split = sb.map(i => ({ ...i, parts: i.path.split('/').filter(Boolean) }));
  let common = split[0].parts.slice(0, -1);
  split.forEach(({ parts }) => {
    const f = parts.slice(0, -1);
    let n = 0;
    while (n < common.length && n < f.length && common[n] === f[n]) n++;
    common = common.slice(0, n);
  });
  const groups = new Map();
  split.forEach(it => {
    const rest = it.parts.slice(common.length);
    const folder = rest.length > 1 ? rest[0] : common[common.length - 1] || 'ohne Ordner';
    const name = rest.length > 1 ? rest.slice(1).join('/') : rest[0];
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push({ name, path: it.path, data: it.data });
  });
  for (const [folder, files] of [...groups].sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true, sensitivity: 'base' }))) {
    const st = { folder, hidden: false, records: [], studentId: '' };
    for (const f of files.sort((a, b) => a.name.localeCompare(b.name)))
      st.records.push({
        key: uid(),
        name: f.name,
        path: f.path,
        data: f.data,
        hash: await sbFingerprint(f.data),
        kind: 'own',
        hidden: false,
      });
    SBX.students.push(st);
  }
  sbMatch();
  const fold = new Map(),
    names = new Map();
  SBX.students.forEach(s =>
    s.records.forEach(r => {
      if (!fold.has(r.hash)) {
        fold.set(r.hash, new Set());
        names.set(r.hash, new Map());
      }
      fold.get(r.hash).add(s.folder);
      const nm = r.name.split('/').pop().toLowerCase();
      names.get(r.hash).set(nm, (names.get(r.hash).get(nm) || 0) + 1);
    }),
  );
  /* the starter project: unchanged in at least half the folders, and under the same file name in two of them at least */
  const baseHashes = new Set(
    [...fold]
      .filter(([h, f]) => f.size >= 2 && f.size * 2 >= SBX.students.length && Math.max(...names.get(h).values()) >= 2)
      .map(([h]) => h),
  );
  const baseNames = new Set();
  const labels = new Map();
  SBX.students.forEach(s =>
    s.records.forEach(r => {
      if (baseHashes.has(r.hash)) {
        r.kind = 'base';
        baseNames.add(r.name.split('/').pop().toLowerCase());
        labels.set(r.hash, labels.get(r.hash) || r.name);
      }
    }),
  );
  SBX.base = baseHashes.size
    ? [...baseHashes]
        .map(h => `Vorlage erkannt: ${labels.get(h)}, unverändert in ${fold.get(h).size} von ${SBX.students.length} Ordnern.`)
        .join(' ')
    : 'Keine Vorlage erkannt: keine Datei liegt unverändert in mindestens der Hälfte der Ordner.';
  for (const s of SBX.students) {
    s.records.forEach(r => {
      if (r.kind !== 'base' && baseNames.has(r.name.split('/').pop().toLowerCase())) r.baseName = true;
    });
    const seen = new Map();
    for (const r of [...s.records].sort((a, b) => Number(!!a.baseName) - Number(!!b.baseName))) {
      if (r.kind === 'base') {
        delete r.data;
        continue;
      }
      if (seen.has(r.hash)) {
        r.kind = 'duplicate';
        r.duplicateOf = seen.get(r.hash);
        delete r.data;
        continue;
      }
      seen.set(r.hash, r.name);
      try {
        r.project = await sbRead(r.data);
        sbUnknown(r.project).forEach(o => SBX.unknown.set(o, s.folder + '/' + r.name));
      } catch (e) {
        r.error = errMsg(e);
      }
      delete r.data;
    }
  }
  /* the same own project in two students' folders */
  const own = new Map();
  SBX.students.forEach(s =>
    s.records
      .filter(r => r.kind === 'own')
      .forEach(r => {
        if (!own.has(r.hash)) own.set(r.hash, []);
        own.get(r.hash).push(s);
      }),
  );
  SBX.students.forEach(s =>
    s.records
      .filter(r => r.kind === 'own')
      .forEach(r => {
        const others = own.get(r.hash).filter(x => x !== s);
        if (others.length) r.sameAs = others.map(x => (x.studentId ? studentOf(x.studentId).name : x.folder));
      }),
  );
  SBX.busy = false;
  rerender();
}

/* What the teacher opens is stored first, every file with its student (domain/hand-in-files.js), and then shown from there */
async function sbFromFiles(files) {
  files = [...files];
  if (!files.length) return;
  if (!(await sbHasProject(files))) return void toast(t('No Scratch project (.sb3) in this file.')); // what is open stays open
  let set = null;
  try {
    set = await storeHandIns(files, { classId: SBX.classId, findClass: !SBX.classPicked, to: sbExam() ? 'exam:' + sbExam().id : '' });
  } catch (e) {
    console.error(e);
    toast(t('The files could not be saved. They are only shown.'));
  }
  if (!set) return sbShowFiles(files);
  commit({ render: false });
  await openHandInsInScratch(set.id);
  toast(`${t('Saved')}: ${handInLine(handInFiles(set.id))}`, {
    action: t('Who has what'),
    onAction: () => openHandIns(set.id),
  });
}

async function sbHasProject(files) {
  for (const f of files) {
    if (isSb3(f.relPath || f.webkitRelativePath || f.name)) return true;
    if (/\.zip$/i.test(f.name))
      try {
        if ((await zipDeep(new Uint8Array(await f.arrayBuffer()))).entries.some(e => isSb3(e.name))) return true;
      } catch {}
  }
  return false;
}

/* stored hand-ins, with the students they belong to */
async function openHandInsInScratch(id) {
  const first = handInFiles(id)[0];
  if (!first) return;
  if (SBX.classId !== first.classId) {
    SBX.classId = first.classId;
    SBX.group = SBX.classId ? latestGroup(SBX.classId) : '';
  }
  const exam = /^exam:(.+)/.exec(first.handin.to || '')?.[1];
  if (exam) SBX.examId = exam;
  if (route.page !== 'scratch') go('scratch');
  await sbShowFiles(await handInAsFiles(id), id);
}

async function sbShowFiles(files, handin = '') {
  const items = [];
  let bad = 0;
  for (const f of files) {
    const path = f.relPath || f.webkitRelativePath || f.name;
    try {
      const u8 = new Uint8Array(await f.arrayBuffer());
      if (/\.zip$/i.test(f.name)) {
        const pre = handin ? path.replace(/\.zip$/i, '') + '/' : ''; // the packed folder of a student
        for (const e of (await zipDeep(u8)).entries) if (isSb3(e.name)) items.push({ path: pre + e.name, data: await zipRead(e) });
      } else if (isSb3(path)) items.push({ path, data: u8 });
    } catch {
      bad++;
    }
  }
  if (bad) toast(t('{n} files could not be read.', { n: bad }));
  if (!items.length) return bad ? undefined : void toast(t('No Scratch project (.sb3) in this file.')); // what is open stays open
  await sbLoad(items, handin);
  SBX.files = files;
}

async function openScratchFile(fid) {
  const f = S.files.find(x => x.id === fid);
  const b = await getBlob(fid);
  if (!f || !b) return;
  if (f.classId) SBX.classId = f.classId;
  go('scratch');
  const ff = new File([b], f.name),
    sid = f.handin && handInStudent(f);
  if (sid) ff.relPath = `${studentOf(sid).name}/${f.name}`; // with the name of the student
  await sbShowFiles([ff]);
}
