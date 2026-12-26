/* The blocks as in Scratch: drawn by the library of Scratch itself (scratch-blocks, see vendor/LICENSES-scratch.txt).

   soReady()                      reads the library once; false = it cannot be used here, then the simple blocks of render.js stay
   soScript(target, id)           one script → { svg, long }; every block is a <g data-id="…">, so that it can be marked
   soFill(box)                    puts them in place of the simple blocks, with the marks of the comparison
   soAll()                        all of them now, for the printer */
const SO = { state: null, lib: null, data: null, ws: null, box: null, values: new Map(), wants: new Map() };

const SO_COLORS = {
  motion: ['#4C97FF', '#4280D7', '#3373CC'],
  looks: ['#9966FF', '#855CD6', '#774DCB'],
  sounds: ['#CF63CF', '#C94FC9', '#BD42BD'],
  control: ['#FFAB19', '#EC9C13', '#CF8B17'],
  event: ['#FFBF00', '#E6AC00', '#CC9900'],
  sensing: ['#5CB1D6', '#47A8D1', '#2E8EB8'],
  operators: ['#59C059', '#46B946', '#389438'],
  data: ['#FF8C1A', '#FF8000', '#DB6E00'],
  data_lists: ['#FF661A', '#FF5500', '#E64D00'],
  more: ['#FF6680', '#FF4D6A', '#FF3355'],
  pen: ['#0FBD8C', '#0DA57A', '#0B8E69'],
};
/* colour → its name in the style sheet: on paper the light colours are used that Scratch calls “high contrast” */
const SO_VARS = new Map(Object.entries(SO_COLORS).flatMap(([k, l]) => l.map((c, i) => [c.toLowerCase(), `--so-${k}-${i + 1}`])));

/* a block of an extension that the planner does not know: as a value, a yes / no or a command */
const SO_UNKNOWN = ['planner_unknown', 'planner_unknown_value', 'planner_unknown_start'].map((type, i) => ({
  type,
  message0: '%1',
  args0: [{ type: 'field_label_serializable', name: 'TEXT', text: '' }],
  colour: '#8A8FA3',
  colourSecondary: '#7B8094',
  colourTertiary: '#6A6F82',
  ...(i === 1 ? { output: null, outputShape: 2 } : { nextStatement: null, ...(i ? {} : { previousStatement: null }) }),
}));

/* Blocks with a list of the figures, costumes or sounds: Scratch fills it from the open project, here it is what the script says.
   [block, field, colours, fixed lines: [text, value]] */
const SO_MENUS = [
  ['motion_pointtowards_menu', 'TOWARDS', 'motion', [['MOTION_POINTTOWARDS_POINTER', '_mouse_'], ['MOTION_POINTTOWARDS_RANDOM', '_random_']]],
  ['motion_goto_menu', 'TO', 'motion', [['MOTION_GOTO_RANDOM', '_random_'], ['MOTION_GOTO_POINTER', '_mouse_']]],
  ['motion_glideto_menu', 'TO', 'motion', [['MOTION_GLIDETO_RANDOM', '_random_'], ['MOTION_GLIDETO_POINTER', '_mouse_']]],
  ['sensing_touchingobjectmenu', 'TOUCHINGOBJECTMENU', 'sensing', [['SENSING_TOUCHINGOBJECT_POINTER', '_mouse_'], ['SENSING_TOUCHINGOBJECT_EDGE', '_edge_']]],
  ['sensing_distancetomenu', 'DISTANCETOMENU', 'sensing', [['SENSING_DISTANCETO_POINTER', '_mouse_']]],
  ['sensing_of_object_menu', 'OBJECT', 'sensing', [['SENSING_OF_STAGE', '_stage_']]],
  ['control_create_clone_of_menu', 'CLONE_OPTION', 'control', [['CONTROL_CREATECLONEOF_MYSELF', '_myself_']]],
  ['sound_sounds_menu', 'SOUND_MENU', 'sounds', []],
  ['looks_costume', 'COSTUME', 'looks', []],
  ['looks_backdrops', 'BACKDROP', 'looks', [['LOOKS_NEXTBACKDROP', 'next backdrop'], ['LOOKS_PREVIOUSBACKDROP', 'previous backdrop'], ['LOOKS_RANDOMBACKDROP', 'random backdrop']]],
]; // prettier-ignore
const SO_PROPERTIES = [
  ['XPOSITION', 'x position'],
  ['YPOSITION', 'y position'],
  ['DIRECTION', 'direction'],
  ['COSTUMENUMBER', 'costume #'],
  ['COSTUMENAME', 'costume name'],
  ['SIZE', 'size'],
  ['VOLUME', 'volume'],
  ['BACKDROPNUMBER', 'backdrop #'],
  ['BACKDROPNAME', 'backdrop name'],
];

function soMenus(lib) {
  const say = key => lib.ScratchMsgs.translate(key, key);
  const menu = (name, fixed) => ({
    type: 'field_dropdown',
    name,
    options: () => {
      const known = fixed.map(([k, v]) => [say(k), v]),
        own = [...(SO.values.get(name) || [])].filter(v => !known.some(x => x[1] === v));
      return known.length + own.length ? [...known, ...own.map(v => [v || ' ', v])] : [[' ', '']];
    },
  });
  const define = (type, json) => (lib.Blocks[type].init = function () { this.jsonInit(json); }); // prettier-ignore
  for (const [type, name, color, fixed] of SO_MENUS)
    define(type, { message0: '%1', args0: [menu(name, fixed)], inputsInline: true, extensions: ['colours_' + color, 'output_string'] });
  define('event_whenbackdropswitchesto', {
    message0: say('EVENT_WHENBACKDROPSWITCHESTO'),
    args0: [menu('BACKDROP', [])],
    extensions: ['colours_event', 'shape_hat'],
  });
  define('sensing_of', {
    message0: say('SENSING_OF'),
    args0: [
      menu(
        'PROPERTY',
        SO_PROPERTIES.map(([k, v]) => ['SENSING_OF_' + k, v]),
      ),
      { type: 'input_value', name: 'OBJECT' },
    ],
    extensions: ['colours_sensing', 'output_string'],
  });
}

const SO_NONE = 'data:,/'; // the pictures are put in afterwards

async function soReady() {
  if (!SO.state)
    SO.state = (async () => {
      try {
        const lib = await loadLib('scratch');
        SO.data = JSON.parse((await unpackLib('scratchdata')).replaceAll('"@', `"${SO_NONE}@`));
        lib.ScratchMsgs.setLocale('de');
        soMenus(lib);
        lib.defineBlocksWithJsonArray([...SO.data.blocks, ...SO_UNKNOWN]);
        SO.lib = lib;
        return true;
      } catch (e) {
        console.warn('scratch blocks', e);
        return false;
      }
    })();
  return SO.state;
}

/* a place outside the window where the library draws */
function soWorkspace() {
  if (SO.ws) return SO.ws;
  const styles = Object.fromEntries(
    Object.entries(SO_COLORS).map(([k, [a, b, c]]) => [
      k,
      { colourPrimary: a, colourSecondary: b, colourTertiary: c, colourQuaternary: c },
    ]),
  );
  styles.textField = { colourPrimary: '#FFFFFF', colourSecondary: '#FFFFFF', colourTertiary: '#FFFFFF', colourQuaternary: '#FFFFFF' };
  SO.box = el('div', 'so-work');
  SO.box.setAttribute('aria-hidden', 'true');
  document.body.append(SO.box);
  SO.ws = SO.lib.inject(SO.box, {
    readOnly: true,
    css: false,
    sounds: false,
    trashcan: false,
    media: SO_NONE,
    theme: new SO.lib.Theme('scratch', styles, {}),
  });
  return SO.ws;
}

/* after the last script of a page the place goes away again */
const soTidy = debounce(() => {
  SO.ws?.dispose();
  SO.box?.remove();
  SO.ws = SO.box = null;
}, 1500);

/* ---------- project.json → the XML that the library reads ---------- */
const SO_PRIMITIVE = {
  4: ['math_number', 'NUM'],
  5: ['math_positive_number', 'NUM'],
  6: ['math_whole_number', 'NUM'],
  7: ['math_integer', 'NUM'],
  8: ['math_angle', 'NUM'],
  9: ['colour_picker', 'COLOUR'],
  10: ['text', 'TEXT'],
  11: ['event_broadcast_menu', 'BROADCAST_OPTION', 'broadcast_msg'],
  12: ['data_variable', 'VARIABLE', ''],
  13: ['data_listcontents', 'LIST', 'list'],
};
const SO_FIELD_TYPE = { BROADCAST_OPTION: 'broadcast_msg', VARIABLE: '', LIST: 'list' };

function soXml(tg, top, names) {
  SO.values.clear();
  SO.wants.clear();
  const doc = document.implementation.createDocument(null, 'xml'),
    seen = new Set();
  const node = (tag, attrs, text) => {
    const n = doc.createElement(tag);
    for (const k in attrs) if (attrs[k] != null) n.setAttribute(k, attrs[k]);
    if (text != null) n.textContent = text;
    return n;
  };
  /* variables, lists and messages need a number; one that is gone from the project is made up */
  const field = (name, value, id, type) => {
    if (type == null) return node('field', { name }, value ?? '');
    const key = id || `?${type}${value}`;
    names.set(key, { name: String(value ?? ''), type });
    return node('field', { name, id: key, variabletype: type }, value ?? '');
  };
  const primitive = p => {
    const [ty, value, id] = p,
      [opcode, name, type] = SO_PRIMITIVE[ty] || SO_PRIMITIVE[10];
    const own = `=${SO.wants.size}`,
      b = node(ty === 12 || ty === 13 ? 'block' : 'shadow', { type: opcode, id: own });
    SO.wants.set(own, type == null ? [[name, String(value ?? '')]] : []);
    b.append(field(name, value, id, type));
    return b;
  };
  const block = id => {
    const b = tg.blocks[id];
    if (!b || seen.has(id)) return null;
    seen.add(id);
    if (Array.isArray(b)) return primitive(b);
    const known = SO.lib.Blocks[b.opcode],
      place = !known && b.parent && Object.values(tg.blocks[b.parent]?.inputs || {}).some(i => i.includes(id)) ? '_value' : '';
    const n = node(b.shadow ? 'shadow' : 'block', { type: known ? b.opcode : 'planner_unknown' + place, id });
    if (!known) {
      n.append(node('field', { name: 'TEXT' }, b.opcode));
    }
    if (known && b.mutation) {
      const { tagName, children, ...m } = b.mutation;
      n.append(node('mutation', m));
    }
    for (const [name, f] of Object.entries((known && b.fields) || {})) {
      const [value, vid] = Array.isArray(f) ? f : [f];
      if (!SO.values.has(name)) SO.values.set(name, new Set());
      SO.values.get(name).add(String(value ?? ''));
      if (SO_FIELD_TYPE[name] == null) SO.wants.set(id, [...(SO.wants.get(id) || []), [name, String(value ?? '')]]);
      n.append(field(name, value, vid, SO_FIELD_TYPE[name]));
    }
    for (const [name, inp] of Object.entries((known && b.inputs) || {})) {
      const p = sbPayload(inp),
        child = Array.isArray(p) ? primitive(p) : typeof p === 'string' ? block(p) : null;
      if (!child) continue;
      const slot = node(/^SUBSTACK/.test(name) ? 'statement' : 'value', { name });
      slot.append(child);
      n.append(slot);
    }
    const after = b.next && block(b.next);
    if (after) {
      const next = node('next');
      next.append(after);
      n.append(next);
    }
    return n;
  };
  return block(top);
}

/* Every field has to show what the project says. The library corrects what it does not know (a new key becomes the first line
   of the list, a word in a place for numbers becomes 0): then the value of the project is put back. */
function soTrue(top) {
  for (const b of top.getDescendants(false))
    for (const [name, value] of SO.wants.get(b.id) || []) {
      const box = b.getField(name);
      if (!box || String(box.getValue()).toLowerCase() === value.toLowerCase()) continue;
      if (box.getOptions) {
        box.setOptions([...box.getOptions(false), [value || ' ', value]]);
        box.setValue(value);
      } else {
        box.value_ = value;
        box.forceRerender();
      }
    }
}

const soDrawn = new WeakMap(); // figure → Map(first block → { svg, long }): the page is drawn again after every click

/* long = texts of more than 50 letters: Scratch cuts them off in the block */
function soScript(tg, id) {
  const { svg, long } = soKeep(tg, id);
  return { svg: svg.cloneNode(true), long };
}

function soKeep(tg, id) {
  if (!soDrawn.has(tg)) soDrawn.set(tg, new Map());
  const had = soDrawn.get(tg);
  if (!had.has(id)) had.set(id, { svg: soDraw(tg, id), long: [...SO.wants.values()].flat().map(x => x[1]).filter(v => v.length > 50) }); // prettier-ignore
  return had.get(id);
}

function soDraw(tg, id) {
  const { lib } = SO,
    ws = soWorkspace(),
    names = new Map(),
    xml = soXml(tg, id, names);
  soTidy();
  lib.Events.disable();
  try {
    ws.clear();
    names.forEach((v, key) => ws.getVariableMap().createVariable(v.name, v.type, key));
    const block = lib.Xml.domToBlock(xml, ws);
    soTrue(block);
    lib.renderManagement.triggerQueuedRenders(ws);
    return soTake(block.getSvgRoot());
  } finally {
    lib.Events.enable();
  }
}

/* a copy that needs the library no more: pictures inside, colours from the style sheet */
function soTake(root) {
  const b = root.getBBox(),
    pad = 2,
    svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'),
    copy = root.cloneNode(true);
  copy.removeAttribute('transform');
  svg.append(copy);
  svg.setAttribute('class', 'so-svg');
  svg.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`);
  svg.style.setProperty('--w', `${Math.ceil(b.width + 2 * pad)}px`);
  for (const n of $$('*', copy)) {
    for (const a of ['tabindex', 'role', 'id', 'aria-label', 'aria-hidden', 'filter']) n.removeAttribute(a);
    for (const a of ['fill', 'stroke']) {
      const name = SO_VARS.get((n.getAttribute(a) || '').toLowerCase());
      if (name) {
        n.removeAttribute(a);
        n.style[a] = `var(${name})`;
      }
    }
    const src = n.localName === 'image' && (n.getAttribute('href') || n.getAttributeNS('http://www.w3.org/1999/xlink', 'href') || '');
    if (src) {
      n.removeAttributeNS('http://www.w3.org/1999/xlink', 'href');
      n.setAttribute('href', SO.data.icons[src.slice(SO_NONE.length + 1)] || SO.data.media[src.slice(SO_NONE.length)] || src);
      if (/rotate|repeat|dropdown/.test(src) || src === SO.data.media['dropdown-arrow.svg']) n.classList.add('so-ink'); // white: black on paper
    } else if (n.localName === 'image') n.remove();
  }
  return svg;
}

/* ---------- into the page ---------- */
const SO_MARKS = ['sb-mod', 'sb-lack', 'sb-extra'];

/* where a block is inside its script */
function soPlace(g) {
  let x = 0,
    y = 0;
  for (let n = g; n.localName === 'g'; n = n.parentNode) {
    const m = /translate\(\s*([-\d.e]+)[ ,]*([-\d.e]+)?/.exec(n.getAttribute('transform') || '');
    if (m) {
      x += +m[1];
      y += +(m[2] || 0);
    }
  }
  return `translate(${x} ${y})`;
}

/* the frames lie above all blocks, otherwise the next block would cover half of them */
function soMark(svg, marks) {
  if (!marks.size) return;
  const top = document.createElementNS('http://www.w3.org/2000/svg', 'g'),
    find = new Map($$('g[data-id]', svg).map(g => [g.dataset.id, g]));
  top.setAttribute('class', 'so-marks');
  for (const [id, mark] of marks) {
    const g = find.get(id),
      shape = g && [...g.children].find(n => n.classList.contains('blocklyPath'));
    if (!shape) continue;
    for (const cls of ['so-halo', mark]) {
      const line = shape.cloneNode();
      line.setAttribute('class', cls);
      line.removeAttribute('style');
      line.setAttribute('transform', soPlace(g));
      top.append(line);
    }
  }
  svg.append(top);
}

/* An endless script would take the library minutes: it keeps the simple blocks */
const SO_MOST = 500;

function soPut(script) {
  if (soTooLong(script)) return script.classList.remove('so-wait');
  const marks = new Map();
  $$('.block', script).forEach(n => {
    const mark = SO_MARKS.find(c => n.classList.contains(c));
    if (mark) marks.set(n._id, mark);
  });
  try {
    const { svg, long } = soScript(...script._from);
    soMark(svg, marks);
    script.replaceChildren(svg, ...long.map(v => el('p', 'so-long', `„${v}“`)));
  } catch (e) {
    console.warn('scratch script', e); // this one keeps the simple blocks
  }
  script.classList.remove('so-wait');
}

const soTooLong = script => $$('.block', script).length > SO_MOST;

/* A class has some hundred scripts: a script is drawn when it comes near the window, all of them before printing */
let soEye = null;
const soWaiting = new Set();

function soFill(box) {
  soEye?.disconnect();
  soWaiting.clear();
  $$('.script', box).forEach(s => s._from && soWaiting.add(s));
  if (!soWaiting.size) return;
  soWaiting.forEach(s => s.classList.add('so-wait'));
  soReady().then(ok => {
    if (!ok) return soWaiting.forEach(s => s.classList.remove('so-wait'));
    soEye = new IntersectionObserver(
      list => {
        const near = list.filter(x => x.isIntersecting).map(x => x.target),
          done = near.slice(0, soDrawFor(near, 60));
        done.forEach(soNow);
        for (const s of near.slice(done.length)) {
          soEye.unobserve(s); // it is asked again with the next picture
          soEye.observe(s);
        }
      },
      { rootMargin: '900px 0px' },
    );
    soWaiting.forEach(s => soEye.observe(s));
  });
}

function soNow(script) {
  soEye?.unobserve(script);
  if (soWaiting.delete(script)) soPut(script);
}

/* Drawing measures the texts: that is quick as long as the page itself does not change in between. So first draw some, then show
   them. → how many were drawn in this time */
function soDrawFor(scripts, ms) {
  const end = performance.now() + ms;
  let n = 0;
  while (n < scripts.length && (!n || performance.now() < end)) {
    try {
      if (!soTooLong(scripts[n])) soKeep(...scripts[n]._from);
    } catch {} // soPut says what is wrong
    n++;
  }
  return n;
}

async function soAll() {
  if (!soWaiting.size || !(await soReady())) return;
  while (soWaiting.size) {
    const list = [...soWaiting]; // the page can be drawn again in the meantime: then there are new ones
    for (let i = 0; i < list.length && soWaiting.has(list[i]); i += soDrawFor(list.slice(i), 60)) await new Promise(r => setTimeout(r));
    list.forEach(soNow);
  }
}
/* right before printing, when the page was drawn once more: they are all there already and only have to be put in */
const soRest = () => SO.lib && [...soWaiting].forEach(soNow);
window.addEventListener('beforeprint', soRest);
