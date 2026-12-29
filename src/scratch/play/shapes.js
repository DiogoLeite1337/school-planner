/* Scratch runner, step 2: what a costume looks like, as far as it matters: its outline (edge, touching) and its colours.

   A shape: { w, h, cx, cy, hull: [[x, y]], solid(x, y), rgb(x, y) }, all in steps of the stage; cx, cy = the middle of the costume. */
const srShapes = new Map(); // name of the image file → shape; the same library costume is read only once

const srBoxShape = (w, h, cx = w / 2, cy = h / 2, color = [0, 0, 0]) => ({
  w,
  h,
  cx,
  cy,
  hull: [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ],
  solid: (x, y) => x >= 0 && y >= 0 && x < w && y < h,
  rgb: () => color,
});

/* the pixels of an image → shape */
function srShapeOf(data, w, h, cx, cy) {
  const at = (x, y) => (Math.floor(y) * w + Math.floor(x)) * 4,
    inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  const hull = [];
  for (let y = 0; y < h; y++) {
    let a = 0,
      b = w - 1;
    while (a < w && !data[at(a, y) + 3]) a++;
    if (a === w) continue;
    while (!data[at(b, y) + 3]) b--;
    hull.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
  }
  return {
    w,
    h,
    cx,
    cy,
    hull,
    solid: (x, y) => inside(x, y) && data[at(x, y) + 3] > 0,
    rgb: (x, y) => {
      const i = at(x, y);
      return [data[i], data[i + 1], data[i + 2]];
    },
  };
}

/* reads all costumes of a project; afterwards every costume has its shape */
async function srReadShapes(project) {
  const colors = project.targets.some(tg => Object.values(tg.blocks || {}).some(b => /^sensing_.*color$/.test(b?.opcode)));
  for (const tg of project.targets)
    for (const c of tg.costumes || []) {
      if (tg.isStage && !colors) continue; // a backdrop only matters for its colours
      const file = sbCostumeFile(c),
        key = [file, c.bitmapResolution, c.rotationCenterX, c.rotationCenterY].join(' ');
      if (!srShapes.has(key)) srShapes.set(key, await srReadImage(project, c));
      c.shape = srShapes.get(key);
    }
  return project;
}

async function srReadImage(project, c) {
  const res = +c.bitmapResolution || 1,
    [x, y] = [c.rotationCenterX, c.rotationCenterY].map(v => (+v || 0) / res),
    guess = srBoxShape(Math.max(2, x * 2), Math.max(2, y * 2), x, y),
    url = project.__assets?.get(sbCostumeFile(c));
  if (!url) return { ...guess, missing: true };
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const place = sbPlace(project, c, im),
      [w, h] = [place.w, place.h].map(v => Math.max(1, Math.round(v)));
    if (w > 2000 || h > 2000) return { ...guess, missing: true };
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const g = cv.getContext('2d', { willReadFrequently: true });
    g.drawImage(im, 0, 0, w, h);
    return srShapeOf(g.getImageData(0, 0, w, h).data, w, h, place.cx, place.cy);
  } catch {
    return { ...guess, missing: true };
  }
}

/* ---------- a figure on the stage ---------- */
/* how the costume is drawn: turned (degrees) and mirrored */
const srDrawn = o => ({
  turn: o.style === 'all around' ? o.dir - 90 : 0,
  flip: o.style === 'left-right' && o.dir < 0 ? -1 : 1,
});

/* a point of the costume → its place on the stage */
function srToStage(o, shape) {
  const { turn, flip } = srDrawn(o),
    k = o.size / 100,
    c = Math.cos(srRad(turn)),
    s = Math.sin(srRad(turn));
  return (px, py) => {
    const x = (px - shape.cx) * k * flip,
      y = (shape.cy - py) * k;
    return [o.x + x * c + y * s, o.y - x * s + y * c];
  };
}

/* a place on the stage → the point of the costume */
function srToCostume(o, shape) {
  const { turn, flip } = srDrawn(o),
    k = o.size / 100 || 1e-6,
    c = Math.cos(srRad(turn)),
    s = Math.sin(srRad(turn));
  return (x, y) => {
    const a = x - o.x,
      b = y - o.y;
    return [((a * c - b * s) / k) * flip + shape.cx, shape.cy - (a * s + b * c) / k];
  };
}

/* the box around a figure; an empty costume has the box of its whole image */
function srBounds(o) {
  const shape = o.shape(),
    put = srToStage(o, shape),
    pts = shape.hull.length ? shape.hull : srBoxShape(shape.w, shape.h).hull;
  const b = { left: Infinity, right: -Infinity, top: -Infinity, bottom: Infinity };
  for (const [px, py] of pts) {
    const [x, y] = put(px, py);
    if (x < b.left) b.left = x;
    if (x > b.right) b.right = x;
    if (y > b.top) b.top = y;
    if (y < b.bottom) b.bottom = y;
  }
  return b;
}

/* whole points inside the stage where both boxes are */
function srCommonBox(a, b) {
  const box = {
    left: Math.floor(Math.max(a.left, b.left, -240)),
    right: Math.ceil(Math.min(a.right, b.right, 240)),
    bottom: Math.floor(Math.max(a.bottom, b.bottom, -180)),
    top: Math.ceil(Math.min(a.top, b.top, 180)),
  };
  return box.left > box.right || box.bottom > box.top ? null : box;
}

const srSolidAt = o => {
  const shape = o.shape(),
    back = srToCostume(o, shape);
  return (x, y) => shape.solid(...back(x, y));
};

function srTouching(a, others) {
  if (!a.visible) return false;
  const box = srBounds(a),
    mine = srSolidAt(a);
  return others.some(b => {
    if (b === a || !b.visible) return false;
    const area = srCommonBox(box, srBounds(b));
    if (!area) return false;
    const theirs = srSolidAt(b);
    for (let x = area.left; x <= area.right; x++) for (let y = area.bottom; y <= area.top; y++) if (mine(x, y) && theirs(x, y)) return true;
    return false;
  });
}

const srLikeColor = (a, b) => a[0] >> 3 === b[0] >> 3 && a[1] >> 3 === b[1] >> 3 && a[2] >> 4 === b[2] >> 4;
const srSameColor = (a, b) => a[0] >> 2 === b[0] >> 2 && a[1] >> 2 === b[1] >> 2 && a[2] >> 2 === b[2] >> 2;

/* does the figure touch a colour? own = only where the figure itself has this colour; below = everything else, the top one first */
function srTouchingColor(a, below, color, own) {
  const area = srCommonBox(srBounds(a), { left: -240, right: 240, bottom: -180, top: 180 });
  if (!area) return false;
  const shape = a.shape(),
    back = srToCostume(a, shape);
  const others = below.filter(o => o !== a && o.visible).map(o => ({ shape: o.shape(), back: srToCostume(o, o.shape()) }));
  for (let x = area.left; x <= area.right; x++)
    for (let y = area.bottom; y <= area.top; y++) {
      const [px, py] = back(x, y);
      if (!shape.solid(px, py) || (own && !srSameColor(shape.rgb(px, py), own))) continue;
      let seen = [255, 255, 255];
      for (const o of others) {
        const [qx, qy] = o.back(x, y);
        if (o.shape.solid(qx, qy)) {
          seen = o.shape.rgb(qx, qy);
          break;
        }
      }
      if (srLikeColor(seen, color)) return true;
    }
  return false;
}
