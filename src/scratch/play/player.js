/* Scratch runner, step 3: the stage. Plays a project picture by picture (30 per second), without a clock: 12 seconds of the
   project take a few milliseconds, and the same project always does the same. The rules are those of Scratch 3: when a script
   gives way to the others, in which order they run, what waits for the next picture (tests/scratch compares with the real one).

   new SrPlayer(project).flag().run(60) · key('space', true) · click('Fisch') · broadcast('start') */
const SR_FRAME = 33.3334; // milliseconds; a hair more than 1/30 s, so that 6 pictures are 0.2 seconds

/* ops: blocks in all, then the project counts as too much · passes: rounds in one picture when nothing is to be drawn */
const SR_LIMIT = { ops: 600000, passes: 60, clones: 300, list: 20000 };

/* scripts that start while the project runs: is a running one started again? */
const SR_RESTARTS = {
  event_whenflagclicked: true,
  event_whenkeypressed: false,
  event_whenthisspriteclicked: true,
  event_whenstageclicked: true,
  event_whenbackdropswitchesto: true,
  event_whenbroadcastreceived: true,
  event_whengreaterthan: false,
  control_start_as_clone: false,
};

/* one figure (or the stage, or a clone) */
class SrTarget {
  constructor(tg, player) {
    Object.assign(this, {
      player,
      name: String(tg.name ?? ''),
      isStage: !!tg.isStage,
      blocks: tg.blocks || {},
      costumes: tg.costumes?.length ? tg.costumes : [{ name: '', shape: srBoxShape(2, 2) }],
      sounds: tg.sounds || [],
      x: +tg.x || 0,
      y: +tg.y || 0,
      dir: tg.isStage ? 90 : (tg.direction ?? 90),
      size: tg.size ?? 100,
      style: tg.rotationStyle || 'all around',
      visible: tg.isStage || tg.visible !== false,
      costume: Number.isInteger(tg.currentCostume) ? tg.currentCostume : 0,
      volume: tg.volume ?? 100,
      layer: tg.isStage ? 0 : (tg.layerOrder ?? 1),
      effects: {},
      vars: new Map(Object.entries(tg.variables || {}).map(([id, v]) => [id, { name: v[0], value: v[1] }])),
      lists: new Map(Object.entries(tg.lists || {}).map(([id, v]) => [id, { name: v[0], value: [...(v[1] || [])] }])),
      say: null,
      bubble: false,
      edges: new Map(), // “when timer > …”: was it true the last time?
      pen: { down: false, color: '#0000ff', size: 1 },
      original: this,
    });
    this.costume = Math.min(Math.max(0, this.costume), this.costumes.length - 1);
    this.scripts = Object.entries(this.blocks).filter(([, b]) => b?.topLevel && !b.shadow && b.opcode);
  }

  shape() {
    return this.costumes[this.costume].shape || srBoxShape(2, 2);
  }

  /* ---------- changes that can be seen ---------- */
  changed() {
    if (this.visible) this.player.redraw = true;
  }
  moveTo(x, y) {
    if (this.isStage) return;
    const from = [this.x, this.y];
    [this.x, this.y] = this.fenced(x, y);
    if (this.pen.down && (this.x !== from[0] || this.y !== from[1])) this.player.line(this, from);
    this.player.onMove?.(this);
    this.changed();
  }
  /* 15 steps of a figure always stay on the stage */
  fenced(x, y) {
    const b = srBounds(this),
      dx = x - this.x,
      dy = y - this.y,
      inset = Math.min(15, Math.floor(Math.min(b.right - b.left, b.top - b.bottom) / 2));
    const sx = 240 - inset,
      sy = 180 - inset;
    if (b.right + dx < -sx) x = Math.ceil(this.x - (sx + b.right));
    else if (b.left + dx > sx) x = Math.floor(this.x + (sx - b.left));
    if (b.top + dy < -sy) y = Math.ceil(this.y - (sy + b.top));
    else if (b.bottom + dy > sy) y = Math.floor(this.y + (sy - b.bottom));
    return [x, y];
  }
  turnTo(dir) {
    if (this.isStage || !Number.isFinite(dir)) return;
    this.dir = srWrap(dir, -179, 180);
    this.changed();
  }
  resize(size) {
    if (this.isStage) return;
    const { w, h } = this.shape(),
      min = Math.min(1, Math.max(5 / w, 5 / h)),
      max = Math.min(720 / w, 540 / h);
    this.size = Math.min(Math.max(size / 100, min), max) * 100;
    this.changed();
  }
  show(on) {
    if (this.isStage) return;
    this.visible = on;
    this.bubbles(on);
  }
  /* the speech bubble is only there while the figure can be seen */
  bubbles(seen = false) {
    const had = this.bubble;
    this.bubble = this.visible && !!this.say;
    if (seen || had || this.bubble) this.player.redraw = true;
  }
  wear(i) {
    const n = Number.isFinite(i) ? Math.round(i) : 0;
    this.costume = srWrap(n, 0, this.costumes.length - 1);
    this.changed();
  }
  /* costume by name, by number, or “next costume” */
  wearNamed(v, words) {
    if (typeof v === 'number') return this.wear(v - 1);
    const i = this.costumes.findIndex(c => c.name === String(v));
    if (i >= 0) return this.wear(i);
    if (v === `next ${words}`) return this.wear(this.costume + 1);
    if (v === `previous ${words}`) return this.wear(this.costume - 1);
    if (!Number.isNaN(Number(v)) && !srBlank(v)) this.wear(Number(v) - 1);
  }
  talk(text, type) {
    const s = typeof text === 'number' && Math.abs(text) >= 0.01 && text % 1 !== 0 ? text.toFixed(2) : String(text).slice(0, 330);
    this.say = s === '' ? null : { text: s, type };
    this.bubbles();
    if (this.say) this.player.log('say', this, s);
    return this.say;
  }
  setEffect(name, value) {
    if (!SR_EFFECTS.includes(name)) return;
    const [lo, hi] = name === 'ghost' ? [0, 100] : name === 'brightness' ? [-100, 100] : [-Infinity, Infinity];
    this.effects[name] = Math.min(Math.max(value, lo), hi);
    this.changed();
  }

  /* ---------- variables ---------- */
  find(kind, id, name) {
    const stage = this.player.stage;
    for (const o of [this, stage]) if (o[kind].has(id)) return o[kind].get(id);
    for (const o of [this, stage]) for (const v of o[kind].values()) if (v.name === name) return v;
    const v = { name, value: kind === 'lists' ? [] : 0 };
    this[kind].set(id, v);
    return v;
  }

  clone() {
    const c = Object.assign(Object.create(SrTarget.prototype), this, {
      isClone: true,
      effects: { ...this.effects },
      vars: new Map([...this.vars].map(([id, v]) => [id, { ...v }])),
      lists: new Map([...this.lists].map(([id, v]) => [id, { ...v, value: [...v.value] }])),
      pen: { ...this.pen },
      say: null,
      bubble: false,
      edges: new Map(this.edges),
    });
    return c;
  }
}

const SR_EFFECTS = ['color', 'fisheye', 'whirl', 'pixelate', 'mosaic', 'brightness', 'ghost'];

/* one running script */
class SrThread {
  constructor(player, target, id) {
    Object.assign(this, {
      player,
      target,
      id,
      status: 'run',
      warp: 0,
      spin: 0,
      calls: [],
      params: null,
      slept: false,
      turns: 0,
      did: 0,
      before: 0,
    });
    this.gen = srScript(this, target.blocks[id]?.next);
  }
  kill() {
    this.status = 'done';
  }
}

class SrPlayer {
  constructor(project, { seed = 1, answers = [], limit = SR_LIMIT } = {}) {
    this.targets = project.targets.map(tg => new SrTarget(tg, this)).sort((a, b) => a.layer - b.layer);
    this.stage = this.targets.find(o => o.isStage) || this.targets[0];
    this.originals = project.targets.map(tg => this.targets.find(o => o.name === String(tg.name ?? '') && o.isStage === !!tg.isStage));
    Object.assign(this, {
      limit,
      threads: [],
      frame: 0,
      redraw: false,
      random: srRandom(seed),
      keys: new Set(),
      mouse: { x: 0, y: 0, down: false },
      answers: [...answers],
      asked: 0,
      answer: '',
      questions: [],
      later: [], // what happens by itself after some time: () => is it done?
      timerFrom: 0,
      ops: 0,
      clones: 0,
      events: [], // { frame, kind, who, value }: said, sound, message, question …
      lines: [], // pen
      unsup: new Map(), // blocks that cannot be played → name of the figure
      uses: new Set(), // 'random', 'clock', 'color', 'mouse', 'loud': the result depends on something outside
      active: null,
    });
  }

  log(kind, target, value) {
    if (this.events.length < 5000) this.events.push({ frame: this.frame, kind, who: target.original.name, stage: target.isStage, value });
  }
  line(o, from) {
    if (this.lines.length < 20000) this.lines.push({ frame: this.frame, a: from, b: [o.x, o.y], color: o.pen.color, size: o.pen.size });
    this.log('pen', o, 1);
  }
  get now() {
    return this.frame * SR_FRAME;
  }

  /* ---------- starting scripts ---------- */
  /* match(block) → is it this one? The figure in front comes first. */
  start(opcode, match = null, only = null) {
    const out = [],
      list = only ? [only] : [...this.targets].reverse();
    for (const o of list)
      for (const [id, b] of o.scripts) {
        if (b.opcode !== opcode || (match && !match(b))) continue;
        const i = this.threads.findIndex(th => th.target === o && th.id === id && (SR_RESTARTS[opcode] || th.status !== 'done'));
        if (i >= 0 && !SR_RESTARTS[opcode]) continue;
        this.ops += 2 + this.threads.length / 20;
        const th = new SrThread(this, o, id);
        if (i >= 0)
          this.threads[i] = th; // one that starts itself again still goes on until it gives way
        else this.threads.push(th);
        out.push(th);
        this.idle = false; // who waited for the old one goes on in this picture
      }
    return out;
  }

  flag() {
    this.stopAll();
    this.answer = '';
    this.timerFrom = this.now;
    this.targets.forEach(o => o.edges.clear());
    this.start('event_whenflagclicked');
    return this;
  }
  key(name, down = true) {
    if (!down) this.keys.delete(name);
    else {
      this.keys.add(name);
      this.start('event_whenkeypressed', b => srFieldOf(b, 'KEY_OPTION') !== 'any' && srKey(srFieldOf(b, 'KEY_OPTION')) === name);
      this.start('event_whenkeypressed', b => srFieldOf(b, 'KEY_OPTION') === 'any');
    }
    return this;
  }
  click(target) {
    const o = typeof target === 'string' ? this.targets.find(x => x.name === target && !x.isClone) : target;
    if (o) this.start(o.isStage ? 'event_whenstageclicked' : 'event_whenthisspriteclicked', null, o);
    return this;
  }
  broadcast(name) {
    const n = String(name).toUpperCase();
    return this.start('event_whenbroadcastreceived', b => String(srFieldOf(b, 'BROADCAST_OPTION')).toUpperCase() === n);
  }

  stopAll() {
    this.targets = this.targets.filter(o => !o.isClone);
    this.clones = 0;
    this.targets.forEach(o => {
      o.effects = {};
      o.say = null;
      o.bubble = false;
    });
    this.redraw = true; // the effects are taken away: this picture is finished
    this.questions = [];
    this.active?.kill();
    this.threads.forEach(th => th.target.isClone && th.kill());
    this.threads = []; // the others still have their turn in this round, as in Scratch
  }
  stopOf(target, except) {
    this.threads.forEach(th => th.target === target && th !== except && th.kill());
    const first = this.questions[0];
    this.questions = this.questions.filter(q => q.target !== target);
    if (first?.target === target) {
      target.talk('', 'say');
      this.showQuestion();
    }
  }

  addClone(from) {
    if (from.isStage || this.clones >= this.limit.clones) return;
    const c = from.clone();
    this.clones++;
    this.targets.splice(this.targets.indexOf(from), 0, c);
    this.start('control_start_as_clone', null, c);
    if (c.visible) this.redraw = true;
    this.log('clone', from, 1);
  }
  removeClone(o) {
    this.targets.splice(this.targets.indexOf(o), 1);
    this.clones--;
    this.stopOf(o);
  }

  /* ---------- questions ---------- */
  ask(target, text) {
    const q = { target, text: String(text), from: this.frame, done: false, bubble: target.visible && !target.isStage };
    this.questions.push(q);
    this.log('ask', target, q.text);
    if (this.questions.length === 1) this.showQuestion();
    return q;
  }
  showQuestion() {
    const q = this.questions[0];
    if (!q) return;
    q.from = this.frame;
    if (q.bubble) q.target.talk(q.text, 'ask');
  }
  reply(text) {
    const q = this.questions.shift();
    this.answer = String(text);
    if (!q) return;
    if (q.bubble) q.target.talk('', 'say');
    q.done = true;
    this.showQuestion();
  }

  /* ---------- one picture ---------- */
  step() {
    this.frame++;
    this.threads = this.threads.filter(th => th.status !== 'done');
    /* half a second after a question the next answer is typed in; without one the script waits, as in Scratch */
    const q = this.questions[0];
    if (q && this.answers.length && this.frame - q.from >= 15) this.reply(this.answers[this.asked++ % this.answers.length]);
    this.later = this.later.filter(f => !f());
    for (const th of this.threads) if (th.status === 'wait' && th.until()) th.status = 'run';
    this.edgeHats();
    this.redraw = false;
    let passes = 0,
      first = true;
    for (;;) {
      if (!this.threads.length) break;
      let running = 0,
        ended = false;
      this.idle = true; // as long as everyone only waits and looks, another round in this picture changes nothing
      const list = this.threads;
      for (let i = 0; i < list.length; i++) {
        const th = (this.active = list[i]);
        if (th.status === 'tick' && first) th.status = 'run';
        if (th.status === 'run') this.advance(th);
        if (th.status === 'run') running++;
        if (th.status === 'done') ended = true;
      }
      first = false;
      if (ended) this.threads = this.threads.filter(th => th.status !== 'done');
      if (!running || this.redraw || this.idle || ++passes >= this.limit.passes || this.ops > this.limit.ops) break;
    }
    this.active = null;
    return this;
  }

  /* one script until it gives way */
  advance(th) {
    th.turns++;
    th.before = th.did;
    let r;
    try {
      r = th.gen.next();
    } catch (e) {
      if (!/call stack|recursion/i.test(e.message)) throw e;
      this.uses.add('endless'); // own blocks inside loops that call themselves
      return void th.kill();
    }
    if (r.value !== 'idle') this.idle = false;
    if (th.status === 'done') return;
    if (r.done) th.status = 'done';
    else if (r.value === 'tick') th.status = 'tick';
    else if (typeof r.value === 'function') {
      th.status = 'wait';
      th.until = r.value;
    }
  }

  /* “when timer > 10” starts at the moment when it becomes true */
  edgeHats() {
    for (const o of [...this.targets].reverse())
      for (const [id, b] of o.scripts) {
        if (b.opcode !== 'event_whengreaterthan') continue;
        const th = { player: this, target: o, calls: [] },
          timer = String(srFieldOf(b, 'WHENGREATERTHANMENU')).toLowerCase() === 'timer';
        if (!timer) this.uses.add('loud');
        const now = timer && (this.now - SR_FRAME - this.timerFrom) / 1000 > srNumber(srIn(th, b, 'VALUE'));
        if (now && !o.edges.get(id)) this.start('event_whengreaterthan', x => x === b, o);
        o.edges.set(id, now);
      }
  }

  run(frames) {
    for (let i = 0; i < frames; i++) this.step();
    return this;
  }
}

/* key names as in Scratch: “space”, “left arrow”, one letter in upper case */
function srKey(v) {
  const s = String(v);
  if (['space', 'left arrow', 'up arrow', 'right arrow', 'down arrow', 'enter'].includes(s)) return s;
  return s[0] === ' ' ? 'space' : (s[0] || '').toUpperCase();
}
