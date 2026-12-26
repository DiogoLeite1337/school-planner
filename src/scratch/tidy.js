/* Scratch: a project as everything else expects it. A damaged or hand-made project.json would otherwise stop a page or a check
   somewhere: here every figure gets its lists, every block its parts, and a block stands in one place only (no circles).
   A project that Scratch has saved itself is not changed. */
const sbObj = x => (x && typeof x === 'object' && !Array.isArray(x) ? x : {});
const sbNum = (x, or) => (Number.isFinite(x) ? x : or);
const sbPlain = v => (['string', 'number', 'boolean'].includes(typeof v) ? v : '');

/* { id: [name, value] } of variables and lists */
const sbNamed = (x, value) =>
  Object.fromEntries(
    Object.entries(sbObj(x))
      .filter(([, v]) => Array.isArray(v))
      .map(([id, v]) => [id, [String(v[0] ?? ''), value(v[1]), ...v.slice(2)]]),
  );

/* a value inside a block: [4 … 13, value, …] */
const sbIsLiteral = p => Array.isArray(p) && Number.isInteger(p[0]) && p[0] >= 4 && p[0] <= 13;

function sbTidyBlock(b, blocks) {
  b.opcode = String(b.opcode);
  const there = p => (typeof p === 'string' && Object.hasOwn(blocks, p) ? p : null);
  b.next = there(b.next);
  b.shadow = b.shadow === true;
  b.inputs = Object.fromEntries(
    Object.entries(sbObj(b.inputs))
      .filter(([, i]) => Array.isArray(i))
      .map(([k, i]) => [k, [i[0], ...i.slice(1, 3).map(p => (sbIsLiteral(p) ? [p[0], sbPlain(p[1]), ...p.slice(2)] : there(p)))]]),
  );
  b.fields = Object.fromEntries(
    Object.entries(sbObj(b.fields)).map(([k, f]) => [k, Array.isArray(f) ? [f[0] == null ? f[0] : sbPlain(f[0]), typeof f[1] === 'string' ? f[1] : null] : [sbPlain(f)]]), // prettier-ignore
  );
  if (b.mutation) b.mutation = sbObj(b.mutation);
}

/* follows every script once: a block that is met again (a circle, the same block in two places) is cut off there */
function sbTidyScripts(blocks) {
  const all = Object.entries(blocks).filter(([, b]) => !Array.isArray(b)),
    used = new Set(),
    named = new Set(
      all.flatMap(([, b]) => [b.next, ...Object.values(b.inputs).flatMap(i => i.slice(1))]).filter(x => typeof x === 'string'),
    );
  const walk = top => {
    const wait = [top];
    used.add(top);
    const take = (id, parent) => {
      if (id == null || used.has(id)) return null;
      used.add(id);
      if (!Array.isArray(blocks[id])) blocks[id].parent = parent;
      wait.push(id);
      return id;
    };
    while (wait.length) {
      const id = wait.pop(),
        b = blocks[id];
      if (Array.isArray(b)) continue;
      for (const i of Object.values(b.inputs)) for (let k = 1; k < i.length; k++) if (typeof i[k] === 'string') i[k] = take(i[k], id);
      b.next = take(b.next, id);
    }
  };
  const tops = all.filter(([, b]) => b.topLevel === true).map(([id]) => id);
  for (const id of [...tops.filter(id => !named.has(id)), ...tops.filter(id => named.has(id))])
    if (used.has(id)) {
      if (!blocks[id].shadow) blocks[id].topLevel = false;
    } else walk(id);
  /* what belongs to no script: in a sound project only leftovers that nobody sees */
  for (const [id, b] of all)
    if (!used.has(id) && !named.has(id) && !b.shadow) {
      b.topLevel = true;
      b.parent = null;
      walk(id);
    }
  for (const [id, b] of all)
    if (!used.has(id)) {
      b.next = null;
      b.inputs = {};
    }
}

function sbTidyTarget(tg, i) {
  tg.name = String(tg.name || `Figur ${i}`);
  tg.costumes = (Array.isArray(tg.costumes) ? tg.costumes : [])
    .filter(c => c && typeof c === 'object')
    .map(c => ({ ...c, name: String(c.name ?? '') }));
  if (!(tg.currentCostume >= 0 && tg.currentCostume < tg.costumes.length)) tg.currentCostume = 0;
  tg.variables = sbNamed(tg.variables, sbPlain);
  tg.lists = sbNamed(tg.lists, v => (Array.isArray(v) ? v.map(sbPlain) : []));
  tg.broadcasts = sbObj(tg.broadcasts);
  tg.sounds = (Array.isArray(tg.sounds) ? tg.sounds : []).filter(x => x && typeof x === 'object');
  tg.volume = sbNum(tg.volume, 100);
  if (!tg.isStage)
    Object.assign(tg, { x: sbNum(tg.x, 0), y: sbNum(tg.y, 0), size: sbNum(tg.size, 100), direction: sbNum(tg.direction, 90) });
  tg.blocks = Object.fromEntries(
    Object.entries(sbObj(tg.blocks)).filter(([, b]) => sbIsLiteral(b) || (b && !Array.isArray(b) && typeof b === 'object' && b.opcode)),
  );
  Object.values(tg.blocks).forEach(b => !Array.isArray(b) && sbTidyBlock(b, tg.blocks));
  sbTidyScripts(tg.blocks);
}

function sbTidy(project) {
  let list = project.targets.filter(tg => tg && typeof tg === 'object' && !Array.isArray(tg));
  const stage = list.find(tg => tg.isStage) || { isStage: true, name: 'Stage' };
  list = [stage, ...list.filter(tg => tg !== stage)];
  list.forEach((tg, i) => {
    tg.isStage = tg === stage;
    sbTidyTarget(tg, i);
  });
  project.targets = list;
  project.monitors = (Array.isArray(project.monitors) ? project.monitors : []).filter(m => m && typeof m === 'object');
  return project;
}
