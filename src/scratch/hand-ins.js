/* Scratch hand-ins in the code review: one student has one project (.sb3) per exercise. */
const isSb3 = name => /\.sb3$/i.test(name) && !isJunkPath(name);

/* does this file have Scratch projects (and no program in another language)? */
async function hasScratch(blob, name) {
  if (/\.sb3$/i.test(name)) return true;
  if (!/\.zip$/i.test(name)) return false;
  const names = zipList(await blob.arrayBuffer()).filter(e => !e.dir).map(e => e.name); // prettier-ignore
  return names.some(isSb3) && !names.some(n => /\.(umz|java)$/i.test(n));
}

/* all .sb3 of a file: [{ name: path in the zip, data }] */
async function sb3Files(blob, name) {
  const u8 = new Uint8Array(await blob.arrayBuffer());
  if (/\.sb3$/i.test(name)) return [{ name, data: async () => u8 }];
  return zipList(u8).filter(e => !e.dir && isSb3(e.name)).map(e => ({ name: e.name, data: () => zipRead(e) })); // prettier-ignore
}

let skUrls = []; // pictures of the open review
function skForgetPictures() {
  skUrls.splice(0).forEach(u => URL.revokeObjectURL(u));
  srShapes.clear();
  sgPics.clear();
}

async function readSb3(e, urls = skUrls) {
  const f = { path: e.name, name: e.name.split('/').pop(), text: '', src: { umz: null, entry: e.name } };
  const data = await e.data();
  f.hash = await sbFingerprint(data);
  try {
    f.project = await srReadShapes(await sbRead(data, urls));
  } catch (err) {
    f.error = errMsg(err);
  }
  return f;
}

/* Without folders the student is in the name of the file: Der_Vogel_Lea_Muller.sb3 and Die_Rakete_Lea_Muller.sb3 belong
   together. The class list says who is meant; without one the words that several files share at the end. */
function skByName(files, classId) {
  const base = f => f.name.split('/').pop().replace(/\.sb3$/i, ''), // prettier-ignore
    sts = studentsOf(classId),
    map = new Map();
  const put = (k, f) => map.set(k, [...(map.get(k) || []), f]);
  const end = f => base(f).split(/[\s_.-]+/).filter(w => w && !/^\(?\d+\)?$/.test(w)).slice(-2).join(' '); // prettier-ignore
  const ends = files.map(end);
  const ids = sts.length ? matchFolders(files.map(f => base(f).replace(/[_.-]+/g, ' ')), sts) : []; // prettier-ignore
  files.forEach((f, i) => {
    if (ids[i]) put(studentOf(ids[i]).name, f);
    else put(ends.filter(e => e === ends[i]).length > 1 ? ends[i] : base(f), f);
  });
  return map;
}

/* the starter project of the teacher: the same file at half of the class or more */
function skStarter(projects) {
  const who = new Map();
  projects.forEach(p => new Set(p.files.map(f => f.hash)).forEach(h => who.set(h, (who.get(h) || 0) + 1)));
  return new Set([...who].filter(([, n]) => n >= 3 && n * 2 >= projects.length).map(([h]) => h));
}

async function readScratchProjects(blob, name, level, classId) {
  const all = await sb3Files(blob, name),
    flat = all.every(e => e.name.split('/').length === all[0].name.split('/').length) && new Set(all.map(e => e.name.split('/').slice(0, -1).join('/'))).size === 1; // prettier-ignore
  const L = flat ? 1 : projectLevel(all, level || 'auto', classId),
    map = flat ? skByName(all, classId) : byProject(all, L);
  const projects = [];
  for (const [pname, list] of map) {
    const files = [];
    for (const e of list) files.push(await readSb3(e));
    files.sort((a, b) => a.path.localeCompare(b.path, undefined, { numeric: true, sensitivity: 'base' }));
    projects.push({ name: pname, files });
  }
  projects.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  const start = skStarter(projects);
  for (const p of projects) {
    const seen = new Set();
    p.starter = p.files.filter(f => start.has(f.hash));
    /* the same file twice counts once; the unchanged starter project is not a hand-in */
    p.files = p.files.filter(f => !start.has(f.hash) && !seen.has(f.hash) && seen.add(f.hash));
  }
  return { level: L, projects };
}

/* ---------- which project is which exercise? ---------- */
const skExName = f => f.name.replace(/\.sb3$/i, '');

/* 0 … 2: blocks, figures and the name in common */
function skAlike(file, sol) {
  const figs = p => new Set(p.targets.filter(x => !x.isStage).flatMap(x => [skLoose(x.name), ...(x.costumes || []).map(c => c.assetId)]));
  const mine = figs(file.project),
    his = [...figs(sol.project)];
  const nums = s => (s.match(/\d+/g) || []).join('-'),
    words = skExWords(skExName(sol)),
    own = normName(file.path.split('/').slice(-2).join(' ')).split(' ');
  return (
    sbShared(file.project, sol.project) * 0.7 +
    (his.length ? his.filter(x => mine.has(x)).length / his.length : 0) * 0.5 +
    (words.length && words.some(w => own.includes(w)) ? 0.8 : 0) +
    (nums(sol.name) && nums(sol.name) === nums(file.name) ? 0.3 : 0)
  );
}

/* → Map: name of the exercise → { file, more: [other files that fit as well] }; r.pairs = chosen by hand */
function skPairs(r, p, files = filesIn(r, p)) {
  const sols = (CR.solFiles || []).filter(f => f.project),
    mine = files.filter(f => f.project),
    out = new Map(),
    free = new Set(mine);
  const put = (sol, f) => {
    if (out.has(sol)) out.get(sol).more.push(f);
    else out.set(sol, { file: f, more: [] });
    free.delete(f);
  };
  mine.forEach(f => {
    const own = r.pairs?.[skipKey(p, f)],
      chosen = sols.find(s => skExName(s) === own);
    if (chosen) put(chosen, f);
    else if (own === '-') free.delete(f); // belongs to none
  });
  const all = sols.flatMap(sol => [...free].map(f => ({ sol, f, v: sols.length === 1 ? 1 + skAlike(f, sol) : skAlike(f, sol) })));
  all.sort((a, b) => b.v - a.v);
  all.forEach(x => free.has(x.f) && !out.has(x.sol) && x.v > 0.25 && put(x.sol, x.f));
  all.forEach(x => free.has(x.f) && x.v > 0.6 && put(x.sol, x.f)); // a second file for the same exercise
  return new Map(sols.map(s => [skExName(s), out.get(s) || null]));
}

/* the exercise a file was taken for, '' = none */
function skExerciseOf(r, p, file) {
  for (const [ex, x] of skPairs(r, p)) if (x && (x.file === file || x.more.includes(file))) return ex;
  return '';
}

/* ---------- copies ---------- */
/* Every block gets a random number when it is put down. The same numbers in two projects mean that one is a copy of the other
   (or of a third one). Numbers of the starter project, of the solution, and those that many have do not count. */
function skCopies(projects, solFiles) {
  const ids = f => (f.project ? f.project.targets.flatMap(tg => Object.keys(tg.blocks || {})) : []),
    known = new Set([...solFiles, ...projects.flatMap(p => p.starter)].flatMap(ids)),
    own = projects.map(p => new Set(p.files.flatMap(ids).filter(k => !known.has(k)))),
    count = new Map();
  own.forEach(s => s.forEach(k => count.set(k, (count.get(k) || 0) + 1)));
  const many = Math.max(3, projects.length / 3);
  return own.map((a, i) => {
    const mine = [...a].filter(k => count.get(k) <= many);
    let best = { j: -1, n: 0 };
    own.forEach((b, j) => {
      const n = j === i ? 0 : mine.filter(k => b.has(k)).length;
      if (n > best.n) best = { j, n };
    });
    const v = a.size ? best.n / a.size : 0;
    return { j: best.j, v, n: best.n, flag: best.n >= 6 && v >= 0.3, same: a.size > 0 && best.n === a.size, median: 0 };
  });
}

async function openScratchReview(r, blob) {
  skForgetPictures();
  const { level, projects } = await readScratchProjects(blob, r.fileName, r.level, r.classId),
    sb = r.solutionFileId && (await getBlob(r.solutionFileId)),
    solFiles = [];
  if (sb) for (const e of await sb3Files(sb, r.solutionName || 'solution.zip')) solFiles.push(await readSb3(e));
  return { level, projects, solFiles };
}
