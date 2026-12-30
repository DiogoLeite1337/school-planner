/* Scratch runner, step 4: what every block does.
   SR_VALUE: blocks that give a value · SR_DO: blocks that do something (with * they can wait or give way to other scripts) */
const srFieldOf = (b, k) => {
  const f = b.fields?.[k];
  return Array.isArray(f) ? f[0] : f;
};

/* the value in the hole k of a block */
function srIn(th, b, k) {
  const p = sbPayload(b.inputs?.[k]);
  if (Array.isArray(p)) {
    if (p[0] === 12) return th.target.find('vars', p[2], p[1]).value;
    if (p[0] === 13) return srListText(th.target.find('lists', p[2], p[1]).value);
    return p[1] ?? '';
  }
  const c = typeof p === 'string' ? th.target.blocks[p] : null;
  return c ? srValue(th, c) : (srFieldOf(b, k) ?? '');
}

function srValue(th, b) {
  th.player.ops++;
  const f = SR_VALUE[b.opcode];
  if (f) return f(th, b);
  const k = Object.keys(b.fields || {});
  if (k.length && (b.shadow || SB_MENU_OPS.has(b.opcode))) return srFieldOf(b, k[0]);
  th.player.unsup.set(b.opcode, th.target.name);
  return '';
}

const srNum = (th, b, k) => srNumber(srIn(th, b, k));
const srYes = (th, b, k) => srBool(srIn(th, b, k));
/* the variable or list that a block names */
const srFind = (th, b, kind) => {
  const [name, id] = b.fields[kind === 'vars' ? 'VARIABLE' : 'LIST'] || [''];
  return th.target.find(kind, id, name);
};
const srVar = (th, b) => srFind(th, b, 'vars');
const srListOf = (th, b) => srFind(th, b, 'lists').value;
/* the box with the value on the stage: shown or hidden */
const srShown = (th, b, kind, on) => {
  srFind({ target: th.target.original }, b, kind).shown = on;
};
const srListText = l => l.join(l.every(x => typeof x === 'string' && x.length === 1) ? '' : ' ');

/* going through a long list is work */
const srLong = (th, l) => ((th.player.ops += l.length / 20), l);

const srMove = (th, l) => ((th.player.ops += l.length / 100), l); // everything behind it moves

const srChance = th => {
  th.player.uses.add('random');
  th.did++;
  return th.player.random();
};

/* a figure, the mouse or somewhere → [x, y] or null */
function srSpot(th, name) {
  if (name === '_mouse_') {
    th.player.uses.add('mouse');
    return [th.player.mouse.x, th.player.mouse.y];
  }
  if (name === '_random_') return [Math.round(480 * (srChance(th) - 0.5)), Math.round(360 * (srChance(th) - 0.5))];
  const o = srNamed(th, name);
  return o ? [o.x, o.y] : null;
}

const srNamed = (th, name) => th.player.targets.find(o => !o.isStage && !o.isClone && o.name === String(name));

const srProp = {
  'x position': o => o.x,
  'y position': o => o.y,
  direction: o => o.dir,
  'costume #': o => o.costume + 1,
  'costume name': o => o.costumes[o.costume].name,
  'backdrop #': o => o.costume + 1,
  'backdrop name': o => o.costumes[o.costume].name,
  size: o => o.size,
  volume: o => o.volume,
};

const SR_VALUE = {
  /* numbers and texts */
  operator_add: (th, b) => srNum(th, b, 'NUM1') + srNum(th, b, 'NUM2'),
  operator_subtract: (th, b) => srNum(th, b, 'NUM1') - srNum(th, b, 'NUM2'),
  operator_multiply: (th, b) => srNum(th, b, 'NUM1') * srNum(th, b, 'NUM2'),
  operator_divide: (th, b) => srNum(th, b, 'NUM1') / srNum(th, b, 'NUM2'),
  operator_gt: (th, b) => srCompare(srIn(th, b, 'OPERAND1'), srIn(th, b, 'OPERAND2')) > 0,
  operator_lt: (th, b) => srCompare(srIn(th, b, 'OPERAND1'), srIn(th, b, 'OPERAND2')) < 0,
  operator_equals: (th, b) => srCompare(srIn(th, b, 'OPERAND1'), srIn(th, b, 'OPERAND2')) === 0,
  operator_and: (th, b) => [srYes(th, b, 'OPERAND1'), srYes(th, b, 'OPERAND2')].every(Boolean),
  operator_or: (th, b) => [srYes(th, b, 'OPERAND1'), srYes(th, b, 'OPERAND2')].some(Boolean),
  operator_not: (th, b) => !srYes(th, b, 'OPERAND'),
  operator_random: (th, b) => {
    const a = srIn(th, b, 'FROM'),
      z = srIn(th, b, 'TO'),
      lo = Math.min(srNumber(a), srNumber(z)),
      hi = Math.max(srNumber(a), srNumber(z));
    if (lo === hi) return lo;
    const r = srChance(th);
    return srWhole(a) && srWhole(z) ? lo + Math.floor(r * (hi + 1 - lo)) : r * (hi - lo) + lo;
  },
  operator_join: (th, b) => String(srIn(th, b, 'STRING1')) + String(srIn(th, b, 'STRING2')),
  operator_letter_of: (th, b) => {
    const i = srNum(th, b, 'LETTER') - 1;
    return i < 0 ? '' : String(srIn(th, b, 'STRING')).charAt(i);
  },
  operator_length: (th, b) => String(srIn(th, b, 'STRING')).length,
  operator_contains: (th, b) => String(srIn(th, b, 'STRING1')).toLowerCase().includes(String(srIn(th, b, 'STRING2')).toLowerCase()), // prettier-ignore
  operator_mod: (th, b) => {
    const m = srNum(th, b, 'NUM2'),
      r = srNum(th, b, 'NUM1') % m;
    return r / m < 0 ? r + m : r;
  },
  operator_round: (th, b) => Math.round(srNum(th, b, 'NUM')),
  operator_mathop: (th, b) => SR_MATH[String(srFieldOf(b, 'OPERATOR')).toLowerCase()]?.(srNum(th, b, 'NUM')) ?? 0,

  /* the figure */
  motion_xposition: th => srRound(th.target.x),
  motion_yposition: th => srRound(th.target.y),
  motion_direction: th => th.target.dir,
  looks_size: th => Math.round(th.target.size),
  looks_costumenumbername: (th, b) => srProp[srFieldOf(b, 'NUMBER_NAME') === 'number' ? 'costume #' : 'costume name'](th.target),
  looks_backdropnumbername: (th, b) => srProp[srFieldOf(b, 'NUMBER_NAME') === 'number' ? 'costume #' : 'costume name'](th.player.stage),
  sound_volume: th => th.target.volume,

  /* sensing */
  sensing_touchingobject: (th, b) => {
    const name = srIn(th, b, 'TOUCHINGOBJECTMENU'),
      o = th.target;
    if (name === '_edge_') {
      const r = srBounds(o);
      return r.left < -240 || r.right > 240 || r.top > 180 || r.bottom < -180;
    }
    if (name === '_mouse_') {
      th.player.uses.add('mouse');
      return srSolidAt(o)(th.player.mouse.x, th.player.mouse.y);
    }
    th.player.ops += 10;
    return srTouching(
      o,
      th.player.targets.filter(x => !x.isStage && x.name === String(name)),
    );
  },
  sensing_touchingcolor: (th, b) => {
    th.player.uses.add('color');
    th.player.ops += 100;
    return srTouchingColor(th.target, [...th.player.targets].reverse(), srColor(srIn(th, b, 'COLOR')));
  },
  sensing_coloristouchingcolor: (th, b) => {
    th.player.uses.add('color');
    th.player.ops += 100;
    return srTouchingColor(th.target, [...th.player.targets].reverse(), srColor(srIn(th, b, 'COLOR2')), srColor(srIn(th, b, 'COLOR')));
  },
  sensing_distanceto: (th, b) => {
    const p = th.target.isStage ? null : srSpot(th, srIn(th, b, 'DISTANCETOMENU'));
    return p ? Math.hypot(th.target.x - p[0], th.target.y - p[1]) : 10000;
  },
  sensing_answer: th => th.player.answer,
  sensing_keypressed: (th, b) => {
    const k = srIn(th, b, 'KEY_OPTION');
    return k === 'any' ? th.player.keys.size > 0 : th.player.keys.has(srKey(k));
  },
  sensing_mousedown: th => (th.player.uses.add('mouse'), th.player.mouse.down),
  sensing_mousex: th => (th.player.uses.add('mouse'), th.player.mouse.x),
  sensing_mousey: th => (th.player.uses.add('mouse'), th.player.mouse.y),
  sensing_timer: th => (th.player.now - th.player.timerFrom) / 1000,
  sensing_loudness: th => (th.player.uses.add('loud'), -1),
  sensing_loud: th => (th.player.uses.add('loud'), false),
  sensing_username: () => '',
  sensing_current: (th, b) => {
    th.player.uses.add('clock');
    const d = new Date();
    return (
      {
        YEAR: d.getFullYear(),
        MONTH: d.getMonth() + 1,
        DATE: d.getDate(),
        DAYOFWEEK: d.getDay() + 1,
        HOUR: d.getHours(),
        MINUTE: d.getMinutes(),
        SECOND: d.getSeconds(),
      }[String(srFieldOf(b, 'CURRENTMENU')).toUpperCase()] ?? 0
    );
  },
  sensing_dayssince2000: th => (th.player.uses.add('clock'), (Date.now() - new Date(2000, 0, 1)) / 864e5),
  sensing_of: (th, b) => {
    const who = srIn(th, b, 'OBJECT'),
      o = who === '_stage_' ? th.player.stage : srNamed(th, who),
      p = srFieldOf(b, 'PROPERTY');
    if (!o) return 0;
    if (srProp[p] && (p === 'volume' || p.startsWith('backdrop') === o.isStage)) return srProp[p](o);
    return [...o.vars.values()].find(v => v.name === p)?.value ?? 0;
  },

  /* lists */
  data_itemoflist: (th, b) => {
    const l = srListOf(th, b),
      i = srPlace(srIn(th, b, 'INDEX'), l.length, () => srChance(th));
    return i ? l[i - 1] : '';
  },
  data_itemnumoflist: (th, b) => {
    const v = srIn(th, b, 'ITEM');
    return srLong(th, srListOf(th, b)).findIndex(x => srCompare(x, v) === 0) + 1;
  },
  data_lengthoflist: (th, b) => srListOf(th, b).length,
  data_listcontainsitem: (th, b) => {
    const v = srIn(th, b, 'ITEM');
    return srLong(th, srListOf(th, b)).some(x => srCompare(x, v) === 0);
  },

  argument_reporter_string_number: (th, b) => th.params?.get(srFieldOf(b, 'VALUE')) ?? 0,
  argument_reporter_boolean: (th, b) => th.params?.get(srFieldOf(b, 'VALUE')) ?? 0,
};

/* ---------- scripts ---------- */
/* blocks that only look at something: as long as nothing else happens they decide the same again */
const SR_LOOKS = new Set([
  'control_forever',
  'control_if',
  'control_if_else',
  'control_repeat_until',
  'control_while',
  'control_wait_until',
]);

/* the blocks from id on, one after the other; warped = directly in an own block “without screen refresh”: Scratch forgets the
   “without refresh” there after a block that waited (ask, say for 2 seconds) */
function* srScript(th, id, warped = false) {
  for (let left = 100000; id && left; left--) {
    const b = th.target.blocks[id];
    if (!b) return;
    if (++th.player.ops > th.player.limit.ops) return void th.kill();
    th.slept = false;
    if (!SR_LOOKS.has(b.opcode)) th.did++;
    const f = SR_DO[b.opcode];
    if (!f) th.player.unsup.set(b.opcode, th.target.name);
    else {
      const r = f(th, b);
      if (r?.next) yield* r;
      if (warped && th.slept) th.warp = 0;
    }
    if (th.status === 'done' || th.leave) return;
    id = b.next;
  }
}

const srInside = (th, b, k = 'SUBSTACK') => srScript(th, sbPayload(b.inputs?.[k]));

/* gives way to the others; 'idle' when the script did nothing in this turn and is back where the turn began */
const srTurn = (th, turn) => (turn === th.turns && th.did === th.before ? 'idle' : 'run');

/* after every round of a loop the others have their turn; not in “run without screen refresh”.
   turn: the turn in which this round of the loop began */
function* srPause(th, turn) {
  if (th.slept) th.slept = false;
  else if (!th.warp || ++th.spin > 3000) {
    th.spin = 0;
    yield srTurn(th, turn);
  }
}

/* waits until the picture in which ms have passed */
function* srSleep(th, ms) {
  const from = th.player.frame;
  yield () => (th.player.frame - from) * SR_FRAME > ms;
  th.slept = true;
}

/* the bubble goes away after its time, even when the script was stopped before */
function* srTalkFor(th, b, type) {
  const o = th.target,
    ms = 1000 * srNum(th, b, 'SECS'),
    said = o.talk(srIn(th, b, 'MESSAGE'), type),
    from = th.player.frame;
  if (said) th.player.later.push(() => (th.player.frame - from) * SR_FRAME > ms && (o.say === said && o.talk('', type), true));
  yield* srSleep(th, ms);
}

function* srGlide(th, secs, to) {
  if (!to) return;
  const o = th.target,
    ms = secs * 1000,
    at = th.player.frame,
    [x, y] = [o.x, o.y];
  if (ms > 0 && !(th.warp && ms <= 500)) {
    yield 'run';
    for (;;) {
      const t = (th.player.frame - at) * SR_FRAME;
      if (t >= ms) break;
      o.moveTo(x + ((to[0] - x) * t) / ms, y + ((to[1] - y) * t) / ms);
      yield 'run';
    }
  }
  o.moveTo(...to);
}

/* waits until all these scripts have ended */
function* srWaitFor(th, started) {
  while (started.some(x => th.player.threads.includes(x))) yield started.every(x => x.status !== 'run') ? 'tick' : 'idle';
}

function srBackdrop(th, change) {
  const s = th.player.stage;
  change(s);
  const name = String(s.costumes[s.costume].name).toUpperCase();
  return th.player.start('event_whenbackdropswitchesto', b => String(srFieldOf(b, 'BACKDROP')).toUpperCase() === name);
}

const srBackdropNamed = (th, v) =>
  srBackdrop(th, s => {
    if (v !== 'random backdrop') return s.wearNamed(v, 'backdrop');
    if (s.costumes.length < 2) return;
    const i = Math.floor(srChance(th) * (s.costumes.length - 1));
    s.wear(i >= s.costume ? i + 1 : i);
  });

function srBounce(o) {
  const b = srBounds(o);
  const near = [
    ['left', Math.max(0, 240 + b.left)],
    ['top', Math.max(0, 180 - b.top)],
    ['right', Math.max(0, 240 - b.right)],
    ['bottom', Math.max(0, 180 + b.bottom)],
  ].reduce((a, x) => (x[1] < a[1] ? x : a));
  if (near[1] > 0) return;
  const r = srRad(90 - o.dir);
  let dx = Math.cos(r),
    dy = -Math.sin(r);
  if (near[0] === 'left') dx = Math.max(0.2, Math.abs(dx));
  else if (near[0] === 'top') dy = Math.max(0.2, Math.abs(dy));
  else if (near[0] === 'right') dx = -Math.max(0.2, Math.abs(dx));
  else dy = -Math.max(0.2, Math.abs(dy));
  o.turnTo((Math.atan2(dy, dx) * 180) / Math.PI + 90);
  /* back onto the stage, as far as it goes */
  const c = srBounds(o);
  let x = o.x,
    y = o.y;
  if (c.left < -240) x += -240 - c.left;
  if (c.right > 240) x += 240 - c.right;
  if (c.top > 180) y += 180 - c.top;
  if (c.bottom < -180) y += -180 - c.bottom;
  o.moveTo(x, y);
}

function srDefinition(o, code) {
  for (const [, b] of o.scripts) {
    if (b.opcode !== 'procedures_definition') continue;
    const p = o.blocks[sbPayload(b.inputs?.custom_block)];
    if (p?.mutation?.proccode === code) return { next: b.next, mutation: p.mutation };
  }
  return null;
}

function* srCall(th, b) {
  const code = b.mutation?.proccode,
    def = srDefinition(th.target, code);
  if (!def) return;
  const ids = sbList(def.mutation.argumentids),
    names = sbList(def.mutation.argumentnames),
    defaults = sbList(def.mutation.argumentdefaults);
  const params = new Map(names.map((n, i) => [n, b.inputs?.[ids[i]] ? srIn(th, b, ids[i]) : (defaults[i] ?? 0)]));
  const before = th.params,
    warp = String(def.mutation.warp) === 'true';
  if (!warp && !th.warp && th.calls.slice(-5).includes(code)) yield 'run';
  if (th.calls.length > 900) {
    th.player.uses.add('endless');
    return void th.kill();
  }
  th.params = params;
  th.calls.push(code);
  const outside = th.warp;
  if (warp) th.warp++;
  yield* srScript(th, def.next, warp && !outside);
  th.warp = outside;
  th.calls.pop();
  th.params = before;
  if (th.leave) th.leave = false; // “stop this script” ends only the own block
}

const srSoundOf = (o, v) =>
  o.sounds.find(s => s.name === String(v)) || (o.sounds.length && o.sounds[srWrap(Math.round(srNumber(v)) - 1, 0, o.sounds.length - 1)]);

function srPlay(th, b) {
  const s = srSoundOf(th.target, srIn(th, b, 'SOUND_MENU'));
  if (s) th.player.log('sound', th.target, s.name);
  return s;
}

const SR_DO = {
  /* control */
  *control_forever(th, b) {
    for (;;) {
      const turn = th.turns;
      yield* srInside(th, b);
      if (th.status === 'done' || th.leave) return;
      yield* srPause(th, turn);
    }
  },
  *control_repeat(th, b) {
    for (let n = Math.round(srNum(th, b, 'TIMES')); n > 0; n--) {
      yield* srInside(th, b);
      if (th.status === 'done' || th.leave) return;
      yield* srPause(th);
    }
  },
  *control_repeat_until(th, b) {
    for (;;) {
      const turn = th.turns;
      if (srYes(th, b, 'CONDITION')) return;
      yield* srInside(th, b);
      if (th.status === 'done' || th.leave) return;
      yield* srPause(th, turn);
    }
  },
  *control_while(th, b) {
    for (;;) {
      const turn = th.turns;
      if (!srYes(th, b, 'CONDITION')) return;
      yield* srInside(th, b);
      if (th.status === 'done' || th.leave) return;
      yield* srPause(th, turn);
    }
  },
  control_if: (th, b) => (srYes(th, b, 'CONDITION') ? srInside(th, b) : null),
  control_if_else: (th, b) => srInside(th, b, srYes(th, b, 'CONDITION') ? 'SUBSTACK' : 'SUBSTACK2'),
  *control_wait(th, b) {
    const ms = Math.max(0, 1000 * srNum(th, b, 'DURATION')),
      from = th.player.frame;
    th.player.redraw = true;
    if (th.warp && ms <= 500) return;
    yield 'run';
    while ((th.player.frame - from) * SR_FRAME < ms) yield srTurn(th, th.turns);
  },
  *control_wait_until(th, b) {
    while (!srYes(th, b, 'CONDITION')) yield srTurn(th, th.turns);
  },
  control_stop(th, b) {
    const what = srFieldOf(b, 'STOP_OPTION');
    if (what === 'all') th.player.stopAll();
    else if (what === 'this script') {
      if (th.calls.length) th.leave = true;
      else th.kill();
    } else th.player.stopOf(th.target, th);
  },
  control_create_clone_of(th, b) {
    const name = srIn(th, b, 'CLONE_OPTION'),
      o = name === '_myself_' ? th.target : srNamed(th, name);
    if (o) th.player.addClone(o);
  },
  control_delete_this_clone(th) {
    if (th.target.isClone) th.player.removeClone(th.target);
  },

  /* events */
  event_broadcast(th, b) {
    const n = srIn(th, b, 'BROADCAST_INPUT');
    th.player.log('message', th.target, String(n));
    th.player.broadcast(n);
  },
  *event_broadcastandwait(th, b) {
    const n = srIn(th, b, 'BROADCAST_INPUT');
    th.player.log('message', th.target, String(n));
    yield* srWaitFor(th, th.player.broadcast(n));
  },

  /* motion */
  motion_movesteps(th, b) {
    const n = srNum(th, b, 'STEPS'),
      r = srRad(90 - th.target.dir);
    th.target.moveTo(th.target.x + n * Math.cos(r), th.target.y + n * Math.sin(r));
  },
  motion_turnright: (th, b) => void th.target.turnTo(th.target.dir + srNum(th, b, 'DEGREES')),
  motion_turnleft: (th, b) => void th.target.turnTo(th.target.dir - srNum(th, b, 'DEGREES')),
  motion_pointindirection: (th, b) => void th.target.turnTo(srNum(th, b, 'DIRECTION')),
  motion_pointtowards(th, b) {
    const name = srIn(th, b, 'TOWARDS'),
      o = th.target;
    if (name === '_random_') return o.turnTo(Math.round(srChance(th) * 360) - 180);
    const p = srSpot(th, name);
    if (p) o.turnTo(90 - (Math.atan2(p[1] - o.y, p[0] - o.x) * 180) / Math.PI);
  },
  motion_gotoxy: (th, b) => void th.target.moveTo(srNum(th, b, 'X'), srNum(th, b, 'Y')),
  motion_goto(th, b) {
    const p = srSpot(th, srIn(th, b, 'TO'));
    if (p) th.target.moveTo(...p);
  },
  motion_glidesecstoxy: (th, b) => srGlide(th, srNum(th, b, 'SECS'), [srNum(th, b, 'X'), srNum(th, b, 'Y')]),
  motion_glideto: (th, b) => srGlide(th, srNum(th, b, 'SECS'), srSpot(th, srIn(th, b, 'TO'))),
  motion_changexby: (th, b) => void th.target.moveTo(th.target.x + srNum(th, b, 'DX'), th.target.y),
  motion_setx: (th, b) => void th.target.moveTo(srNum(th, b, 'X'), th.target.y),
  motion_changeyby: (th, b) => void th.target.moveTo(th.target.x, th.target.y + srNum(th, b, 'DY')),
  motion_sety: (th, b) => void th.target.moveTo(th.target.x, srNum(th, b, 'Y')),
  motion_ifonedgebounce: th => void (th.target.isStage || srBounce(th.target)),
  motion_setrotationstyle(th, b) {
    const s = srFieldOf(b, 'STYLE');
    if (['all around', 'left-right', "don't rotate"].includes(s)) th.target.style = s;
    th.target.changed();
  },

  /* looks */
  looks_say: (th, b) => void th.target.talk(srIn(th, b, 'MESSAGE'), 'say'),
  looks_think: (th, b) => void th.target.talk(srIn(th, b, 'MESSAGE'), 'think'),
  looks_sayforsecs: (th, b) => srTalkFor(th, b, 'say'),
  looks_thinkforsecs: (th, b) => srTalkFor(th, b, 'think'),
  looks_show: th => th.target.show(true),
  looks_hide: th => th.target.show(false),
  looks_switchcostumeto: (th, b) => void th.target.wearNamed(srIn(th, b, 'COSTUME'), 'costume'),
  looks_nextcostume: th => th.target.wear(th.target.costume + 1),
  looks_switchbackdropto: (th, b) => void srBackdropNamed(th, srIn(th, b, 'BACKDROP')),
  looks_switchbackdroptoandwait: (th, b) => srWaitFor(th, srBackdropNamed(th, srIn(th, b, 'BACKDROP'))),
  looks_nextbackdrop: th => void srBackdrop(th, s => s.wear(s.costume + 1)),
  looks_changesizeby: (th, b) => th.target.resize(th.target.size + srNum(th, b, 'CHANGE')),
  looks_setsizeto: (th, b) => th.target.resize(srNum(th, b, 'SIZE')),
  looks_changeeffectby(th, b) {
    const e = String(srFieldOf(b, 'EFFECT')).toLowerCase();
    th.target.setEffect(e, (th.target.effects[e] || 0) + srNum(th, b, 'CHANGE'));
  },
  looks_seteffectto: (th, b) => th.target.setEffect(String(srFieldOf(b, 'EFFECT')).toLowerCase(), srNum(th, b, 'VALUE')),
  looks_cleargraphiceffects(th) {
    th.target.effects = {};
    th.target.changed();
  },
  looks_gotofrontback: (th, b) => srLayer(th, () => (srFieldOf(b, 'FRONT_BACK') === 'front' ? Infinity : -Infinity)),
  looks_goforwardbackwardlayers: (th, b) =>
    srLayer(th, i => i + (srFieldOf(b, 'FORWARD_BACKWARD') === 'forward' ? 1 : -1) * srNum(th, b, 'NUM')),

  /* sound: nothing is heard, but it takes its time */
  sound_play: (th, b) => void srPlay(th, b),
  *sound_playuntildone(th, b) {
    const s = srPlay(th, b);
    if (s) yield* srSleep(th, (1000 * (+s.sampleCount || 0)) / (+s.rate || 48000));
  },
  sound_stopallsounds: () => {},
  sound_setvolumeto: (th, b) => void (th.target.volume = Math.min(100, Math.max(0, srNum(th, b, 'VOLUME')))),
  sound_changevolumeby: (th, b) => void (th.target.volume = Math.min(100, Math.max(0, th.target.volume + srNum(th, b, 'VOLUME')))),
  sound_changeeffectby: () => {},
  sound_seteffectto: () => {},
  sound_cleareffects: () => {},

  /* sensing */
  *sensing_askandwait(th, b) {
    const q = th.player.ask(th.target, srIn(th, b, 'QUESTION'));
    yield () => q.done;
    th.slept = true;
  },
  sensing_resettimer: th => void (th.player.timerFrom = th.player.now),
  sensing_setdragmode: () => {},

  /* variables and lists */
  data_setvariableto: (th, b) => void (srVar(th, b).value = srIn(th, b, 'VALUE')),
  data_changevariableby(th, b) {
    const v = srVar(th, b);
    v.value = srNumber(v.value) + srNum(th, b, 'VALUE');
  },
  data_showvariable: (th, b) => srShown(th, b, 'vars', true),
  data_hidevariable: (th, b) => srShown(th, b, 'vars', false),
  data_showlist: (th, b) => srShown(th, b, 'lists', true),
  data_hidelist: (th, b) => srShown(th, b, 'lists', false),
  data_addtolist(th, b) {
    const l = srListOf(th, b);
    if (l.length < th.player.limit.list) l.push(srIn(th, b, 'ITEM'));
  },
  data_deleteoflist(th, b) {
    const l = srListOf(th, b),
      i = srPlace(srIn(th, b, 'INDEX'), l.length, () => srChance(th), true);
    if (i === 'all') l.length = 0;
    else if (i) srMove(th, l).splice(i - 1, 1);
  },
  data_deletealloflist: (th, b) => void (srListOf(th, b).length = 0),
  data_insertatlist(th, b) {
    const l = srListOf(th, b),
      v = srIn(th, b, 'ITEM'),
      i = srPlace(srIn(th, b, 'INDEX'), l.length + 1, () => srChance(th));
    if (i && l.length < th.player.limit.list) srMove(th, l).splice(i - 1, 0, v);
  },
  data_replaceitemoflist(th, b) {
    const l = srListOf(th, b),
      v = srIn(th, b, 'ITEM'),
      i = srPlace(srIn(th, b, 'INDEX'), l.length, () => srChance(th));
    if (i) l[i - 1] = v;
  },

  procedures_call: srCall,

  /* pen */
  pen_clear(th) {
    th.player.lines = [];
    th.player.redraw = true;
  },
  pen_stamp(th) {
    const o = th.target;
    th.player.lines.push({ frame: th.player.frame, stamp: srPicture(o) });
    th.player.log('pen', o, 1);
    th.player.redraw = true;
  },
  pen_penDown(th) {
    th.target.pen.down = true;
    th.player.line(th.target, [th.target.x, th.target.y]);
    th.player.redraw = true;
  },
  pen_penUp: th => void (th.target.pen.down = false),
  pen_setPenColorToColor: (th, b) => void (th.target.pen.color = `rgb(${srColor(srIn(th, b, 'COLOR')).join()})`),
  pen_setPenSizeTo: (th, b) => void (th.target.pen.size = Math.min(1200, Math.max(1, srNum(th, b, 'SIZE')))),
  pen_changePenSizeBy: (th, b) => void (th.target.pen.size = Math.min(1200, Math.max(1, th.target.pen.size + srNum(th, b, 'SIZE')))),
};

function srLayer(th, to) {
  const list = th.player.targets,
    o = th.target,
    i = list.indexOf(o);
  if (o.isStage || i < 0) return;
  list.splice(i, 1);
  list.splice(Math.min(list.length, Math.max(1, to(i))), 0, o);
}

/* how a figure looks at the moment, for drawing */
const srPicture = o => ({
  who: o.original.name,
  stage: o.isStage,
  clone: !!o.isClone,
  x: o.x,
  y: o.y,
  dir: o.dir,
  size: o.size,
  style: o.style,
  visible: o.visible,
  costume: o.costume,
  effects: o.effects,
  say: o.say,
});
