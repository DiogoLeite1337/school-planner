/* The real Scratch 3 (package scratch-vm) as a judge. Not part of the planner: npm install scratch-vm somewhere and set SCRATCH_VM
   to its folder. The pictures are replaced by simple shapes, everything else is the original engine with a clock of its own. */
const J = require('./runner.cjs');
const real = { setTimeout: global.setTimeout, clearTimeout: global.clearTimeout, setImmediate: global.setImmediate, now: Date.now };
const FRAME = 33.3334;
let clock = 1e6,
  tick = 0,
  queue = [],
  nr = 0;
/* time stands still inside a picture */
let calls = 0; // “run without screen refresh” gives up after half a second: after 3000 looks at the clock
const fakeNow = () => (++calls % 3000 === 0 ? clock + 600 : clock + (tick += 1e-10));

const quiet = process.env.DEBUG ? null : () => {};
if (quiet) for (const k of ['log', 'warn', 'info', 'debug']) console['_' + k] = console[k];
let VM; // only loaded when it is needed

class Renderer {
  constructor() {
    this.n = 0;
    this.skins = 0;
  }
  find(id) {
    const t = this.runtime.targets.find(x => x.drawableID === id) || this.runtime.extra?.find(x => x.drawableID === id);
    return (
      t && {
        x: t.x,
        y: t.y,
        dir: t.direction,
        size: t.size,
        style: t.rotationStyle,
        visible: t.visible,
        shape: () => t.getCostumes()[t.currentCostume].shape,
        isStage: t.isStage,
      }
    );
  }
  createDrawable() {
    return ++this.n;
  }
  createTextSkin() {
    return ++this.skins;
  }
  updateTextSkin() {}
  destroySkin() {}
  destroyDrawable() {}
  setLayerGroupOrdering() {}
  draw() {}
  setDrawableOrder() {
    return 1;
  }
  getDrawableOrder() {
    return 1;
  }
  updateDrawablePosition() {}
  updateDrawableDirectionScale() {}
  updateDrawableVisible() {}
  updateDrawableSkinId() {}
  updateDrawableEffect() {}
  getNativeSize() {
    return [480, 360];
  }
  getCurrentSkinSize(id) {
    const o = this.find(id);
    return o ? [o.shape().w, o.shape().h] : [50, 30];
  }
  getBounds(id) {
    return J.srBounds(this.find(id));
  }
  getBoundsForBubble(id) {
    return this.getBounds(id);
  }
  getFencedPositionOfDrawable(id, [x, y]) {
    const o = this.find(id);
    if (!o || o.isStage) return [x, y];
    const b = J.srBounds(o),
      dx = x - o.x,
      dy = y - o.y,
      inset = Math.floor(Math.min(b.right - b.left, b.top - b.bottom) / 2);
    const sx = 240 - Math.min(15, inset),
      sy = 180 - Math.min(15, inset);
    if (b.right + dx < -sx) x = Math.ceil(o.x - (sx + b.right));
    else if (b.left + dx > sx) x = Math.floor(o.x + (sx - b.left));
    if (b.top + dy < -sy) y = Math.ceil(o.y - (sy + b.top));
    else if (b.bottom + dy > sy) y = Math.floor(o.y + (sy - b.bottom));
    return [x, y];
  }
  isTouchingDrawables(id, others) {
    const a = this.find(id);
    return J.srTouching(
      a,
      others
        .filter(i => i !== id)
        .map(i => this.find(i))
        .filter(Boolean),
    );
  }
  drawableTouching() {
    return false;
  }
}

/* events: { frame: [[kind, value], …] } → one text per picture */
async function play(project, events, frames, shot) {
  Object.assign(global, {
    setTimeout: (f, ms) => (queue.push({ id: ++nr, at: fakeNow() + (+ms || 0), f }), nr),
    clearTimeout: id => {
      queue = queue.filter(x => x.id !== id);
    },
  });
  Date.now = fakeNow;
  const pnow = global.performance.now;
  global.performance.now = fakeNow;
  const chance = Math.random;
  if (quiet) for (const k of ['log', 'warn', 'info', 'debug']) console[k] = quiet;
  const wait = () => new Promise(r => real.setImmediate(r));
  const out = [];
  try {
    VM ||= require(process.env.SCRATCH_VM || 'scratch-vm');
    const vm = new VM(),
      rt = vm.runtime,
      rd = new Renderer();
    rd.runtime = rt;
    rt.renderer = rd;
    rt.currentStepTime = 1000 / 30;
    const load = vm.loadProject(JSON.stringify(project, (k, v) => (k === 'shape' ? undefined : v)));
    let ready = false,
      failed = null;
    load.then(
      () => {
        ready = true;
      },
      e => {
        ready = true;
        failed = e;
      },
    );
    for (let i = 0; i < 3000 && !ready; i++) {
      queue.splice(0).forEach(x => x.f());
      await wait();
    }
    if (failed || !ready) throw failed || new Error('not loaded');
    rt.targets.forEach(t =>
      t.getCostumes().forEach((c, i) => {
        c.shape = project.targets.find(x => x.name === t.getName()).costumes[i].shape;
      }),
    );
    /* the engine stops a picture after 25 ms; here after 400 rounds */
    rt.sequencer.timer = {
      n: 0,
      start() {
        this.n = 0;
      },
      timeElapsed() {
        return ++this.n > 400 ? 99 : 0;
      },
    };
    /* speech bubbles are told apart by a random number, which is always the same here */
    const Target = rt.targets[0].constructor.prototype,
      keep = Target.setCustomState;
    Target.setCustomState = function (key, st) {
      if (key === 'Scratch.looks') {
        let id = 0;
        Object.defineProperty(st, 'usageId', {
          get: () => id,
          set: () => {
            id = ++nr;
          },
        });
      }
      return keep.call(this, key, st);
    };
    /* a clone exists for the renderer a moment before the engine lists it */
    const clone = rt.targets[0].constructor.prototype.makeClone;
    rt.targets[0].constructor.prototype.makeClone = function () {
      const c = clone.call(this);
      if (c) (rt.extra ||= []).push(c);
      return c;
    };
    Math.random = () => 0.37;
    rt.on('QUESTION', q => {
      rt.open = q;
    });
    clock = 1e6 + 1e5;
    tick = calls = 0;
    rt._step(); // the engine starts its clock with the first picture
    for (let k = 1; k <= frames; k++) {
      for (const [kind, v] of events[k] || []) {
        if (kind === 'flag') rt.greenFlag();
        else if (kind === 'key')
          vm.postIOData('keyboard', {
            key:
              { space: ' ', 'right arrow': 'ArrowRight', 'left arrow': 'ArrowLeft', 'up arrow': 'ArrowUp', 'down arrow': 'ArrowDown' }[v] ||
              v.toLowerCase(),
            isDown: true,
          });
        else if (kind === 'keyup')
          vm.postIOData('keyboard', {
            key:
              { space: ' ', 'right arrow': 'ArrowRight', 'left arrow': 'ArrowLeft', 'up arrow': 'ArrowUp', 'down arrow': 'ArrowDown' }[v] ||
              v.toLowerCase(),
            isDown: false,
          });
        else if (kind === 'click') {
          const t = rt.targets.find(x => x.getName() === v && (x.isStage || x.isOriginal));
          if (t) rt.startHats(t.isStage ? 'event_whenstageclicked' : 'event_whenthisspriteclicked', null, t);
        } else if (kind === 'answer') rt.emit('ANSWER', v);
      }
      clock = 1e6 + 1e5 + k * FRAME;
      tick = calls = 0;
      const due = queue.filter(x => x.at <= clock);
      queue = queue.filter(x => x.at > clock);
      due.sort((a, b) => a.at - b.at).forEach(x => x.f());
      await wait();
      await wait();
      rt._step();
      out.push(
        shot(
          rt.targets.map(t => {
            const st = t.getCustomState('Scratch.looks');
            return {
              name: t.getName(),
              stage: t.isStage,
              clone: !t.isOriginal && !t.isStage,
              x: t.x,
              y: t.y,
              dir: t.direction,
              size: t.size,
              visible: t.visible,
              costume: t.currentCostume,
              say: st?.text ? st.text : '',
              vars: Object.values(t.variables)
                .filter(v => v.type === '')
                .map(v => [v.name, v.value]),
              lists: Object.values(t.variables)
                .filter(v => v.type === 'list')
                .map(v => [v.name, v.value]),
            };
          }),
        ),
      );
    }
    rt.targets[0].constructor.prototype.makeClone = clone;
    Target.setCustomState = keep;
    vm.quit?.();
  } finally {
    Math.random = chance;
    Object.assign(global, { setTimeout: real.setTimeout, clearTimeout: real.clearTimeout });
    Date.now = real.now;
    global.performance.now = pnow;
    queue = [];
    if (quiet) for (const k of ['log', 'warn', 'info', 'debug']) console[k] = console['_' + k];
  }
  return out;
}

/* the same with the runner of the planner */
function ours(project, events, frames, shot) {
  const p = new J.SrPlayer(project, { limit: { ops: 4e6, passes: 400, clones: 300, list: 200000 } });
  p.random = () => 0.37;
  const out = [];
  for (let k = 1; k <= frames; k++) {
    for (const [kind, v] of events[k] || []) {
      if (kind === 'flag') p.flag();
      else if (kind === 'key') p.key(v.length === 1 ? v.toUpperCase() : v);
      else if (kind === 'keyup') p.key(v.length === 1 ? v.toUpperCase() : v, false);
      else if (kind === 'click') p.click(v);
      else if (kind === 'answer') p.reply(v);
    }
    p.step();
    out.push(
      shot(
        p.targets.map(o => ({
          name: o.name,
          stage: o.isStage,
          clone: !!o.isClone,
          x: o.x,
          y: o.y,
          dir: o.dir,
          size: o.size,
          visible: o.visible,
          costume: o.costume,
          say: o.say?.text || '',
          vars: [...o.vars.values()].map(v => [v.name, v.value]),
          lists: [...o.lists.values()].map(v => [v.name, v.value]),
        })),
      ),
    );
  }
  out.player = p;
  return out;
}

/* one picture as a list of values; clones of a figure in the order of their values */
const order = (a, b) => {
  for (let i = 0; i < 10; i++) {
    if (typeof a[i] === 'number' ? Math.abs(a[i] - b[i]) > 0.05 : a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return 0;
};
const shot = list =>
  list
    .map(o => [
      o.stage ? 0 : 1,
      o.name,
      o.clone ? 1 : 0,
      o.x,
      o.y,
      o.dir,
      o.size,
      +o.visible,
      o.costume,
      o.say,
      ...o.vars.flat(),
      ...o.lists.flat(3),
    ])
    .sort(order);

/* the engine measures a glide with a real clock: places may differ by a hair */
const near = (a, b) =>
  a === b || String(a).replace(/\d+\.\d+/g, n => (+n).toFixed(3)) === String(b).replace(/\d+\.\d+/g, n => (+n).toFixed(3));
const same = (a, b) =>
  a.length === b.length &&
  a.every(
    (x, i) =>
      x.length === b[i].length &&
      x.every(
        (v, j) =>
          v === b[i][j] ||
          (typeof v === 'number' &&
            typeof b[i][j] === 'number' &&
            (Math.abs(v - b[i][j]) < 0.05 || (Number.isNaN(v) && Number.isNaN(b[i][j])))) ||
          near(v, b[i][j]),
      ),
  );

module.exports = { play, ours, shot, same, J };
