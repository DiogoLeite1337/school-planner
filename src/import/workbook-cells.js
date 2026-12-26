/* Changing single cells of an Excel file, everything else stays.

   Fill in the school's gradebook workbook — a script, no AI (v10.7)
   The original .xlsx is changed cell by cell in its XML, so colours, borders, formulas, protection, column widths
   and the other sheets stay exactly as they were. Excel / LibreOffice recalculate the averages when it opens.
   Marks of tests imported from this workbook go back to their own column; tests made in the planner fill the
   next free "Test n" column of their period. Nothing is written over a formula. */
const colLetter = n => {
  let s = '';
  n++;
  while (n) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
};

const colIndex = ref => {
  const L = ref.match(/^[A-Z]+/)[0];
  let n = 0;
  for (const ch of L) n = n * 26 + ch.charCodeAt(0) - 64;
  return n - 1;
};

/* ---- XML cell editing ---- */
function xlsxSetCell(xml, ref, value) {
  const rowNo = +ref.match(/\d+$/)[0],
    col = colIndex(ref);
  const cellXml = attrs => {
    const s = (attrs.match(/\ss="\d+"/) || [''])[0];
    if (typeof value === 'number') return `<c r="${ref}"${s}><v>${value}</v></c>`;
    return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${xe(value)}</t></is></c>`;
  };
  const rowRx = new RegExp(`<row\\b[^>]*\\br="${rowNo}"[^>]*?(?:/>|>([\\s\\S]*?)</row>)`);
  const rm = xml.match(rowRx);
  if (!rm) {
    // no such row yet: insert it in order inside <sheetData>
    const newRow = `<row r="${rowNo}">${cellXml('')}</row>`;
    const sd = xml.match(/<sheetData\s*\/>/);
    if (sd) return { xml: xml.replace(sd[0], () => `<sheetData>${newRow}</sheetData>`), done: true };
    let pos = -1;
    const rr = /<row\b[^>]*\br="(\d+)"/g;
    let m;
    while ((m = rr.exec(xml)))
      if (+m[1] > rowNo) {
        pos = m.index;
        break;
      }
    if (pos < 0) pos = xml.indexOf('</sheetData>');
    return { xml: xml.slice(0, pos) + newRow + xml.slice(pos), done: true };
  }
  let rowXml = rm[0];
  if (/\/>$/.test(rowXml) && !rm[1]) rowXml = rowXml.replace(/\/>$/, `>${cellXml('')}</row>`);
  else {
    const cRx = new RegExp(`<c\\b([^>]*?)\\br="${ref}"([^>]*?)(?:/>|>([\\s\\S]*?)</c>)`);
    const cm = rowXml.match(cRx);
    if (cm) {
      if (/<f[\s>/]/.test(cm[3] || '')) return { xml, done: false, formula: true };
      rowXml = rowXml.replace(cm[0], () => cellXml(cm[1] + ' ' + cm[2]));
    } else {
      // insert the cell before the first cell of a later column
      const cells = [...rowXml.matchAll(/<c\b[^>]*\br="([A-Z]+)\d+"/g)];
      const after = cells.find(c => colIndex(c[1]) > col);
      const at = after ? after.index : rowXml.lastIndexOf('</row>');
      rowXml = rowXml.slice(0, at) + cellXml('') + rowXml.slice(at);
    }
  }
  return { xml: xml.replace(rm[0], () => rowXml), done: true }; // as a function: “$” in a formula has no meaning here
}

/* workbook.xml that makes Excel work out every formula when the file is opened */
function xlsxRecalc(xml) {
  if (/<calcPr\b/.test(xml))
    return xml.replace(
      /<calcPr\b([^>]*?)(\/?)>/,
      (m, a, sl) => `<calcPr${a.replace(/\sfullCalcOnLoad="[^"]*"/, '')} fullCalcOnLoad="1"${sl}>`,
    );
  return xml.replace('</workbook>', '<calcPr fullCalcOnLoad="1"/></workbook>');
}

/* zip with deflate where the system can (smaller file), stored otherwise */
async function zipPack(files, mime) {
  if (typeof CompressionStream === 'undefined') return zipStore(files, mime);
  const parts = [],
    central = [];
  let offset = 0;
  const now = new Date();
  const dosTime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const dosDate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const name = enc8(f.name);
    const data = typeof f.data === 'string' ? enc8(f.data) : f.data;
    const crc = crc32(data);
    let comp = data,
      method = 0;
    if (data.length > 64) {
      const c = new Uint8Array(
        await new Response(new Blob([data]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer(),
      );
      if (c.length < data.length) {
        comp = c;
        method = 8;
      }
    }
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true);
    lh.setUint16(4, 20, true);
    lh.setUint16(6, 0x0800, true);
    lh.setUint16(8, method, true);
    lh.setUint16(10, dosTime, true);
    lh.setUint16(12, dosDate, true);
    lh.setUint32(14, crc, true);
    lh.setUint32(18, comp.length, true);
    lh.setUint32(22, data.length, true);
    lh.setUint16(26, name.length, true);
    lh.setUint16(28, 0, true);
    parts.push(new Uint8Array(lh.buffer), name, comp);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true);
    ch.setUint16(4, 20, true);
    ch.setUint16(6, 20, true);
    ch.setUint16(8, 0x0800, true);
    ch.setUint16(10, method, true);
    ch.setUint16(12, dosTime, true);
    ch.setUint16(14, dosDate, true);
    ch.setUint32(16, crc, true);
    ch.setUint32(20, comp.length, true);
    ch.setUint32(24, data.length, true);
    ch.setUint16(28, name.length, true);
    ch.setUint32(42, offset, true);
    central.push(new Uint8Array(ch.buffer), name);
    offset += 30 + name.length + comp.length;
  }
  const cdSize = central.reduce((a, b) => a + b.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: mime });
}
