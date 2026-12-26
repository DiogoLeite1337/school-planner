/* Scratch checks, step 4: everything in words. Nouns that belong to Scratch are the German ones of the block lists. */
const SK_KEY_TEXT = {
  space: () => t('space bar'),
  'left arrow': () => '←',
  'right arrow': () => '→',
  'up arrow': () => '↑',
  'down arrow': () => '↓',
  enter: () => 'Enter',
  any: () => t('any key'),
};
const skKeyText = k => SK_KEY_TEXT[k]?.() ?? String(k).toUpperCase();

/* “click on Fisch” */
function skStartText(start) {
  const [kind, value] = [start.split(':')[0], start.split(':').slice(1).join(':')];
  return {
    open: () => t('without a click'),
    flag: () => '⚑',
    key: () => t('key {k}', { k: skKeyText(value) }),
    hold: () => t('key {k} held down', { k: skKeyText(value) }),
    click: () => t('click on {f}', { f: value }),
    stage: () => t('click on the stage'),
  }[kind]();
}

const SK_DIR_TEXT = {
  right: () => t('to the right'),
  left: () => t('to the left'),
  up: () => t('up'),
  down: () => t('down'),
  sides: () => t('to the left and to the right'),
  updown: () => t('up and down'),
  any: () => '',
};

const SK_AREA_TEXT = {
  middle: () => t('in the middle'),
  top: () => t('at the top'),
  bottom: () => t('at the bottom'),
  left: () => t('on the left'),
  right: () => t('on the right'),
  'top left': () => t('at the top left'),
  'top right': () => t('at the top right'),
  'bottom left': () => t('at the bottom left'),
  'bottom right': () => t('at the bottom right'),
};

const skNrText = v =>
  String(v ?? '')
    .replace('.', S.settings.language === 'en' ? '.' : ',')
    .replace('-', '−');

/* the name of a block, without its holes */
const skBlockText = op => (SB_LABELS[op]?.[0] || op).replace(/\s*%\d+\s*/g, ' … ').replace(/\s+/g, ' ').trim(); // prettier-ignore

/* what a check wants to see, e.g. “moves to the right, 50 steps”; the figure is named by the title */
const SK_WANT = {
  there: c => (c.who ? t('is there') : t('own backdrop')),
  place: c =>
    c.area
      ? t('stands {a}', { a: SK_AREA_TEXT[c.area]() })
      : t('goes to {p}', {
          p: [hasPoints(c.x) && `x ${skNrText(c.x)}`, hasPoints(c.y) && `y ${skNrText(c.y)}`].filter(Boolean).join(', '),
        }),
  moves: c =>
    c.dir === 'no'
      ? t('does not move')
      : [
          t('moves {d}', { d: SK_DIR_TEXT[c.dir]() }).trim(),
          c.by && t('{n} steps altogether', { n: skNrText(c.by) }),
          c.step && t('in steps of {n}', { n: skNrText(c.step) }),
          c.on && t('all the time'),
        ]
          .filter(Boolean)
          .join(', '),
  upright: () => t('is never upside down'),
  costume: c =>
    [
      c.times ? t('changes its costume {n}×', { n: c.times }) : t('changes its costume'),
      c.on && t('all the time'),
      c.pace && t('every {s} s', { s: skNrText(c.pace) }),
    ]
      .filter(Boolean)
      .join(', '),
  says: c => (skWords(c.text) ? t('says “{x}”', { x: c.text }) : t('says something')) + (c.secs ? ` (${skNrText(c.secs)} s)` : ''),
  asks: c => (skWords(c.text) ? t('asks “{x}”', { x: c.text }) : t('asks a question')),
  size: c => (c.size ? t('gets the size {n} %', { n: skNrText(c.size) }) : c.dir === 'bigger' ? t('gets bigger') : t('gets smaller')),
  show: () => t('appears'),
  hide: () => t('disappears'),
  backdrop: c => (c.to ? t('the backdrop changes to “{x}”', { x: c.to }) : t('the backdrop changes')),
  turns: c => (c.by ? t('turns by {n}°', { n: skNrText(c.by) }) : t('turns')) + (c.on ? ', ' + t('all the time') : ''),
  value: c => {
    const n = c.name || '…';
    return c.dir ? (c.dir === 'up' ? t('{v} goes up', { v: n }) : t('{v} goes down', { v: n })) : `${n} = ${c.value ?? ''}`;
  },
  sound: () => t('a sound is played'),
  clones: () => t('makes clones'),
  pen: c => (c.long ? t('draws, length {n}', { n: skNrText(c.long) }) : t('draws')),
  stops: () => t('everything stops'),
  reacts: () => t('something happens'),
  block: c => [...(c.need || []).map(skBlockText), ...(c.not || []).map(op => t('without {x}', { x: skBlockText(op) }))].join(', ') || '…',
};

const SK_GOT = {
  noFile: ex => t('no project for “{x}”', { x: ex }),
  noExercise: ex => t('the solution has no project “{x}”', { x: ex }),
  noFigure: f => t('there is no figure “{f}”', { f }),
  nothingChosen: () => t('nothing is chosen yet'),
  noBackdrop: () => t('only the white backdrop'),
  hidden: () => t('is there, but cannot be seen'),
  cat: () => t('still the cat'),
  isAt: (x, y) => t('is at x {x}, y {y}', { x: skNrText(x), y: skNrText(y) }),
  later: s => t('gets there only after {s} s', { s: skNrText(s) }),
  savedSo: () => t('is only saved like this: ⚑ does not set it'),
  notPlaced: () => t('⚑ does not put it anywhere'),
  noMove: () => t('does not move'),
  movesOn: () => t('moves'),
  goesSides: () => t('moves to the left and to the right'),
  goesUpdown: () => t('moves up and down'),
  oneWay: d => t('moves only {d}', { d: SK_DIR_TEXT[d]() }),
  onItsWay: d => t('is so slow that it is still on its way {d}', { d: SK_DIR_TEXT[d]() }),
  goes: d => t('moves {d}', { d: SK_DIR_TEXT[d]() }),
  stopsAfter: s => t('stops after {s} s', { s: skNrText(s) }),
  far: n => t('moves {n} steps altogether', { n: skNrText(n) }),
  jumps: () => t('jumps there at once'),
  step: n => t('moves in steps of {n}', { n: skNrText(n) }),
  upsideDown: () => t('is upside down on the way back'),
  neverTurns: () => t('never turns round: not to be seen here'),
  noMirror: () => t('is not upside down, but does not look the other way'),
  oneCostume: () => t('has only one costume'),
  sameCostume: () => t('keeps its costume'),
  costumeStops: n => t('changes only {n}×', { n }),
  costumeTimes: n => t('changes {n}×', { n }),
  pace: s => t('changes every {s} s', { s: skNrText(s) }),
  silent: () => t('says nothing'),
  says: x => t('says “{x}”', { x }),
  thinks: x => t('thinks “{x}” instead of saying it', { x }),
  saysOn: () => t('right text, but it stays there'),
  saysFor: s => t('right text, but for {s} s', { s: skNrText(s) }),
  noQuestion: () => t('asks nothing'),
  asks: x => t('asks “{x}”', { x }),
  size: n => t('size {n} %', { n: skNrText(n) }),
  sameSize: () => t('keeps its size'),
  getsBigger: () => t('gets bigger'),
  getsSmaller: () => t('gets smaller'),
  staysHidden: () => t('does not appear'),
  staysVisible: () => t('does not disappear'),
  oneBackdrop: () => t('there is only one backdrop'),
  sameBackdrop: () => t('the backdrop stays the same'),
  backdropStops: () => t('changes only at the beginning'),
  backdropIs: n => t('changes to “{x}”', { x: n }),
  noTurn: () => t('does not turn'),
  noTurnSeen: () => t('turns, but its rotation style does not show it'),
  turnStops: () => t('stops turning'),
  turnsBy: n => t('turns by {n}°', { n: skNrText(n) }),
  turnsOther: () => t('turns the other way round'),
  noVariable: n => t('there is no variable “{n}”', { n }),
  valueIs: (n, x) => `${n} = ${x === '' ? '–' : x}`,
  valueOnce: (n, x) => t('had the value, but ends with {x}', { x }),
  noSound: () => t('no sound is played'),
  noClone: () => t('makes no clone'),
  noPen: () => t('draws nothing'),
  penLong: n => t('draws, but the line has the length {n}', { n }),
  neverWent: () => t('nothing was moving before'),
  goesOn: () => t('it goes on'),
  nothingHappens: () => t('nothing happens'),
  always: () => t('happens, but also without it'),
  random: () => t('sometimes right, sometimes not: chance is involved'),
  otherFigure: f => t('right, but “{f}” does it', { f }),
  otherStart: s => t('right, but it starts with: {s}', { s: skStartText(s) }),
  noBlock: op => t('the block “{b}” is missing', { b: skBlockText(op) }),
  blockLoose: op => t('the block “{b}” lies there, but nothing starts it', { b: skBlockText(op) }),
  blockUsed: op => t('uses the block “{b}”', { b: skBlockText(op) }),
  doubt: k => SK_DOUBT[k](),
};

const SK_DOUBT = {
  block: () => t('has blocks that the planner cannot play: look at it yourself'),
  mouse: () => t('follows the mouse: look at it yourself'),
  loud: () => t('listens to the microphone: look at it yourself'),
  clock: () => t('uses the date or the time: look at it yourself'),
  endless: () => t('an own block calls itself without end'),
  much: () => t('too much happens for the planner: look at it yourself'),
};

const skGotText = got => (got?.length ? SK_GOT[got[0]](...got.slice(1)) : '');

/* the whole result in one line */
function skText(res) {
  if (res.st === 'pass') return t('right');
  if (res.st === 'sol') return t('The solution has a problem with this check');
  return skGotText(res.got);
}

const skWant = c => SK_WANT[c.what]?.(c) || '…';

/* the name of a check: “Fisch: moves to the right” · with more than one way to start: “⚑ · Fisch: …” */
function skTitle(c) {
  if (c.title) return c.title;
  const what = `${c.who ? c.who + ': ' : ''}${skWant(c)}`;
  if (c.start === 'open' || c.what === 'block') return what;
  return `${c.who && c.start === 'click:' + c.who ? t('click') : skStartText(c.start)} · ${what}`;
}
