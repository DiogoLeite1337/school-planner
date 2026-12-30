/* Colours of program code */
const hlReady = () => loadLib('hljs');

function hlRuns(text, lang) {
  let html;
  try {
    html = window.hljs.highlight(text, { language: window.hljs.getLanguage(lang) ? lang : 'plaintext' }).value;
  } catch {
    html = esc(text);
  }
  const lines = [[]];
  const open = [];
  const un = s =>
    s
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#x27;|&#39;/g, "'")
      .replace(/&amp;/g, '&');
  html.replace(/<span class="([^"]*)">|<\/span>|([^<]+)/g, (m, cls, s) => {
    if (cls !== undefined) open.push(cls);
    else if (s === undefined) open.pop();
    else
      un(s)
        .split('\n')
        .forEach((x, i) => {
          if (i) lines.push([]);
          if (x) lines[lines.length - 1].push({ s: x, k: open.join('>') });
        });
    return '';
  });
  return lines;
}

const runsHtml = (runs, attrs = '') =>
  runs
    .map(r => {
      const h = r.k ? `<span class="${r.k.replace(/>/g, ' ')}">${esc(r.s)}</span>` : esc(r.s);
      return r.m ? `<mark class="cr-mk" ${attrs} data-id="${r.m}">${h}</mark>` : h;
    })
    .join('');

const CODE_THEMES = {
  'atom-one-light': {
    label: 'Atom One Light',
    rules: [
      ['.hljs', { c: '#383a42' }],
      ['.hljs-comment,.hljs-quote', { c: '#a0a1a7', i: true }],
      ['.hljs-doctag,.hljs-keyword,.hljs-formula', { c: '#a626a4' }],
      ['.hljs-section,.hljs-name,.hljs-selector-tag,.hljs-deletion,.hljs-subst', { c: '#e45649' }],
      ['.hljs-literal', { c: '#0184bb' }],
      ['.hljs-string,.hljs-regexp,.hljs-addition,.hljs-attribute,.hljs-meta .hljs-string', { c: '#50a14f' }],
      [
        '.hljs-attr,.hljs-variable,.hljs-template-variable,.hljs-type,.hljs-selector-class,.hljs-selector-attr,.hljs-selector-pseudo,.hljs-number',
        { c: '#986801' },
      ],
      ['.hljs-symbol,.hljs-bullet,.hljs-link,.hljs-meta,.hljs-selector-id,.hljs-title', { c: '#4078f2' }],
      ['.hljs-built_in,.hljs-title.class_,.hljs-class .hljs-title', { c: '#c18401' }],
      ['.hljs-emphasis', { i: true }],
      ['.hljs-strong', { b: true }],
    ],
  },
  'arduino-light': {
    label: 'Arduino Light',
    rules: [
      ['.hljs', { c: '#434f54' }],
      ['.hljs-subst', { c: '#434f54' }],
      ['.hljs-keyword,.hljs-attribute,.hljs-selector-tag,.hljs-doctag,.hljs-name', { c: '#00979D' }],
      ['.hljs-built_in,.hljs-literal,.hljs-bullet,.hljs-code,.hljs-addition', { c: '#D35400' }],
      [
        '.hljs-regexp,.hljs-symbol,.hljs-variable,.hljs-template-variable,.hljs-link,.hljs-selector-attr,.hljs-selector-pseudo',
        { c: '#00979D' },
      ],
      ['.hljs-type,.hljs-string,.hljs-selector-id,.hljs-selector-class,.hljs-quote,.hljs-template-tag,.hljs-deletion', { c: '#005C5F' }],
      ['.hljs-comment', { c: '#aab7b8' }],
      ['.hljs-meta .hljs-keyword', { c: '#728E00' }],
      ['.hljs-meta', { c: '#434f54' }],
      ['.hljs-emphasis', { i: true }],
      ['.hljs-strong', { b: true }],
      ['.hljs-function', { c: '#728E00' }],
      ['.hljs-title,.hljs-section', { c: '#880000', b: true }],
      ['.hljs-number', { c: '#8A7B52' }],
    ],
  },
  'stackoverflow-light': {
    label: 'Stack Overflow Light',
    rules: [
      ['.hljs', { c: '#2f3337' }],
      ['.hljs-subst', { c: '#2f3337' }],
      ['.hljs-comment', { c: '#656e77' }],
      ['.hljs-keyword,.hljs-selector-tag,.hljs-meta .hljs-keyword,.hljs-doctag,.hljs-section', { c: '#015692' }],
      ['.hljs-attr', { c: '#015692' }],
      ['.hljs-attribute', { c: '#803378' }],
      ['.hljs-name,.hljs-type,.hljs-number,.hljs-selector-id,.hljs-quote,.hljs-template-tag', { c: '#b75501' }],
      ['.hljs-selector-class', { c: '#015692' }],
      ['.hljs-string,.hljs-regexp,.hljs-symbol,.hljs-variable,.hljs-template-variable,.hljs-link,.hljs-selector-attr', { c: '#54790d' }],
      ['.hljs-meta,.hljs-selector-pseudo', { c: '#015692' }],
      ['.hljs-built_in,.hljs-title,.hljs-literal', { c: '#b75501' }],
      ['.hljs-bullet,.hljs-code', { c: '#535a60' }],
      ['.hljs-meta .hljs-string', { c: '#54790d' }],
      ['.hljs-deletion', { c: '#c02d2e' }],
      ['.hljs-addition', { c: '#2f6f44' }],
      ['.hljs-emphasis', { i: true }],
      ['.hljs-strong', { b: true }],
    ],
  },
  vs: {
    label: 'VS',
    rules: [
      ['.hljs', { c: 'black' }],
      ['.hljs-comment,.hljs-quote,.hljs-variable', { c: '#008000' }],
      ['.hljs-keyword,.hljs-selector-tag,.hljs-built_in,.hljs-name,.hljs-tag', { c: '#00f' }],
      [
        '.hljs-string,.hljs-title,.hljs-section,.hljs-attribute,.hljs-literal,.hljs-template-tag,.hljs-template-variable,.hljs-type,.hljs-addition',
        { c: '#a31515' },
      ],
      ['.hljs-deletion,.hljs-selector-attr,.hljs-selector-pseudo,.hljs-meta', { c: '#2b91af' }],
      ['.hljs-doctag', { c: '#808080' }],
      ['.hljs-attr', { c: '#f00' }],
      ['.hljs-symbol,.hljs-bullet,.hljs-link', { c: '#00b0e8' }],
      ['.hljs-emphasis', { i: true }],
      ['.hljs-strong', { b: true }],
    ],
  },
  monochrome: {
    label: 'Monochrome',
    rules: [
      ['.hljs', { c: '#1f2937' }],
      ['.hljs-comment,.hljs-quote', { c: '#6b7280', i: true }],
      ['.hljs-keyword,.hljs-selector-tag,.hljs-subst', { c: '#111827', b: true }],
      ['.hljs-string,.hljs-title,.hljs-section,.hljs-type,.hljs-name,.hljs-attr,.hljs-attribute', { c: '#374151' }],
      ['.hljs-literal,.hljs-number,.hljs-symbol,.hljs-bullet', { c: '#4b5563' }],
      ['.hljs-built_in,.hljs-builtin-name', { c: '#1f2937' }],
      ['.hljs-meta,.hljs-meta-string,.hljs-link', { c: '#4b5563' }],
      ['.hljs-function,.hljs-title.class_,.hljs-title.function_', { c: '#111827' }],
    ],
  },
};

const themeCache = {};

/* colour, bold, italic of a piece: the CSS rules of the scheme, applied by hand (specificity, order, inheritance) */
function codeStyle(theme, key) {
  const id = theme + '|' + key;
  if (themeCache[id]) return themeCache[id];
  const rules = (CODE_THEMES[theme] || CODE_THEMES['atom-one-light']).rules;
  const stack = ['hljs', ...(key ? key.split('>') : [])].map(c => c.split(' '));
  const cur = { c: '#000000', b: false, i: false };
  stack.forEach((cls, d) => {
    const best = {};
    rules.forEach(([sel, st]) =>
      sel.split(',').forEach(one => {
        const parts = one
          .trim()
          .split(/\s+/)
          .map(p => p.split('.').filter(Boolean));
        if (!parts[parts.length - 1].every(c => cls.includes(c))) return;
        let k = d - 1;
        for (let p = parts.length - 2; p >= 0; p--) {
          while (k >= 0 && !parts[p].every(c => stack[k].includes(c))) k--;
          if (k < 0) return;
          k--;
        }
        const sp = parts.flat().length;
        for (const x in st) if (!best[x] || sp >= best[x].sp) best[x] = { sp, v: st[x] };
      }),
    );
    for (const x in best) cur[x] = best[x].v;
  });
  return (themeCache[id] = { ...cur });
}
