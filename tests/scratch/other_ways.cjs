/* The same project written in another way must never count as wrong. Projects made by chance are the solution; the student has
   the same with other names, own blocks, “set y to y + 5” instead of “change y by 5”, more figures …
   node other_ways.cjs [first number] [how many] */
const J = require('./runner.cjs');
const { byChance } = require('./programs.cjs');
let s = +process.argv[2] || 1;
const rnd = n => {
  s = (s * 1103515245 + 12345) & 0x7fffffff;
  return (s >> 8) % n;
};
let nn = 0;
const nid = () => 'n' + ++nn;
const each = (p, f) => p.targets.forEach(t => Object.entries(t.blocks).forEach(([id, b]) => f(t, id, b)));
const insertAfter = (t, id, b) => {
  const k = nid();
  t.blocks[k] = { next: t.blocks[id].next, parent: id, inputs: {}, fields: {}, shadow: false, topLevel: false, ...b };
  t.blocks[id].next = k;
  return k;
};
const T = {
  rename(p) {
    const m = { A: 'Figur1', B: 'Zweite' };
    p.targets.forEach(t => {
      if (m[t.name]) t.name = m[t.name];
    });
    each(p, (t, id, b) => {
      for (const f of Object.values(b.fields || {})) if (m[f[0]]) f[0] = m[f[0]];
    });
  },
  noop(p) {
    each(p, (t, id, b) => {
      if (
        !b.shadow &&
        /^(motion|looks)_/.test(b.opcode) &&
        !/position|direction$|size$|numbername|menu|costume$|backdrops$/.test(b.opcode) &&
        !rnd(3) &&
        (b.next || !0) &&
        b.opcode !== 'x'
      )
        insertAfter(t, id, { opcode: 'sound_cleareffects' });
    });
  },
  sety(p) {
    each(p, (t, id, b) => {
      const m = {
        motion_changeyby: ['motion_sety', 'DY', 'Y', 'motion_yposition'],
        motion_changexby: ['motion_setx', 'DX', 'X', 'motion_xposition'],
      }[b.opcode];
      if (!m || t.isStage) return;
      const add = nid(),
        pos = nid();
      t.blocks[pos] = { opcode: m[3], next: null, parent: add, inputs: {}, fields: {}, shadow: false, topLevel: false };
      const old = b.inputs[m[1]];
      t.blocks[add] = {
        opcode: 'operator_add',
        next: null,
        parent: id,
        inputs: { NUM1: [2, pos], NUM2: old },
        fields: {},
        shadow: false,
        topLevel: false,
      };
      b.opcode = m[0];
      b.inputs = { [m[2]]: [2, add] };
    });
  },
  other(p) {
    const o = JSON.parse(JSON.stringify(p.targets[1]));
    o.name = 'Wolke';
    o.blocks = {};
    o.x = 200;
    o.y = 150;
    o.layerOrder = 9;
    o.costumes.forEach((c, i) => {
      c.assetId = 'wolke' + i;
      c.shape = J.srBoxShape(20, 10);
    });
    p.targets.push(o);
  },
  block(p) {
    p.targets.forEach(t => {
      for (const [id, b] of Object.entries(t.blocks)) {
        if (!b.topLevel || !b.next || !/^event_when|^control_start/.test(b.opcode) || rnd(2)) continue;
        const code = 'mach ' + nid(),
          def = nid(),
          pr = nid(),
          call = nid();
        t.blocks[def] = {
          opcode: 'procedures_definition',
          next: b.next,
          parent: null,
          inputs: { custom_block: [1, pr] },
          fields: {},
          shadow: false,
          topLevel: true,
          x: 0,
          y: 0,
        };
        t.blocks[pr] = {
          opcode: 'procedures_prototype',
          next: null,
          parent: def,
          inputs: {},
          fields: {},
          shadow: true,
          topLevel: false,
          mutation: { proccode: code, argumentids: '[]', argumentnames: '[]', argumentdefaults: '[]', warp: 'false' },
        };
        t.blocks[call] = {
          opcode: 'procedures_call',
          next: null,
          parent: id,
          inputs: {},
          fields: {},
          shadow: false,
          topLevel: false,
          mutation: { proccode: code, argumentids: '[]', warp: 'false' },
        };
        b.next = call;
      }
    });
  },
  say(p) {
    each(p, (t, id, b) => {
      if (b.opcode !== 'looks_sayforsecs') return;
      const m = b.inputs.MESSAGE,
        sec = b.inputs.SECS;
      b.opcode = 'looks_say';
      b.inputs = { MESSAGE: m };
      const w = insertAfter(t, id, { opcode: 'control_wait', inputs: { DURATION: sec } });
      insertAfter(t, w, { opcode: 'looks_say', inputs: { MESSAGE: [1, [10, '']] } });
    });
  },
};
const names = Object.keys(T);
const from = +process.argv[2] || 1,
  many = +process.argv[3] || 150;
let wrong = 0,
  checks = 0;
for (let i = from; i < from + many; i++) {
  const p = byChance(i);
  const q = JSON.parse(JSON.stringify(p));
  q.targets.forEach((t, a) => t.costumes.forEach((c, b) => (c.shape = p.targets[a].costumes[b].shape)));
  const sol = new Map([['x', J.skReady(p)]]),
    list = J.skSuggest(sol, []);
  const ways = names.filter(() => rnd(2));
  ways.forEach(k => T[k](q));
  const stu = new Map([['x', J.skReady(q, p)]]);
  for (const c of list) {
    checks++;
    const r = J.skCheck(c, sol, stu);
    if (!['fail', 'missing', 'sol'].includes(r.st)) continue;
    wrong++;
    console.log(`WRONG ${i} ${ways} ${JSON.stringify(c)} → ${r.st} ${r.got.join(' ')}`);
  }
}
console.log(`${checks} checks of ${many} projects, ${wrong} wrong`);
process.exit(wrong ? 1 : 0);
