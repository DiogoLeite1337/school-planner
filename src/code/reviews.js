/* The stored reviews */
const DEF_FILTERS = { javadoc: false, comments: false, blanks: true, main: true, init: true, tabs: true }; // as in Source Printer

const FILTER_ITEMS = () => [
  ['blanks', t('Collapse blank lines')],
  ['tabs', t('Tabs → 4 spaces')],
  ['comments', t('Hide all comments')],
  ['javadoc', t('Hide Javadoc')],
  ['main', t('Hide main()')],
  ['init', t('Hide initComponents()')],
];

function reviewOf(id) {
  return (S.reviews || []).find(r => r.id === id);
}

function projState(r, pname) {
  r.projects ||= {};
  return (r.projects[pname] ||= { studentId: '', remark: '', points: '', comments: {}, done: false });
}

/* what the open hand-ins (CR) depend on: another file, class or folder level, also by “undo” or from another device, and they
   are read again. The level that “auto” has found is written into r.level. */
const crWant = r => JSON.stringify([r.id, r.fileId, r.solutionFileId || '', r.classId || '', r.useBase ? 1 : 0, r.level || 'auto']);

const crReady = r => CR?.want === crWant(r);

let crLoading = null; // { want, done } while hand-ins are being read

/* Nothing half read can be seen: CR is there when everything is. Asked twice, it reads once. */
function openReview(r) {
  const want = crWant(r),
    was = { ...r };
  if (crReady(r)) return Promise.resolve(CR);
  if (crLoading?.want === want) return crLoading.done;
  CR = null;
  const mine = (crLoading = { want, done: null });
  mine.done = readReview(r)
    .then(({ level, ...cr }) => {
      if (crLoading !== mine) return null; // something else was opened in the meantime
      if (level && crWant(r) === want) r.level = level;
      return (CR = { ...cr, want: crWant({ ...was, level: level || was.level }) });
    })
    .finally(() => {
      if (crLoading === mine) crLoading = null;
    });
  return mine.done;
}

async function readReview(r) {
  await hlReady();
  const blob = await getBlob(r.fileId);
  if (!blob) throw new Error(t('The hand-in file is missing.'));
  const cr = { id: r.id, ...(await (r.kind === 'scratch' ? openScratchReview : openCodeReview)(r, blob)) },
    { projects } = cr,
    sts = studentsOf(r.classId);
  const ids = sts.length ? matchFolders(projects.map(p => p.name), sts) : []; // prettier-ignore
  const deep = p => {
    const m = matchStudent(p.files.map(f => f.path).join(' '), sts);
    return m && m.score >= 0.9 ? m.student.id : '';
  }; // the name is further down
  projects.forEach((p, i) => {
    const st = projState(r, p.name);
    if (!st.studentId && sts.length) st.studentId = ids[i] || deep(p);
    if (r.kind !== 'scratch') p.outline = projectOutline(p);
  });
  cr.sim = r.kind === 'scratch' ? skCopies(projects, cr.solFiles) : similarity(projects, r.useBase ? templateShingles(projects) : null);
  return cr;
}

/* reads the files of the students and of the solution */
async function openCodeReview(r, blob) {
  const { level, projects } = await readProjects(blob, r.fileName, r.level || 'auto', r.classId),
    sb = r.solutionFileId && (await getBlob(r.solutionFileId));
  if (!sb) return { level, projects };
  const solFiles = (await readProjects(sb, r.solutionName || 'solution.zip')).projects.flatMap(p => p.files);
  return { level, projects, solFiles, sol: projectOutline({ files: solFiles }) };
}

/* code that most projects share (the starter files) does not count as copying */
function templateShingles(projects) {
  if (projects.length < 4) return null;
  const cnt = new Map();
  projects.forEach(p => shingles(p).forEach(s => cnt.set(s, (cnt.get(s) || 0) + 1)));
  const base = new Set();
  cnt.forEach((n, s) => {
    if (n >= projects.length * 0.6) base.add(s);
  });
  return base;
}

/* what was dropped as one file for the correction: a program, or a zip in which every student is a folder.
   Without a single program there is nothing to correct: null, and the reason on the screen */
async function reviewFile(files) {
  const one = files.length === 1 && files[0];
  if (one && !/\.zip$/i.test(one.name) && !OTHER_ZIP.test(one.name)) return { blob: one, name: one.name };
  const read = async f => new Uint8Array(await f.arrayBuffer()),
    parts = [];
  let blob = one;
  if (!one) {
    for (const f of files) parts.push({ name: f.webkitRelativePath || f.relPath || f.name, data: await read(f) });
    blob = zipStore(parts);
  }
  const zip = OTHER_ZIP.test(one?.name || '') ? { entries: [], bad: [{ name: one.name, why: 'format' }] } : await zipDeep(await read(blob)).catch(() => ({ entries: [], bad: [{ name: one?.name || '', why: 'broken' }] })); // prettier-ignore
  tellUnread(zip.bad);
  if (!zip.entries.some(e => isSrc(e.name) || /\.(umz|sb3)$/i.test(e.name))) {
    if (!zip.bad.length) toast(t('No program (.java, .umz, .sb3 …) in this file.'));
    return null;
  }
  if (zip.nested || zip.bad.length) {
    const flat = [];
    for (const e of zip.entries) flat.push({ name: e.name, data: await zipRead(e).catch(() => null) });
    blob = zipStore(flat.filter(e => e.data));
  }
  return { blob, name: one ? one.name : t('hand-ins') + '.zip' };
}

async function newReviewFrom(files, preset = {}) {
  files = [...files];
  if (!files.length) return;
  const packed = await reviewFile(files);
  if (!packed) return;
  const { blob, name } = packed;
  const scratch = await hasScratch(blob, name),
    fid = await saveBlob(blob);
  /* the correction works on its own copy; every student keeps his files as well (domain/hand-in-files.js) */
  const guess = preset.classId || guessClassFromName(name, scratch) || '',
    kept = preset.stored ? null : await keepHandIns(files, preset, guess);
  const r = {
    id: uid(),
    ...(scratch ? { kind: 'scratch' } : {}),
    title: preset.title || name.replace(/\.[^.]+$/, ''),
    classId: preset.classId || kept?.classId || guess,
    assignmentId: preset.assignmentId || '',
    fileId: fid,
    fileName: name,
    created: new Date().toISOString(),
    level: 'auto',
    filters: { ...DEF_FILTERS },
    projects: {},
    ...(preset.examId ? { examId: preset.examId } : {}),
    ...(preset.outOf ? { outOf: preset.outOf } : {}),
    ...(preset.checks?.length ? { checks: preset.checks } : {}),
  };
  S.files.push({
    id: fid,
    name,
    type: blob.type || 'application/zip',
    size: blob.size,
    added: r.created,
    folder: t('Hand-ins'),
    classId: r.classId,
    owner: 'review:' + r.id,
    label: t('Code review'),
  });
  if (r.classId && classGroups(r.classId).length) r.group = latestGroup(r.classId);
  (S.reviews ||= []).push(r);
  if (preset.solution?.length) await saveSolution(r, preset.solution);
  commit({ render: false });
  go('code/' + r.id);
  if (kept) toast(`${t('Saved')}: ${handInLine(handInFiles(kept.id))}`, { action: t('Who has what'), onAction: () => openHandIns(kept.id) }); // prettier-ignore
}

async function keepHandIns(files, preset, classId) {
  const to = preset.examId ? 'exam:' + preset.examId : preset.assignmentId ? 'assign:' + preset.assignmentId : '';
  try {
    return await storeHandIns(files, { classId, findClass: !preset.classId, title: preset.title || '', to, onlyNamed: true });
  } catch (e) {
    console.error(e);
    return null; // the correction itself has its file
  }
}

/* the solution of a review; several files become one zip */
async function saveSolution(r, files) {
  let blob = files[0],
    name = files[0].name;
  if (files.length > 1) {
    blob = zipStore(await Promise.all(files.map(async f => ({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) }))));
    name = t('solution') + '.zip';
  }
  const fid = await saveBlob(blob);
  if (r.solutionFileId) await removeFile(r.solutionFileId);
  S.files.push({
    id: fid,
    name,
    type: blob.type || 'application/zip',
    size: blob.size,
    added: new Date().toISOString(),
    folder: t('Hand-ins'),
    classId: r.classId,
    owner: 'review:' + r.id,
    label: t('Solution'),
  });
  r.solutionFileId = fid;
  r.solutionName = name;
  r.side = true;
}

function guessClassFromName(name, scratch = false) {
  const m = S.classes.filter(c => !nonTeaching(c)).find(c => normName(name).replace(/ /g, '').includes(normClass(c.name).toLowerCase()));
  return m?.id || S.classes.filter(c => !c.training && isLevel(c, scratch ? '5G-INFOR' : '3GIG-INFOR'))[0]?.id || '';
}
