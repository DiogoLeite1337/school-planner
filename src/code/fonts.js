/* Fonts for printed code */
const CODE_FONTS = {
  'jetbrains-mono': 'JetBrains Mono',
  'fira-code': 'Fira Code',
  'source-code-pro': 'Source Code Pro',
  'ibm-plex-mono': 'IBM Plex Mono',
  inconsolata: 'Inconsolata',
};

const CODE_SUBST = {
  '→': '->',
  '←': '<-',
  '⇒': '=>',
  '≠': '!=',
  '≤': '<=',
  '≥': '>=',
  '≈': '~',
  '√': 'V',
  '✓': 'v',
  '✗': 'x',
  '‐': '-',
  '‑': '-',
  '‒': '-',
  '―': '-',
  '─': '-',
  '│': '|',
  '\u00a0': ' ',
  '\t': '    ',
  '\u200b': '',
  '\ufeff': '',
};

const cpFonts = {};
let cpFontData = null;

function parseTtf(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const tab = {};
  const n = dv.getUint16(4);
  for (let i = 0; i < n; i++) {
    const p = 12 + i * 16;
    tab[String.fromCharCode(u8[p], u8[p + 1], u8[p + 2], u8[p + 3])] = dv.getUint32(p + 8);
  }
  const upm = dv.getUint16(tab.head + 18),
    box = [36, 38, 40, 42].map(o => dv.getInt16(tab.head + o)),
    asc = dv.getInt16(tab.hhea + 4),
    desc = dv.getInt16(tab.hhea + 6);
  const map = new Map();
  let adv = 0;
  const nt = dv.getUint16(tab.cmap + 2);
  for (let i = 0; i < nt; i++) {
    const p = tab.cmap + dv.getUint32(tab.cmap + 4 + i * 8 + 4);
    if (dv.getUint16(p) !== 4) continue;
    const sc = dv.getUint16(p + 6) / 2;
    for (let s = 0; s < sc; s++) {
      const end = dv.getUint16(p + 14 + s * 2),
        start = dv.getUint16(p + 16 + sc * 2 + s * 2),
        delta = dv.getInt16(p + 16 + sc * 4 + s * 2),
        roP = p + 16 + sc * 6 + s * 2,
        ro = dv.getUint16(roP);
      for (let c = start; c <= end && c < 0xffff; c++) {
        let g = ro ? dv.getUint16(roP + ro + (c - start) * 2) : c;
        if (g) g = (g + delta) & 0xffff;
        if (g) map.set(c, g);
      }
    }
    break;
  }
  adv = dv.getUint16(tab.hmtx + Math.min(map.get(120), dv.getUint16(tab.hhea + 34) - 1) * 4);
  return { u8, upm, box, asc, desc, adv, map };
}

async function codeFont(id) {
  if (cpFonts[id]) return cpFonts[id];
  cpFontData ||= JSON.parse(await unpackLib('codefonts'));
  const d = cpFontData[id];
  const b = w => Uint8Array.from(atob(d[w]), c => c.charCodeAt(0));
  const f = { id, css: 'SP ' + CODE_FONTS[id], b64: d, 400: parseTtf(b(400)), 600: parseTtf(b(600)) };
  for (const w of [400, 600]) {
    const face = new FontFace(f.css, f[w].u8.slice().buffer, { weight: String(w) });
    await face.load();
    document.fonts.add(face);
  }
  return (cpFonts[id] = f);
}

/* only characters the font has; everything is one cell wide */
function fontText(f, s) {
  let out = '';
  for (const ch of s.normalize('NFC')) {
    if (f[400].map.has(ch.codePointAt(0))) out += ch;
    else if (CODE_SUBST[ch] != null) out += CODE_SUBST[ch];
    else {
      const b = ch.normalize('NFD')[0];
      out += f[400].map.has(b.codePointAt(0)) ? b : '?';
    }
  }
  return out;
}
