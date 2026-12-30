/* Hand-ins kept with the students: files, folders or a zip go to the student whose name they carry.

   Every stored document of a hand-in is an ordinary entry of S.files with
     owner    'student:<id>', '' while nobody is found for it
     handin   { id, title, paths }: the hand-ins that came together, and where the file was in the zip or folder. A file that everybody
              has unchanged (the starter project) is kept once, with all its paths.
   Nothing is lost when a name is not found: the file is kept without a student and can be given to one later (pages/files/hand-ins.js). */

/* words that say nothing about a person */
const HANDIN_WORDS = new Set(
  (
    'scratch projekt project projet java test tests klassenarbeit arbeit devoir devoirs examen exam epreuve abgabe hausaufgabe aufgabe uebung ubung ' +
    'exercice exercices exercise teil partie question frage loesung losung solution corrige version final finale fertig ende kopie copie copy neu new ' +
    'nouveau alt datei file fichier ordner dossier folder meine mein mon ma my von van der den del dos das les the und class classe klasse gruppe groupe group'
  ).split(' '),
);

/* one word of a name in a list of words: the word itself, or one letter off when it is long */
const wordIn = (w, toks) => toks.includes(w) || (w.length >= 5 && toks.some(x => tokEq(x, w)));

/* Who is meant by a folder or file name? Full names first; then a first or last name that only one student of the class has.
   → { id, sure, maybe: [ids] }: sure = false when other words stand there that could be another name */
function studentInName(name, sts, shared = new Set()) {
  const toks = nameToks(name),
    none = { id: '', sure: false, maybe: [] };
  if (!toks.length || !sts.length) return none;
  const full = matchStudent(toks.join(' '), sts);
  if (full && full.score >= 0.75) return { id: full.student.id, sure: true, full: true, maybe: [] };
  const words = s => {
    const { first, last } = splitStudentName(s);
    return [...first, ...last].filter(w => w.length >= 3 && !HANDIN_WORDS.has(w));
  };
  const count = (s, has) => words(s).filter(has).length,
    best = has => {
      const list = sts.map(s => [s, count(s, has)]).filter(x => x[1]),
        top = Math.max(0, ...list.map(x => x[1]));
      return list.filter(x => x[1] === top).map(x => x[0]);
    };
  let found = best(w => toks.includes(w));
  if (!found.length) found = best(w => wordIn(w, toks));
  if (found.length === 1) {
    const own = splitStudentName(found[0]),
      mine = [...own.first, ...own.last];
    const strange = toks.filter(w => w.length > 2 && !/\d/.test(w) && !HANDIN_WORDS.has(w) && !shared.has(w) && !wordIn(w, mine) && !mine.some(x => tokEq(x, w))); // prettier-ignore
    return { id: found[0].id, sure: !strange.length, maybe: [] };
  }
  if (found.length > 1) return { ...none, maybe: found.map(s => s.id) };
  /* written without a space (“fischkilian”), or as a login made of both names (“AdaLi123”) */
  const line = toks.join('');
  found = sts.filter(s => words(s).some(w => w.length >= 5 && line.includes(w)));
  if (!found.length) {
    const login = String(name).match(/(?<![A-Za-z])([A-Za-z]{3})([A-Za-z]{2})\d{3}(?!\d)/);
    if (login)
      found = sts.filter(s => {
        const { first, last } = splitStudentName(s);
        return last.join('').startsWith(login[1].toLowerCase()) && first.join('').startsWith(login[2].toLowerCase());
      });
  }
  return found.length === 1 ? { id: found[0].id, sure: false, maybe: [] } : { ...none, maybe: found.map(s => s.id) };
}

/* The student of every path “Folder/Name/file.sb3”: the outermost part that names somebody counts. Words that several parts of the
   same level have in common (the exercise, the class) are no names. → [{ id, sure, maybe, level }], level = the part with the name */
function studentsOfPaths(paths, sts, words = []) {
  const parts = paths.map(p => p.split('/').filter(Boolean).map((x, i, a) => (i === a.length - 1 ? x.replace(/\.[^.]+$/, '') : x))); // prettier-ignore
  const level = [];
  parts.forEach(ps =>
    ps.forEach((x, i) => {
      const m = (level[i] ||= new Map());
      if (!m.has(x)) m.set(x, new Set());
      m.get(x).add(ps.slice(0, i).join('/'));
    }),
  );
  const known = new Set(words.flatMap(nameToks)),
    shared = level.map(names => {
      const n = new Map();
      names.forEach((_, x) => new Set(nameToks(x)).forEach(w => n.set(w, (n.get(w) || 0) + 1)));
      return new Set([...known, ...[...n].filter(x => x[1] > 1).map(x => x[0])]);
    });
  const memo = new Map();
  const who = (x, i) => {
    const k = i + '/' + x;
    if (!memo.has(k)) memo.set(k, { ...studentInName(x, sts, shared[i]), level: i });
    return memo.get(k);
  };
  return parts.map(ps => {
    const all = ps.map(who),
      first = all.findIndex(x => x.sure);
    if (first >= 0) {
      /* somebody else's name further down: look at it. Not when the same name lies in several folders, then it is the exercise */
      const other = all.slice(first + 1).some((x, i) => x.sure && x.id !== all[first].id && level[first + 1 + i].get(ps[first + 1 + i]).size < 2); // prettier-ignore
      return { ...all[first], sure: !other };
    }
    return all.find(x => x.id) || all.find(x => x.maybe.length) || { id: '', sure: false, maybe: [], level: -1 };
  });
}

/* the class whose names fit these files best; the given one when it is as good */
function classOfPaths(paths, classId = '') {
  /* a full name says more than “Tom”, which every class has */
  const fits = c =>
    sum(studentsOfPaths(paths, studentsOf(c.id), [c.name]).map(x => (x.full ? 4 : x.id ? (x.sure ? 2 : 1) : x.maybe.length ? 1 : 0)));
  const here = classId ? fits(classOf(classId)) : 0;
  const best = teachingClasses().filter(c => c.id !== classId).map(c => [c.id, fits(c)]).sort((a, b) => b[1] - a[1])[0]; // prettier-ignore
  return best && best[1] > here ? best[0] : classId;
}

/* Several zips: the name of a zip is a folder of its own when it names a student or when its files lie loose in it */
function zipFolder(file, entries, sts, single) {
  const name = file.replace(/\.zip$/i, ''),
    last = name.split('/').pop();
  if (single) return studentInName(last, sts).sure && !studentsOfPaths(entries.map(e => e.name), sts).some(x => x.id) ? last + '/' : ''; // prettier-ignore
  return studentInName(last, sts).id || entries.every(e => !e.name.includes('/')) ? name + '/' : '';
}

/* files, folders and zips → [{ path, blob }]; .sb3, .umz, .docx … are documents and stay as they are */
async function handInEntries(files, sts) {
  const out = [],
    bad = [];
  for (const f of files) {
    const path = f.relPath || f.webkitRelativePath || f.name;
    if (isJunkPath(path)) continue;
    if (!/\.zip$/i.test(f.name)) {
      out.push({ path, blob: f });
      continue;
    }
    try {
      const zip = await zipDeep(new Uint8Array(await f.arrayBuffer())),
        list = zip.entries,
        pre = zipFolder(path, list, sts, files.length === 1);
      bad.push(...zip.bad.map(b => ({ ...b, name: pre + b.name })));
      for (const e of list)
        try {
          out.push({ path: pre + e.name, blob: new Blob([await zipRead(e)], { type: guessMime(e.name) }) });
        } catch {
          bad.push({ name: pre + e.name, why: 'broken' });
        }
    } catch {
      bad.push({ name: path, why: 'broken' });
    }
  }
  tellUnread(bad);
  return out;
}

/* what these files are called together: the zip, the folder, or the day */
function handInTitle(files) {
  const top = new Set(files.map(f => (f.relPath || f.webkitRelativePath || '').split('/').filter(Boolean).slice(0, -1)[0] || ''));
  if (files.length === 1 && /\.zip$/i.test(files[0].name)) return titleOfFile(files[0].name);
  return [...top][0] && top.size === 1 ? [...top][0] : `${t('Hand-ins')} ${fmtShort(todayISO())}`;
}

/* a folder with many files (a Java project with everything around it) stays together: it becomes one zip */
const HANDIN_MANY = 12;

async function packHandIns(items, who) {
  const dirs = items.map(x => x.path.split('/').filter(Boolean).slice(0, -1));
  let common = dirs[0]?.length || 0;
  dirs.forEach(d => {
    let n = 0;
    while (n < common && n < d.length && d[n] === dirs[0][n]) n++;
    common = n;
  });
  const folder = (i, lv = who[i].level) => dirs[i].slice(0, (lv >= 0 ? lv : common) + 1).join('/'),
    groups = new Map();
  items.forEach((_, i) => {
    const k = folder(i);
    if (k) groups.set(k, [...(groups.get(k) || []), i]);
  });
  const gone = new Set(),
    out = [];
  for (const [k, list] of groups) {
    /* everything below the folder of a student belongs together; a folder that is only the exercise is not one */
    if (list.length <= HANDIN_MANY || (who[list[0]].level < 0 && groups.size < 2)) continue;
    const parts = [];
    for (const i of list) parts.push({ name: items[i].path.slice(k.length + 1), data: new Uint8Array(await items[i].blob.arrayBuffer()) });
    list.forEach(i => gone.add(i));
    out.push({ path: k + '.zip', blob: zipStore(parts), who: who[list[0]], scratch: list.some(i => isSb3(items[i].path)) });
  }
  return [...items.map((x, i) => ({ ...x, who: who[i] })).filter((_, i) => !gone.has(i)), ...out];
}

/* A fingerprint of the content; of a Scratch project and of a zip without the times inside the file */
async function handInHash(x) {
  const u8 = new Uint8Array(await x.blob.arrayBuffer());
  if (/\.(sb3|umz|zip)$/i.test(x.path)) return sbFingerprint(u8);
  return u8.length + ':' + crc32(u8);
}

const handInFiles = id => (id ? S.files.filter(f => f.handin?.id === id) : []);

const handInScratch = f => isSb3(f.name) || !!f.handin.scratch;

/* the hand-ins of a class, the latest first: [{ id, title, classId, added, to, files }] */
function handInSets(classId = '') {
  const map = new Map();
  S.files.forEach(f => {
    if (!f.handin || (classId && f.classId !== classId)) return;
    const s = map.get(f.handin.id),
      { id, title, to = '', at } = f.handin;
    if (s) s.files.push(f);
    else map.set(id, { id, title, to, classId: f.classId || '', added: at || f.added, files: [f] });
  });
  return [...map.values()].sort(by('added', -1));
}

const handInStudent = f => (String(f.owner || '').startsWith('student:') ? f.owner.slice(8) : '');

/* The files that a student has given in for a test or a hand-in: to = 'exam:<id>' or 'assign:<id>' */
const handInsFor = (to, sid) => S.files.filter(f => f.handin?.to === to && (!sid || f.owner === 'student:' + sid));

/* what these files can belong to: a hand-in or a test of the class */
function handInTargets(classId) {
  const list = [...S.assignments.filter(a => a.classId === classId).map(a => ['assign:' + a.id, a.title, a.due]), ...S.exams.filter(e => e.classId === classId).map(e => ['exam:' + e.id, e.title, e.date])]; // prettier-ignore
  return list
    .sort((a, b) => (b[2] || '').localeCompare(a[2] || ''))
    .map(([v, l, d]) => [v, `${mdPlain(l, 50)}${d ? ' · ' + fmtShort(d) : ''}`]);
}

/* The same file is already there: with this student, or at the same place without one or with one chosen by hand. A file that belongs
   to another test or hand-in stays where it is */
const handInKnown = (x, sid, { classId, to, id = '' }) =>
  S.files.find(
    f =>
      f.handin?.hash === x.hash &&
      f.classId === classId &&
      f.handin.id !== id &&
      (!to || !f.handin.to || f.handin.to === to) &&
      ((sid && f.owner === 'student:' + sid) || (f.handin.paths.includes(x.path) && (f.handin.byHand || (!sid && !f.owner)))),
  );

/* Stores the files, each with its student; the caller commits.
   findClass: the class is only a guess, take the one whose names fit; onlyNamed: nothing is stored when no student is named.
   → { id, classId, title, saved, same: already there, students: Set, open: files without a sure student } or null */
async function storeHandIns(files, { classId = '', findClass = !classId, title = '', to = '', onlyNamed = false } = {}) {
  const everybody = teachingClasses().flatMap(c => studentsOf(c.id)),
    raw = await handInEntries(files, findClass ? everybody : studentsOf(classId));
  if (!raw.length) return null;
  title ||= handInTitle(files);
  const paths = raw.map(x => x.path);
  if (findClass) classId = classOfPaths(paths, classInText(files.map(f => f.name).join(' ') + ' ' + title)?.cls?.id || classId);
  if (!handInTargets(classId).some(([v]) => v === to)) to = ''; // another class than the test
  const id = uid(),
    at = new Date().toISOString(),
    out = { id, classId, title, saved: 0, same: 0, students: new Set(), open: 0 };
  const items = await packHandIns(raw, studentsOfPaths(paths, classId ? studentsOf(classId) : [], [title, classOf(classId).name])); // prettier-ignore
  if (onlyNamed && !items.some(x => x.who.id)) return null;
  for (const x of items) x.hash = await handInHash(x);
  /* the starter project: the same content with at least half of the students (three or more) */
  const have = new Map();
  items.forEach(x => x.who.id && have.set(x.hash, (have.get(x.hash) || new Set()).add(x.who.id)));
  const all = new Set(items.map(x => x.who.id).filter(Boolean)).size;
  const starter = h => (have.get(h)?.size || 0) >= 3 && have.get(h).size * 2 >= all;
  /* what lies there twice (same content, same student) is one entry with several paths */
  const plan = new Map();
  for (const x of items) {
    const base = starter(x.hash),
      sid = base ? '' : x.who.id,
      key = x.hash + '|' + (base || sid ? sid : x.path);
    if (plan.has(key)) plan.get(key).paths.push(x.path);
    else plan.set(key, { x, base, sid, paths: [x.path] });
  }
  /* first all documents into the store: when one does not fit, nothing half done is in the lists */
  const where = { classId, to };
  for (const e of plan.values()) if (!handInKnown(e.x, e.sid, where)) e.blobId = await saveBlob(e.x.blob);
  for (const { x, base, sid, paths, blobId } of plan.values()) {
    /* the same file once more is not stored twice: it moves to the new hand-ins. What was chosen by hand stays */
    let f = blobId ? null : handInKnown(x, sid, { ...where, id });
    if (f) {
      f.handin = { ...f.handin, id, title, at, to: to || f.handin.to || '', paths };
      f.label = title;
      out.same++;
    } else {
      f = {
        id: blobId || (await saveBlob(x.blob)),
        name: x.path.split('/').pop(),
        type: x.blob.type || guessMime(x.path),
        size: x.blob.size,
        added: at,
        folder: t('Hand-ins'),
        classId,
        owner: sid ? 'student:' + sid : '',
        label: title,
        handin: { id, title, at, to, hash: x.hash, paths, ...(x.scratch ? { scratch: true } : {}), ...(base ? { base: true } : x.who.sure ? {} : { check: true, maybe: x.who.maybe }) }, // prettier-ignore
      };
      S.files.push(f);
      out.saved++;
    }
    if (handInStudent(f)) out.students.add(handInStudent(f));
    if (f.handin.check) out.open++;
  }
  return out;
}

/* another class: look for the names once more */
function handInsToClass(id, classId) {
  const list = handInFiles(id),
    files = list.filter(f => !f.handin.base),
    who = studentsOfPaths(files.map(f => f.handin.paths[0]), studentsOf(classId), [classOf(classId).name, list[0]?.handin.title || '']); // prettier-ignore
  list.forEach(f => {
    f.classId = classId;
    f.handin = { ...f.handin, to: '' };
  });
  files.forEach((f, i) => {
    f.owner = who[i].id ? 'student:' + who[i].id : '';
    const { check, maybe, byHand, ...rest } = f.handin;
    f.handin = who[i].sure ? rest : { ...rest, check: true, maybe: who[i].maybe };
  });
}

/* the teacher says whose file it is ('' = nobody's) */
function giveHandIn(f, sid) {
  const { check, maybe, ...rest } = f.handin;
  f.owner = sid ? 'student:' + sid : '';
  f.handin = { ...rest, byHand: true };
}

/* the stored files as they came: [File with its path], for the Scratch viewer and the correction */
async function handInAsFiles(id) {
  const out = [];
  for (const f of handInFiles(id)) {
    const b = await getBlob(f.id);
    if (!b) continue;
    for (const path of f.handin.paths) {
      const x = new File([b], path.split('/').pop(), { type: f.type });
      x.relPath = path;
      out.push(x);
    }
  }
  return out;
}

/* A hand-in of the planner: who has a file has handed in. The teacher often puts the files in days later, that does not make them late */
function markHandedIn(id) {
  const files = handInFiles(id),
    a = S.assignments.find(x => 'assign:' + x.id === files[0]?.handin.to);
  if (!a) return 0;
  const day = dayOf(files[0].handin.at);
  let n = 0;
  new Set(files.map(handInStudent).filter(Boolean)).forEach(sid => {
    if (['submitted', 'late', 'excused'].includes(a.submissions[sid]?.status)) return;
    a.submissions[sid] = { status: 'submitted', date: day };
    n++;
  });
  return n;
}
