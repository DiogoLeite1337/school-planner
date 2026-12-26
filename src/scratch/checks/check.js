/* Scratch checks, step 3: one check for one student. The result says what is certainly right and where the teacher has to look:
     pass · near (it happens, but not quite so) · start (it happens, but after another click or key) · always (also without it)
     name (another figure does it) · random · hand (the planner does not know something) · fail · missing · sol
   → { st, got, who, start, unsure } */
const SK_SETS = ['place', 'size', 'value', 'show', 'hide']; // what a project sets by itself when the flag is clicked

/* the figure of the check in this project: same name, same costume, the only one, nearly the same name → { name, sure } or null */
function skFigure(project, solution, name) {
  const stage = project.targets.find(x => x.isStage),
    want = solution.targets.find(x => !x.isStage && x.name === name);
  if (!name) return { name: stage?.name ?? 'Stage', sure: true };
  const figs = project.targets.filter(x => !x.isStage),
    by = f => {
      const l = figs.filter(f);
      return l.length === 1 ? l[0] : null;
    };
  const same = by(x => x.name === name) || by(x => skLoose(x.name) === skLoose(name));
  if (same) return { name: same.name, sure: true };
  const looks = tg => new Set((tg.costumes || []).map(c => c.assetId)),
    mine = want ? looks(want) : new Set();
  const like = by(x => [...looks(x)].some(a => mine.has(a))),
    alone = figs.length === 1 && solution.targets.length === 2 ? figs[0] : null;
  if (like || alone) return { name: (like || alone).name, sure: true };
  const close = figs
    .map(x => [lev(skLoose(x.name), skLoose(name)), x])
    .filter(([d]) => d <= Math.max(1, Math.floor(skLoose(name).length / 4)))
    .sort((a, b) => a[0] - b[0])[0];
  return close ? { name: close[1].name, sure: true } : null;
}

/* a project ready for the checks; names of figures in the checks are those of the solution */
function skReady(project, solution = project) {
  return new SkFilms(project, name => skFigure(project, solution, name)?.name ?? name);
}

const skSeeds = film => (film.player.uses.has('random') ? [1, 2, 3] : [1]);

/* how long to watch, whatever was typed in */
const skWatchSecs = c => Math.max(0.1, +c.secsWatch || 6);

/* the fact in one way of starting, for one figure → { st, got } */
function skSee(films, c, who, start = c.start) {
  const fact = SK_FACTS[c.what],
    kind = start.split(':')[0],
    answers = c.answer ? [c.answer] : [];
  const once = (o, secs) => {
    const film = films.get(start, { answers, ...o }),
      base = ['flag', 'open'].includes(kind) || c.what === 'there' ? null : films.get(start, { answers, ...o, act: false });
    const v = new SkView(film, base, who, secs);
    /* does it also happen without the click or key? */
    if (base && c.what !== 'stops' && fact.see(c, new SkView(base, null, who, secs)) === true)
      return { st: 'always', got: ['always'], film };
    const x = fact.see(c, v);
    return x === true ? { st: 'pass', film } : { ...x, film };
  };
  const secs = skWatchSecs(c);
  const run = o => {
    const first = once(o, secs);
    if (first.st === 'pass' || !fact.slow || first.film.doubt) return first;
    const long = once(o, c.dir === 'sides' || c.dir === 'updown' || c.what === 'upright' ? 90 : Math.min(90, secs * 3)); // slower than the solution is not wrong
    return long.st === 'pass' || long.got[0] === 'onItsWay' ? long : first;
  };
  const all = o => {
    const a = run(o),
      list = skSeeds(a.film).map(seed => (seed === 1 ? a : run({ ...o, seed })));
    if (list.every(x => x.st === a.st)) return a;
    return { st: 'random', got: ['random'], film: a.film };
  };
  if (kind !== 'flag' || !SK_SETS.includes(c.what) || c.area) return all({});
  const set = all({ moved: c.what === 'show' || c.what === 'hide' ? 'look' : true });
  if (set.st === 'pass') return set;
  const as = all({});
  if (as.st === 'pass') return { st: 'near', got: ['savedSo'], film: set.film };
  /* does the project put it somewhere at all? */
  const [a, b] = [as.film.fig(who, 1), set.film.fig(who, 1)];
  return c.what === 'place' && (a.x !== b.x || a.y !== b.y) ? { ...as, got: ['notPlaced'] } : as;
}

/* other ways to start that this project reacts to */
function skOtherStarts(project, start) {
  const out = new Set(['flag']);
  for (const tg of project.targets)
    for (const b of Object.values(tg.blocks || {})) {
      if (b?.opcode === 'event_whenthisspriteclicked') out.add('click:' + tg.name);
      if (b?.opcode === 'event_whenstageclicked') out.add('stage');
      const key = b?.opcode === 'event_whenkeypressed' || b?.opcode === 'sensing_keyoptions' ? b.fields?.KEY_OPTION?.[0] : '';
      if (key) out.add((b.opcode === 'sensing_keyoptions' ? 'hold:' : 'key:') + (key === 'any' ? 'space' : key));
    }
  out.delete(start);
  const [kind, value] = start.split(':');
  if (kind === 'key') out.delete('hold:' + value);
  return [...out];
}

/* the exercise a check belongs to; the only one when the file of the solution got another name */
const skExercise = (c, sol) => sol.get(c.ex) || (sol.size === 1 ? [...sol.values()][0] : null);

/* what the solution itself does with a check: 'pass', or why the check cannot be used */
function skSolutionDoes(c, sol) {
  const exam = skExercise(c, sol);
  if (!exam) return { st: 'sol', got: ['noExercise', c.ex] };
  if (c.what === 'block') return c.need?.length || c.not?.length ? skBlocks(c, exam.project) : { st: 'sol', got: ['nothingChosen'] };
  if (!SK_FACTS[c.what]) return { st: 'sol', got: ['nothingChosen'] };
  const who = c.who || exam.project.targets.find(x => x.isStage)?.name;
  if (!exam.project.targets.some(x => x.name === who)) return { st: 'sol', got: ['noFigure', c.who] };
  const x = skSee(exam, c, who);
  return { st: x.st, got: x.got || [] };
}

function skCheck(c, sol, stu) {
  const exam = skExercise(c, sol);
  if (skSolutionDoes(c, sol).st !== 'pass') return { st: 'sol', got: [], cases: [] };
  const mine = stu.get([...sol].find(x => x[1] === exam)[0]);
  if (!mine) return { st: 'missing', got: ['noFile', c.ex], cases: [] };
  if (c.what === 'block') return { ...skBlocks(c, mine.project), cases: [] };
  const fig = skFigure(mine.project, exam.project, c.who),
    tell = (x, more = {}) => ({
      st: x.st,
      got: x.got || [],
      who: more.who ?? fig?.name,
      start: more.start,
      cases: [],
      doubt: x.film?.doubt || '',
    });
  let x = null;
  if (fig) {
    x = skSee(mine, c, fig.name);
    if (x.st === 'pass') return skTrust(tell(x));
  }
  /* another figure does it, or it starts in another way */
  const taken = new Set(
      exam.project.targets.filter(t => !t.isStage && t.name !== c.who).map(t => skFigure(mine.project, exam.project, t.name)?.name),
    ),
    others = mine.project.targets.filter(t => !t.isStage && t.name !== fig?.name && !taken.has(t.name));
  if (c.who && !SK_FACTS[c.what].any && x?.st !== 'near')
    for (const o of others)
      if (skSee(mine, c, o.name).st === 'pass') return skTrust({ ...tell({ st: 'name' }, { who: o.name }), got: ['otherFigure', o.name] });
  if (fig && (x.st === 'fail' || x.got?.[0] === 'neverTurns') && c.start !== 'open')
    for (const start of skOtherStarts(mine.project, c.start)) {
      if (c.what === 'reacts' && skOtherStarts(exam.project, c.start).includes(start)) continue; // that one belongs to something else
      if (skSee(mine, c, fig.name, start).st === 'pass')
        return skTrust({ ...tell({ st: 'start' }, { start }), got: ['otherStart', start] });
    }
  /* with other figures there it could be one of them under another name */
  if (!fig) return { st: others.length ? 'hand' : 'missing', got: ['noFigure', c.who], cases: [] };
  return skTrust(tell(x));
}

/* a block that the planner cannot play, the mouse, the clock …: then it does not say that something is wrong */
function skTrust(r) {
  if (!r.doubt || r.st === 'pass' || r.st === 'hand') return r;
  return { ...r, st: 'hand', seen: r.got, got: ['doubt', r.doubt] };
}

/* ---------- blocks, only when the test asks for one ---------- */
/* the blocks that can run: below a start block, and in own blocks that are used */
function skUsed(project) {
  const out = new Map(); // opcode → how often
  for (const tg of project.targets) {
    const all = tg.blocks || {},
      seen = new Set(),
      calls = [];
    const walk = id => {
      while (id && all[id] && !seen.has(id)) {
        seen.add(id);
        const b = all[id];
        out.set(b.opcode, (out.get(b.opcode) || 0) + 1);
        if (b.opcode === 'procedures_call') calls.push(b.mutation?.proccode);
        for (const inp of Object.values(b.inputs || {})) for (const x of inp.slice(1)) if (typeof x === 'string') walk(x);
        id = b.next;
      }
    };
    const tops = Object.entries(all).filter(([, b]) => b?.topLevel && !b.shadow);
    tops.filter(([, b]) => /^(event_when|control_start_as_clone)/.test(b.opcode)).forEach(([id]) => walk(id));
    while (calls.length) {
      const code = calls.pop();
      tops
        .filter(([, b]) => b.opcode === 'procedures_definition' && all[sbPayload(b.inputs?.custom_block)]?.mutation?.proccode === code)
        .forEach(([id]) => walk(id));
    }
  }
  return out;
}

function skBlocks(c, project) {
  const used = skUsed(project),
    lack = (c.need || []).find(op => !used.has(op)),
    extra = (c.not || []).find(op => used.has(op));
  if (lack) {
    const loose = project.targets.some(tg => Object.values(tg.blocks || {}).some(b => b?.opcode === lack));
    return { st: 'fail', got: [loose ? 'blockLoose' : 'noBlock', lack] };
  }
  return extra ? { st: 'fail', got: ['blockUsed', extra] } : { st: 'pass', got: [] };
}
