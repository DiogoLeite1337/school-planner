/* The stage of a Scratch project as a picture: backdrop, pen, figures, speech bubbles, variables and lists.
   Sizes and colours are those of Scratch 3 (scratch-render TextBubbleSkin, scratch-gui monitor; vendor/LICENSES-scratch.txt). */
const sgPics = new Map(); // address of the picture → Image

async function sgLoad(project) {
  const urls = new Set(project.targets.flatMap(tg => (tg.costumes || []).map(c => sgUrl(project, c))).filter(Boolean));
  await Promise.all(
    [...urls]
      .filter(u => !sgPics.has(u))
      .map(async u => {
        const im = new Image();
        im.src = u;
        await im.decode().catch(() => {});
        sgPics.set(u, im);
      }),
  );
}

const sgUrl = (project, c) => project.__assets?.get(sbCostumeFile(c)) || '';

/* size and middle of a costume in steps of the stage */
function sgPicture(project, c) {
  const im = sgPics.get(sgUrl(project, c));
  return im?.naturalWidth ? { im, ...sbPlace(project, c, im) } : null;
}

function sgEffects(g, e) {
  if (e.ghost) g.globalAlpha = 1 - e.ghost / 100;
  const f = [e.brightness && `brightness(${1 + e.brightness / 100})`, e.color && `hue-rotate(${e.color * 1.8}deg)`].filter(Boolean);
  if (f.length && 'filter' in g) g.filter = f.join(' ');
}

function sgFigure(g, project, o) {
  const c = o.costumes[o.costume],
    p = c && sgPicture(project, c);
  if (!p) return;
  const { turn, flip } = srDrawn(o),
    k = o.size / 100;
  g.save();
  g.translate(240 + o.x, 180 - o.y);
  g.rotate(srRad(turn));
  g.scale(k * flip, k);
  sgEffects(g, o.effects);
  g.drawImage(p.im, -p.cx, -p.cy, p.w, p.h);
  g.restore();
}

/* ---------- speech bubbles ---------- */
const SG_FONT = '"Helvetica Neue", Helvetica, Arial, sans-serif';
const SG_BUBBLE = { line: 170, min: 50, edge: 4, pad: 10, round: 16, tail: 12, font: 14, high: 16 };

/* the text in lines of at most 170 steps; a word that is too long is cut */
function sgWrap(g, text) {
  const wide = s => g.measureText(s).width,
    lines = [];
  for (const part of text.normalize().split(/\r?\n/)) {
    let line = null;
    for (const word of part.match(/[^\s-]*(?:-+|\s+|$)/g).filter(Boolean)) {
      if (wide((line || '') + word) <= SG_BUBBLE.line) line = (line || '') + word;
      else if (wide(word) <= SG_BUBBLE.line) {
        if (line !== null) lines.push(line);
        line = word;
      } else
        for (const letter of word) {
          if (line === null || wide(line + letter) <= SG_BUBBLE.line) line = (line || '') + letter;
          else {
            lines.push(line);
            line = letter;
          }
        }
    }
    lines.push(line || '');
  }
  return lines;
}

/* where the bubble is held: the upper 8 steps of the figure */
function sgHead(o) {
  const shape = o.shape(),
    put = srToStage(o, shape),
    pts = (shape.hull.length ? shape.hull : srBoxShape(shape.w, shape.h).hull).map(p => put(...p));
  let top = -Infinity;
  for (const p of pts) top = Math.max(top, p[1]);
  const b = { left: Infinity, right: -Infinity, bottom: Infinity };
  for (const [x, y] of pts)
    if (y >= top - 8) {
      b.left = Math.min(b.left, x);
      b.right = Math.max(b.right, x);
      b.bottom = Math.min(b.bottom, y);
    }
  return b;
}

function sgBubble(g, o) {
  const B = SG_BUBBLE;
  g.save();
  g.font = `${B.font}px ${SG_FONT}`;
  const lines = sgWrap(g, o.say.text),
    w = Math.max(B.min, ...lines.map(l => g.measureText(l).width)) + B.pad * 2,
    h = B.high * lines.length + B.pad * 2,
    W = w + B.edge,
    H = h + B.edge + B.tail,
    at = o.isStage ? { left: 0, right: 0, bottom: 0 } : sgHead(o);
  /* on the right side; on the left one when it only fits there; it stays on a side as long as it can */
  if (o.sayLeft ? at.left - W < -240 && at.right + W < 240 : at.right + W > 240 && at.left - W > -240) o.sayLeft = !o.sayLeft;
  const x = o.sayLeft ? Math.min(240 - W, Math.max(-240, at.left - W)) : Math.max(-240, Math.min(240 - W, at.right)),
    y = Math.min(180, at.bottom + H);
  g.translate(240 + x + B.edge / 2, 180 - y + B.edge / 2);
  g.save();
  if (!o.sayLeft) {
    g.scale(-1, 1);
    g.translate(-w, 0);
  }
  g.beginPath();
  g.moveTo(B.round, h);
  g.arcTo(0, h, 0, h - B.round, B.round);
  g.arcTo(0, 0, w, 0, B.round);
  g.arcTo(w, 0, w, h, B.round);
  g.arcTo(w, h, w - B.round, h, B.round);
  g.translate(w - B.round, h);
  if (o.say.type === 'think') {
    g.arc(-16, 0, 4, 0, Math.PI);
    g.closePath();
    g.moveTo(-7, 7.25);
    g.arc(-9.25, 7.25, 2.25, 0, Math.PI * 2);
    g.moveTo(0, 9.5);
    g.arc(-1.5, 9.5, 1.5, 0, Math.PI * 2);
  } else {
    g.bezierCurveTo(0, 4, 4, 8, 4, 10);
    g.arcTo(4, 12, 2, 12, 2);
    g.bezierCurveTo(-1, 12, -11, 8, -16, 0);
    g.closePath();
  }
  g.translate(B.round - w, -h);
  g.lineWidth = B.edge;
  g.strokeStyle = 'rgba(0,0,0,.15)';
  g.fillStyle = '#fff';
  g.stroke();
  g.fill();
  g.restore();
  g.fillStyle = '#575E75';
  lines.forEach((l, i) => g.fillText(l, B.pad, B.pad + B.high * i + 0.9 * B.font));
  g.restore();
}

/* ---------- variables and lists on the stage ---------- */
/* what else can be shown there: [name, colour, value] */
const SG_SHOWN = {
  sensing_answer: ['Antwort', 'sensing', p => p.answer],
  sensing_timer: ['Stoppuhr', 'sensing', p => Math.round(p.now - p.timerFrom) / 1000],
  sensing_loudness: ['Lautstärke', 'sensing', () => 0],
  motion_xposition: ['x-Position', 'motion', (p, o) => o.x],
  motion_yposition: ['y-Position', 'motion', (p, o) => o.y],
  motion_direction: ['Richtung', 'motion', (p, o) => o.dir],
  looks_size: ['Größe', 'looks', (p, o) => Math.round(o.size)],
  looks_costumenumbername: ['Kostüm', 'looks', (p, o, m) => (m.params?.NUMBER_NAME === 'name' ? o.costumes[o.costume].name : o.costume + 1)],
  looks_backdropnumbername: ['Bühnenbild', 'looks', (p, o, m) => (m.params?.NUMBER_NAME === 'name' ? p.stage.costumes[p.stage.costume].name : p.stage.costume + 1)],
  sound_volume: ['Lautstärke', 'sounds', (p, o) => o.volume],
}; // prettier-ignore

const sgValue = v => String(typeof v === 'number' ? Number(v.toFixed(6)) : v);

/* the boxes that are to be seen now: [{ label, color, value or list, mode, x, y, … }] */
function sgMonitors(project, player) {
  const out = [],
    done = new Set();
  const add = (m, more) => out.push({ mode: m.mode, x: m.x, y: m.y, w: m.width, h: m.height, min: m.sliderMin, max: m.sliderMax, ...more });
  const own = (kind, id) => player.originals.map(o => o?.[kind].has(id) && { o, v: o[kind].get(id) }).find(Boolean);
  const box = (kind, m, { o, v }) => {
    done.add(v);
    if (v.shown ?? m.visible) add(m, { label: o.isStage ? v.name : `${o.name}: ${v.name}`, color: SO_COLORS[kind === 'lists' ? 'data_lists' : 'data'][0], ...(kind === 'lists' ? { list: v.value } : { value: v.value }) }); // prettier-ignore
  };
  for (const m of project.monitors || []) {
    const kind = m.opcode === 'data_listcontents' ? 'lists' : 'vars';
    if (m.opcode === 'data_variable' || kind === 'lists') {
      const x = own(kind, m.id);
      if (x) box(kind, m, x);
      continue;
    }
    const what = SG_SHOWN[m.opcode],
      o = m.spriteName ? player.originals.find(x => x?.name === m.spriteName) : player.stage;
    if (what && o && m.visible)
      add(m, { label: (m.spriteName ? m.spriteName + ': ' : '') + what[0], color: SO_COLORS[what[1]][0], value: what[2](player, o, m) });
  }
  /* shown by a block, without a box in the project */
  for (const kind of ['vars', 'lists'])
    for (const o of player.originals) if (o) for (const v of o[kind].values()) if (v.shown && !done.has(v)) box(kind, {}, { o, v });
  return out;
}

function sgMonitor(g, m, y0) {
  const text = (s, x, y, color, weight, size = 12) => {
    g.font = `${weight} ${size}px ${SG_FONT}`;
    g.fillStyle = color;
    g.fillText(s, x, y);
  };
  const wide = (s, weight, size = 12) => ((g.font = `${weight} ${size}px ${SG_FONT}`), g.measureText(s).width);
  const plate = (x, y, w, h, fill, edge, r = 4) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = fill;
    g.fill();
    if (edge) {
      g.strokeStyle = 'rgba(0,0,0,.15)';
      g.lineWidth = 1;
      g.stroke();
    }
  };
  const x = m.x ?? 5,
    y = m.y ?? y0;
  g.save();
  g.textBaseline = 'middle';
  if (m.list) {
    const w = m.w || 100,
      h = m.h || 200;
    plate(x + 0.5, y + 0.5, w + 1, h + 1, '#E5F0FF', true);
    g.clip();
    g.fillStyle = '#fff';
    g.fillRect(x + 1, y + 1, w, 21);
    g.fillRect(x + 1, y + h - 19, w, 20);
    g.fillStyle = 'rgba(0,0,0,.15)';
    g.fillRect(x + 1, y + 21, w, 1);
    g.textAlign = 'center';
    text(m.label, x + 1 + w / 2, y + 12, '#575E75', 'bold');
    text(`Länge ${m.list.length}`, x + 1 + w / 2, y + h - 9, '#575E75', 'bold');
    g.beginPath();
    g.rect(x + 1, y + 22, w, h - 41);
    g.clip();
    if (!m.list.length) text('(leer)', x + 1 + w / 2, y + 36, '#575E75', 'normal');
    g.textAlign = 'left';
    const nr = wide(String(m.list.length), 'bold') + 8;
    for (let i = 0; i < m.list.length && 26 * i < h - 41; i++) {
      const top = y + 24 + 26 * i;
      text(String(i + 1), x + 5, top + 11, '#575E75', 'bold');
      plate(x + nr + 3.5, top + 0.5, w - nr - 7, 21, m.color, true);
      g.save();
      g.clip();
      text(sgValue(m.list[i]), x + nr + 9, top + 11.5, '#fff', 'normal');
      g.restore();
    }
    g.restore();
    return h + 5;
  }
  const v = sgValue(m.value),
    big = m.mode === 'large',
    slider = m.mode === 'slider';
  const vw = big ? Math.max(48, wide(v, 'normal', 16) + 8) : Math.max(40, wide(v, 'normal') + 4),
    lw = big ? 0 : wide(m.label, 'bold') + 10,
    w = big ? vw : lw + vw + 16,
    h = big ? 22.4 : slider ? 40 : 21;
  plate(x + 0.5, y + 0.5, w + 1, h + 1, big ? m.color : '#E5F0FF', true);
  g.textAlign = 'center';
  if (big) text(v, x + 1 + w / 2, y + 12.5, '#fff', 'normal', 16);
  else {
    g.textAlign = 'left';
    text(m.label, x + 9, y + 12, '#575E75', 'bold');
    plate(x + 1 + 3 + lw + 5, y + 4, vw, 15, m.color);
    g.textAlign = 'center';
    text(v, x + 9 + lw + vw / 2, y + 12, '#fff', 'normal');
    if (slider) {
      const from = x + 10,
        long = w - 18,
        k = Math.min(1, Math.max(0, (Number(m.value) - (m.min ?? 0)) / ((m.max ?? 100) - (m.min ?? 0)) || 0));
      plate(from, y + 28, long, 5, '#d5d9e2', false, 2.5);
      plate(from, y + 28, Math.max(5, long * k), 5, '#0075ff', false, 2.5);
      g.beginPath();
      g.arc(from + 6 + (long - 12) * k, y + 30.5, 7, 0, 7);
      g.fillStyle = '#0075ff';
      g.fill();
    }
  }
  g.restore();
  return h + 7;
}

function sgDraw(canvas, project, player) {
  const g = canvas.getContext('2d'),
    k = canvas.width / 480;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 480, 360);
  const [stage, ...figs] = player.targets,
    back = stage.costumes[stage.costume],
    p = back && sgPicture(project, back);
  if (p) {
    g.save();
    sgEffects(g, stage.effects);
    g.drawImage(p.im, 240 - p.cx, 180 - p.cy, p.w, p.h);
    g.restore();
  }
  g.lineCap = 'round';
  for (const l of player.lines) {
    if (l.stamp) continue;
    g.strokeStyle = l.color;
    g.lineWidth = l.size;
    g.beginPath();
    g.moveTo(240 + l.a[0], 180 - l.a[1]);
    g.lineTo(240 + l.b[0], 180 - l.b[1]);
    g.stroke();
  }
  const seen = figs.filter(o => o.visible);
  seen.forEach(o => sgFigure(g, project, o));
  [stage, ...seen].forEach(o => o.say && sgBubble(g, o));
  sgMonitors(project, player).reduce((y, m) => y + (m.y == null ? sgMonitor(g, m, y) : (sgMonitor(g, m), 0)), 5);
}
