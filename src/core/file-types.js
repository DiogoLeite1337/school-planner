/* File types: extension, kind, icon; downloads; CSV and Excel output */
function extOf(name) {
  return (String(name).split('.').pop() || '').toLowerCase();
}

function guessMime(name) {
  const e = extOf(name);
  return (
    {
      md: 'text/markdown',
      txt: 'text/plain',
      csv: 'text/csv',
      json: 'application/json',
      pdf: 'application/pdf',
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      svg: 'image/svg+xml',
      webp: 'image/webp',
      html: 'text/html',
      htm: 'text/html',
      xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    }[e] || 'application/octet-stream'
  );
}

const CODE_EXT = [
  'java',
  'py',
  'js',
  'ts',
  'html',
  'htm',
  'css',
  'json',
  'sql',
  'c',
  'cpp',
  'h',
  'cs',
  'php',
  'xml',
  'sh',
  'bat',
  'ps1',
  'yml',
  'yaml',
  'kt',
  'swift',
  'rb',
  'go',
  'rs',
  'vb',
  'lua',
  'ini',
  'cfg',
  'tex',
];

function fileKind(name, type = '') {
  const e = extOf(name);
  if (['xlsx', 'xls', 'xlsm', 'ods', 'csv', 'tsv'].includes(e)) return 'sheet';
  if (['docx', 'doc', 'odt', 'rtf'].includes(e)) return 'doc';
  if (['pptx', 'ppt', 'odp'].includes(e)) return 'slides';
  if (e === 'pdf') return 'pdf';
  if (['md', 'markdown'].includes(e)) return 'md';
  if (['txt', 'log'].includes(e)) return 'text';
  if (/^image\//.test(type) || ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp'].includes(e)) return 'image';
  if (CODE_EXT.includes(e)) return 'code';
  if (['zip', 'umz', 'rar', '7z', 'sb3'].includes(e)) return 'zip';
  if (/^video\//.test(type)) return 'video';
  if (/^audio\//.test(type)) return 'audio';
  return 'other';
}

function fileIcon(name, type) {
  const e = extOf(name),
    k = fileKind(name, type);
  const cls = k === 'image' ? 'img' : k === 'code' ? 'code' : k === 'zip' ? 'zip' : e;
  return `<span class="file-ic ${esc(cls)}">${esc((e || '?').slice(0, 4))}</span>`;
}

async function downloadBlob(blob, name) {
  name = name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').trim(); // “Test 1/2” is no folder
  if (IS_APP) {
    try {
      if (await P.saveBlob(blob, name)) return;
    } catch (e) {
      toast(t('Could not save: {e}', { e: String(e?.message || e) }));
      return;
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/* an .xlsx file as a Blob — saved with downloadBlob, so the apps show their save dialog (SheetJS writeFile would bypass it) */
function xlsxBlob(X, wb) {
  return new Blob([X.write(wb, { bookType: 'xlsx', type: 'array', compression: true })], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/* CSV cells: “;” between cells and a decimal comma — what Excel expects on French / German (Luxembourg) computers */
function csvCell(v) {
  if (v == null) return '';
  if (typeof v === 'number') return (Number.isInteger(v) ? String(v) : String(pts2(v))).replace('.', ',');
  return String(v);
}

/* “;” between the cells, texts with a line break, “;” or a quote in quotes; the first sign tells Excel that it is UTF-8 */
const csvText = rows =>
  '\ufeff' + rows.map(r => r.map(v => (s => (/[";\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s))(csvCell(v))).join(';')).join('\r\n');

function downloadText(text, name, type = 'text/plain') {
  downloadBlob(new Blob([text], { type: type + ';charset=utf-8' }), name);
}

function blobToDataUrl(b) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}
