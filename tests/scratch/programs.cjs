/* Scratch projects for comparing the runner of the planner with the real Scratch: built by hand (short notation)
   and by chance (the same number always gives the same project).

   A script is a list of blocks: [opcode, { inputs }, { fields }, [blocks inside], [blocks after “else”], mutation] */
const J = require('./runner.cjs');
let state = 1;
let n = 0;
function build(scripts) {
  const blocks = {};
  const add = (list, parent) => {
    let first = null,
      prev = null;
    for (const [op, inp = {}, f = {}, s1, s2, mut] of list) {
      const id = 'b' + ++n;
      const b = {
        opcode: op,
        next: null,
        parent: prev || parent,
        inputs: {},
        fields: {},
        shadow: /menu|keyoptions$|looks_costume$|looks_backdrops$/.test(op) && !/numbername/.test(op),
        topLevel: false,
      };
      blocks[id] = b;
      for (const k in inp) {
        const v = inp[k];
        if (Array.isArray(v) && typeof v[0] === 'string' && v[0].includes('_')) {
          const c = add([v], id);
          b.inputs[k] = [2, c];
        } else if (Array.isArray(v)) b.inputs[k] = [1, v];
        else b.inputs[k] = [1, [10, String(v)]];
      }
      for (const k in f) b.fields[k] = Array.isArray(f[k]) ? f[k] : [f[k], null];
      if (s1) b.inputs.SUBSTACK = [2, add(s1, id)];
      if (s2) b.inputs.SUBSTACK2 = [2, add(s2, id)];
      if (mut) b.mutation = mut;
      if (prev) blocks[prev].next = id;
      else first = id;
      prev = id;
    }
    return first;
  };
  for (const s of scripts) {
    const id = add(s, null);
    blocks[id].topLevel = true;
    blocks[id].x = 0;
    blocks[id].y = 0;
  }
  return blocks;
}
const hex = s => Buffer.from(s).toString('hex').padEnd(32, '0').slice(0, 32);
const cost = (name, w, h) => ({
  name,
  assetId: hex(name),
  md5ext: hex(name) + '.svg',
  dataFormat: 'svg',
  rotationCenterX: w / 2,
  rotationCenterY: h / 2,
  shape: J.srBoxShape(w, h),
});
const proj = (sprites, vars = {}) => ({
  targets: [
    {
      isStage: true,
      name: 'Stage',
      variables: vars,
      lists: { l1: ['liste', []] },
      broadcasts: { m1: 'los' },
      blocks: build(sprites.stage || []),
      comments: {},
      currentCostume: 0,
      costumes: [cost('h1', 480, 360), cost('h2', 480, 360)],
      sounds: [],
      volume: 100,
      layerOrder: 0,
      tempo: 60,
      videoTransparency: 50,
      videoState: 'on',
      textToSpeechLanguage: null,
    },
    ...sprites.list.map((s, i) => ({
      isStage: false,
      name: s.name,
      variables: {},
      lists: {},
      broadcasts: {},
      blocks: build(s.scripts),
      comments: {},
      currentCostume: 0,
      costumes: [cost('a' + i, 60, 40), cost('b' + i, 50, 46)],
      sounds: [],
      volume: 100,
      layerOrder: i + 1,
      visible: true,
      x: s.x || 0,
      y: s.y || 0,
      size: 100,
      direction: 90,
      draggable: false,
      rotationStyle: 'all around',
      ...s.o,
    })),
  ],
  monitors: [],
  extensions: [],
  meta: { semver: '3.0.0', vm: '0.2.0', agent: '' },
});

/* ---------- by chance ---------- */
const rnd = n => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const pick = a => a[rnd(a.length)];
const VARS = { v1: ['punkte', 0], v2: ['text', 'Hallo'] };
const num = (d = 0) =>
  rnd(4) || d > 1
    ? pick(['10', '5', '-20', '0', '3', '0.5', '1.5', '100', 'abc', '', '-7', '30', '90', '15'])
    : pick([
        () => ['operator_add', { NUM1: num(d + 1), NUM2: num(d + 1) }],
        () => ['operator_multiply', { NUM1: num(d + 1), NUM2: num(d + 1) }],
        () => ['operator_subtract', { NUM1: num(d + 1), NUM2: num(d + 1) }],
        () => [12, 'punkte', 'v1'],
        () => ['motion_xposition'],
        () => ['motion_yposition'],
        () => ['motion_direction'],
        () => ['looks_size'],
        () => ['operator_mod', { NUM1: num(d + 1), NUM2: num(d + 1) }],
        () => ['operator_round', { NUM: num(d + 1) }],
        () => ['operator_mathop', { NUM: num(d + 1) }, { OPERATOR: pick(['abs', 'floor', 'ceiling', 'sqrt', 'sin', 'cos', 'ln']) }],
        () => ['operator_random', { FROM: num(d + 1), TO: num(d + 1) }],
        () => ['looks_costumenumbername', {}, { NUMBER_NAME: pick(['number', 'name']) }],
        () => ['data_lengthoflist', {}, { LIST: ['liste', 'l1'] }],
        () => ['data_itemoflist', { INDEX: num(d + 1) }, { LIST: ['liste', 'l1'] }],
        () => ['sensing_timer'],
        () => ['sensing_answer'],
        () => ['operator_length', { STRING: txt(d + 1) }],
        () => [
          'sensing_of',
          { OBJECT: ['sensing_of_object_menu', {}, { OBJECT: pick(['A', 'B', '_stage_']) }] },
          { PROPERTY: pick(['x position', 'y position', 'direction', 'costume #', 'size', 'backdrop #', 'punkte', 'costume name']) },
        ],
      ])();
const txt = (d = 0) =>
  rnd(3) || d > 1
    ? pick(['Hallo', 'x', '3.14159', '', 'Bist du da?'])
    : pick([
        () => ['operator_join', { STRING1: txt(d + 1), STRING2: num(d + 1) }],
        () => [12, 'text', 'v2'],
        () => num(d),
        () => ['operator_letter_of', { LETTER: num(d + 1), STRING: txt(d + 1) }],
      ])();
const cond = (d = 0) =>
  pick([
    () => ['operator_gt', { OPERAND1: num(d + 1), OPERAND2: num(d + 1) }],
    () => ['operator_lt', { OPERAND1: num(d + 1), OPERAND2: num(d + 1) }],
    () => ['operator_equals', { OPERAND1: num(d + 1), OPERAND2: num(d + 1) }],
    () => (d > 1 ? ['sensing_mousedown'] : ['operator_not', { OPERAND: cond(d + 1) }]),
    () => (d > 1 ? ['sensing_mousedown'] : ['operator_and', { OPERAND1: cond(d + 1), OPERAND2: cond(d + 1) }]),
    () => (d > 1 ? ['sensing_mousedown'] : ['operator_or', { OPERAND1: cond(d + 1), OPERAND2: cond(d + 1) }]),
    () => [
      'sensing_touchingobject',
      { TOUCHINGOBJECTMENU: ['sensing_touchingobjectmenu', {}, { TOUCHINGOBJECTMENU: pick(['A', 'B', '_edge_']) }] },
    ],
    () => ['sensing_keypressed', { KEY_OPTION: ['sensing_keyoptions', {}, { KEY_OPTION: pick(['space', 'a', 'any']) }] }],
    () => ['operator_contains', { STRING1: txt(d + 1), STRING2: txt(d + 1) }],
    () => ['data_listcontainsitem', { ITEM: num(d + 1) }, { LIST: ['liste', 'l1'] }],
  ])();
const secs = () => pick(['0', '0.1', '0.3', '1', '0.05', '0.5']);
const me = n => [n, {}, {}];
const stmt = (d, stage) => {
  const m = pick([
    () => ['motion_movesteps', { STEPS: num() }],
    () => ['motion_turnright', { DEGREES: num() }],
    () => ['motion_turnleft', { DEGREES: num() }],
    () => ['motion_pointindirection', { DIRECTION: num() }],
    () => ['motion_gotoxy', { X: num(), Y: num() }],
    () => ['motion_changexby', { DX: num() }],
    () => ['motion_changeyby', { DY: num() }],
    () => ['motion_setx', { X: num() }],
    () => ['motion_sety', { Y: num() }],
    () => ['motion_ifonedgebounce'],
    () => ['motion_setrotationstyle', {}, { STYLE: pick(['all around', 'left-right', "don't rotate"]) }],
    () => ['motion_glidesecstoxy', { SECS: secs(), X: num(), Y: num() }],
    () => ['motion_goto', { TO: ['motion_goto_menu', {}, { TO: pick(['A', 'B', '_random_']) }] }],
    () => ['motion_pointtowards', { TOWARDS: ['motion_pointtowards_menu', {}, { TOWARDS: pick(['A', 'B']) }] }],
    () => ['motion_glideto', { SECS: secs(), TO: ['motion_glideto_menu', {}, { TO: pick(['A', 'B']) }] }],
    () => ['looks_say', { MESSAGE: txt() }],
    () => ['looks_sayforsecs', { MESSAGE: txt(), SECS: secs() }],
    () => ['looks_think', { MESSAGE: num() }],
    () => ['looks_thinkforsecs', { MESSAGE: txt(), SECS: secs() }],
    () => ['looks_show'],
    () => ['looks_hide'],
    () => ['looks_nextcostume'],
    () => ['looks_switchcostumeto', { COSTUME: rnd(2) ? ['looks_costume', {}, { COSTUME: pick(['a0', 'b0', 'b1', 'zz']) }] : num() }],
    () => [
      'looks_switchbackdropto',
      { BACKDROP: ['looks_backdrops', {}, { BACKDROP: pick(['h1', 'h2', 'next backdrop', 'previous backdrop']) }] },
    ],
    () => ['looks_nextbackdrop'],
    () => ['looks_switchbackdroptoandwait', { BACKDROP: ['looks_backdrops', {}, { BACKDROP: pick(['h1', 'h2']) }] }],
    () => ['looks_changesizeby', { CHANGE: num() }],
    () => ['looks_setsizeto', { SIZE: num() }],
    () => ['looks_gotofrontback', {}, { FRONT_BACK: pick(['front', 'back']) }],
    () => ['control_wait', { DURATION: secs() }],
    () => ['control_wait_until', { CONDITION: cond() }],
    () => ['control_stop', {}, { STOP_OPTION: pick(['all', 'this script', 'other scripts in sprite']) }],
    () => [
      'control_create_clone_of',
      { CLONE_OPTION: ['control_create_clone_of_menu', {}, { CLONE_OPTION: pick(['_myself_', 'A', 'B']) }] },
    ],
    () => ['control_delete_this_clone'],
    () => ['event_broadcast', { BROADCAST_INPUT: [11, 'los', 'm1'] }],
    () => ['event_broadcastandwait', { BROADCAST_INPUT: [11, 'los', 'm1'] }],
    () => ['data_setvariableto', { VALUE: num() }, { VARIABLE: ['punkte', 'v1'] }],
    () => ['data_changevariableby', { VALUE: num() }, { VARIABLE: ['punkte', 'v1'] }],
    () => ['data_setvariableto', { VALUE: txt() }, { VARIABLE: ['text', 'v2'] }],
    () => ['data_addtolist', { ITEM: num() }, { LIST: ['liste', 'l1'] }],
    () => ['data_deleteoflist', { INDEX: pick(['1', 'last', '2', 'all']) }, { LIST: ['liste', 'l1'] }],
    () => ['data_insertatlist', { INDEX: num(), ITEM: txt() }, { LIST: ['liste', 'l1'] }],
    () => ['data_replaceitemoflist', { INDEX: '1', ITEM: txt() }, { LIST: ['liste', 'l1'] }],
    () => ['data_deletealloflist', {}, { LIST: ['liste', 'l1'] }],
    () => ['sensing_askandwait', { QUESTION: txt() }],
    () => ['sensing_resettimer'],
    () => [
      'procedures_call',
      { arg1: num() },
      {},
      null,
      null,
      { tagName: 'mutation', children: [], proccode: 'mein %s', argumentids: '["arg1"]', warp: 'false' },
    ],
    () => [
      'procedures_call',
      { arg1: num() },
      {},
      null,
      null,
      { tagName: 'mutation', children: [], proccode: 'schnell %s', argumentids: '["arg1"]', warp: 'true' },
    ],
    ...(d < 3
      ? [
          () => ['control_repeat', { TIMES: pick(['3', '5', '2', '10', '0', '2.6']) }, {}, body(d + 1)],
          () => ['control_forever', {}, {}, body(d + 1)],
          () => ['control_forever', {}, {}, [['control_if', { CONDITION: cond() }, {}, body(d + 1)]]],
          () => ['control_forever', {}, {}, [...body(d + 1), ['control_wait', { DURATION: secs() }]]],
          () => ['control_if', { CONDITION: cond() }, {}, body(d + 1)],
          () => ['control_if_else', { CONDITION: cond() }, {}, body(d + 1), body(d + 1)],
          () => ['control_repeat_until', { CONDITION: cond() }, {}, [...body(d + 1), ['motion_changexby', { DX: '3' }]]],
          () => ['control_repeat', { TIMES: '4' }, {}, body(d + 1)],
        ]
      : []),
  ])();
  return m;
};
const body = d => Array.from({ length: 1 + rnd(d ? 3 : 6) }, () => stmt(d));
const hats = [
  () => ['event_whenflagclicked'],
  () => ['event_whenflagclicked'],
  () => ['event_whenkeypressed', {}, { KEY_OPTION: pick(['space', 'a', 'any']) }],
  () => ['event_whenthisspriteclicked'],
  () => ['event_whenbroadcastreceived', {}, { BROADCAST_OPTION: ['los', 'm1'] }],
  () => ['event_whenbackdropswitchesto', {}, { BACKDROP: pick(['h1', 'h2']) }],
  () => ['control_start_as_clone'],
  () => ['event_whengreaterthan', { VALUE: pick(['1', '0.5']) }, { WHENGREATERTHANMENU: 'TIMER' }],
];
function addProc(p, code, warp) {
  for (const t of p.targets.slice(1)) {
    const b = build([[['procedures_definition'], ...body(2)]]);
    const top = Object.keys(b).find(k => b[k].topLevel);
    const id = 'proto' + code[0] + t.name;
    b[id] = {
      opcode: 'procedures_prototype',
      next: null,
      parent: top,
      inputs: {},
      fields: {},
      shadow: true,
      topLevel: false,
      mutation: {
        tagName: 'mutation',
        children: [],
        proccode: code,
        argumentids: '["arg1"]',
        argumentnames: '["wert"]',
        argumentdefaults: '["4"]',
        warp,
      },
    };
    b[top].inputs.custom_block = [1, id];
    Object.assign(t.blocks, b);
  }
}

/* “run without screen refresh” waits with the real clock, which stands still here: no waiting in such a block */
function noWaiting(t) {
  const id = Object.keys(t.blocks).find(x => x.startsWith('protos'));
  const walk = i => {
    while (i) {
      const b = t.blocks[i];
      if (/glide|control_wait$|forsecs/.test(b.opcode)) {
        b.opcode = 'looks_show';
        b.inputs = {};
      }
      for (const k of ['SUBSTACK', 'SUBSTACK2']) if (b.inputs[k]) walk(b.inputs[k][1]);
      i = b.next;
    }
  };
  walk(t.blocks[id].parent);
}

function byChance(number) {
  state = number;
  n = 0;
  const make = name => ({
    name,
    x: rnd(300) - 150,
    y: rnd(200) - 100,
    scripts: Array.from({ length: 1 + rnd(4) }, () => [pick(hats)(), ...body(0)]),
    o: { rotationStyle: pick(['all around', 'left-right', "don't rotate"]), direction: pick([90, -90, 45, 180, 0]) },
  });
  const p = proj(
    { list: [make('A'), make('B')], stage: rnd(2) ? [[['event_whenstageclicked'], ['looks_nextbackdrop']]] : [] },
    JSON.parse(JSON.stringify(VARS)),
  );
  addProc(p, 'mein %s', 'false');
  addProc(p, 'schnell %s', 'true');
  p.targets.slice(1).forEach(noWaiting);
  return p;
}

module.exports = { build, proj, cost, byChance };
