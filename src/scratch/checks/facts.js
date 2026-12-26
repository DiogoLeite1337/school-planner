/* Scratch checks, step 2: what can be seen in a film. Every kind of fact looks at the stage, never at the blocks: how a
   student got there does not matter (only 'block' looks at the blocks, for tests that ask for a certain one).

   A check: { id, kind: 'stage', title, crit, rule?, ex, start, who, what, … }
     ex = the exercise (file of the solution) · start = see film.js · who = figure of the solution, '' = the stage · what = one of SK_FACTS
   see(c, view) → true, or { st: 'near' | 'fail' | …, got: [word, values] }: what is there instead (words.js says it) */

/* one figure in one film, from the moment something happens; base = the same film without the click or key */
class SkView {
  constructor(film, base, who, secs) {
    Object.assign(this, { film, base, who, from: film.from, to: Math.min(SK_MAX, film.from + skSecs(secs)) });
    film.upTo(this.to);
    base?.upTo(this.to);
  }
  at(k) {
    return this.film.fig(this.who, k);
  }
  /* values of the figure from the moment before it happens */
  each(f) {
    const out = [];
    for (let k = this.from; k <= this.to; k++) out.push(f(this.at(k), k));
    return out;
  }
  /* how far it is from where it would be without the click or key; after the flag: from the place it was put to first */
  way() {
    const film = this.film;
    if (this.base) {
      /* it stops while it would have gone on: that is no movement */
      const still = this.each(o => o).every(o => o.x === this.at(this.from).x && o.y === this.at(this.from).y);
      return this.each((o, k) => (still ? [0, 0] : [o.x - this.base.fig(this.who, k).x, o.y - this.base.fig(this.who, k).y]));
    }
    const all = this.each(o => [o.x, o.y]),
      step = skMedian(
        skSteps(all)
          .slice(1)
          .filter(d => d > 0.01),
      );
    let [x, y] = all[0],
      last = all[0];
    if (step)
      for (const [, sx, sy] of film.places(this.who, this.from, this.from + 1)) {
        if (Math.hypot(sx - last[0], sy - last[1]) > step * 1.5 + 0.5) [x, y] = [sx, sy]; // “go to”, not a step
        last = [sx, sy];
      }
    return all.map((p, i) => (i || !step ? [p[0] - x, p[1] - y] : [0, 0]));
  }
  /* pictures in which a value changes, without the changes that come anyway */
  changes(f) {
    const list = src => {
      const out = [];
      for (let k = this.from + 1; k <= this.to; k++) if (f(src.fig(this.who, k)) !== f(src.fig(this.who, k - 1))) out.push(k);
      return out;
    };
    const mine = list(this.film);
    if (!this.base) return mine;
    const anyway = list(this.base);
    if (mine.length <= anyway.length) return [];
    const had = new Set(anyway);
    return mine.filter(k => !had.has(k));
  }
  /* speech bubbles: { text, type, from, secs, open } */
  bubbles() {
    const out = [];
    let last = null;
    for (let k = this.from + 1; k <= this.to; k++) {
      const say = this.at(k).say,
        now = say && say.type !== 'ask' ? say : null;
      if (now && last?.say === now) last.end = k;
      else if (now) out.push((last = { say: now, text: now.text, type: now.type, from: k, end: k }));
      else last = null;
    }
    return out.map(b => ({ ...b, secs: ((b.end - b.from + 1) * SR_FRAME) / 1000, open: b.end >= this.to }));
  }
  /* is it still going on at the end? list = pictures in which it happens */
  lasts(list) {
    return list.length > 2 && list[list.length - 1] > this.to - (this.to - this.from) / 4;
  }
}

const skWords = s =>
  String(s ?? '')
    .replace(/\s+/g, ' ')
    .trim();
const skLoose = s => normName(skWords(s)).replace(/[^\p{L}\p{N}]+/gu, '');

/* same text? 'pass' | 'near' (other signs, a small spelling mistake) | '' */
function skSameText(want, got) {
  const a = skWords(want),
    b = skWords(got);
  if (a === b) return 'pass';
  if (a && b && !Number.isNaN(+a) && !Number.isNaN(+b)) return Math.abs(a - b) < 0.006 ? 'pass' : '';
  const x = skLoose(a),
    y = skLoose(b);
  if (!x || !y) return '';
  return x === y || (x.length > 3 && /\D/.test(x) && lev(x, y) <= Math.max(1, Math.floor(x.length / 6))) ? 'near' : '';
}

const skMedian = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];

/* where it goes first: 'left' | 'right' | 'up' | 'down' | '' */
function skHeading(way) {
  const far = Math.max(...way.map(p => Math.hypot(...p)));
  if (far < 1) return '';
  const [x, y] = way.find(p => Math.hypot(...p) >= Math.min(far, 8));
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down';
}

/* there and back at least once, along one direction */
function skBackForth(list) {
  let lo = Infinity,
    hi = -Infinity,
    up = 0,
    down = 0;
  for (const v of list) {
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
    if (v > lo + 20) {
      up = 1;
      if (down) return true;
    }
    if (v < hi - 20) {
      down = 1;
      if (up) return true;
    }
    if (up && v === hi) lo = v;
    if (down && v === lo) hi = v;
  }
  return false;
}

const skSteps = way => way.slice(1).map((p, i) => Math.hypot(p[0] - way[i][0], p[1] - way[i][1]));

/* the area of the stage a place is in: 'top right', 'middle', … */
function skArea(x, y) {
  const v = y > 45 ? 'top' : y < -45 ? 'bottom' : '',
    h = x > 60 ? 'right' : x < -60 ? 'left' : '';
  return [v, h].filter(Boolean).join(' ') || 'middle';
}

const skFail = (...got) => ({ st: 'fail', got });
const skNear = (...got) => ({ st: 'near', got });
const skNum = v => Math.round(v * 10) / 10;

const SK_CAT = ['b7853f557e4426412e64bb3da6531a99', 'e6ddc55a6ddd9cc9d84fe0b4c21e016f', 'bcf454acf82e4504149f7ffe07081dbc', '0fb9be3e8397c983338cb71dc84d0b25', '09dc888b0b7df19f70d81588ae73420e', '3696356a03a8d938318876a593572843']; // prettier-ignore
const SK_EMPTY = 'cd21514d0531fdffb22204e0ec5ed84a'; // the white backdrop of a new project

const SK_FACTS = {
  /* the figure (or an own backdrop) is there */
  there: {
    any: true,
    see(c, v) {
      const tg = v.film.player.originals.find(o => o?.name === v.who);
      if (tg.isStage) return tg.costumes.some(x => x.assetId !== SK_EMPTY) || skFail('noBackdrop');
      if (!v.each(o => o.visible).some(Boolean)) return skNear('hidden');
      const cat = o => o.costumes.length && o.costumes.every(x => SK_CAT.includes(x.assetId));
      return cat(tg) && c.own ? skNear('cat') : true;
    },
  },

  /* a place: { x, y, tol } right after the start, or the area of the stage where it stands */
  place: {
    see(c, v) {
      if (c.area) {
        const o = v.film.pics[v.film.kind === 'open' ? 0 : v.to].figs[v.who],
          is = skArea(o.x, o.y);
        if (is === c.area) return true;
        const near = [...c.area.split(' ')].some(w => is.split(' ').includes(w));
        return (near ? skNear : skFail)('isAt', skNum(o.x), skNum(o.y));
      }
      const tol = +c.tol || 0.6,
        hit = (x, y) => (c.x === '' || c.x == null || Math.abs(x - c.x) <= tol) && (c.y === '' || c.y == null || Math.abs(y - c.y) <= tol);
      if (v.film.kind === 'open') {
        const o = v.film.pics[0].figs[v.who];
        return hit(o.x, o.y) || skFail('isAt', skNum(o.x), skNum(o.y));
      }
      const o = v.at(v.from + 1),
        saved = v.film.kind === 'flag' && !v.film.moved ? v.at(0) : null;
      if (saved && hit(saved.x, saved.y)) return true;
      const spots = v.film.places(v.who, v.from, v.to),
        first = spots.find(s => hit(s[1], s[2]));
      if (first) {
        const late = ((first[0] - v.from) * SR_FRAME) / 1000;
        return v.film.kind !== 'flag' || late <= (+c.within || 0.5) ? true : skNear('later', skNum(late));
      }
      const put = spots.find(s => s[0] === v.from + 1)?.slice(1) || [o.x, o.y],
        far = (a, b) => (b === '' || b == null ? 0 : Math.abs(a - b));
      return (Math.max(far(put[0], c.x), far(put[1], c.y)) <= 10 ? skNear : skFail)('isAt', ...put.map(skNum));
    },
  },

  /* it moves: dir 'right' | 'left' | 'up' | 'down' | 'sides' (there and back) | 'updown' | 'any' | 'no';
     by = how far altogether, step = how far at once, slow = not in one jump, on = all the time */
  moves: {
    slow: true,
    see(c, v) {
      const way = v.way(),
        steps = skSteps(way),
        moved = steps.map((d, i) => (d > 0.01 ? v.from + 1 + i : 0)).filter(Boolean),
        head = skHeading(way);
      if (c.dir === 'no') return head ? skFail('movesOn') : true;
      if (!head) return skFail('noMove');
      const ends = way[way.length - 1],
        name = head;
      if (c.dir === 'sides' || c.dir === 'updown') {
        const i = c.dir === 'sides' ? 0 : 1;
        if (!skBackForth(way.map(p => p[i]))) {
          const other = skBackForth(way.map(p => p[1 - i])),
            inside = v.each(o => Math.abs(i ? o.y : o.x) < (i ? 120 : 170)).slice(-30).every(Boolean); // prettier-ignore
          if (!other && inside && v.lasts(moved)) return skNear('onItsWay', name);
          return other ? skFail(i ? 'goesSides' : 'goesUpdown') : skFail('oneWay', name);
        }
      } else if (c.dir !== 'any' && head !== c.dir) return skFail('goes', name);
      if (c.on && !v.lasts(moved)) return skFail('stopsAfter', skNum(((moved[moved.length - 1] - v.from) * SR_FRAME) / 1000));
      if (c.by) {
        const far = c.dir === 'any' ? Math.hypot(...ends) : Math.abs(ends[c.dir === 'up' || c.dir === 'down' ? 1 : 0]);
        if (Math.abs(far - c.by) > Math.max(1, c.by * 0.03)) return skNear('far', skNum(far));
      }
      if (c.slow && moved.length < 3) return skNear('jumps');
      if (c.step) {
        const s = skMedian(steps.filter(d => d > 0.01));
        if (Math.abs(s - c.step) > Math.max(0.15, c.step * 0.04)) return skNear('step', skNum(s));
      }
      return true;
    },
  },

  /* it is never drawn upside down, although it turns round */
  upright: {
    slow: true,
    see(c, v) {
      const seen = v.each(o => o).slice(1),
        over = o => o.style === 'all around' && o.dir < -1 && o.dir > -179;
      if (seen.some(over)) return skFail('upsideDown');
      const turned = new Set(seen.map(o => o.dir < 0)).size > 1;
      if (!turned) return { st: 'hand', got: ['neverTurns'] };
      return seen.some(o => o.style === 'left-right' && o.dir < 0) ? true : skNear('noMirror');
    },
  },

  /* it changes its costume: times = how often altogether, on = all the time, pace = seconds between two changes */
  costume: {
    see(c, v) {
      const list = v.changes(o => o.costume),
        tg = v.film.player.originals.find(o => o?.name === v.who);
      if (!list.length) return tg.costumes.length < 2 ? skFail('oneCostume') : skFail('sameCostume');
      if (c.on && !v.lasts(list)) return skFail('costumeStops', list.length);
      if (c.times && list.length !== +c.times) return (Math.abs(list.length - c.times) <= 1 ? skNear : skFail)('costumeTimes', list.length);
      return skPace(c, list);
    },
  },

  /* it says something: text, secs = for how long ('' = does not matter) */
  says: {
    see(c, v) {
      const list = v.bubbles();
      if (!list.length) return skFail('silent');
      const rate = list.map(b => (skWords(c.text) ? skSameText(c.text, b.text) : 'pass')),
        i = rate.includes('pass') ? rate.indexOf('pass') : rate.indexOf('near');
      if (i < 0) return skFail('says', list[0].text);
      const b = list[i];
      if (rate[i] === 'near') return skNear('says', b.text);
      if (b.type === 'think') return skNear('thinks', b.text);
      if (c.secs && (b.open || Math.abs(b.secs - c.secs) > 0.2)) return b.open ? skNear('saysOn') : skNear('saysFor', skNum(b.secs));
      return true;
    },
  },

  /* the answer to a question; the answer that is typed in: c.answer */
  asks: {
    see(c, v) {
      const list = v.film.events('ask', v.who, v.from, v.to);
      if (!list.length) return skFail('noQuestion');
      if (!skWords(c.text)) return true;
      const rate = list.map(e => skSameText(c.text, e.value));
      return rate.includes('pass') || (rate.includes('near') ? skNear : skFail)('asks', list[0].value);
    },
  },

  /* its size: size = the value, or dir 'bigger' | 'smaller' */
  size: {
    see(c, v) {
      const was = v.at(v.from).size,
        is = v.at(v.to).size;
      if (c.size) return v.each(o => Math.abs(o.size - c.size) <= 1).some((ok, i) => ok && i) || skFail('size', skNum(is));
      const list = v.changes(o => o.size);
      if (!list.length) return skFail('sameSize');
      const first = v.at(list[0]).size - v.at(list[0] - 1).size;
      return (c.dir === 'bigger') === first > 0 || skFail(is > was ? 'getsBigger' : 'getsSmaller');
    },
  },

  show: { see: (c, v) => skAppears(v, true) },
  hide: { see: (c, v) => skAppears(v, false) },

  /* the backdrop changes: to = its name, '' = any other */
  backdrop: {
    stage: true,
    see(c, v) {
      const list = v.changes(o => o.costume),
        tg = v.film.player.stage;
      if (!list.length) return tg.costumes.length < 2 ? skFail('oneBackdrop') : skFail('sameBackdrop');
      if (!c.to) return c.on && !v.lasts(list) ? skFail('backdropStops') : true;
      const names = [...new Set(list.map(k => String(tg.costumes[v.at(k).costume].name)))];
      return names.some(n => skLoose(n) === skLoose(c.to)) || skNear('backdropIs', names[0]);
    },
  },

  /* it turns: by = degrees altogether, on = all the time */
  turns: {
    see(c, v) {
      const turn = src => {
        const out = [];
        for (let k = v.from + 1; k <= v.to; k++) out.push(srWrap(src.fig(v.who, k).dir - src.fig(v.who, k - 1).dir, -179, 180));
        return out;
      };
      const list = turn(v.film),
        anyway = v.base ? turn(v.base) : [],
        mine = list.map((d, i) => d - (anyway[i] || 0)),
        when = mine.map((d, i) => (Math.abs(d) > 0.01 ? v.from + 1 + i : 0)).filter(Boolean);
      if (!when.length) return skFail('noTurn');
      if (v.at(when[0]).style !== 'all around') return skFail('noTurnSeen');
      if (c.on && !v.lasts(when)) return skFail('turnStops');
      if (c.by) {
        const all = sum(mine);
        if (Math.abs(all - c.by) > 1)
          return Math.abs(Math.abs(all) - Math.abs(c.by)) > 1 ? skNear('turnsBy', skNum(all)) : skNear('turnsOther');
      }
      return true;
    },
  },

  /* a variable: name, value at the end, or dir 'up' | 'down' */
  value: {
    any: true,
    see(c, v) {
      const names = Object.keys(v.film.pics[0].vars),
        n = names.find(x => x === c.name) || names.find(x => skLoose(x) === skLoose(c.name)) || (names.length === 1 ? names[0] : '');
      if (!n) return skFail('noVariable', c.name);
      const is = v.film.pics[v.to].vars[n],
        was = v.base ? v.base.pics[v.to].vars[n] : v.film.pics[v.from + 1].vars[n];
      if (c.dir) {
        const d = srNumber(is) - srNumber(was);
        return d && d > 0 === (c.dir === 'up') ? true : skFail('valueIs', n, String(is));
      }
      const vals = v.each((o, k) => v.film.pics[k].vars[n]).slice(1);
      const s = skSameText(c.value, is);
      if (s) return s === 'pass' || skNear('valueIs', n, String(is));
      return vals.some(x => skSameText(c.value, x) === 'pass') ? skNear('valueOnce', n, String(is)) : skFail('valueIs', n, String(is));
    },
  },

  sound: { any: true, see: (c, v) => skHappens(v, 'sound') || skFail('noSound') },
  clones: { see: (c, v) => skHappens(v, 'clone') || skFail('noClone') },

  /* it draws with the pen: long = length of the line */
  pen: {
    see(c, v) {
      const lines = v.film.player.lines.filter(l => l.a && l.frame > v.from && l.frame <= v.to);
      if (!skHappens(v, 'pen')) return skFail('noPen');
      const long = sum(lines.map(l => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])));
      return !c.long || Math.abs(long - c.long) <= Math.max(3, c.long * 0.03) || skNear('penLong', Math.round(long));
    },
  },

  /* anything at all happens */
  reacts: {
    any: true,
    see(c, v) {
      const other = v.base || null,
        same = k => JSON.stringify(v.film.pics[k].figs) === JSON.stringify((other || v.film).pics[other ? k : v.from].figs);
      for (let k = v.from + 1; k <= v.to; k++) if (!same(k)) return true;
      const list = f => f.player.events.filter(e => e.frame > v.from && e.frame <= v.to).length;
      return list(v.film) > (other ? list(other) : 0) || skFail('nothingHappens');
    },
  },

  /* from then on nothing moves and changes any more */
  stops: {
    any: true,
    see(c, v) {
      const quiet = src => {
        const a = src.pics[Math.min(v.from + 30, v.to)];
        for (let k = v.from + 30; k <= v.to; k++) if (src.pics[k].figs !== a.figs && JSON.stringify(src.pics[k].figs) !== JSON.stringify(a.figs)) return false;
        return true;
      }; // prettier-ignore
      if (v.base && quiet(v.base)) return skFail('neverWent');
      return quiet(v.film) || skFail('goesOn');
    },
  },
};

const skHappens = (v, kind) =>
  v.film.events(kind, v.who === v.film.player.stage.name ? '' : v.who, v.from, v.to).length >
  (v.base?.events(kind, v.who === v.film.player.stage.name ? '' : v.who, v.from, v.to).length || 0);

function skAppears(v, on) {
  const seen = v.each(o => o.visible),
    base = v.base ? v.each((o, k) => v.base.fig(v.who, k).visible) : null;
  if (seen.some((x, i) => i && x === on && (base ? base[i] !== on : true))) return true;
  return skFail(on ? 'staysHidden' : 'staysVisible');
}

/* the time between two changes */
function skPace(c, list) {
  if (!c.pace || list.length < 3) return true;
  const gap = (skMedian(list.slice(1).map((k, i) => k - list[i])) * SR_FRAME) / 1000;
  return Math.abs(gap - c.pace) <= Math.max(0.05, c.pace * 0.35) || skNear('pace', Math.round(gap * 100) / 100);
}
