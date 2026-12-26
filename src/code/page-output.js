/* Printed code: preview and PDF */
const r2 = x => Math.round(x * 100) / 100;

function cpSvg(ops, font, cls = '') {
  return `<svg class="${cls}" viewBox="0 0 ${r2(CP_W)} ${r2(CP_H)}" xmlns="http://www.w3.org/2000/svg" role="img"><rect width="100%" height="100%" fill="#fff"/><g font-family="'${font.css}',monospace" xml:space="preserve">${ops.map(p => (p.t === 'rect' ? `<rect x="${r2(p.x)}" y="${r2(p.y)}" width="${r2(p.w)}" height="${r2(p.h)}" fill="${p.c}"/>` : `<text x="${r2(p.x)}" y="${r2(p.y)}" font-size="${p.size}" fill="${p.c}"${p.b ? ' font-weight="600"' : ''}${p.i ? ' font-style="italic"' : ''}${p.ls ? ` letter-spacing="${r2(p.ls)}"` : ''}>${esc(p.s)}</text>`)).join('')}</g></svg>`;
}

function cpPrintHtml(pages, font, title) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>${[400, 600].map(w => `@font-face{font-family:'${font.css}';font-weight:${w};src:url(data:font/ttf;base64,${font.b64[w]})}`).join('')}@page{size:A4;margin:0}html,body{margin:0;background:#fff}svg{display:block;width:210mm;height:296.8mm;break-after:page;break-inside:avoid;-webkit-print-color-adjust:exact;print-color-adjust:exact}svg:last-child{break-after:auto}text{white-space:pre}@media screen{body{background:#ddd}svg{margin:0 auto 8mm;max-width:100%;height:auto}}</style></head><body>${pages.map(p => cpSvg(p, font)).join('')}<script>document.fonts.ready.then(()=>setTimeout(()=>print(),300))<\/script></body></html>`;
}

/* ---------- drawing: PDF 1.7 written by hand (one-width fonts make that short) ---------- */
async function cpPdf(pages, font, title) {
  const { zlibSync } = await loadLib('fflate');
  const enc = new TextEncoder();
  const chunks = [];
  let size = 0;
  const off = [];
  const put = x => {
    const b = typeof x === 'string' ? enc.encode(x) : x;
    chunks.push(b);
    size += b.length;
  };
  const obj = (id, body) => {
    off[id] = size;
    put(`${id} 0 obj\n${body}\nendobj\n`);
  };
  const stream = (id, bytes, extra = '') => {
    const z = zlibSync(bytes, { level: 6 });
    off[id] = size;
    put(`${id} 0 obj\n<</Length ${z.length}/Filter/FlateDecode${extra}>>\nstream\n`);
    put(z);
    put('\nendstream\nendobj\n');
  };
  const hex4 = n => n.toString(16).padStart(4, '0').toUpperCase(),
    utf16 = s => '<FEFF' + [...Array(s.length)].map((_, i) => hex4(s.charCodeAt(i))).join('') + '>';
  put('%PDF-1.7\n');
  put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  const N = 13,
    used = { 400: new Map(), 600: new Map() };
  const k = 0.75,
    f3 = x => String(Math.round(x * 1000) / 1000),
    H = CP_H * k;
  const rgb = c => {
    const h =
      c.length === 4
        ? c
            .slice(1)
            .split('')
            .map(x => x + x)
            .join('')
        : c === 'black'
          ? '000000'
          : c.slice(1);
    return [0, 2, 4].map(i => f3(parseInt(h.slice(i, i + 2), 16) / 255)).join(' ');
  };
  pages.forEach((ops, pi) => {
    let s = '',
      col = '';
    const color = c => {
      if (c !== col) {
        s += rgb(c) + ' rg\n';
        col = c;
      }
    };
    ops
      .filter(p => p.t === 'rect')
      .forEach(p => {
        color(p.c);
        s += `${f3(p.x * k)} ${f3(H - (p.y + p.h) * k)} ${f3(p.w * k)} ${f3(p.h * k)} re f\n`;
      });
    s += 'BT\n';
    let fnt = '',
      sp = 0;
    ops
      .filter(p => p.t === 'text')
      .forEach(p => {
        const w = p.b ? 600 : 400,
          m = font[w].map;
        color(p.c);
        const fk = `/F${w} ${f3(p.size * k)} Tf\n`;
        if (fk !== fnt) {
          s += fk;
          fnt = fk;
        }
        const ls = (p.ls || 0) * k;
        if (ls !== sp) {
          s += f3(ls) + ' Tc\n';
          sp = ls;
        }
        let h = '';
        for (const ch of p.s) {
          const c = ch.codePointAt(0),
            g = m.get(c) || m.get(63);
          used[w].set(g, c);
          h += hex4(g);
        }
        s += `1 0 ${p.i ? '.2126' : '0'} 1 ${f3(p.x * k)} ${f3(H - p.y * k)} Tm <${h}> Tj\n`;
      });
    s += 'ET';
    obj(
      N + pi * 2,
      `<</Type/Page/Parent 2 0 R/MediaBox[0 0 ${f3(CP_W * k)} ${f3(H)}]/Resources<</Font<</F400 3 0 R/F600 8 0 R>>>>/Contents ${N + pi * 2 + 1} 0 R>>`,
    );
    stream(N + pi * 2 + 1, enc.encode(s));
  });
  obj(1, '<</Type/Catalog/Pages 2 0 R>>');
  obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${N + i * 2} 0 R`).join(' ')}]>>`);
  [
    [400, 3],
    [600, 8],
  ].forEach(([w, id]) => {
    const f = font[w],
      e = x => Math.round((x * 1000) / f.upm),
      name = 'SPCODE+' + CODE_FONTS[font.id].replace(/ /g, '') + (w === 600 ? '-SemiBold' : '-Regular');
    obj(id, `<</Type/Font/Subtype/Type0/BaseFont/${name}/Encoding/Identity-H/DescendantFonts[${id + 1} 0 R]/ToUnicode ${id + 4} 0 R>>`);
    obj(
      id + 1,
      `<</Type/Font/Subtype/CIDFontType2/BaseFont/${name}/CIDSystemInfo<</Registry(Adobe)/Ordering(Identity)/Supplement 0>>/DW ${e(f.adv)}/CIDToGIDMap/Identity/FontDescriptor ${id + 2} 0 R>>`,
    );
    obj(
      id + 2,
      `<</Type/FontDescriptor/FontName/${name}/Flags 5/FontBBox[${f.box.map(e).join(' ')}]/ItalicAngle 0/Ascent ${e(f.asc)}/Descent ${e(f.desc)}/CapHeight ${e(f.asc * 0.7)}/StemV ${w === 600 ? 110 : 80}/FontFile2 ${id + 3} 0 R>>`,
    );
    stream(id + 3, f.u8, `/Length1 ${f.u8.length}`);
    const us = [...used[w]];
    let cm =
      '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapName /X def /CMapType 2 def\n1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
    for (let i = 0; i < us.length; i += 100) {
      const p = us.slice(i, i + 100);
      cm += `${p.length} beginbfchar\n${p.map(([g, c]) => `<${hex4(g)}> <${hex4(c)}>`).join('\n')}\nendbfchar\n`;
    }
    stream(id + 4, enc.encode(cm + 'endcmap CMapName currentdict /CMap defineresource pop end end'));
  });
  const infoId = N + pages.length * 2;
  obj(infoId, `<</Title ${utf16(title)}/Producer(School Planner)>>`);
  const xref = size;
  put(
    `xref\n0 ${infoId + 1}\n0000000000 65535 f \n${Array.from({ length: infoId }, (_, i) => String(off[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${infoId + 1}/Root 1 0 R/Info ${infoId} 0 R>>\nstartxref\n${xref}\n%%EOF\n`,
  );
  return new Blob(chunks, { type: 'application/pdf' });
}
