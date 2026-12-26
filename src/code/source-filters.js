/* Languages, comments and filters of program code.

   Source code on paper — the browser-only version of Source Printer
   (github.com/haan/sourceprinter 0.12, MIT © Laurent Haan): same languages,
   highlighter, colour schemes, fonts, filters and page layout. There the pages
   are made on a server; here they are laid out once (cpLayout) and drawn twice:
   as SVG for the preview and printing, and as a real PDF file (cpPdf). */
const CODE_LANG = Object.fromEntries(
  Object.entries({
    java: 'java',
    python: 'py pyw',
    javascript: 'js mjs cjs jsx',
    typescript: 'ts tsx mts cts',
    c: 'c h',
    cpp: 'cpp cc cxx hpp hxx',
    csharp: 'cs',
    go: 'go',
    rust: 'rs',
    ruby: 'rb rake',
    php: 'php',
    swift: 'swift',
    kotlin: 'kt kts',
    scala: 'scala sc',
    r: 'r',
    matlab: 'm',
    bash: 'sh bash zsh fish ksh',
    sql: 'sql',
    markdown: 'md markdown',
    perl: 'pl pm',
    lua: 'lua',
    dart: 'dart',
    haskell: 'hs lhs',
    elixir: 'ex exs',
    erlang: 'erl hrl',
    clojure: 'clj cljs cljc',
    fortran: 'f f90 f95 for',
    delphi: 'pas pp',
    x86asm: 'asm s',
    powershell: 'ps1 psm1 psd1',
    vbscript: 'vb vbs',
    xml: 'html htm',
    css: 'css', // for web classes; not in Source Printer
  }).flatMap(([l, x]) => x.split(' ').map(e => [e, l])),
);

const WEB_EXT = ['html', 'htm', 'css'];
const langOf = name => CODE_LANG[extOf(name)] || null;
const isSrc = p => !!langOf(p);

/* ---------- comments and filters ---------- */
const HASH_COMMENTS = ['python', 'ruby', 'bash', 'r', 'perl', 'elixir', 'powershell'];

function commentStyle(lang) {
  if (HASH_COMMENTS.includes(lang)) return { line: ['#'], block: null };
  if (lang === 'xml') return { line: [], block: ['<!--', '-->'], plain: true };
  if (lang === 'css') return { line: [], block: ['/*', '*/'] };
  if (lang === 'sql') return { line: ['--'], block: ['/*', '*/'] };
  if (lang === 'php') return { line: ['//', '#'], block: ['/*', '*/'] };
  if (['markdown', 'matlab', 'vbscript', 'x86asm', 'fortran', 'haskell', 'lua', 'erlang', 'clojure', 'delphi'].includes(lang))
    return { line: [], block: null, plain: true };
  return { line: ['//'], block: ['/*', '*/'] };
}

/* takes comments out, line breaks stay. mode 'all' | 'javadoc'; mask: strings and comments become spaces of the same length */
function stripComments(text, mode = 'all', lang = 'java', mask = false) {
  const st = commentStyle(lang);
  let out = '',
    i = 0;
  const n = text.length;
  const gone = s => (mask ? s.replace(/[^\n]/g, ' ') : s.replace(/[^\n]/g, ''));
  while (i < n) {
    const c = text[i];
    if (!st.plain && (c === '"' || c === "'")) {
      let j = i + 1;
      while (j < n && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      j = Math.min(n, text[j] === c ? j + 1 : j);
      const s = text.slice(i, j);
      out += mask ? gone(s) : s;
      i = j;
      continue;
    }
    if (st.block && text.startsWith(st.block[0], i)) {
      const e = text.indexOf(st.block[1], i + st.block[0].length),
        j = e < 0 ? n : e + st.block[1].length;
      const s = text.slice(i, j);
      out += mode === 'all' || mask || text[i + 2] === '*' ? gone(s) : s;
      i = j;
      continue;
    }
    if (st.line.some(x => text.startsWith(x, i))) {
      let j = text.indexOf('\n', i);
      if (j < 0) j = n;
      const s = text.slice(i, j);
      out += mode === 'all' || mask ? gone(s) : s;
      i = j;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

/* the body of a method becomes one line “// main() hidden” (as in Source Printer) */
function hideBody(lines, rx, label) {
  const mask = stripComments(lines.map(l => l.text).join('\n'), 'all', 'java', true).split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].removed || !rx.test(mask[i])) continue;
    let ol = i,
      op = mask[i].indexOf('{', mask[i].search(rx));
    while (op < 0 && ol + 1 < lines.length && !mask[ol].includes(';')) {
      ol++;
      op = mask[ol].indexOf('{');
    }
    if (op < 0) continue;
    let depth = 0,
      end = -1;
    for (let k = ol; k < lines.length && end < 0; k++)
      for (let j = k === ol ? op : 0; j < mask[k].length; j++) {
        if (mask[k][j] === '{') depth++;
        else if (mask[k][j] === '}' && --depth === 0) {
          end = k;
          break;
        }
      }
    if (end < 0) continue; // a brace is missing: show everything
    const ind = lines[i].text.match(/^\s*/)[0];
    if (end === ol) lines[ol].text = lines[ol].text.slice(0, op + 1) + ` /* ${label} hidden */ }`;
    else if (end === ol + 1) lines[ol].text = lines[ol].text.slice(0, op + 1) + ` // ${label} hidden`;
    else {
      lines[ol].text = lines[ol].text.slice(0, op + 1);
      lines[ol + 1].text = `${ind}    // ${label} hidden`;
      for (let k = ol + 2; k < end; k++) lines[k].removed = true;
    }
    i = end;
  }
  return lines;
}

/* lines to show, each with its number in the student's file */
function filteredLines(text, f, lang) {
  const src = String(text).replace(/\r\n?/g, '\n');
  const orig = src.split('\n');
  const work = f.comments ? stripComments(src, 'all', lang) : f.javadoc && lang === 'java' ? stripComments(src, 'javadoc') : src;
  let lines = work.split('\n').map((x, i) => ({ n: i + 1, text: x, removed: (f.comments || f.javadoc) && !x.trim() && !!orig[i].trim() }));
  if (lang === 'java') {
    if (f.init) hideBody(lines, /\bvoid\s+initComponents\s*\(/, 'initComponents()');
    if (f.main) hideBody(lines, /\bstatic\s+(?:final\s+)?void\s+main\s*\(/, 'main()');
  }
  if (f.tabs)
    lines.forEach(l => {
      l.text = l.text.replace(/\t/g, '    ');
    });
  lines = lines.filter(l => !l.removed);
  if (f.blanks) lines = lines.filter((l, i) => l.text.trim() || i === 0 || lines[i - 1].text.trim());
  if (lines.length > 1 && !lines[lines.length - 1].text) lines.pop(); // the line break at the end of the file
  return lines;
}
