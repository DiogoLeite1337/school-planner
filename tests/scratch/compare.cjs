/* The Scratch runner of the planner against the real Scratch 3.

   node compare.cjs                       our runner against the stored results of the real one (part of the tests)
   SCRATCH_VM=… node compare.cjs record   stores the results of the real engine again
   SCRATCH_VM=… node compare.cjs hunt 1 200   200 new projects made by chance, both engines side by side */
const fs = require('fs'),
  path = require('path');
const { proj, byChance } = require('./programs.cjs');
const [, , mode = 'check', from = 1, many = 100] = process.argv;
const STORE = path.join(__dirname, 'expected.json');
const FRAMES = 150,
  STORED = [1, 2, 3, 6, 12, 20, 21, 25, 31, 41, 50, 61, 63, 75, 92, 110, 150];

/* what happens from outside, by picture */
const EVENTS = {
  1: [['flag']],
  20: [['key', 'space']],
  24: [['keyup', 'space']],
  30: [['click', 'A']],
  40: [['key', 'a']],
  55: [['keyup', 'a']],
  60: [['answer', '7']],
  62: [
    ['click', 'B'],
    ['click', 'Stage'],
  ],
  80: [['answer', 'Lea']],
  90: [['flag']],
};

/* projects as pupils of a first year write them */
const flag = ['event_whenflagclicked'],
  key = k => ['event_whenkeypressed', {}, { KEY_OPTION: k }],
  pressed = k => ['sensing_keypressed', { KEY_OPTION: ['sensing_keyoptions', {}, { KEY_OPTION: k }] }],
  say = (text, s) => ['looks_sayforsecs', { MESSAGE: text, SECS: s }];
const CLASS = {
  fish: proj({
    list: [
      {
        name: 'A',
        x: 50,
        scripts: [
          [
            flag,
            ['motion_gotoxy', { X: -150, Y: 0 }],
            ['motion_setrotationstyle', {}, { STYLE: 'left-right' }],
            [
              'control_forever',
              {},
              {},
              [['motion_movesteps', { STEPS: 5 }], ['motion_ifonedgebounce'], ['looks_nextcostume'], ['control_wait', { DURATION: 0.2 }]],
            ],
          ],
        ],
      },
    ],
  }),
  jellyfish: proj({
    list: [
      {
        name: 'A',
        x: 170,
        y: 110,
        scripts: [
          [
            ['event_whenthisspriteclicked'],
            ['control_repeat', { TIMES: 10 }, {}, [['motion_changeyby', { DY: -5 }], ['looks_nextcostume']]],
          ],
          [key('space'), say('Hallo!', 2)],
        ],
      },
    ],
  }),
  keys: proj(
    {
      list: [
        {
          name: 'A',
          scripts: [
            [
              flag,
              ['data_setvariableto', { VALUE: 0 }, { VARIABLE: ['punkte', 'v1'] }],
              [
                'control_forever',
                {},
                {},
                [
                  ['control_if', { CONDITION: pressed('space') }, {}, [['motion_changexby', { DX: 7 }]]],
                  ['control_if', { CONDITION: pressed('a') }, {}, [['motion_changexby', { DX: -4 }]]],
                ],
              ],
            ],
          ],
        },
        {
          name: 'B',
          x: 120,
          scripts: [
            [
              flag,
              [
                'control_forever',
                {},
                {},
                [
                  [
                    'control_if',
                    {
                      CONDITION: [
                        'sensing_touchingobject',
                        { TOUCHINGOBJECTMENU: ['sensing_touchingobjectmenu', {}, { TOUCHINGOBJECTMENU: 'A' }] },
                      ],
                    },
                    {},
                    [
                      ['data_changevariableby', { VALUE: 1 }, { VARIABLE: ['punkte', 'v1'] }],
                      ['motion_gotoxy', { X: -100, Y: 0 }],
                      say('Autsch', 1),
                    ],
                  ],
                ],
              ],
            ],
          ],
        },
      ],
    },
    { v1: ['punkte', 5] },
  ),
};

/* found by “hunt”: broadcast sent again in the same picture, stop all, a question inside “without screen refresh” */
const FOUND = ['700283', '900587', '900669'];

/* these need too much time or memory in the real engine */
const heavy = b =>
  b.player.uses.has('endless') ||
  b.player.clones > 12 ||
  b.player.events.length > 400 ||
  b.player.ops > 60000 ||
  b.some(x => x.length > 15);
const project = name => CLASS[name] || byChance(+name);
const quietly = f => {
  const log = console.log;
  console.log = () => {};
  return Promise.resolve(f()).finally(() => (console.log = log));
};

function check() {
  const { ours, shot, same } = require('./judge.cjs');
  const stored = JSON.parse(fs.readFileSync(STORE, 'utf8'));
  let bad = 0;
  for (const [name, shots] of Object.entries(stored)) {
    const mine = ours(project(name), EVENTS, FRAMES, shot);
    const k = STORED.findIndex((f, i) => !same(shots[i], JSON.parse(JSON.stringify(mine[f - 1]))));
    if (k < 0) continue;
    bad++;
    console.log(
      `DIFFERENT ${name} picture ${STORED[k]}\n  Scratch ${JSON.stringify(shots[k])}\n  planner ${JSON.stringify(mine[STORED[k] - 1])}`,
    );
  }
  console.log(`${Object.keys(stored).length} projects, ${bad} different`);
  process.exit(bad ? 1 : 0);
}

async function record() {
  const { play, ours, shot } = require('./judge.cjs');
  const round = v => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 1000) / 1000 : v);
  const out = {};
  const add = async name => {
    const p = project(name);
    if (heavy(ours(p, EVENTS, FRAMES, shot))) return;
    const all = await play(p, EVENTS, FRAMES, shot).catch(e => {
      if (CLASS[name]) throw e;
    });
    if (all) out[name] = STORED.map(f => all[f - 1].map(o => o.map(round)));
  };
  for (const name of [...Object.keys(CLASS), ...FOUND]) await add(name);
  for (let i = +from; Object.keys(out).length < +many; i++) await add(String(i));
  fs.writeFileSync(
    STORE,
    '{\n' +
      Object.entries(out)
        .map(([k, v]) => `${JSON.stringify(k)}:${JSON.stringify(v)}`)
        .join(',\n') +
      '\n}\n',
  );
  console.log(Object.keys(out).length, 'projects stored');
  process.exit();
}

async function hunt() {
  const { play, ours, shot, same } = require('./judge.cjs');
  let bad = 0,
    done = 0;
  for (let i = +from; i < +from + +many; i++) {
    const p = byChance(i),
      mine = ours(p, EVENTS, FRAMES, shot);
    if (heavy(mine)) continue;
    fs.writeFileSync(`/tmp/hunt-${from}.txt`, String(i));
    let real;
    try {
      real = await quietly(() => play(p, EVENTS, FRAMES, shot));
    } catch (e) {
      if (String(e.stack).includes('scratch-vm')) continue; // the real engine gave up
      throw e;
    }
    done++;
    const k = real.findIndex((x, f) => !same(x, mine[f]));
    if (k < 0) continue;
    bad++;
    console.log(`DIFFERENT ${i} picture ${k + 1}\n  Scratch ${JSON.stringify(real[k])}\n  planner ${JSON.stringify(mine[k])}`);
  }
  console.log(`${done} projects compared, ${bad} different`);
  process.exit();
}

({ check, record, hunt })[mode]();
