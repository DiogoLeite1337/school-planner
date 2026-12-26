/* The library: templates of tests, exercise sheets, homework … with everything that belongs to them, year after year.

   S.library = [{ id, title, kind, lang, classIds, wanted?, note, maxPoints, bareme, baremeRules, added, modified, used }]
     classIds   the classes it is for; wanted = names of classes from a pack that did not exist yet
     bareme …   like in a test, so the page of the barème works for both
     used       [{ on, classId, title, examId? }] where and when a paper was made from it
   Its files are in S.files with owner “tpl:” + id and a role (LIB_ROLES). */
const LIB_KINDS = () => [
  ['test', t('Test'), 'award'],
  ['sheet', t('Exercise sheet'), 'note'],
  ['homework', t('Homework'), 'inbox'],
  ['lesson', t('Lesson'), 'book'],
  ['bareme', t('Barème'), 'sheet'],
  ['other', t('Other'), 'file'],
];

const LIB_ROLES = () => [
  ['paper', t('For the students')],
  ['key', t('Correction key')],
  ['bareme', t('Barème')],
  ['data', t('File to work with')],
  ['extra', t('Other')],
];

const libById = id => S.library.find(x => x.id === id);
const libFiles = x => filesOf('tpl:' + x.id).sort(by(f => LIB_ROLES().findIndex(r => r[0] === (f.role || 'extra')) + f.name.toLowerCase()));
const libKind = k => LIB_KINDS().find(x => x[0] === k) || LIB_KINDS().at(-1);

/* what a file is for, by its name */
function libRole(name) {
  const n = name.toLowerCase();
  if (BAREME_NAMES.test(n) || /bareme/.test(n)) return 'bareme';
  if (/corrig|l(ö|oe|o)sung|solution|_sol\b|musterl/.test(n)) return 'key';
  if (/\.(sty|cls|png|jpe?g|svg|json)$/.test(n)) return 'extra';
  if (/\.(xlsx|csv|sb3|umz|java|zip)$/.test(n)) return 'data';
  return 'paper';
}

/* the classes a template is for; names from a pack count as soon as there is such a class (3GIG → 3GIG2) */
function libClasses(x) {
  const names = (x.wanted || []).map(w => w.toLowerCase().replace(/\s/g, ''));
  return S.classes.filter(c => {
    if (c.archived || c.training) return false;
    const n = c.name.toLowerCase().replace(/\s/g, '');
    return x.classIds.includes(c.id) || names.some(w => n === w || (n.startsWith(w) && !/^\d{2}/.test(n.slice(w.length))));
  });
}

/* names that no class has yet */
const libOpenNames = x => (x.wanted || []).filter(w => !libClasses({ classIds: [], wanted: [w] }).length);

const libLang = x => x.lang || (libClasses(x)[0] && classLang(libClasses(x)[0].id)) || S.settings.language;

/* a new school year: the template goes on with the class that follows (startNewYear) */
function libNewYear(oldId, newId) {
  S.library.forEach(x => {
    if (x.classIds.includes(oldId)) x.classIds = [...x.classIds.filter(id => id !== oldId), newId];
  });
}

/* the texts of all its files, read once per version of a file */
const libTexts = new Map();
async function libParts(f) {
  const key = f.id + '|' + (f.modified || f.added || '') + '|' + f.size;
  if (!libTexts.has(key)) {
    const b = hasParts(f.name) && (await getBlob(f.id)),
      p = b && (await openParts(b, f.name));
    if (libTexts.size > 60) libTexts.clear();
    libTexts.set(key, p ? p.parts.map(({ text, where, code, tex, num, only }) => ({ text, where, code, tex, num, only })) : null);
  }
  return libTexts.get(key);
}

/* the texts of its barème, as parts */
const baremeTexts = x =>
  (x.bareme || []).flatMap(b => [b.q, b.label, b.answer, ...(b.rules || []).map(r => r.text)]).filter(Boolean).map(text => ({ text })); // prettier-ignore

/* what the planner knows by itself */
function libPlanner({ classId, date, title, max }) {
  const c = classOf(classId);
  return {
    class: c?.name || '',
    date: date ? fmtDate(date, { day: '2-digit', month: '2-digit', year: 'numeric' }) : '',
    title: title || '',
    points: max ? ptsText(max, 'de') : '',
    teacher: S.settings.teacherName || '',
    school: S.settings.schoolName || '',
    year: getActiveYear()?.name || '',
  };
}

/* one file with other values → File; how = { values, planner, pairs }; report collects what happened */
async function libFillFile(blob, name, how, report = {}) {
  const outName = safeName(tvFill(name.replace(/\.[^.]+$/, ''), how.values, how.planner).text) + (name.match(/\.[^.]+$/)?.[0] || '');
  const p = hasParts(name) ? await openParts(blob, name) : null;
  if (!p) return new File([blob], outName, { type: blob.type || guessMime(name) });
  p.parts.forEach((part, i) => {
    const a = tvFill(part.text, how.values, how.planner, part);
    a.wrong.forEach(w => (report.wrong ||= new Set()).add(w));
    if (a.changes.length) p.set(i, a.text, a.changes);
    const c = tvReplace(part, how.pairs || []);
    if (c.length) p.set(i, applyChanges(part.text, c), c);
    report.n = (report.n || 0) + a.changes.length + c.length;
  });
  const b = await p.blob();
  return new File([b], outName, { type: blob.type || guessMime(name) });
}

/* the barème with other values */
function libFillBareme(list, how) {
  const say = s => {
    if (!s) return s;
    const a = tvFill(s, how.values, how.planner).text;
    return applyChanges(a, tvReplace({ text: a }, how.pairs || []));
  };
  return copyBareme(list).map(b => ({
    ...b,
    label: say(b.label),
    ...(b.q ? { q: say(b.q) } : {}),
    ...(b.answer ? { answer: say(b.answer) } : {}),
    ...(b.rules ? { rules: b.rules.map(r => ({ ...r, text: say(r.text) })) } : {}),
  }));
}

/* the Word or LaTeX file a PDF was made from (“Test 2.tex” → “Test 2.pdf”, “Test 2 corrigé.pdf”); with other values the PDF is out of date */
function libSource(f, files) {
  if (extOf(f.name) !== 'pdf') return null;
  const stem = n => n.replace(/\.\w+$/, '');
  return (
    files
      .filter(
        x =>
          /\.(docx|tex)$/i.test(x.name) &&
          (stem(f.name) === stem(x.name) ||
            (stem(f.name).startsWith(stem(x.name)) && /^[\s_-]/.test(stem(f.name).slice(stem(x.name).length)))),
      )
      .sort((x, y) => y.name.length - x.name.length)[0] || null
  );
}
const libStale = (f, files) => !!libSource(f, files);

/* A paper made from a template. o = { classId, date, title, max, target: 'test' | 'homework' | 'files', files: [ids], values, pairs } → { exam?, assignment?, files, wrong } */
async function libUse(x, o) {
  const how = { values: o.values || {}, planner: libPlanner(o), pairs: (o.pairs || []).filter(p => p.from) },
    report = {},
    made = [];
  for (const id of o.files) {
    const f = S.files.find(y => y.id === id),
      b = f && (await getBlob(id));
    if (b) made.push([f, await libFillFile(b, f.name, how, report)]);
  }
  let exam = null,
    assignment = null,
    meta = { classId: o.classId, folder: x.title };
  const now = new Date().toISOString();
  if (o.target === 'test') {
    const bareme = libFillBareme(x.bareme || [], how),
      from = pts2(sum(bareme.map(b => b.max))) || +x.maxPoints || G.max();
    exam = {
      id: uid(), created: now, title: o.title, classId: o.classId, subjectId: S.subjects[0]?.id || '', date: o.date || '', start: '', end: '',
      period: o.date ? periodOf(o.date, o.classId) : currentPeriod(o.classId), maxPoints: o.max || from, weight: 1, importance: 'medium', room: '', chapters: x.note || '',
      studentIds: [], roundUp: !!S.settings.examRoundUp, flow: { steps: {}, lastLesson: '', versionB: false }, fromTemplate: x.id,
      bareme: bareme.length && o.max && Math.abs(o.max - from) > 0.004 ? scaledBareme(bareme, o.max) : bareme,
      ...(x.baremeRules?.length ? { baremeRules: [...x.baremeRules] } : {}),
    }; // prettier-ignore
    meta = { owner: 'exam:' + exam.id, classId: o.classId };
  } else if (o.target === 'homework') {
    assignment = { id: uid(), title: o.title, classId: o.classId, subjectId: S.subjects[0]?.id || '', assigned: todayISO(), due: o.date, description: x.note || '', kind: 'homework', submissions: {}, created: now }; // prettier-ignore
    meta = { owner: 'assign:' + assignment.id, classId: o.classId };
  }
  const files = [];
  for (const [f, file] of made) files.push(...(await addFiles([file], { ...meta, role: f.role || '' })));
  if (exam) S.exams.push(exam);
  if (assignment) S.assignments.push(assignment);
  (x.used ||= []).push({ on: todayISO(), classId: o.classId, className: classOf(o.classId).name, title: o.title, ...(exam ? { examId: exam.id } : {}) });
  x.used = x.used.slice(-30);
  return { exam, assignment, files, wrong: [...(report.wrong || [])] };
} // prettier-ignore

/* a test that was good stays for the next years: its papers and its barème, without the students */
async function libFromExam(e, into = null) {
  const now = new Date().toISOString(),
    x = into || { id: uid(), kind: 'test', added: now, used: [], classIds: [e.classId], note: e.chapters || '', lang: classLang(e.classId), title: e.title }; // prettier-ignore
  const old = into ? libFiles(into) : [],
    copies = [];
  for (const f of filesOf('exam:' + e.id)) {
    const b = await getBlob(f.id);
    if (b) copies.push([new File([b], f.name, { type: b.type || f.type }), f.role || libRole(f.name)]);
  }
  for (const f of old) if (copies.some(([c]) => c.name === f.name)) await removeFile(f.id);
  for (const [file, role] of copies) await addFiles([file], { owner: 'tpl:' + x.id, role });
  Object.assign(x, { maxPoints: +e.maxPoints || G.max(), bareme: copyBareme(e.bareme), baremeRules: [...(e.baremeRules || [])], modified: now });
  if (!into) S.library.push(x);
  if (!into) x.used.push({ on: e.date || todayISO(), classId: e.classId, className: classOf(e.classId).name, title: e.title, examId: e.id });
  return x;
} // prettier-ignore

/* ---------- packs: templates in one .zip, for another computer, a colleague or the next years ---------- */
const LIB_PACK = 'school-planner-templates';

async function libPack(list, { reference = false } = {}) {
  const files = [],
    out = [];
  for (const [i, x] of list.entries()) {
    const dir = `${String(i + 1).padStart(2, '0')} ${safeName(x.title)}`.trim();
    const mine = [];
    for (const f of libFiles(x)) {
      const b = await getBlob(f.id);
      if (!b) continue;
      const path = `${dir}/${f.name}`;
      files.push({ name: path, data: new Uint8Array(await b.arrayBuffer()) });
      mine.push({ path, role: f.role || 'extra' });
    }
    const { classIds, used, wanted, ...rest } = x;
    out.push({ ...rest, classes: [...new Set([...libClasses(x).map(c => c.name), ...libOpenNames(x)])], files: mine });
  }
  files.unshift({ name: 'templates.json', data: enc8(JSON.stringify({ app: LIB_PACK, version: 1, made: todayISO(), templates: out, ...(reference && S.settings.reference ? { reference: S.settings.reference } : {}) }, null, 1)) });
  return zipPack(files, 'application/zip');
} // prettier-ignore

async function libReadPack(blob) {
  const files = await unzip(await blob.arrayBuffer()),
    j = files.find(f => /(^|\/)templates\.json$/.test(f.name));
  if (!j) return null;
  const d = JSON.parse(new TextDecoder().decode(j.data));
  if (d.app !== LIB_PACK || !Array.isArray(d.templates)) return null;
  const base = j.name.slice(0, -'templates.json'.length);
  return {
    reference: d.reference || null,
    templates: d.templates.filter(x => x && x.title),
    file: path => files.find(f => f.name === base + path)?.data,
  };
}

/* → how many came in; a template that is already there (same id) is replaced only when it is wanted */
async function libTakePack(pack, { replace = false } = {}) {
  let n = 0;
  takeReference(pack.reference);
  for (const src of pack.templates) {
    const { files = [], classes = [], ...x } = src,
      there = x.id && libById(x.id);
    if (there && !replace) continue;
    const blobs = files.map(f => [f, pack.file(f.path)]).filter(y => y[1]);
    const clean = {
      id: x.id || uid(), title: String(x.title), kind: x.kind || 'other', lang: x.lang || '', note: String(x.note || ''), maxPoints: +x.maxPoints || 0,
      bareme: (Array.isArray(x.bareme) ? x.bareme : []).map(b => ({ ...b, id: b.id || uid(), label: String(b.label || ''), max: +b.max || 0, ...(b.rules ? { rules: b.rules.map(r => ({ ...r, id: r.id || uid() })) } : {}) })),
      baremeRules: Array.isArray(x.baremeRules) ? x.baremeRules.map(String) : [], added: there?.added || new Date().toISOString(), modified: new Date().toISOString(),
      classIds: there?.classIds || [], wanted: classes.map(String), used: there?.used || [],
    }; // prettier-ignore
    if (there) {
      for (const f of libFiles(there)) await removeFile(f.id);
      Object.assign(there, clean);
    } else S.library.push(clean);
    for (const [f, data] of blobs) {
      const name = f.path.split('/').pop();
      await addFiles([new File([data], name, { type: guessMime(name) })], { owner: 'tpl:' + clean.id, role: f.role || libRole(name) });
    }
    n++;
  }
  return n;
}
