/* Scratch checks, step 1: a film of what happens on the stage. The project is played with the same clicks and keys for the
   solution and for the student; the film keeps every picture and can go on when a check wants to see more.

   start = what the user does: 'open' (nothing) | 'flag' | 'key:space' | 'hold:right arrow' | 'click:Fisch' | 'stage' */
const SK_LEAD = 45; // pictures after the flag until a key is pressed or a figure is clicked
const SK_MAX = 2700; // 90 seconds

const skSecs = s => Math.ceil((s * 1000) / SR_FRAME);

class SkFilm {
  constructor(project, { start = 'flag', act = true, seed = 1, answers = [], moved = false, find = null } = {}) {
    this.player = new SrPlayer(project, { seed, answers });
    this.spots = new Map(); // figure → every place it was put to: [picture, x, y]
    this.player.onMove = o => {
      if (o.isClone || this.saved) return;
      const list = this.spots.get(o.name) || [];
      if (!list.length) this.spots.set(o.name, list);
      if (list.length < 20000) list.push([this.player.frame, o.x, o.y]);
    };
    [this.kind, this.value] = start.includes(':') ? [start.slice(0, start.indexOf(':')), start.slice(start.indexOf(':') + 1)] : [start, ''];
    if (find && this.kind === 'click') this.value = find(this.value);
    this.act = act;
    this.from = this.kind === 'flag' || this.kind === 'open' ? 0 : SK_LEAD; // last picture before it happens
    this.moved = moved;
    if (moved) this.shift(moved);
    this.pics = [this.shot()]; // picture 0 = the project as it was saved
  }

  /* everything a little different from what was saved: does the project set it by itself? 'look' = only shown or hidden */
  shift(what) {
    this.saved = true;
    for (const o of this.player.targets) {
      if (what === 'look') {
        if (!o.isStage) o.visible = !o.visible;
        continue;
      }
      for (const v of o.vars.values()) v.value = 17;
      if (o.isStage) continue;
      o.x = o.x > 0 ? -97 : 97;
      o.y = o.y > 0 ? -61 : 61;
      o.size *= 1.37;
    }
    this.saved = false;
  }

  happens(k) {
    const p = this.player,
      press = name => p.key(srKey(name));
    if (k === 1 && this.kind !== 'open' && (this.act || this.from)) p.flag();
    if (!this.act || !this.from) return;
    if (k === this.from + 1) {
      if (this.kind === 'key' || this.kind === 'hold') press(this.value);
      else if (this.kind === 'stage') p.click(p.stage);
      else if (this.kind === 'click') {
        const o = p.originals.find(x => x?.name === this.value);
        if (o?.visible) p.click(o);
      }
    }
    if (this.kind === 'hold' && k > this.from + 15 && k < this.from + 60) press(this.value); // a key that is held down comes again and again
    if (k === this.from + (this.kind === 'hold' ? 60 : 4) && ['key', 'hold'].includes(this.kind)) p.key(srKey(this.value), false);
  }

  /* the film up to picture k */
  upTo(k) {
    for (let i = this.pics.length; i <= Math.min(k, SK_MAX); i++) {
      this.happens(i);
      this.player.step();
      this.pics.push(this.shot());
    }
    return this;
  }

  shot() {
    const before = this.pics?.[this.pics.length - 1],
      figs = {};
    let same = !!before;
    for (const o of this.player.originals) {
      if (!o) continue;
      const had = before?.figs[o.name],
        now = { x: o.x, y: o.y, dir: o.dir, size: o.size, style: o.style, visible: o.visible, costume: o.costume, say: o.say };
      const equal = had && Object.keys(now).every(f => now[f] === had[f]);
      figs[o.name] = equal ? had : now;
      if (!equal) same = false;
    }
    const vars = {};
    for (const o of this.player.originals) if (o) for (const v of o.vars.values()) vars[v.name] ??= v.value;
    const sameVars = before && Object.keys(vars).every(n => vars[n] === before.vars[n]);
    return same && sameVars ? before : { figs, vars: sameVars ? before.vars : vars };
  }

  fig(name, k) {
    return this.pics[Math.min(k, this.pics.length - 1)].figs[name];
  }
  /* every place the figure was put to in these pictures: [picture, x, y] */
  places(name, from, to) {
    return (this.spots.get(name) || []).filter(s => s[0] > from && s[0] <= to);
  }
  events(kind, who, from, to) {
    return this.player.events.filter(e => e.kind === kind && (!who || e.who === who) && e.frame > from && e.frame <= to);
  }
  /* what the planner could not play, or what depends on something outside */
  get doubt() {
    const { uses, unsup, ops, clones, limit } = this.player;
    if (unsup.size) return 'block';
    for (const u of ['mouse', 'loud', 'clock', 'endless']) if (uses.has(u)) return u;
    return ops > limit.ops || clones >= limit.clones ? 'much' : '';
  }
}

/* all films of a project, made when they are needed */
class SkFilms {
  constructor(project, find) {
    this.project = project;
    this.find = find; // names of figures in the check → in this project
    this.made = new Map();
  }
  get(start, o = {}) {
    const key = JSON.stringify([start, o]);
    if (!this.made.has(key)) this.made.set(key, new SkFilm(this.project, { start, ...o, find: this.find }));
    return this.made.get(key);
  }
}
