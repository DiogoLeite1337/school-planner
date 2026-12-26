/* UML class diagrams drawn from the outline of the code (javaOutline), for one version or for two next to each other.

   Look and notation as in the teaching documents: name on grey, attributes, methods, − + # ~, “name : type”, void left out,
   static underlined, lines between the classes with 1 or 0..*. Colours are CSS variables with plain black and white behind
   them, so the same drawing works on the page, on paper and as a picture. */
const UML = { font: 13, line: 20, pad: 10, gapX: 34, gapY: 52, gapPart: 28, face: 'Arial, "Liberation Sans", Helvetica, sans-serif' };
const UML_VIS = { private: '−', public: '+', protected: '#', '': '~' };

const umlAttr = a => `${UML_VIS[a.vis] || '~'} ${a.name} : ${a.type}`;

const umlMethod = m =>
  `${UML_VIS[m.vis] || '~'} ${m.name}(${javaParams(m.params)
    .map(p => `${p.name} : ${p.type}`)
    .join(', ')})${m.ctor || m.type === 'void' ? '' : ' : ' + m.type}`;

const umlWidth = (() => {
  let ctx = null;
  return (text, bold) => {
    ctx ||= document.createElement('canvas').getContext('2d');
    ctx.font = `${bold ? 'bold ' : ''}${UML.font}px ${UML.face}`;
    return ctx.measureText(text).width;
  };
})();

/* ---------- boxes ---------- */
/* mark(member or class) → '' | 'mod' (different) | 'miss' (only in the solution) | 'more' (only at the student's) */
function umlBox(c, mark = () => '') {
  const row = (text, x, more = {}) => ({ text, mark: x ? mark(x) : '', line: x?.line, ...more });
  const head = [
    ...(c.kind === 'interface' || c.kind === 'enum' || c.kind === 'record'
      ? [{ text: `«${c.kind === 'enum' ? 'enumeration' : c.kind}»`, small: 1 }]
      : []),
    { text: c.name, bold: 1, italic: c.abstract || c.kind === 'interface', mark: mark(c), line: c.line },
  ];
  const parts = [
    head,
    ...(c.values ? [c.values.map(v => ({ text: v }))] : []),
    c.attrs.map(a => row(umlAttr(a), a, { static: a.static })),
    c.methods.map(m => row(umlMethod(m), m, { static: m.static, italic: m.abstract })),
  ].filter(rows => rows.length || c.kind === 'class'); // an empty part belongs to a class only
  const w = Math.max(90, ...parts.flat().map(r => umlWidth(r.text, r.bold))) + 2 * UML.pad,
    h = sum(parts.map(p => Math.max(p.length, 0.5) * UML.line + 8));
  return { c, parts, w: Math.ceil(w), h };
}

/* ---------- lines between the classes ---------- */
/* → [{ up, down, kind: 'ext' | 'impl' | 'has', mult }] with names; the parent and the owner stand above */
function umlLinks(classes) {
  const names = new Set(classes.map(c => c.name)),
    out = new Map();
  classes.forEach(c => {
    (c.ext || []).forEach(p => names.has(p) && p !== c.name && out.set(`e|${p}|${c.name}`, { up: p, down: c.name, kind: 'ext' }));
    (c.impl || []).forEach(p => names.has(p) && p !== c.name && out.set(`i|${p}|${c.name}`, { up: p, down: c.name, kind: 'impl' }));
    c.attrs.forEach(a => {
      const inner = [...a.type.matchAll(/\w+/g)].map(m => m[0]).filter(x => names.has(x) && x !== c.name),
        many = /[<[]/.test(a.type);
      new Set(inner).forEach(x => {
        const k = `h|${c.name}|${x}`,
          l = out.get(k) || { up: c.name, down: x, kind: 'has', n: 0 };
        l.many ||= many;
        l.n++;
        l.mult = l.many ? '0..*' : String(l.n);
        out.set(k, l);
      });
    });
  });
  return [...out.values()];
}

/* ---------- places ---------- */
/* nodes [{ id, w, h }], links [{ up, down }] with ids → { w, h, at: Map id → { x, y }, via: Map link → [x of the places it passes] } */
function umlPlaces(nodes, links, maxW) {
  const byId = new Map(nodes.map(n => [n.id, n])),
    level = new Map(),
    busy = new Set();
  /* level = longest way from the top; a circle (A has B, B has A) is cut where it closes */
  const levelOf = id => {
    if (level.has(id)) return level.get(id);
    busy.add(id);
    const ups = links.filter(l => l.down === id && !busy.has(l.up));
    const n = Math.max(0, ...ups.map(l => levelOf(l.up) + 1));
    busy.delete(id);
    level.set(id, n);
    return n;
  };
  nodes.forEach(n => levelOf(n.id));

  /* classes that hang together form a group */
  const group = new Map(nodes.map(n => [n.id, n.id]));
  const top = id => (group.get(id) === id ? id : top(group.get(id)));
  links.forEach(l => group.set(top(l.down), top(l.up)));
  const groups = new Map();
  nodes.forEach(n => {
    const k = top(n.id);
    groups.set(k, [...(groups.get(k) || []), n]);
  });

  const at = new Map(),
    via = new Map();
  const boxes = [...groups.values()].map(list => {
    const min = Math.min(...list.map(n => level.get(n.id))),
      rows = [];
    const put = (r, n) => (rows[r] ||= []).push(n);
    list.forEach(n => put(level.get(n.id) - min, { ...n }));
    /* a line over several rows gets a narrow place in the rows between */
    const steps = [];
    links
      .filter(l => list.some(n => n.id === l.up))
      .forEach(l => {
        const [a, b] = level.get(l.up) <= level.get(l.down) ? [l.up, l.down] : [l.down, l.up];
        let from = a;
        const pass = [];
        for (let r = level.get(a) - min + 1; r < level.get(b) - min; r++) {
          const d = { id: Symbol('way'), w: 14, h: 0, way: true };
          put(r, d);
          pass.push(d);
          steps.push([from, d.id]);
          from = d.id;
        }
        steps.push([from, b]);
        via.set(l, pass);
      });
    for (let r = 0; r < rows.length; r++) rows[r] ||= [];
    const middle = () => {
      const x = new Map();
      rows.forEach(row => {
        const w = sum(row.map(n => n.w)) + UML.gapX * (row.length - 1);
        let p = -w / 2;
        row.forEach(n => {
          n.x = p;
          x.set(n.id, p + n.w / 2);
          p += n.w + UML.gapX;
        });
      });
      return x;
    };
    /* order in the rows: near the ones they belong to */
    for (let i = 0; i < 6; i++) {
      const down = i % 2 === 0,
        x = middle();
      rows.forEach(row => {
        const key = new Map(
          row.map(n => {
            const next = steps.filter(s => s[down ? 1 : 0] === n.id).map(s => x.get(s[down ? 0 : 1]));
            return [n, next.length ? sum(next) / next.length : x.get(n.id)];
          }),
        );
        row.sort((a, b) => key.get(a) - key.get(b));
      });
    }
    middle();
    const left = Math.min(...rows.flat().map(n => n.x)),
      right = Math.max(...rows.flat().map(n => n.x + n.w));
    let y = 0;
    rows.forEach(row => {
      const h = Math.max(...row.map(n => n.h), 0);
      row.forEach(n => {
        n.x -= left;
        n.y = y;
        n.bottom = y + h; // of the whole row
      });
      y += h + UML.gapY;
    });
    return { rows, w: right - left, h: y - UML.gapY };
  });

  /* the groups next to each other as long as there is room */
  let x = 0,
    y = 0,
    rowH = 0,
    w = 0;
  boxes.forEach(b => {
    if (x && x + b.w > maxW) {
      x = 0;
      y += rowH + UML.gapPart;
      rowH = 0;
    }
    b.rows.flat().forEach(n => {
      n.x += x;
      n.y += y;
      n.bottom += y;
      at.set(n.id, n);
    });
    x += b.w + UML.gapPart;
    rowH = Math.max(rowH, b.h);
    w = Math.max(w, x - UML.gapPart);
  });
  return { w, h: y + rowH, at, via, byId };
}

/* ---------- drawing ---------- */
const UML_INK = 'var(--uml-ink,#111)',
  UML_PAPER = 'var(--uml-paper,#fff)',
  UML_FILL = { mod: 'var(--uml-mod,#cfe8e4)', miss: 'var(--uml-miss,#fbd5d5)', more: 'var(--uml-more,#fde7c4)' };

function umlBoxSvg(b, { x, y }, jump) {
  let out = '',
    top = y;
  b.parts.forEach((rows, i) => {
    const h = Math.max(rows.length, 0.5) * UML.line + 8;
    out += `<rect x="${x}" y="${top}" width="${b.w}" height="${h}" fill="${i ? UML_PAPER : 'var(--uml-head,#ebebeb)'}" stroke="${UML_INK}"/>`;
    rows.forEach((r, k) => {
      const ly = top + 4 + k * UML.line,
        go = jump && r.line ? ` data-a="umlJump" data-f="${esc(b.c.file || '')}" data-n="${r.line}" class="uml-go"` : '';
      const look = `${r.bold ? ' font-weight="700"' : ''}${r.italic ? ' font-style="italic"' : ''}${r.static ? ' text-decoration="underline"' : ''}${r.small ? ' font-size="11"' : ''}`;
      out += `<g${go}><rect class="uml-hit" x="${x + 2}" y="${ly}" width="${b.w - 4}" height="${UML.line}" fill="${UML_FILL[r.mark] || 'transparent'}"/><text x="${i ? x + UML.pad : x + b.w / 2}" y="${ly + 14.5}"${i ? '' : ' text-anchor="middle"'}${look}>${esc(r.text)}</text></g>`;
    });
    top += h;
  });
  return out;
}

/* a class that the other version has and this one not: only its place */
const umlGhost = (n, name) =>
  `<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" fill="none" stroke="var(--uml-red,#c0392b)" stroke-dasharray="6 5"/><text x="${n.x + n.w / 2}" y="${n.y + n.h / 2 - 4}" text-anchor="middle" font-weight="700" fill="var(--uml-red,#c0392b)">${esc(name)}</text><text x="${n.x + n.w / 2}" y="${n.y + n.h / 2 + 14}" text-anchor="middle" fill="var(--uml-red,#c0392b)">${t('class missing')}</text>`;

/* lines: down from the upper box, across between the rows, down to the lower box */
function umlLinksSvg(links, place, sizes) {
  const ends = links.map(l => {
    const a = place.at.get(l.up),
      b = place.at.get(l.down),
      turned = a.y > b.y; // a circle: the owner stands below
    return { l, hi: turned ? b : a, lo: turned ? a : b, turned };
  });
  const middle = n => n.x + n.w / 2;
  /* several lines at one side of a box share it; the children of a parent meet in one point */
  const port = (n, side, e) => {
    if (side === 'hi' && e.l.kind !== 'has') return middle(n);
    const all = ends
      .filter(x => x[side] === n && (side === 'lo' || x.l.kind === 'has'))
      .sort((p, q) => middle(p[side === 'hi' ? 'lo' : 'hi']) - middle(q[side === 'hi' ? 'lo' : 'hi']));
    const own = side === 'hi' && ends.some(x => x.hi === n && x.l.kind !== 'has') ? 2 : 1; // the middle belongs to the parent line
    return n.x + (n.w * (all.indexOf(e) + own)) / (all.length + own);
  };
  const bottom = n => n.y + (sizes.get(n.id) || n.h);
  return ends
    .map((e, i) => {
      const { l, hi, lo, turned } = e,
        x1 = port(hi, 'hi', e),
        x2 = port(lo, 'lo', e),
        tri = l.kind !== 'has';
      let y = bottom(hi) + (tri ? 13 : 0),
        x = x1,
        d = `M${x1} ${y}`,
        base = hi.bottom;
      const across = (to, i) => {
        const yy = base + UML.gapY * (tri ? 0.55 : 0.4) + (tri ? 0 : (i % 4) * 5);
        d += `V${yy}`;
        if (Math.abs(to - x) > 0.5) d += `H${to}`;
        x = to;
        y = yy;
      };
      (l.pass || []).forEach(n => {
        across(n.x + n.w / 2, i);
        base = n.bottom;
      });
      across(x2, i);
      d += `V${lo.y}`;
      const head = tri
        ? `<path d="M${x1} ${bottom(hi)}l8 13h-16z" fill="${UML_PAPER}" stroke="${UML_INK}"/>`
        : `<text x="${turned ? x1 + 5 : x2 + 5}" y="${turned ? bottom(hi) + 14 : lo.y - 6}">${esc(l.mult)}</text>`;
      return `<path d="${d}" fill="none" stroke="${UML_INK}"${l.kind === 'impl' ? ' stroke-dasharray="6 4"' : ''}/>${head}`;
    })
    .join('');
}

const umlSvg = (w, h, inner) => {
  const W = Math.ceil(w) + 4,
    H = Math.ceil(h) + 4;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 ${W} ${H}" width="${W}" height="${H}" font-family='${UML.face}' font-size="${UML.font}" fill="${UML_INK}" role="img" style="min-width:${Math.round(W * 0.7)}px">${inner}</svg>`;
};

/* one version; jump: a tap on a line goes to the code */
function umlDiagram(classes, { maxW = 760, jump = false } = {}) {
  return umlVersions([{ classes, jump }], maxW)[0];
}

/* The student's version and the solution. Classes that belong together have the same place in both drawings,
   so that the eye finds the difference. → { stu, sol, same } */
function umlCompare(stu, sol, { maxW = 760, jump = false, marks = true } = {}) {
  const m = matchOutline(stu, sol),
    here = new Map(),
    there = new Map(),
    key = new Map();
  m.classes.forEach((x, i) => {
    key.set(x.sol, i);
    if (!x.stu) {
      there.set(x.sol, 'miss');
      return;
    }
    key.set(x.stu, i);
    if (x.stu.name !== x.sol.name || parentsOf(x.stu) !== parentsOf(x.sol))
      [here, there].forEach((h, k) => h.set(k ? x.sol : x.stu, 'mod'));
    [...x.attrs, ...x.methods].forEach(({ sol: a, stu: b }) => {
      if (!b) there.set(a, 'miss');
      else if (a.ctor === undefined ? attrIssue(a, b) : methodIssues(a, b).length) {
        here.set(b, 'mod');
        there.set(a, 'mod');
      }
    });
    x.extra.forEach(y => here.set(y, 'more'));
  });
  m.extra.forEach((c, i) => {
    key.set(c, 'x' + i);
    here.set(c, 'more');
  });
  const mark = map => x => (marks ? map.get(x) || '' : '');
  const [a, b] = umlVersions(
    [
      { classes: [...stu].sort((p, q) => (key.get(p) < key.get(q) ? -1 : 1)), mark: mark(here), key, jump, ghost: marks },
      { classes: sol, mark: mark(there), key },
    ],
    maxW,
  );
  return { stu: a, sol: b, same: !here.size && !there.size };
}

function umlVersions(list, maxW) {
  const nodes = new Map(),
    links = new Map();
  const drawn = list.map(({ classes, mark, key }) => {
    const id = c => (key ? key.get(c) : classes.indexOf(c)),
      ids = new Map(classes.map(c => [c.name, id(c)]).reverse()); // of two classes with one name the first one
    const boxes = classes.map(c => ({ id: id(c), ...umlBox(c, mark) }));
    boxes.forEach(b => {
      const n = nodes.get(b.id);
      nodes.set(b.id, { id: b.id, w: Math.max(b.w, n?.w || 0), h: Math.max(b.h, n?.h || 0), name: n?.name || b.c.name });
    });
    const own = umlLinks(classes).map(l => ({ ...l, up: ids.get(l.up), down: ids.get(l.down) }));
    own.forEach(l => links.set(`${l.kind}|${l.up}|${l.down}`, l));
    return { boxes, own };
  });
  /* the solution decides about the order, then what only the student has */
  const rank = id => (typeof id === 'number' ? id : 1e6 + +id.slice(1));
  const place = umlPlaces(
    [...nodes.values()].sort((a, b) => rank(a.id) - rank(b.id)),
    [...links.values()],
    maxW,
  );
  return drawn.map(({ boxes, own }, v) => {
    const sizes = new Map(boxes.map(b => [b.id, b.h]));
    const lines = own.map(l => ({ ...l, pass: place.via.get(links.get(`${l.kind}|${l.up}|${l.down}`)) }));
    const middle = (b, n) => ({ x: n.x + (n.w - b.w) / 2, y: n.y });
    const ghosts = list[v].ghost ? [...nodes.values()].filter(n => !sizes.has(n.id)).map(n => umlGhost(place.at.get(n.id), n.name)) : [];
    return umlSvg(
      place.w,
      place.h,
      umlLinksSvg(lines, place, sizes) +
        boxes.map(b => umlBoxSvg(b, middle(b, place.at.get(b.id)), list[v].jump)).join('') +
        ghosts.join(''),
    );
  });
}

/* the drawing as a picture for Word, three times its size so that it prints sharp */
async function umlPng(svg, scale = 3) {
  const img = new Image();
  const w = +svg.match(/ width="(\d+)"/)[1],
    h = +svg.match(/ height="(\d+)"/)[1];
  await new Promise((ok, fail) => {
    img.onload = ok;
    img.onerror = () => fail(new Error(t('The picture could not be made.')));
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
  const c = document.createElement('canvas');
  c.width = w * scale;
  c.height = h * scale;
  const g = c.getContext('2d');
  g.fillStyle = '#fff';
  g.fillRect(0, 0, c.width, c.height);
  g.drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, 'image/png'));
}
