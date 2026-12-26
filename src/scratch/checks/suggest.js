/* Finds the checks of a solution by itself: plays it, looks at what every figure does after the flag, a key or a click, and
   links it with the lines of the barème. Only what the solution really shows is suggested; the teacher changes what he wants. */

/* what the user can do in this project: 'flag', 'key:space', 'hold:right arrow', 'click:Fisch', 'stage' */
function skStartsOf(project) {
  const flag = project.targets.some(tg => Object.values(tg.blocks || {}).some(b => b?.opcode === 'event_whenflagclicked'));
  const list = skOtherStarts(project, '').filter(s => s !== 'flag');
  const keys = new Set(list.filter(s => s.startsWith('key:')).map(s => s.slice(4)));
  return [...(flag ? ['flag'] : []), ...list.filter(s => !s.startsWith('hold:') || !keys.has(s.slice(5)))];
}

/* answers that matter: the ones the solution compares with, and an ordinary one */
function skAnswersOf(project) {
  const out = new Set();
  let asks = false,
    counts = false;
  for (const tg of project.targets) {
    const all = tg.blocks || {};
    const has = id => typeof id === 'string' && all[id] && (all[id].opcode === 'sensing_answer' || Object.values(all[id].inputs || {}).some(i => has(i[1]))); // prettier-ignore
    for (const b of Object.values(all)) {
      if (b?.opcode === 'sensing_askandwait') asks = true;
      if (!/^operator_/.test(b?.opcode || '')) continue;
      const ins = Object.values(b.inputs || {});
      if (!ins.some(i => has(i[1]))) continue;
      const lit = ins.map(i => (Array.isArray(i[1]) ? i[1][1] : null)).find(x => x != null && String(x) !== '');
      if (['operator_equals', 'operator_gt', 'operator_lt'].includes(b.opcode) && lit != null) {
        out.add(String(lit));
        if (b.opcode !== 'operator_equals' && !Number.isNaN(+lit)) [+lit - 1, +lit + 1].forEach(n => out.add(String(n)));
      } else if (/_(add|subtract|multiply|divide|mod|round|mathop)$/.test(b.opcode)) counts = true;
    }
  }
  return asks ? [...new Set([...out, counts ? '7' : 'Lea'])].slice(0, 5) : [''];
}

const skRound = s => (Math.abs(s - Math.round(s * 2) / 2) < 0.08 ? Math.round(s * 2) / 2 : Math.round(s * 10) / 10);

/* what one figure does after one start → [{ what, … }] */
function skDoes(films, who, start, answer) {
  const kind = start.split(':')[0],
    o = { answers: answer ? [answer] : [] },
    film = films.get(start, o),
    base = kind === 'flag' ? null : films.get(start, { ...o, act: false });
  let v = new SkView(film, base, who, 8);
  const out = [],
    add = (what, more) => out.push({ what, ...more }),
    stage = film.player.stage.name === who;
  const chance = film.player.uses.has('random');

  if (kind === 'flag') {
    const moved = films.get(start, { ...o, moved: true }).upTo(30);
    if (!stage) {
      const same = (moved.spots.get(who) || []).filter(s => s[0] <= 2),
        hit = (film.spots.get(who) || []).find((s, i) => s[0] <= 2 && same[i] && s[1] === same[i][1] && s[2] === same[i][2]);
      if (hit) add('place', { x: skNum(hit[1]), y: skNum(hit[2]) });
      const [a, b] = [film.fig(who, 2).size, moved.fig(who, 2).size];
      if (Math.abs(a - b) < 0.01) add('size', { size: skNum(a), secsWatch: 1 });
    } else
      for (const n of Object.keys(film.pics[0].vars)) {
        const [a, b] = [film.pics[2].vars[n], moved.pics[2].vars[n]];
        if (a === b && film.pics[10].vars[n] === a) add('value', { name: n, value: String(a), secsWatch: 0.3 });
      }
  }
  if (!stage) {
    let way = v.way(),
      dir = skHeading(way),
      watch = 8;
    if (dir) {
      const there = () => (skBackForth(way.map(p => p[0])) ? 'sides' : skBackForth(way.map(p => p[1])) ? 'updown' : '');
      while (!there() && watch < 60 && v.lasts(skSteps(way).map((d, i) => (d > 0.01 ? i + 1 + v.from : 0)).filter(Boolean))) {
        v = new SkView(film, base, who, (watch = watch * 2));
        way = v.way();
      }
      const steps = skSteps(way).filter(d => d > 0.01),
        moved = skSteps(way).map((d, i) => (d > 0.01 ? v.from + 1 + i : 0)).filter(Boolean),
        on = v.lasts(moved),
        end = way[way.length - 1],
        both = there(),
        mid = skMedian(steps),
        even = steps.filter(d => Math.abs(d - mid) < 0.02).length > steps.length * 0.8;
      const more = { dir: both || (chance && !on ? 'any' : dir), on, secsWatch: watch };
      if ((on || kind === 'hold') && even) more.step = skNum(mid);
      if (!on && !both && !chance) {
        const up = dir === 'up' || dir === 'down',
          [far, aside] = up ? [Math.abs(end[1]), Math.abs(end[0])] : [Math.abs(end[0]), Math.abs(end[1])];
        const last = v.at(v.to),
          edge = Math.abs(up ? last.y : last.x) > (up ? 140 : 190); // it stops because the stage ends
        if (aside < 1 && far > 1 && !edge && kind !== 'hold') more.by = skNum(far);
        if (moved.length > 4) more.slow = true;
      }
      const wild = !on && [0, 1].every(i => Math.max(...way.map(p => Math.abs(p[i]))) > 10) && both; // round a square: says nothing
      if (!wild && !(kind === 'flag' && out.some(x => x.what === 'place') && !on && moved[moved.length - 1] <= 2)) add('moves', more);
      if (both === 'sides' && v.each(f => f.style === 'left-right' && f.dir < 0).some(Boolean)) add('upright', { secsWatch: watch });
      v = new SkView(film, base, who, 8);
    }
    const dirs = v.changes(f => f.dir);
    if (dirs.length && !out.some(x => x.what === 'upright' || x.dir === 'sides' || x.dir === 'updown') && v.at(dirs[0]).style === 'all around') {
      const on = v.lasts(dirs);
      const by = sum(dirs.map(k => srWrap(v.at(k).dir - v.at(k - 1).dir, -179, 180)));
      if (on || Math.abs(by) > 1) add('turns', on ? { on } : { by: skNum(by) });
    }
    const looks = v.changes(f => f.costume);
    if (looks.length) {
      const on = v.lasts(looks) && looks.length > 5,
        gap = looks.length > 2 ? (skMedian(looks.slice(1).map((k, i) => k - looks[i])) * SR_FRAME) / 1000 : 0;
      add('costume', { ...(on ? { on } : { times: looks.length }), ...(gap > 0.06 ? { pace: Math.round(gap * 100) / 100 } : {}) });
    }
    const said = new Map(v.bubbles().map(b => [b.text, b]));
    for (const b of [...said.values()].slice(0, 5)) add('says', { text: b.text, ...(b.open ? {} : { secs: skRound(b.secs) }) });
    for (const e of film.events('ask', who, v.from, v.to).slice(0, 3)) add('asks', { text: e.value });
    if (kind !== 'flag' || films.get(start, { ...o, moved: 'look' }).upTo(2).fig(who, 2).visible === film.fig(who, 2).visible)
      add(v.at(kind === 'flag' ? 2 : v.to).visible ? 'show' : 'hide');
    const sizes = v.changes(f => f.size);
    if (sizes.length && !out.some(x => x.what === 'size')) add('size', { dir: v.at(sizes[0]).size > v.at(sizes[0] - 1).size ? 'bigger' : 'smaller' });
    add('clones');
    const ink = film.player.lines.filter(l => l.a && l.frame > v.from && l.frame <= v.to);
    if (ink.length) add('pen', chance ? {} : { long: Math.round(sum(ink.map(l => Math.hypot(l.b[0] - l.a[0], l.b[1] - l.a[1])))) });
  } else {
    const list = v.changes(f => f.costume);
    if (list.length) add('backdrop', { to: list.length === 1 ? String(film.player.stage.costumes[v.at(list[0]).costume].name) : '' });
    add('sound');
    if (kind !== 'flag') {
      add('stops');
      for (const n of Object.keys(film.pics[0].vars)) {
        const d = srNumber(film.pics[v.to].vars[n]) - srNumber(base.pics[v.to].vars[n]);
        if (d) add('value', { name: n, dir: d > 0 ? 'up' : 'down' });
      }
    }
    add('reacts');
  }
  return out;
} // prettier-ignore

/* → checks, linked with the barème. A generator: it stops after every step, so that the page can go on drawing. */
function* skSuggestSteps(sol, bareme = []) {
  const all = [];
  for (const [ex, films] of sol) {
    const project = films.project,
      figs = project.targets.filter(x => !x.isStage).map(x => x.name),
      stage = project.targets.find(x => x.isStage)?.name,
      starts = skStartsOf(project),
      answers = skAnswersOf(project);
    const mine = [];
    const add = c => {
      const x = { id: uid(), kind: 'stage', title: '', crit: '', rule: '', ex, ...c };
      const key = JSON.stringify([x.what, x.who, x.start, x.text, x.name, x.to]);
      if (!mine.some(y => y.key === key) && skSolutionDoes(x, sol).st === 'pass') mine.push({ key, c: x });
    };
    add({ what: 'there', who: '', start: 'open' });
    figs.forEach(who => add({ what: 'there', who, start: 'open', own: true }));
    yield all.length;
    for (const start of starts)
      for (const answer of answers) {
        for (const who of [...figs, stage]) {
          for (const x of skDoes(films, who, start, answer))
            add({ ...x, who: who === stage ? '' : who, start, ...(answer && ['says', 'moves', 'value', 'backdrop'].includes(x.what) ? { answer } : {}) });
          yield all.length;
        }
      }
    /* where a figure stands from the beginning, unless the flag puts it somewhere */
    for (const who of figs) {
      const tg = project.targets.find(x => x.name === who && !x.isStage),
        area = skArea(tg.x, tg.y);
      if (area !== 'middle' && !mine.some(m => m.c.who === who && m.c.what === 'place')) add({ what: 'place', who, start: 'open', area });
    }
    all.push(...mine.map(m => m.c));
    yield all.length;
  }
  return skLink(all, bareme, [...sol.keys()]);
} // prettier-ignore

/* ---------- the lines of the barème ---------- */
const SK_LINE = {
  there: c => (c.who ? /figur|sprite|lutin|personnage|objekt/ : /hintergrund|bühnenbild|arrière.?plan|backdrop|décor|background/),
  place: c =>
    c.area
      ? /position|ecke|oben|unten|links|rechts|platz|steht|coin|en haut|en bas|corner/
      : /gehe zu|position|startpunkt|beginn|coordonn|aller à|va à|go to|\bx\s*[:=]?\s*[-−–]?\d/,
  moves: c =>
    c.on
      ? /schritt|beweg|schwimm|fährt|fliegt|läuft|fortlaufend|immer|ändere [xy]|prall|\brand\b|avanc|déplac|boug|indéfiniment|rebond|\bbord\b|\bmove|steps|forever|bounce|edge/
      : /schritt|beweg|schwimm|fährt|fliegt|läuft|gleite|ändere [xy]|wiederhol|spring|fällt|avanc|déplac|boug|gliss|répét|\bmove|steps|glide|repeat|jump/,
  upright: () => /drehtyp|links.?rechts|kopf|sens de rotation|gauche.?droite|tête|rotation style|left.?right|upside/,
  costume: c => (c.pace ? /kostüm|costume|animation|warte|attend|\bwait/ : /kostüm|costume|animation/),
  says: () => /\bsag|sprech|denk|\bdire|\bdis\b|\bdit\b|bulle|\bsay|speech/,
  asks: () => /\bfrag|demand|question|\bask/,
  size: () => /größe|größer|kleiner|taille|grandi|rétréc|\bsize|bigger|smaller/,
  show: () => /zeig|erschein|sichtbar|montr|apparaî|\bshow|appear/,
  hide: () => /versteck|verschwind|cach|disparaî|\bhide|disappear/,
  backdrop: () => /bühnenbild|hintergrund|arrière.?plan|backdrop|décor|background/,
  turns: () => /dreh(?!typ)|tourn|\bturn|\bgrad\b|degré/,
  value: () => /variable|punkte(?!\s*\d)|score|zähler|compteur|counter/,
  sound: () => /klang|\bton\b|\btöne|geräusch|musik|\bson\b|sound|musique/,
  clones: () => /klon|clone/,
  pen: () => /stift|zeichn|\bmal(t|en)\b|dessin|stylo|\btrace|\bpen\b|\bdraw/,
  stops: () => /stopp|\bende\b|arrêt|\bstop/,
  reacts: () => /$^/,
};

const SK_KEYS = {
  space: /leertaste|espace|\bspace/,
  'right arrow': /pfeil\w*\s*(nach\s*)?rechts|rechte pfeil|flèche\s*(de\s*|vers la\s*)?droite|right arrow/,
  'left arrow': /pfeil\w*\s*(nach\s*)?links|linke pfeil|flèche\s*(de\s*|vers la\s*)?gauche|left arrow/,
  'up arrow': /pfeil\w*\s*(nach\s*)?oben|obere pfeil|flèche\s*(vers le\s*)?haut|up arrow/,
  'down arrow': /pfeil\w*\s*(nach\s*)?unten|untere pfeil|flèche\s*(vers le\s*)?bas|down arrow/,
};
const SK_START_WORDS = {
  flag: /flagge|fahne|⚑|drapeau|\bflag/,
  key: /taste|touche|\bkey\b/,
  hold: /taste|touche|\bkey\b/,
  click: /angeklickt|anklick|\bklick|\bclic|\bclique|\bclick/,
  stage: /bühne\s+(ange)?klick|clic\w*\s+sur la scène|stage clicked/,
};

/* does this line speak about this start? 1 yes, -1 about another one, 0 says nothing */
function skStartFits(text, start) {
  const [kind, value] = [start.split(':')[0], start.split(':').slice(1).join(':')];
  if (kind === 'open') return Object.values(SK_START_WORDS).some(rx => rx.test(text)) ? -1 : 0;
  const key = Object.keys(SK_KEYS).find(k => SK_KEYS[k].test(text));
  if (kind === 'key' || kind === 'hold') {
    if (key) return key === value ? 1 : -1;
    if (SK_START_WORDS.key.test(text)) return value.length > 1 || new RegExp(`(^|[^\\p{L}])${value.toLowerCase()}([^\\p{L}]|$)`, 'u').test(text) ? 1 : -1; // prettier-ignore
    return SK_START_WORDS.flag.test(text) || SK_START_WORDS.click.test(text) ? -1 : 0;
  }
  if (key) return -1;
  const flag = SK_START_WORDS.flag.test(text),
    click = SK_START_WORDS.click.test(text);
  if (kind === 'flag') return flag ? 1 : click || SK_START_WORDS.key.test(text) ? -1 : 0;
  return click && !flag ? 1 : flag || SK_START_WORDS.key.test(text) ? -1 : 0;
}

const skExWords = ex => normName(ex).split(' ').filter(w => w.length > 2 && !/^(losung|loesung|solution|corrige|muster|ubung|uebung|exercice|test|sb3|der|die|das)$/.test(w)); // prettier-ignore

/* how well a line fits a check: 0 = not at all */
function skLineScore(c, text, b, o) {
  const s = String(text || '').toLowerCase();
  if (!s) return 0;
  const start = skStartFits(s, c.start);
  if (start < 0) return 0;
  let n = SK_LINE[c.what](c).test(s) ? 2 : 0;
  if (c.what === 'reacts') n = start > 0 ? 2 : 0;
  if (c.what === 'says' && skLoose(c.text).length > 2 && skLoose(s).includes(skLoose(c.text))) n += 2;
  if (c.what === 'value' && c.name && skLoose(s).includes(skLoose(c.name))) n += 2;
  if (c.what === 'there' && c.who && skLoose(s).includes(skLoose(c.who)) && s.length < 40) n += 1;
  if (!n) return 0;
  const names = o.figs.filter(f => skLoose(f).length > 2 && normName(s).split(' ').includes(normName(f)));
  if (c.who && names.length) n += names.includes(c.who) ? 1 : -2;
  const where = normName(`${b.q || ''} ${b.label}`).split(' '),
    words = skExWords(c.ex);
  if (words.some(w => where.includes(w))) n += 1;
  else if (o.exs.some(e => e !== c.ex && skExWords(e).some(w => where.includes(w)))) return 0;
  else if (o.exs.length > 1 && o.heads.length === o.exs.length && o.heads.indexOf(b.q || '') !== o.exs.indexOf(c.ex)) return 0;
  return n > 1 ? n + start : 0;
}

/* every line gets the checks that belong to it; a check that belongs to two lines is there twice */
function skLink(list, bareme, exs) {
  const o = { exs, heads: [...new Set(bareme.map(b => b.q || ''))], figs: [...new Set(list.map(c => c.who).filter(Boolean))] },
    links = [];
  const take = (b, rule, text) => {
    const all = list.map(c => [c, skLineScore(c, text, b, o)]).filter(x => x[1] > 1),
      real = all.filter(x => x[0].what !== 'reacts');
    (real.length ? real : all.slice(0, 1)).forEach(([c]) => links.push({ c, crit: b.id, rule }));
    return all.length > 0;
  };
  bareme.forEach(b => {
    const gives = (b.rules || []).filter(r => r.pts > 0);
    const parts = gives.length > 1 ? gives.filter(r => take(b, r.id, r.text)) : [];
    if (!parts.length) take(b, '', b.label) || take(b, '', b.answer);
  });
  const out = [];
  list.forEach(c => {
    const mine = links.filter(l => l.c === c);
    if (!mine.length && c.what !== 'reacts' && !(bareme.length && c.what === 'there')) out.push(c);
    mine.forEach((l, i) => out.push({ ...c, id: i ? uid() : c.id, crit: l.crit, rule: l.rule }));
  });
  return out;
}

function skSuggest(sol, bareme) {
  const g = skSuggestSteps(sol, bareme);
  let x;
  do x = g.next();
  while (!x.done);
  return x.value;
}
