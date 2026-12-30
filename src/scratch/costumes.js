/* Scratch: the pictures of the figures and backdrops, ready to be shown and put on the stage.
   project.__assets: file name → address of the picture (null = missing); project.__frames: file name → { x, y, w, h } of drawn ones. */
async function sbReadCostumes(project, byBase, urls) {
  const assets = (project.__assets = new Map()),
    frames = (project.__frames = new Map());
  for (const c of project.targets.flatMap(tg => tg.costumes)) {
    const file = sbCostumeFile(c);
    if (!file || assets.has(file)) continue;
    assets.set(file, null);
    const e = byBase.get(file),
      type = SB_IMG[String(c.dataFormat || extOf(file)).toLowerCase()];
    if (!e || !type) continue;
    try {
      let data = await zipRead(e);
      if (type === 'image/svg+xml') {
        const drawn = sbDrawn(new TextDecoder().decode(data));
        if (drawn.frame) frames.set(file, drawn.frame);
        data = await sbWithFonts(drawn.svg);
      }
      const url = URL.createObjectURL(new Blob([data], { type }));
      urls.push(url);
      assets.set(file, url);
    } catch {
      /* stays missing */
    }
  }
}

const sbCostumeFile = c => c.md5ext || (c.assetId && c.dataFormat ? `${c.assetId}.${c.dataFormat}` : '');

/* A drawn costume and its frame. Like Scratch, only the viewBox counts: it is the size, and it may begin anywhere
   (most figures of the library do). Without one, the size of the picture. */
function sbDrawn(svg) {
  if (/\sxlink:/.test(svg) && !/xmlns:xlink/.test(svg)) svg = svg.replace(/<svg/, '<svg xmlns:xlink="http://www.w3.org/1999/xlink"'); // old Scratch files
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement;
  if (root.localName !== 'svg' || root.querySelector('parsererror')) return { svg };
  const given = (root.getAttribute('viewBox') || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number),
    size = name => parseFloat(root.getAttribute(name)),
    whole = given.length === 4 && given.every(Number.isFinite) && given[2] > 0 && given[3] > 0;
  const [x, y, w, h] = whole ? given : [0, 0, size('width') || 480, size('height') || 360];
  if (whole && size('width') === w && size('height') === h) return { svg, frame: { x, y, w, h } };
  root.setAttribute('viewBox', [x, y, w, h].join(' '));
  root.setAttribute('width', w);
  root.setAttribute('height', h);
  return { svg: new XMLSerializer().serializeToString(root), frame: { x, y, w, h } };
}

/* size of a costume and its middle, in steps of the stage; `im` = the loaded picture */
function sbPlace(project, c, im) {
  const res = +c.bitmapResolution || 1,
    f = project.__frames?.get(sbCostumeFile(c)) || { x: 0, y: 0, w: im.naturalWidth, h: im.naturalHeight };
  return { w: f.w / res, h: f.h / res, cx: ((+c.rotationCenterX || 0) - f.x) / res, cy: ((+c.rotationCenterY || 0) - f.y) / res };
}

/* Text in a drawn costume is written in one of the fonts of Scratch. A picture sees no font of the page: it has to be inside. */
let sbFonts = null;
async function sbWithFonts(svg) {
  const names = new Set([...svg.matchAll(/font-family\s*[=:]\s*["']?([^"';>]+)/g)].map(m => m[1].trim()));
  if (!names.size) return svg;
  try {
    sbFonts ||= unpackLib('scratchfonts').then(JSON.parse);
    const fonts = await sbFonts,
      rules = [...names]
        .filter(n => fonts[n])
        .map(n => `@font-face{font-family:"${n}";src:url("data:font/woff2;base64,${fonts[n]}") format("woff2")}`);
    return rules.length ? svg.replace(/<svg[^>]*>/, m => `${m}<defs><style>${rules.join('')}</style></defs>`) : svg;
  } catch {
    return svg;
  }
}
