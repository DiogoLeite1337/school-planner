/* Scratch: reading a project and drawing its blocks */
async function sbRead(u8, urls = SBX.urls) {
  const ents = zipList(u8);
  const byBase = new Map();
  ents.forEach(e => {
    const b = e.name.split('/').pop();
    if (b && !byBase.has(b)) byBase.set(b, e);
  });
  const pj = byBase.get('project.json');
  if (!pj) throw new Error('project.json fehlt in dieser .sb3-Datei.');
  let project;
  try {
    project = JSON.parse(await zipText(pj));
  } catch {
    throw new Error('project.json enthält kein gültiges JSON.');
  }
  if (!project || !Array.isArray(project.targets) || !project.targets.length)
    throw new Error('project.json ist kein gültiges Scratch-3-Projekt.');
  sbTidy(project);
  await sbReadCostumes(project, byBase, urls);
  return project;
}

async function sbFingerprint(u8) {
  try {
    const ents = zipList(u8)
      .filter(e => !e.dir)
      .sort((a, b) => a.name.localeCompare(b.name));
    const parts = [];
    for (const e of ents) {
      const b = await zipRead(e);
      parts.push(e.name + ':' + b.length + ':' + crc32(b));
    }
    return parts.join('|');
  } catch {
    return 'raw:' + u8.length + ':' + crc32(u8);
  }
}

/* ---------- rendering (DOM, like the original) ---------- */
const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const sbCat = op => String(op || 'unknown').split('_', 1)[0];

function sbField(b, k) {
  const f = b.fields && b.fields[k];
  const raw = Array.isArray(f) ? f[0] : f;
  const tr = SB_VALUES[k] && SB_VALUES[k][raw];
  return tr === undefined ? String(raw ?? '—') : tr;
}

const sbPayload = inp => {
  if (!Array.isArray(inp)) return inp;
  let p = inp[1];
  if ((p === null || p === undefined) && inp.length > 2) p = inp[2];
  return p;
};

function sbLiteral(tu) {
  const [ty, v] = tu;
  if (ty === 9) {
    const w = el('span', 'literal');
    const sw = el('span', 'swatch');
    sw.style.backgroundColor = /^#[0-9a-f]{6}$/i.test(v) ? v : '#fff';
    w.append(sw, document.createTextNode(String(v)));
    return w;
  }
  if (ty === 11) return el('span', 'menu-value', String(v ?? ''));
  if (ty === 12) return el('span', 'reporter category-data', String(v ?? ''));
  if (ty === 13) return el('span', 'reporter category-list', String(v ?? ''));
  return el('span', 'literal', String(v ?? ''));
}

function sbMenu(b) {
  const k = Object.keys(b.fields || {});
  return k.length ? el('span', 'menu-value', sbField(b, k[0])) : el('span', 'menu-value', '—');
}

const sbIsBool = op =>
  op === 'argument_reporter_boolean' ||
  op.startsWith('sensing_touching') ||
  [
    'operator_gt',
    'operator_lt',
    'operator_equals',
    'operator_and',
    'operator_or',
    'operator_not',
    'operator_contains',
    'sensing_keypressed',
    'sensing_mousedown',
    'sensing_coloristouchingcolor',
  ].includes(op);

function sbInput(b, k, blocks, seen) {
  const inp = b.inputs && b.inputs[k];
  if (inp === undefined) return el('span', 'literal', '—');
  const p = sbPayload(inp);
  if (Array.isArray(p)) return sbLiteral(p);
  if (typeof p === 'string' && blocks[p]) {
    const c = blocks[p];
    return SB_MENU_OPS.has(c.opcode) ? sbMenu(c) : sbReporter(c, blocks, seen);
  }
  return el('span', 'literal', String(p ?? '—'));
}

function sbArg(b, k, blocks, seen) {
  if (b.inputs && Object.hasOwn(b.inputs, k)) return sbInput(b, k, blocks, seen);
  if (b.fields && Object.hasOwn(b.fields, k)) return el('span', 'menu-value', sbField(b, k));
  return el('span', 'literal', '—');
}

function sbFill([text, args], b, blocks, seen) {
  const fr = document.createDocumentFragment();
  text.split(/(%\d+)/g).forEach(piece => {
    const m = /^%(\d+)$/.exec(piece);
    if (!m) {
      fr.append(document.createTextNode(piece));
      return;
    }
    const k = args[+m[1] - 1];
    fr.append(k ? sbArg(b, k, blocks, seen) : document.createTextNode(piece));
  });
  return fr;
}

const sbList = v => {
  if (Array.isArray(v)) return v;
  try {
    const p = JSON.parse(v);
    return Array.isArray(p) ? p : [];
  } catch {
    return [];
  }
};

function sbProc(b, blocks) {
  const fr = document.createDocumentFragment();
  const def = b.opcode === 'procedures_definition' || b.opcode === 'procedures_prototype';
  let mut = b.mutation || {};
  if (b.opcode === 'procedures_definition') {
    const pi = sbPayload(b.inputs && b.inputs.custom_block);
    const pr = typeof pi === 'string' ? blocks[pi] : null;
    mut = (pr && pr.mutation) || mut;
  }
  const ids = sbList(mut.argumentids),
    names = sbList(mut.argumentnames);
  let ai = 0;
  const target = def ? el('span', 'prototype') : fr;
  String(mut.proccode || '(unbenannter eigener Block)')
    .split(/(%[snb])/g)
    .forEach(part => {
      if (!/^%[snb]$/.test(part)) {
        target.append(document.createTextNode(part));
        return;
      }
      const i = ai++;
      if (def) {
        target.append(
          el(
            'span',
            part === '%b' ? 'reporter category-argument boolean' : 'reporter category-argument',
            String(names[i] ?? `Parameter ${i + 1}`),
          ),
        );
        return;
      }
      const n = ids[i] ? sbInput(b, ids[i], blocks, new Set()) : el('span', 'literal', '—');
      if (part === '%b') n.classList.add('boolean');
      target.append(n);
    });
  if (b.opcode === 'procedures_definition') fr.append(document.createTextNode('Definiere '));
  if (target !== fr) fr.append(target);
  return fr;
}

function sbContent(b, blocks, seen = new Set()) {
  if (['procedures_definition', 'procedures_prototype', 'procedures_call'].includes(b.opcode)) return sbProc(b, blocks);
  if (b.opcode === 'argument_reporter_string_number' || b.opcode === 'argument_reporter_boolean')
    return document.createTextNode(sbField(b, 'VALUE'));
  if (SB_MENU_OPS.has(b.opcode)) return sbMenu(b);
  const d = SB_LABELS[b.opcode];
  return d ? sbFill(d, b, blocks, seen) : document.createTextNode(`⚠ unbekannter Block: ${b.opcode || '(ohne Opcode)'}`);
}

function sbReporter(b, blocks, seen = new Set()) {
  if (seen.has(b)) return el('span', 'unknown', '⚠ Blockschleife');
  const ns = new Set(seen);
  ns.add(b);
  const cls = ['reporter', 'category-' + sbCat(b.opcode)];
  if (sbIsBool(b.opcode)) cls.push('boolean');
  if (!SB_LABELS[b.opcode] && !SB_SPECIAL.has(b.opcode)) cls.push('unknown');
  const w = el('span', cls.join(' '));
  w.append(sbContent(b, blocks, ns));
  return w;
}

function sbShape(b) {
  const op = String(b.opcode || ''),
    s = [];
  if (op === 'procedures_definition') s.push('hat', 'define');
  else if (op.startsWith('event_when') || op === 'control_start_as_clone') s.push('hat');
  if (SB_NESTED[op]) s.push('c-block');
  const so = b.fields && b.fields.STOP_OPTION;
  const sv = Array.isArray(so) ? so[0] : so;
  if (op === 'control_forever' || op === 'control_delete_this_clone' || (op === 'control_stop' && (sv === 'all' || sv === 'this script')))
    s.push('cap');
  return s;
}

function sbStack(id, blocks, box, visited = new Set()) {
  while (typeof id === 'string' && blocks[id]) {
    if (visited.has(id)) {
      box.append(el('div', 'block unknown', '⚠ Blockschleife'));
      return;
    }
    visited.add(id);
    const b = blocks[id];
    const cls = ['block', 'category-' + sbCat(b.opcode), ...sbShape(b)];
    if (!SB_LABELS[b.opcode] && !SB_SPECIAL.has(b.opcode)) cls.push('unknown');
    const w = el('div', cls.join(' '));
    w._id = id;
    const line = el('div', 'block-line');
    line.append(sbContent(b, blocks));
    w.append(line);
    (SB_NESTED[b.opcode] || []).forEach((k, i) => {
      if (i === 1) w.append(el('div', 'else-line', 'sonst'));
      const sub = el('div', 'substack');
      const f = sbPayload(b.inputs && b.inputs[k]);
      if (typeof f === 'string') sbStack(f, blocks, sub, visited);
      w.append(sub);
    });
    box.append(w);
    id = b.next;
  }
}

function sbProject(title, project, meta = '') {
  const art = el('article', 'sb-project');
  const h = el('header', 'sb-project-head');
  h.append(el('h2', '', title));
  const count = project.targets.reduce((s, tg) => s + Object.keys(tg.blocks || {}).length, 0);
  h.append(el('p', 'sb-meta', `${project.targets.length} Ziele · ${count} Blöcke${meta ? ' · ' + meta : ''}`));
  art.append(h);
  if (!count) art.append(el('p', 'sb-empty', 'Dieses Projekt enthält keine Blöcke.'));
  sbTargets(project).forEach(tg => {
    const p = sbTarget(project, tg);
    art.append(p.head);
    if (p.scripts.length) {
      const grid = el('div', 'scripts');
      grid.append(...p.scripts);
      p.head.append(grid);
    }
  });
  return art;
}

const sbTargets = project =>
  project.targets
    .map((tg, i) => ({ tg, i }))
    .sort((a, b) => Number(b.tg.isStage) - Number(a.tg.isStage) || a.i - b.i)
    .map(x => x.tg);

/* one sprite: heading with costumes, and its scripts */
function sbTarget(project, tg) {
  const sec = el('section', 'sb-target');
  sec.append(el('h3', '', tg.isStage ? 'Bühne' : String(tg.name || 'Unbenannte Figur')));
  const cos = (tg.costumes || []).filter(Boolean);
  if (cos.length) {
    const cur = Number.isInteger(tg.currentCostume) ? tg.currentCostume : 0;
    const box = el('div', tg.isStage ? 'costumes stage' : 'costumes');
    box.append(el('p', 'costume-label', tg.isStage ? 'Bühnenbilder (* = zu Beginn)' : 'Kostüme (* = zu Beginn)'));
    const row = el('ul', 'costume-row');
    cos.forEach((c, i) => {
      const li = el('li', i === cur ? 'costume current' : 'costume');
      const fr = el('div', 'costume-frame');
      const url = project.__assets.get(sbCostumeFile(c));
      if (url) {
        const im = el('img');
        im.alt = c.name || '';
        im.src = url;
        fr.append(im);
      } else {
        fr.classList.add('missing');
        fr.append(el('span', '', 'Bild fehlt'));
      }
      li.append(fr, el('span', 'costume-name', i === cur ? `${c.name || 'ohne Namen'} *` : c.name || 'ohne Namen'));
      row.append(li);
    });
    box.append(row);
    sec.append(box);
  }
  const blocks = tg.blocks || {};
  const tops = Object.entries(blocks)
    .filter(([, b]) => b && b.topLevel === true && b.shadow !== true)
    .sort(([, a], [, b]) => (+a.y || 0) - (+b.y || 0) || (+a.x || 0) - (+b.x || 0));
  if (!tops.length) sec.append(el('p', 'no-scripts', 'Keine Skripte.'));
  return {
    head: sec,
    scripts: tops.map(([id]) => {
      const x = el('section', 'script');
      x._from = [tg, id];
      sbStack(id, blocks, x);
      return x;
    }),
  };
}
