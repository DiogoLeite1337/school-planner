/* Runs the checks for the whole class, a little at a time so that the page stays alive, and keeps the results as long as the
   hand-ins are open. What was changed (one check, one student's files) is run again, nothing else. */

const ckHasSolution = () => !!CR?.solFiles?.some(f => f.project || extOf(f.name) === 'java');

/* Java and Scratch are checked in different ways; everything around it is the same */
const ckScratch = () => reviewOf(CR?.id)?.kind === 'scratch';

const ckOn = r => !!r.checks?.length && ckHasSolution();

const ckStore = () => (CR.ck ||= { programs: new Map(), results: new Map(), busy: false });

/* A file that the planner cannot digest is a mistake of the planner, not of the student: his checks say “look yourself” and the
   others go on */
function ckSafe(make) {
  try {
    return make();
  } catch (e) {
    console.error(e);
    return Object.assign(ckScratch() ? new Map() : ckProgram([]), { failed: errMsg(e) });
  }
}

function ckSolution() {
  const c = ckStore(),
    files = CR.solFiles || [];
  return (c.sol ||= ckSafe(() => (ckScratch() ? skSolutions(files) : ckProgram(files))));
}

/* the program of a student: the files that count (Files…) */
function ckStudent(r, p) {
  const files = filesIn(r, p),
    key = files.map(f => `${f.path} ${r.pairs?.[skipKey(p, f)] || ''}`).join('\n'),
    c = ckStore(),
    had = c.programs.get(p.name);
  if (had?.key === key) return had.g;
  const g = ckSafe(() => (ckScratch() ? skHandIn(r, p, files) : ckProgram(files, new Set((CR.sol || []).map(x => x.name)))));
  c.programs.set(p.name, { key, g });
  c.results.delete(p.name);
  return g;
}

/* what a result depends on: not the title and not the line of the barème */
const ckKey = ({ id, title, crit, rule, ...c }) =>
  JSON.stringify(
    Object.entries(c)
      .filter(([, v]) => v != null && v !== '')
      .sort(),
  );

/* → the result, or undefined when it was not run yet */
function ckResult(r, p, check) {
  ckStudent(r, p);
  return ckStore().results.get(p.name)?.get(ckKey(check));
}

function ckMake(r, p, check) {
  const g = ckStudent(r, p),
    all = ckStore().results;
  if (!all.has(p.name)) all.set(p.name, new Map());
  let res = { st: 'hand', what: g.failed, cases: [] };
  if (!g.failed)
    try {
      res = (ckScratch() ? skCheck : ckCheck)(check, ckSolution(), g);
    } catch (e) {
      console.error(e);
      res.what = errMsg(e);
    }
  if (ckScratch()) skTidy(p.name, g);
  all.get(p.name).set(ckKey(check), res);
  return res;
}

/* { id: result } for one student; null while one is missing */
function ckResults(r, p) {
  const out = {};
  for (const c of r.checks || []) {
    const x = ckResult(r, p, c);
    if (!x) return null;
    out[c.id] = x;
  }
  return out;
}

const ckOpen = r => {
  const first = CR.projects.filter(p => p.name === crSel);
  return [...first, ...CR.projects.filter(p => p.name !== crSel)].flatMap(p => r.checks.filter(c => !ckResult(r, p, c)).map(c => [p, c]));
};

/* runs what is missing; draw(left, all) after every piece, with left = 0 at the end */
function ckWork(r, draw) {
  const store = ckStore();
  store.draw = draw;
  if (store.busy) return;
  const first = ckOpen(r);
  if (!first.length) return;
  store.busy = true;
  let all = first.length;
  const step = () => {
    if (!CR || CR.ck !== store || CR.id !== r.id) return; // another review was opened
    const end = performance.now() + 30,
      todo = ckOpen(r);
    all = Math.max(all, todo.length);
    let n = 0;
    while (n < todo.length && (!n || performance.now() < end)) ckMake(r, ...todo[n++]);
    const left = todo.length - n;
    if (left) setTimeout(step, 0);
    else store.busy = false;
    store.draw(left, all);
  };
  setTimeout(step, 0);
}

/* checks without a line of the barème get the one their words speak about: after the test was chosen or its barème was written.
   Lines chosen by hand stay. → number of checks that have a line now and had none before */
function ckLinkAll(r) {
  const crit = reviewCriteria(r),
    has = c => crit.some(b => b.id === c.crit);
  if (!crit.length || !ckHasSolution() || !r.checks?.length) return 0;
  const sol = ckSolution(),
    open = r.checks.filter(c => !has(c)),
    kept = r.checks.filter(has);
  if (sol.failed || !open.length) return 0;
  let now;
  if (ckScratch()) {
    const taken = new Set(kept.map(ckKey));
    now = skLink(
      open.map(c => ({ ...c, crit: '', rule: '' })),
      crit,
      [...sol.keys()],
    ).filter(c => has(c) && !taken.has(ckKey(c)));
    const done = new Set(now.map(ckKey));
    now.push(...open.filter(c => !done.has(ckKey(c))));
  } else {
    const names = [...sol.p.classes.keys()],
      line = c => {
        const m = c.kind === 'run' && ckAbout(c, sol);
        return c.kind === 'has' || m ? ckFindLine({ ...c, about: m ? ckMemberName(m) : '' }, crit, names) : {};
      };
    now = open.map(c => ({ ...c, crit: '', rule: '', ...line(c) }));
    /* attributes are only suggested when the barème speaks about them */
    for (const cls of sol.p.classes.values()) {
      const c = {
          id: uid(),
          kind: 'has',
          cls: cls.name,
          what: 'attrs',
          title: t('Attributes of {c}', { c: cls.name }),
          crit: '',
          rule: '',
        },
        l = cls.kind === 'class' && cls.ast.fields.length && ckFindLine(c, crit, names);
      if (l?.crit && ![...kept, ...now].some(x => ckKey(x) === ckKey(c))) now.push({ ...c, ...l });
    }
  }
  r.checks = [...kept, ...now];
  return now.filter(has).length;
}

/* ---------- points ---------- */
/* what the checks propose for one line of the barème of one student, or null */
function ckLine(r, p, b) {
  const res = ckOn(r) && ckResults(r, p);
  return res ? ckPropose(b, r.checks, res) : null;
}

/* everything that is certainly right and has no points yet: [{ p, st, b, state, points }] */
function ckClear(r, projects = CR.projects) {
  return projects.flatMap(p => {
    const st = projState(r, p.name);
    return reviewCriteria(r).flatMap(b => {
      if (hasPoints(st.crit?.[b.id])) return [];
      const x = ckLine(r, p, b);
      return x?.clear && x.state ? [{ p, st, b, state: x.state, points: x.points }] : [];
    });
  });
}

/* the points of a check are marked (1 = certain, 2 = estimated: estimate.js) until the teacher changes them himself */
function ckTakePoints(r, st, b, state) {
  setReviewCrit(r, st, b, state);
  (st.auto ||= {})[b.id] = 1;
}

function ckOwnPoints(st, b) {
  if (!st.auto) return;
  delete st.auto[b.id];
  if (!Object.keys(st.auto).length) delete st.auto;
}

/* points came from a check that is not right any more (check, solution or files were changed) */
const ckStale = (r, p, b) => {
  const st = projState(r, p.name),
    x = st.auto?.[b.id] === 1 && hasPoints(st.crit?.[b.id]) ? ckLine(r, p, b) : null;
  return !!x && !(x.clear && x.points === +st.crit[b.id]);
};
