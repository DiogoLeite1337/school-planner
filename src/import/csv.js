/* CSV files: “;”, tab or comma, texts in quotes */
function parseCsv(text) {
  /* the sign that stands in most lines; “;” and tab first, because “4,5” is a number. The first line can be a title. */
  const lines = text.split('\n', 30).filter(l => l.trim()),
    many = c => lines.filter(l => l.includes(c)).length;
  const sep = [';', '\t'].find(c => many(c) >= Math.max(1, lines.length / 2)) || (many(',') || !many(';') ? ',' : ';');
  const rows = [];
  let row = [],
    cur = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === sep) {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows;
}
