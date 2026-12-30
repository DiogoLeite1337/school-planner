/* LaTeX preview: commands.

   LaTeX / JSON preview — readable preview of .tex files (sections, lists, tables, exam questions, maths with KaTeX
   when online) and of JSON files (planner reports become tables again). Used by Files and Import. */
const TEX_SYM = {
  '&': '&amp;',
  '%': '%',
  $: '$',
  '#': '#',
  _: '_',
  '{': '{',
  '}': '}',
  ',': '&thinsp;',
  ';': '&ensp;',
  ' ': ' ',
  '\\': '<br>',
  '-': '',
  '/': '',
  '@': '',
  '!': '',
};

const TEX_WORD = {
  LaTeX: 'LaTeX',
  TeX: 'TeX',
  ldots: '…',
  dots: '…',
  textendash: '–',
  textemdash: '—',
  quad: '&emsp;',
  qquad: '&emsp;&emsp;',
  newline: '<br>',
  linebreak: '<br>',
  par: '<br><br>',
  noindent: '',
  centering: '',
  today: () => fmtLong(todayISO()),
  euro: '€',
  texteuro: '€',
  S: '§',
  P: '¶',
  copyright: '©',
  textdegree: '°',
  degree: '°',
  ss: 'ß',
  hfill: '',
  vfill: '',
  smallskip: '',
  medskip: '',
  bigskip: '',
  maketitle: '\u0001TITLE\u0001',
  tableofcontents: '',
  newpage: '<hr class="tex-pb">',
  clearpage: '<hr class="tex-pb">',
  pagebreak: '<hr class="tex-pb">',
  hline: '',
  toprule: '',
  midrule: '',
  bottomrule: '',
  item: '',
  textbackslash: '\\',
  textbullet: '•',
  checkmark: '✓',
  textasciitilde: '~',
  textless: '<',
  textgreater: '>',
  guillemotleft: '«',
  guillemotright: '»',
  og: '« ',
  fg: ' »',
  times: '×',
  cdot: '·',
};

const TEX_WRAP = {
  textbf: 'strong',
  bf: 'strong',
  textit: 'em',
  emph: 'em',
  it: 'em',
  textsl: 'em',
  underline: 'u',
  uline: 'u',
  texttt: 'code',
  textsc: 'span class="sc"',
  textsf: 'span',
  textrm: 'span',
  mbox: 'span',
  text: 'span',
  small: 'small',
  footnotesize: 'small',
  scriptsize: 'small',
  large: 'span class="lg"',
  Large: 'span class="lg"',
  LARGE: 'span class="lg"',
  huge: 'span class="lg"',
  Huge: 'span class="lg"',
  caption: 'div class="tex-cap"',
  textcolor: '',
  colorbox: '',
  fbox: 'span class="tex-box"',
  framebox: 'span class="tex-box"',
};

const TEX_DROP_ARG = new Set([
  'label',
  'vspace',
  'hspace',
  'vspace*',
  'hspace*',
  'setlength',
  'addtolength',
  'usepackage',
  'documentclass',
  'pagestyle',
  'thispagestyle',
  'setcounter',
  'geometry',
  'newcommand',
  'renewcommand',
  'definecolor',
  'color',
  'pagenumbering',
  'bibliographystyle',
  'input',
  'include',
  'lhead',
  'rhead',
  'chead',
  'lfoot',
  'rfoot',
  'cfoot',
  'fancyhf',
  'phantom',
  'index',
  'cite',
  'ref',
  'pageref',
  'graphicspath',
  'lstset',
  'hypersetup',
  'sisetup',
  'pointpoints',
  'pointsinrightmargin',
  'printanswers',
  'noprintanswers',
]);

function texReadArg(s, i) {
  // returns [content, nextIndex] for {…} or […] starting at s[i] (after optional spaces)
  let j = i;
  while (s[j] === ' ' || s[j] === '\n') j++;
  const open = s[j],
    close = open === '{' ? '}' : open === '[' ? ']' : null;
  if (!close) return [null, i];
  let depth = 0;
  for (let k = j; k < s.length; k++) {
    const ch = s[k];
    if (ch === '\\') {
      k++;
      continue;
    }
    if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (!depth) return [s.slice(j + 1, k), k + 1];
    }
  }
  return [s.slice(j + 1), s.length];
}
