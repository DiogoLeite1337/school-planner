/* A class of Scratch hand-ins for one test (5G, two exercises), with what the checks have to say about each.
   node class.cjs [folder]   writes the .sb3 files (with simple pictures), the solution and the expected results */
const fs = require('fs');
const { proj } = require('./programs.cjs');

/* ---------- short names for the blocks ---------- */
const FLAG = ['event_whenflagclicked'],
  CLICK = ['event_whenthisspriteclicked'],
  KEY = k => ['event_whenkeypressed', {}, { KEY_OPTION: k }],
  goTo = (x, y) => ['motion_gotoxy', { X: x, Y: y }],
  style = s => ['motion_setrotationstyle', {}, { STYLE: s }],
  move = n => ['motion_movesteps', { STEPS: n }],
  bounce = ['motion_ifonedgebounce'],
  next = ['looks_nextcostume'],
  wait = s => ['control_wait', { DURATION: s }],
  forever = (...b) => ['control_forever', {}, {}, b],
  repeat = (n, ...b) => ['control_repeat', { TIMES: n }, {}, b],
  when = (c, ...b) => ['control_if', { CONDITION: c }, {}, b],
  say = (text, s) => ['looks_sayforsecs', { MESSAGE: text, SECS: s }],
  y = n => ['motion_changeyby', { DY: n }],
  X = ['motion_xposition'],
  more = (a, b) => ['operator_gt', { OPERAND1: a, OPERAND2: b }],
  less = (a, b) => ['operator_lt', { OPERAND1: a, OPERAND2: b }],
  look = d => ['motion_pointindirection', { DIRECTION: d }],
  LR = style('left-right');

/* ---------- pictures ---------- */
const PICTURES = {
  himmel:
    '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#7ec8e3"/><rect y="300" width="480" height="60" fill="#e6c98f"/></svg>',
  weiss: '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#fff"/></svg>',
  vogel1:
    '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="40"><path d="M2 6l16 14L2 34z" fill="#e8590c"/><ellipse cx="42" cy="20" rx="27" ry="17" fill="#fd7e14"/><circle cx="56" cy="14" r="3" fill="#222"/></svg>',
  vogel2:
    '<svg xmlns="http://www.w3.org/2000/svg" width="70" height="40"><path d="M6 10l12 10L6 30z" fill="#e8590c"/><ellipse cx="42" cy="20" rx="27" ry="17" fill="#fd7e14"/><circle cx="56" cy="14" r="3" fill="#222"/></svg>',
  wolke:
    '<svg xmlns="http://www.w3.org/2000/svg" width="90" height="44"><ellipse cx="45" cy="26" rx="43" ry="16" fill="#748ffc"/><path d="M40 12l12-12 4 16z" fill="#4c6ef5"/></svg>',
  rakete1:
    '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="60"><path d="M4 28a21 24 0 0 1 42 0z" fill="#cc5de8"/><path d="M12 28v26M25 28v30M38 28v26" stroke="#9c36b5" stroke-width="4"/></svg>',
  rakete2:
    '<svg xmlns="http://www.w3.org/2000/svg" width="50" height="60"><path d="M4 28a21 24 0 0 1 42 0z" fill="#cc5de8"/><path d="M12 28l-6 20M25 28v22M38 28l6 20" stroke="#9c36b5" stroke-width="4"/></svg>',
  katze: '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><circle cx="30" cy="30" r="26" fill="#ffab19"/></svg>',
};
const EMPTY = 'cd21514d0531fdffb22204e0ec5ed84a',
  CAT = 'b7853f557e4426412e64bb3da6531a99';
const idOf = n => (n === 'weiss' ? EMPTY : n === 'katze' ? CAT : Buffer.from(n).toString('hex').padEnd(32, '0'));
const costume = n => {
  const [w, h] = PICTURES[n]
    .match(/width="(\d+)" height="(\d+)"/)
    .slice(1)
    .map(Number);
  return { name: n, assetId: idOf(n), md5ext: idOf(n) + '.svg', dataFormat: 'svg', rotationCenterX: w / 2, rotationCenterY: h / 2 };
};

/* a project: figures = [{ name, looks, scripts, x, y, … }] */
let made = 0;
function project(figures, backdrop = 'himmel') {
  const p = proj({ list: figures.map(f => ({ name: f.name, scripts: f.scripts, x: f.x || 0, y: f.y || 0, o: f.o || {} })) });
  p.targets[0].costumes = [costume(backdrop)];
  figures.forEach((f, i) => (p.targets[i + 1].costumes = f.looks.map(costume)));
  /* the numbers of the blocks are different in every project, as in Scratch */
  const mine = `p${++made}_`;
  return JSON.parse(JSON.stringify(p).replace(/"b(\d+)"/g, `"${mine}$1"`));
}
const first = (scripts, x = {}) =>
  project([{ name: 'Vogel', looks: ['vogel1', 'vogel2'], x: 50, scripts, ...x }, ...(x.also || [])], x.backdrop);
const second = (scripts, x = {}) =>
  project([{ name: 'Rakete', looks: ['rakete1', 'rakete2'], x: -160, y: -100, scripts, ...x }], x.backdrop);

const SWIM = [FLAG, goTo(-120, 0), LR, forever(move(4), bounce, next, wait(0.3))],
  RISE = [CLICK, repeat(8, y(6), next)],
  GREET = [KEY('space'), say('Guten Tag!', 3)];

const SOLUTION = { Der_Vogel: first([SWIM]), Die_Rakete: second([RISE, GREET]) };

/* label, points, question */
const F = 'Übung 1: Der Vogel',
  Q = 'Übung 2: Die Rakete';
const BAREME = [
  ['Hintergrund', 2, F],
  ['Figur', 4, F],
  ['Wenn Flagge angeklickt', 3, F],
  ['gehe zu x: −120 y: 0', 3, F],
  ['wiederhole fortlaufend: 4 Schritte, pralle vom Rand ab', 7, F],
  ['Drehtyp links-rechts', 5, F],
  ['nächstes Kostüm und warte 0,3 Sek. in der Schleife', 6, F],
  ['Figur', 4, Q],
  ['Position unten links', 2, Q],
  ['Wenn die Figur angeklickt wird', 3, Q],
  ['wiederhole 8 mal', 5, Q],
  ['ändere y um 6', 3, Q],
  ['nächstes Kostüm ', 3, Q],
  ['Taste Leertaste', 3, Q],
  ['sage Guten Tag! für 3 Sekunden', 7, Q],
];

/* name: [bird, rocket, what is not 'pass'] · the line of the barème is its number, starting with 0 */
const sensing = k => ['sensing_keypressed', { KEY_OPTION: ['sensing_keyoptions', {}, { KEY_OPTION: k }] }];
const STUDENTS = {
  /* everything right, in other ways than the solution */
  'Anna Weber': [first([SWIM]), second([RISE, GREET]), {}],
  'Ben Muller': [
    first([
      [FLAG, ['motion_setx', { X: -120 }], ['motion_sety', { Y: 0 }], LR, forever(move(4), bounce, wait(0.3))],
      [FLAG, forever(next, wait(0.3))],
    ]),
    second([
      [CLICK, look(0), repeat(8, move(6), next)],
      [KEY('space'), ['looks_say', { MESSAGE: 'Guten Tag!' }], wait(3), ['looks_say', { MESSAGE: '' }]],
    ]),
    {},
  ],
  'Clara Steffen': [
    first([
      [FLAG, goTo(-120, 0), LR, forever(move(4), when(more(X, '200'), look(-90)), when(less(X, '-200'), look(90)), next, wait(0.3))],
    ]),
    second([RISE, [FLAG, forever(when(sensing('space'), say('Guten Tag!', 3)))]]),
    {},
  ],
  'Dario Rossi': [first([SWIM], { name: 'Spatz' }), second([RISE, [KEY('any'), say('Guten Tag!', 3)]], { name: 'Rakete2' }), {}],
  /* small things: look yourself */
  'Elena Thill': [
    first([[FLAG, goTo(-120, 0), LR, forever(move(8), bounce, next, wait(0.3))]]),
    second([RISE, [KEY('space'), say('guten tag', 3)]]),
    { 4: 'near', 14: 'near' },
  ],
  'Felix Hoffmann': [
    first([[FLAG, LR, forever(move(4), bounce, next, wait(0.3))]], { x: -120 }),
    second([[CLICK, y(48), next], [KEY('space'), say('Guten Tag!', 5)]]),
    { 3: 'near', 10: 'near', 11: 'near', 12: 'fail', 14: 'near' },
  ],
  'Gina Kieffer': [
    first([[KEY('space'), goTo(-120, 0), LR, forever(move(4), bounce, next, wait(0.3))]]),
    second([RISE, [KEY('a'), say('Guten Tag!', 3)]], { x: 120 }),
    { 2: 'start', 3: 'start', 4: 'start', 5: 'start', 6: 'start', 8: 'near', 13: 'start', 14: 'start' },
  ],
  /* wrong */
  'Hugo Lang': [
    first([[FLAG, goTo(120, 0), forever(move(4), next, wait(0.3))]], { backdrop: 'weiss' }),
    second([[CLICK, repeat(5, y(-5))], GREET], { x: 0, y: 0 }),
    { 0: 'fail', 3: 'fail', 4: 'fail', 5: 'hand', 8: 'fail', 10: 'fail', 11: 'fail', 12: 'fail' },
  ],
  'Ines Pinto': [
    first([[FLAG, goTo(-120, 0), forever(move(4), bounce)], [next]]),
    second([RISE, GREET], { looks: ['katze', 'katze'] }),
    { 5: 'fail', 6: 'fail', 7: 'near' },
  ],
  /* blocks that nothing starts; no second exercise */
  'Jan Kremer': [
    first([[FLAG], [goTo(-120, 0), LR, forever(move(4), bounce, next, wait(0.3))]]),
    null,
    { 2: 'fail', 3: 'fail', 4: 'fail', 5: 'hand', 6: 'fail', 7: 'missing', 8: 'missing', 9: 'missing', 10: 'missing', 11: 'missing', 12: 'missing', 13: 'missing', 14: 'missing' },
  ],
  /* the scripts are in the wrong figure */
  'Kim Faber': [
    first([], { also: [{ name: 'Wolke', looks: ['wolke'], x: 0, y: 40, scripts: [[FLAG, goTo(-120, 0), LR, forever(move(4), bounce, wait(0.3))]] }] }),
    second([RISE, GREET]),
    { 3: 'name', 4: 'name', 5: 'name', 6: 'fail' },
  ],
}; // prettier-ignore

/* the starter project that everybody got */
const STARTER = first([], { x: 0 });

module.exports = { SOLUTION, BAREME, STUDENTS, STARTER, PICTURES, idOf };

if (require.main === module) {
  const names = Object.keys(STUDENTS);
  const pack = p => ({ project: p, pictures: [...new Set(p.targets.flatMap(t => t.costumes.map(c => c.md5ext)))] });
  fs.writeFileSync(
    process.argv[2],
    JSON.stringify({
      pictures: Object.fromEntries(Object.entries(PICTURES).map(([n, s]) => [idOf(n) + '.svg', s])),
      solution: Object.fromEntries(Object.entries(SOLUTION).map(([n, p]) => [n, pack(p)])),
      starter: pack(STARTER),
      bareme: BAREME,
      students: Object.fromEntries(names.map(n => [n, { first: STUDENTS[n][0] && pack(STUDENTS[n][0]), second: STUDENTS[n][1] && pack(STUDENTS[n][1]), want: STUDENTS[n][2] }])), // prettier-ignore
    }),
  );
}
