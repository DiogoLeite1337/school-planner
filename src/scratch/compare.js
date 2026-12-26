/* Scratch: the correct version next to the one of the student */
const sbSolOwner = () => 'scratch:' + (SBX.classId || 'all');
const sbSolFiles = () => S.files.filter(f => f.owner === sbSolOwner());
const sbSols = new Map(); // file id → { name, project } | { name, error }
let sbSolBusy = false;

/* reads the saved correct versions of this class once */
async function sbSolLoad() {
  const todo = sbSolFiles().filter(f => !sbSols.has(f.id));
  if (!todo.length || sbSolBusy) return;
  sbSolBusy = true;
  for (const f of todo) {
    try {
      const b = await getBlob(f.id);
      if (!b) throw new Error(t('The file is not on this device yet.'));
      sbSols.set(f.id, { id: f.id, name: f.name, project: await sbRead(new Uint8Array(await b.arrayBuffer()), []) });
    } catch (e) {
      sbSols.set(f.id, { id: f.id, name: f.name, error: errMsg(e) });
    }
  }
  sbSolBusy = false;
  if (route.page === 'scratch') rerender();
}

function sbPickSolution(replace) {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.multiple = true;
  inp.accept = '.sb3,.zip';
  inp.onchange = async () => {
    const parts = [];
    let bad = 0;
    for (const f of inp.files) {
      try {
        if (/\.zip$/i.test(f.name)) {
          const zip = await zipDeep(new Uint8Array(await f.arrayBuffer()));
          tellUnread(zip.bad);
          for (const e of zip.entries) if (isSb3(e.name)) parts.push([e.name.split('/').pop(), await zipRead(e)]);
        } else parts.push([f.name, new Uint8Array(await f.arrayBuffer())]);
      } catch {
        bad++;
      }
    }
    const good = [];
    for (const [name, u8] of parts) {
      try {
        good.push([name, u8, await sbRead(u8, [])]);
      } catch {
        bad++;
      }
    }
    if (!good.length) {
      toast(t('No Scratch project (.sb3) in this file.'));
      return;
    }
    if (replace) for (const f of sbSolFiles()) await removeFile(f.id);
    for (const [name, u8, project] of good) {
      const blob = new Blob([u8], { type: 'application/x.scratch.sb3' });
      const id = await saveBlob(blob);
      S.files.push({
        id,
        name,
        type: blob.type,
        size: blob.size,
        added: new Date().toISOString(),
        folder: t('Hand-ins'),
        classId: SBX.classId || '',
        owner: sbSolOwner(),
        label: t('Correct version'),
      });
      sbSols.set(id, { id, name, project });
    }
    SBX.duo = true;
    commit();
    toast(bad ? t('{n} files could not be read.', { n: bad }) : t('Your version is now next to every student’s version.'));
  };
  inp.click();
}

A.sbSolution = elx => {
  const fs = sbSolFiles();
  if (!fs.length) {
    sbPickSolution();
    return;
  }
  popMenu(elx, [
    { title: t('Correct version') },
    ...fs.map(f => ({
      label: t('Remove {n}', { n: f.name }),
      icon: 'trash',
      act: async () => {
        await removeFile(f.id);
        commit();
      },
    })),
    '-',
    { label: t('Replace…'), icon: 'upload', act: () => sbPickSolution(true) },
    { label: t('Add another exercise…'), icon: 'plus', act: () => sbPickSolution() },
  ]);
};

C.sbDuo = elx => {
  SBX.duo = elx.checked;
  rerender();
};

C.sbSolFor = elx => {
  const r = sbAllRecords().find(x => x.key === elx.dataset.k);
  if (r) {
    r.solId = elx.value;
    rerender();
  }
};

const sbAllRecords = () => [...SBX.loose, ...SBX.students.flatMap(s => s.records)];

/* how many blocks two projects have in common: 0 … 1 */
function sbShared(p, q) {
  const count = x => {
    const m = new Map();
    x.targets.forEach(tg => Object.values(tg.blocks).forEach(b => b.opcode && m.set(b.opcode, (m.get(b.opcode) || 0) + 1)));
    return m;
  };
  const a = count(p),
    b = count(q);
  let same = 0,
    all = 0;
  for (const k of new Set([...a.keys(), ...b.keys()])) {
    same += Math.min(a.get(k) || 0, b.get(k) || 0);
    all += Math.max(a.get(k) || 0, b.get(k) || 0);
  }
  return all ? same / all : 0;
}

/* which correct version belongs to this project: the only one, the chosen one, or the one with the most blocks (and the name) in common */
function sbSolutionFor(r) {
  const list = sbSolFiles()
    .map(f => sbSols.get(f.id))
    .filter(x => x?.project);
  if (!list.length || !r.project) return null;
  if (list.length === 1) return list[0];
  const own = list.find(x => x.id === r.solId);
  if (own) return own;
  const nums = s => (s.match(/\d+/g) || []).join('-'),
    base = s =>
      normName(
        s
          .split('/')
          .pop()
          .replace(/\.sb3$/i, ''),
      );
  return list
    .map(x => {
      return {
        x,
        v:
          sbShared(r.project, x.project) +
          (nums(x.name) && nums(x.name) === nums(r.name.split('/').pop()) ? 0.4 : 0) +
          (base(r.name).includes(base(x.name)) ? 0.4 : 0),
      };
    })
    .sort((a, b) => b.v - a.v)[0].x;
}

/* the blocks of a script in reading order; own text only, with the depth */
function sbLines(script) {
  return $$('.block', script).map(n => {
    let d = 0;
    for (let q = n.parentElement; q && q !== script; q = q.parentElement) if (q.classList.contains('substack')) d++;
    return { n, key: d + '|' + (n.firstElementChild || n).textContent.replace(/\s+/g, ' ').trim() };
  });
}

const sbKey = l => l.key;

const sbCommon = (a, b) => {
  const m = new Map();
  a.forEach(l => m.set(l.key, (m.get(l.key) || 0) + 1));
  let n = 0;
  b.forEach(l => {
    const k = m.get(l.key) || 0;
    if (k) {
      n++;
      m.set(l.key, k - 1);
    }
  });
  return n;
};

/* pairs of scripts: the best match first; without anything in common they stay alone, apart from the same start block */
function sbPairs(stu, sol) {
  const a = stu.map(s => ({ s, l: sbLines(s) })),
    b = sol.map(s => ({ s, l: sbLines(s) }));
  const cand = [];
  a.forEach((x, i) =>
    b.forEach((y, j) => {
      const c = sbCommon(x.l, y.l);
      const hat = x.l[0]?.key === y.l[0]?.key;
      const v = c / Math.max(x.l.length, y.l.length, 1);
      if (c > (hat ? 0 : 1) || (c && v >= 0.5)) cand.push({ i, j, v: v + (hat ? 0.05 : 0) });
    }),
  );
  cand.sort((x, y) => y.v - x.v || x.i - y.i || x.j - y.j);
  const ua = new Set(),
    ub = new Map();
  cand.forEach(c => {
    if (!ua.has(c.i) && !ub.has(c.j)) {
      ua.add(c.i);
      ub.set(c.j, c.i);
    }
  });
  return [
    ...b.map((y, j) => ({ a: ub.has(j) ? a[ub.get(j)] : null, b: y })),
    ...a.filter((_, i) => !ua.has(i)).map(x => ({ a: x, b: null })),
  ];
}

function sbDuo(title, r, sol, meta) {
  const art = el('article', 'sb-project duo-box');
  const h = el('header', 'sb-project-head');
  h.append(el('h2', '', title));
  const m = el('p', 'sb-meta');
  h.append(m);
  art.append(h);
  const tabs = el('div');
  tabs.innerHTML = duoHead('Schüler', 'Richtige Version');
  art.append(tabs.firstElementChild);
  const wrap = el('div', 'duo-scroll'),
    grid = el('div', 'duo sb-duo');
  wrap.append(grid);
  art.append(wrap);
  const cell = (n, cls = '') => {
    const c = el('div', cls);
    if (n) c.append(n);
    grid.append(c);
  };
  cell(el('strong', 'sb-col', 'Schüler'), 'sb-colhead');
  cell(el('strong', 'sb-col', `Richtige Version: ${sol.name}`), 'sb-colhead');
  const A1 = sbTargets(r.project),
    B1 = sbTargets(sol.project);
  const free = new Set(A1);
  const nm = tg => (tg.isStage ? '\u0001' : normName(tg.name));
  const pick = f => {
    const x = [...free].find(f);
    if (x) free.delete(x);
    return x;
  };
  const alike = (x, y) => {
    const la = sbTarget(r.project, x).scripts.flatMap(sbLines),
      lb = sbTarget(sol.project, y).scripts.flatMap(sbLines);
    return /^(sprite|figur) ?\d*$/.test(normName(x.name)) || sbCommon(la, lb) >= Math.max(2, 0.4 * lb.length);
  }; // another name, but the same sprite
  const pairs = B1.map(tg => ({ b: tg, a: pick(x => nm(x) === nm(tg)) }));
  pairs.forEach(p => {
    if (!p.a && !p.b.isStage) {
      const left = [...free].filter(x => !x.isStage),
        open = pairs.filter(q => !q.a && !q.b.isStage);
      if (left.length === 1 && open.length === 1 && alike(left[0], p.b)) p.a = pick(x => x === left[0]);
    }
  });
  let same = 0,
    total = 0,
    extra = 0,
    values = 0;
  [...pairs, ...[...free].map(a => ({ a, b: null }))].forEach(({ a, b }) => {
    const x = a && sbTarget(r.project, a),
      y = b && sbTarget(sol.project, b);
    if (a?.isStage && b?.isStage && !x.scripts.length && !y.scripts.length && (a.costumes || []).length === (b.costumes || []).length)
      return;
    cell(x ? x.head : el('p', 'sb-gap', `Figur „${b.isStage ? 'Bühne' : b.name}“ fehlt`));
    cell(y ? y.head : el('p', 'sb-gap', 'Diese Figur gibt es in der richtigen Version nicht'));
    sbPairs(x?.scripts || [], y?.scripts || []).forEach(p => {
      const la = p.a?.l || [],
        lb = p.b?.l || [];
      total += lb.length;
      diffRows(la, lb, sbKey, sbKey).forEach(q => {
        const ka = q.a && q.ka,
          kb = q.b && q.kb;
        if (q.a && q.b && !ka && !kb) {
          same++;
          return;
        }
        if (ka) q.a.n.classList.add(ka === 'mod' ? 'sb-mod' : 'sb-extra');
        if (kb) q.b.n.classList.add(kb === 'mod' ? 'sb-mod' : 'sb-lack');
        if (ka === 'mod') values++;
        else if (ka) extra++;
      });
      if (la.length && lb.length && !$('.sb-mod,.sb-extra', p.a.s) && !$('.sb-lack', p.b.s)) {
        p.a.s.classList.add('sb-same');
        p.b.s.classList.add('sb-same');
      }
      cell(p.a ? p.a.s : el('p', 'sb-gap', 'Skript fehlt'));
      cell(p.b ? p.b.s : el('p', 'sb-gap', 'zusätzliches Skript'));
    });
  });
  r.cmp = { same, total, extra, values };
  const lack = total - same - values;
  m.textContent = [
    `${same} von ${total} Blöcken gleich`,
    values ? `${values} anders` : '',
    lack ? `${lack} ${lack === 1 ? 'fehlt' : 'fehlen'}` : '',
    extra ? `${extra} zusätzlich` : '',
    meta,
  ]
    .filter(Boolean)
    .join(' · ');
  if (r.key && sbSolFiles().length > 1) {
    const sel = el('span', 'sb-solsel');
    sel.innerHTML = `<select class="select-inline" data-c="sbSolFor" data-k="${esc(r.key)}">${sbSolFiles()
      .map(f => `<option value="${f.id}" ${f.id === sol.id ? 'selected' : ''}>${esc(f.name)}</option>`)
      .join('')}</select>`;
    h.append(sel);
  }
  return art;
}

/* a student's project: alone, or next to the correct version */
function sbShow(title, r, meta = '') {
  const sol = SBX.duo !== false && sbSolutionFor(r);
  return sol ? sbDuo(title, r, sol, meta) : sbProject(title, r.project, meta);
}

function sbUnknown(project) {
  const u = new Set();
  project.targets.forEach(tg =>
    Object.values(tg.blocks || {}).forEach(b => {
      if (b && typeof b === 'object' && b.opcode && !SB_LABELS[b.opcode] && !SB_SPECIAL.has(b.opcode)) u.add(b.opcode);
    }),
  );
  return u;
}
