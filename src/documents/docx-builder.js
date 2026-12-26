/* Word documents made here: D.p, D.h1, D.table …, buildDocx(), saveDocx() */
const xe = s =>
  String(s ?? '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');

const xd = s =>
  String(s)
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');

function runsXml(text, o = {}) {
  // inline **bold**, *italic*, `code` + line breaks
  const rpr = extra => {
    const b = o.bold || extra.b,
      i = o.italic || extra.i,
      code = extra.c;
    const parts = [
      code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/>' : '',
      b ? '<w:b/>' : '',
      i ? '<w:i/>' : '',
      o.color ? `<w:color w:val="${o.color}"/>` : '',
      o.size ? `<w:sz w:val="${o.size * 2}"/><w:szCs w:val="${o.size * 2}"/>` : '',
    ];
    const s = parts.join('');
    return s ? `<w:rPr>${s}</w:rPr>` : '';
  };
  const out = [];
  const lines = String(text ?? '').split('\n');
  lines.forEach((line, li) => {
    if (li) out.push('<w:r><w:br/></w:r>');
    const re = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
    let last = 0,
      m;
    const push = (s, extra = {}) => {
      if (s) out.push(`<w:r>${rpr(extra)}<w:t xml:space="preserve">${xe(s)}</w:t></w:r>`);
    };
    if (o.raw) {
      push(line);
      return;
    }
    while ((m = re.exec(line))) {
      push(line.slice(last, m.index));
      const tok = m[1];
      if (tok.startsWith('**')) push(tok.slice(2, -2), { b: 1 });
      else if (tok.startsWith('`')) push(tok.slice(1, -1), { c: 1 });
      else push(tok.slice(1, -1), { i: 1 });
      last = re.lastIndex;
    }
    push(line.slice(last));
  });
  return out.join('');
}

const D = {
  p: (text, o = {}) =>
    `<w:p><w:pPr>${o.style ? `<w:pStyle w:val="${o.style}"/>` : ''}${o.keep ? '<w:keepNext/>' : ''}${o.align ? `<w:jc w:val="${o.align}"/>` : ''}${o.spaceAfter != null ? `<w:spacing w:after="${o.spaceAfter}"/>` : ''}${o.indent ? `<w:ind w:left="${o.indent}" w:hanging="${o.hanging || 0}"/>` : ''}</w:pPr>${runsXml(text, o)}</w:p>`,
  h1: t => D.p(t, { style: 'Heading1', keep: true }),
  h2: t => D.p(t, { style: 'Heading2', keep: true }),
  h3: t => D.p(t, { style: 'Heading3', keep: true }),
  bullets: (items, o = {}) =>
    items
      .filter(x => String(x).trim())
      .map(
        x =>
          `<w:p><w:pPr><w:pStyle w:val="ListBullet"/><w:ind w:left="357" w:hanging="357"/><w:spacing w:after="40"/></w:pPr><w:r><w:t xml:space="preserve">•</w:t></w:r><w:r><w:tab/></w:r>${runsXml(x, o)}</w:p>`,
      )
      .join(''),
  numbered: items =>
    items
      .filter(x => String(x).trim())
      .map(
        (x, i) =>
          `<w:p><w:pPr><w:ind w:left="357" w:hanging="357"/><w:spacing w:after="40"/></w:pPr><w:r><w:t xml:space="preserve">${i + 1}.</w:t></w:r><w:r><w:tab/></w:r>${runsXml(x)}</w:p>`,
      )
      .join(''),
  /* table: {head:[...], rows:[[...]], widths:[% numbers], shadeHead:true, fontSize, raw: * and ` stay as they are} */
  table({ head = null, rows = [], widths = null, fontSize = null, raw = false }) {
    const ncol = (head || rows[0] || []).length || 1;
    const total = 9638; // A4 width minus 2 cm margins, in twips
    const w = (widths || Array(ncol).fill(100 / ncol)).map(p => Math.round((total * p) / 100));
    const cell = (txt, i, hd) =>
      `<w:tc><w:tcPr><w:tcW w:w="${w[i]}" w:type="dxa"/>${hd ? '<w:shd w:val="clear" w:color="auto" w:fill="EDEDED"/>' : ''}</w:tcPr>${String(txt ?? '').split(/\n(?=[-•] )/).length > 1 ? '' : ''}${D.cellParas(txt, { bold: hd, size: fontSize, raw })}</w:tc>`;
    const tr = (r, hd) =>
      `<w:tr>${hd ? '<w:trPr><w:tblHeader/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${r.map((c, i) => cell(c, i, hd)).join('')}</w:tr>`;
    return `<w:tbl><w:tblPr><w:tblStyle w:val="TableGrid"/><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${w.map(x => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${head ? tr(head, true) : ''}${rows.map(r => tr(r, false)).join('')}</w:tbl>${D.p('', { spaceAfter: 60 })}`;
  },
  cellParas(txt, o = {}) {
    const lines = String(txt ?? '').split('\n');
    const out = [];
    let buf = [];
    const flush = () => {
      if (buf.length) {
        out.push(`<w:p><w:pPr><w:spacing w:after="0"/></w:pPr>${runsXml(buf.join('\n'), o)}</w:p>`);
        buf = [];
      }
    };
    lines.forEach(l => {
      const m = l.match(/^\s*[-•*]\s+(.*)$/);
      if (m) {
        flush();
        out.push(
          `<w:p><w:pPr><w:spacing w:after="0"/><w:ind w:left="227" w:hanging="227"/></w:pPr><w:r><w:t xml:space="preserve">•</w:t></w:r><w:r><w:tab/></w:r>${runsXml(m[1], o)}</w:p>`,
        );
      } else buf.push(l);
    });
    flush();
    return out.join('') || '<w:p/>';
  },
  kv: (pairs, w = [30, 70]) => D.table({ rows: pairs.filter(p => p[1] !== undefined).map(([k, v]) => [`**${k}**`, v]), widths: w }),
  /* markdown → docx paragraphs (headings, bullets, numbered, tables, text) */
  md(src) {
    const lines = String(src || '')
      .replace(/\r/g, '')
      .split('\n');
    const out = [];
    let para = [];
    const flush = () => {
      if (para.length) {
        out.push(D.p(para.join('\n')));
        para = [];
      }
    };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (!l.trim()) {
        flush();
        continue;
      }
      let m;
      if ((m = l.match(/^(#{1,3})\s+(.*)/))) {
        flush();
        out.push(m[1].length === 1 ? D.h2(m[2]) : D.h3(m[2]));
        continue;
      }
      if ((m = l.match(/^\s*[-*+]\s+(?:\[[ xX]\]\s+)?(.*)/))) {
        flush();
        out.push(D.bullets([m[1]]));
        continue;
      }
      if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) {
        flush();
        out.push(D.p(l.trim(), { indent: 357, hanging: 357 }));
        continue;
      }
      if (l.includes('|') && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1] || '')) {
        flush();
        const cells = s =>
          s
            .trim()
            .replace(/^\||\|$/g, '')
            .split('|')
            .map(c => c.trim());
        const head = cells(l);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|')) rows.push(cells(lines[i++]));
        i--;
        out.push(D.table({ head, rows }));
        continue;
      }
      para.push(l.replace(/^>\s?/, ''));
    }
    flush();
    return out.join('');
  },
  pageBreak: () => '<w:p><w:r><w:br w:type="page"/></w:r></w:p>',
};

const DOCX_STYLES = (font = 'Arial') => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${font}" w:hAnsi="${font}" w:cs="${font}" w:eastAsia="${font}"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="fr-LU"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>
<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>
<w:style w:type="paragraph" w:styleId="Title"><w:name w:val="Title"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="60"/></w:pPr><w:rPr><w:b/><w:sz w:val="36"/><w:szCs w:val="36"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="120"/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="32"/><w:szCs w:val="32"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="Heading3"><w:name w:val="heading 3"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="160" w:after="80"/><w:outlineLvl w:val="2"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/><w:szCs w:val="24"/></w:rPr></w:style>
<w:style w:type="paragraph" w:styleId="ListBullet"><w:name w:val="List Bullet"/><w:basedOn w:val="Normal"/></w:style>
<w:style w:type="paragraph" w:styleId="Footer"><w:name w:val="footer"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="20"/></w:rPr></w:style>
<w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style>
<w:style w:type="table" w:styleId="TableGrid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:tblPr><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:left w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:right w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="808080"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="808080"/></w:tblBorders></w:tblPr></w:style>
</w:styles>`;

async function logoInfo() {
  const fid = S.settings.docLogo;
  if (!fid) return null;
  const b = await getBlob(fid).catch(() => null);
  if (!b) return null;
  const dims = await new Promise(res => {
    const u = URL.createObjectURL(b);
    const im = new Image();
    im.onload = () => {
      res([im.naturalWidth, im.naturalHeight]);
      URL.revokeObjectURL(u);
    };
    im.onerror = () => res([300, 150]);
    im.src = u;
  });
  const ext = /png/.test(b.type) ? 'png' : 'jpeg';
  return { data: new Uint8Array(await b.arrayBuffer()), ext, w: dims[0], h: dims[1] };
}

/* Build a complete .docx from body XML */
async function buildDocx(bodyXml, { title = 'Document', landscape = false } = {}) {
  const logo = await logoInfo();
  const W =
    'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const pg = landscape ? '<w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/>' : '<w:pgSz w:w="11906" w:h="16838"/>';
  const sect = `<w:sectPr>${logo ? '<w:headerReference w:type="default" r:id="rIdH"/>' : ''}<w:footerReference w:type="default" r:id="rIdF"/>${pg}<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
  const files = [];
  files.push({
    name: '[Content_Types].xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>${logo ? '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>' : ''}<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`,
  });
  files.push({
    name: '_rels/.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`,
  });
  const author = xe(S.settings.teacherName || '');
  const nowIso = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  files.push({
    name: 'docProps/core.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xe(title)}</dc:title><dc:creator>${author}</dc:creator><cp:lastModifiedBy>${author}</cp:lastModifiedBy><dcterms:created xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${nowIso}</dcterms:modified></cp:coreProperties>`,
  });
  files.push({
    name: 'word/_rels/document.xml.rels',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>${logo ? '<Relationship Id="rIdH" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>' : ''}</Relationships>`,
  });
  files.push({ name: 'word/styles.xml', data: DOCX_STYLES(S.settings.docFont || 'Arial') });
  files.push({
    name: 'word/footer1.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr ${W}><w:p><w:pPr><w:pStyle w:val="Footer"/><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>1</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>`,
  });
  if (logo) {
    const hEmu = Math.round(1.3 * 360000);
    const wEmu = Math.round((hEmu * logo.w) / logo.h);
    files.push({
      name: 'word/_rels/header1.xml.rels',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdL" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.${logo.ext}"/></Relationships>`,
    });
    files.push({
      name: 'word/header1.xml',
      data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr ${W}><w:p><w:pPr><w:spacing w:after="0"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${wEmu}" cy="${hEmu}"/><wp:docPr id="1" name="Logo"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="1" name="logo"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdL"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${wEmu}" cy="${hEmu}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p></w:hdr>`,
    });
    files.push({ name: 'word/media/logo.' + logo.ext, data: logo.data });
  }
  files.push({
    name: 'word/document.xml',
    data: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${bodyXml}${sect}</w:body></w:document>`,
  });
  return zipStore(files, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

function safeName(s) {
  return (
    String(s || 'document')
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^\w\- .]+/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'document'
  );
}

async function saveDocx(bodyXml, name, opts = {}) {
  const blob = await buildDocx(bodyXml, { title: name, ...opts });
  downloadBlob(blob, safeName(name) + '.docx');
  return blob;
}
