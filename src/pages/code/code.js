/* Code review: the page and the comparison of two versions */
let crSel = '',
  crFile = '';

PAGES.code = {
  title: args =>
    args[1] === 'print'
      ? t('Print / PDF')
      : args[1] === 'checks'
        ? t('Checks')
        : args[0] && reviewOf(args[0])
          ? reviewOf(args[0]).title
          : t('Code review'),
  crumb: args => (args[1] && reviewOf(args[0]) ? reviewOf(args[0]).title : args[0] ? t('Code review') : ''),
  back: args => (args[1] ? 'code/' + args[0] : args[0] ? 'code' : null),
  render(root, [id, sub, part]) {
    if (!id) {
      renderReviewList(root);
      return;
    }
    const r = reviewOf(id);
    if (!r) {
      root.innerHTML = emptyState('code', t('Review not found'), '', `<a class="btn" href="#/code">${t('Back')}</a>`);
      return;
    }
    if (!crReady(r)) {
      root.innerHTML = `<div class="empty">${t('Loading…')}</div>`;
      if (crLoading?.want === crWant(r)) return;
      openReview(r)
        .then(cr => cr && route.page === 'code' && route.args[0] === r.id && rerender())
        .catch(e => {
          if (route.args[0] === r.id) root.innerHTML = emptyState('alert', t('Could not open this file'), esc(errMsg(e)));
        });
      return;
    }
    if (sub === 'print') (r.kind === 'scratch' ? renderScratchPrint : renderCodePrint)(root, r);
    else if (sub === 'checks') renderChecksPage(root, r, part);
    else renderReview(root, r);
  },
};

function renderReviewList(root) {
  const list = (S.reviews || []).slice().sort(by('created', -1));
  root.innerHTML = `<div class="page-head"><div><p class="intro">${t('Open a class zip from Teams, a folder, .umz, .java or Scratch files. Every student is listed; add comments, a remark and points, compare with your solution, find copies and print everything as PDF.')}</p></div></div>
    <div class="dropzone mb-16" data-dropzone data-cr-drop role="button" tabindex="0">${icon('upload', 'lg')}<strong>${TOUCH_ONLY ? t('Choose the hand-ins') : t('Drop the hand-ins here')}</strong><span class="faint">${t('.zip of the class, a folder, .umz, .java or Scratch files (.sb3)')}</span><span class="row wrap" style="justify-content:center"><label class="btn sm">${t('Choose files')}<input type="file" multiple accept=".zip,.umz,.java,.sb3,.py,.js,.ts,.php,.html,.css,.c,.cpp,.cs,.kt,.sql" hidden data-cr-files></label><label class="btn sm">${t('Choose folder')}<input type="file" webkitdirectory multiple hidden data-cr-folder></label></span></div>
    ${
      list.length
        ? `<div class="card"><div class="list">${list
            .map(r => {
              const ps = Object.values(r.projects || {});
              return `<a class="list-row" href="#/code/${r.id}" data-entry="review:${r.id}" ${swipeAttr('review', r.id)} ${pickAttr('review', r.id)}><span class="avatar sm" style="background:var(--surface-2)">${icon(r.kind === 'scratch' ? 'grid' : 'code', 'sm')}</span><div class="grow"><div class="title ellipsis">${esc(r.title)}</div><div class="sub">${r.kind === 'scratch' ? 'Scratch · ' : ''}${r.classId ? esc(classOf(r.classId).name) + ' · ' : ''}${fmtShort(dayOf(r.created))} · ${t('{n} projects', { n: ps.length })} · ${t('{n} corrected', { n: ps.filter(p => p.done).length })}</div></div>${icon('right', 'sm')}</a>`;
            })
            .join('')}</div></div>`
        : ''
    }`;
  bindCrDrop(root, {});
}

function bindCrDrop(root, preset) {
  const dz = $('[data-cr-drop]', root);
  if (!dz) return;
  const go2 = files =>
    newReviewFrom(
      [...files].filter(f => !isJunkPath(f.webkitRelativePath || f.name)),
      preset,
    );
  $('[data-cr-files]', root).onchange = e => go2(e.target.files);
  $('[data-cr-folder]', root).onchange = e => go2(e.target.files);
  fileDropZone(dz, go2);
}

function projIssues(r, p) {
  if (r.kind === 'scratch') return skIssues(r, p);
  const out = codeErrors(r, p);
  if (CR.sol?.length) out.push(...compareOutline(p.outline, CR.sol));
  out.push(...courseHints(p, r.classId));
  return out;
}

/* what keeps the program from compiling: a line of its own for the first ones; braces are only counted for other languages */
function codeErrors(r, p) {
  const g = ckStudent(r, p),
    all = ckErrors(g),
    one = g.files.length === 1;
  const errs = all
    .slice(0, 6)
    .map(e => ({ lvl: 'bad', text: (one ? '' : e.file.split('/').pop() + ': ') + jvErrText(e), line: e.line, file: e.file }));
  if (all.length > 6) errs.push({ lvl: 'bad', text: t('and {n} more mistakes that keep it from compiling', { n: all.length - 6 }) });
  return [...errs, ...braceCheck(p, all.length > 0)];
}

/* files left out by hand (Files…): not shown, not printed */
const skipKey = (p, f) => p.name + '\u0001' + f.path;

const filesIn = (r, p) => p.files.filter(f => !(r.skip || []).includes(skipKey(p, f)));

const projName = (r, p) => {
  const id = projState(r, p.name).studentId;
  return id && studentOf(id).id ? studentOf(id).name : p.name;
};

const nComments = st =>
  sum(Object.values(st.comments || {}).map(o => Object.keys(o).length)) + sum(Object.values(st.marks || {}).map(o => o.length));

const crWrap = () => {
  try {
    const v = localStorage.getItem('sp-code-wrap');
    return v == null ? isMobile() : v === '1';
  } catch {
    return isMobile();
  }
};

/* filtered lines with their coloured pieces, kept until a filter changes */
function fileLines(file, f) {
  const key = JSON.stringify(f);
  if (file._lk === key) return file._lines;
  const lang = langOf(file.name);
  const lines = filteredLines(file.text, f, lang);
  const runs = hlRuns(lines.map(l => l.text).join('\n'), lang);
  file._lk = key;
  return (file._lines = lines.map((l, i) => ({ n: l.n, text: l.text, runs: runs[i] || [] })));
}

/* the file of the solution that belongs to a student's file: same name, same class, nearly the same name */
function solutionFile(file, p) {
  const sol = CR.solFiles || [];
  const low = file.name.toLowerCase();
  const same = sol.find(x => x.name.toLowerCase() === low);
  if (same) return same;
  const free = sol.filter(x => !p.files.some(y => y.name.toLowerCase() === x.name.toLowerCase()) && extOf(x.name) === extOf(file.name));
  return (
    free.find(x => lev(x.name.toLowerCase(), low) <= 3) ||
    (free.length === 1 &&
    p.files.filter(y => extOf(y.name) === extOf(file.name) && !sol.some(x => x.name.toLowerCase() === y.name.toLowerCase())).length === 1
      ? free[0]
      : null)
  );
}

/* two lists of lines next to each other: equal lines share a row (longest common sequence), similar ones too.
   key '' = nothing to compare (comment, empty line, brace alone): such lines are never marked. ka / kb: '' | 'mod' | 'only' */
function diffRows(a, b, keyA, keyB) {
  const A = a.map(keyA),
    B = b.map(keyB),
    n = A.length,
    m = B.length;
  const rows = [];
  const only = k => (k ? 'only' : '');
  if (n * m > 4e6) {
    for (let i = 0; i < Math.max(n, m); i++) rows.push({ a: a[i], b: b[i], ka: '', kb: '' });
    return rows;
  }
  const L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  const w = (i, j) => (A[i] === B[j] ? (A[i] ? 8 : 1) : 0); // real lines weigh more than empty ones
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--) L[i][j] = Math.max(L[i + 1][j], L[i][j + 1], w(i, j) ? L[i + 1][j + 1] + w(i, j) : 0);
  const like = (x, y) => {
    if (!x || !y) return false;
    const s = Math.max(x.length, y.length);
    return s < 160 && 1 - lev(x, y) / s >= 0.55;
  };
  let i = 0,
    j = 0,
    ga = [],
    gb = [];
  const zip = (x, y) => {
    for (let k = 0; k < Math.max(x.length, y.length); k++)
      rows.push({
        a: x[k] === undefined ? null : a[x[k]],
        b: y[k] === undefined ? null : b[y[k]],
        ka: x[k] === undefined ? '' : only(A[x[k]]),
        kb: y[k] === undefined ? '' : only(B[y[k]]),
      });
  };
  const flush = () => {
    let q = 0,
      wait = [];
    ga.forEach(x => {
      let k = -1;
      for (let z = q; z < gb.length; z++)
        if (like(A[x], B[gb[z]])) {
          k = z;
          break;
        }
      if (k < 0) {
        wait.push(x);
        return;
      }
      zip(wait, gb.slice(q, k));
      wait = [];
      rows.push({ a: a[x], b: b[gb[k]], ka: 'mod', kb: 'mod' });
      q = k + 1;
    });
    zip(wait, gb.slice(q));
    ga = [];
    gb = [];
  };
  while (i < n || j < m) {
    if (i < n && j < m && w(i, j) && L[i][j] === L[i + 1][j + 1] + w(i, j)) {
      flush();
      rows.push({ a: a[i++], b: b[j++], ka: '', kb: '' });
    } else if (j >= m || (i < n && L[i + 1][j] >= L[i][j + 1])) ga.push(i++);
    else gb.push(j++);
  }
  flush();
  return rows;
}

/* what counts when two lines of code are compared: no comment, no spaces, no brace at the end */
function codeKeys(file, lines) {
  const bare = stripComments(file.text.replace(/\r\n?/g, '\n'), 'all', langOf(file.name)).split('\n');
  const map = new Map(
    lines.map(l => [
      l,
      (/^\s*(\/\/|\/\*) .* hidden/.test(l.text) ? '' : bare[l.n - 1] || '')
        .replace(/\s+/g, '')
        .replace(/^[{}]+$/, '')
        .replace(/\{$/, ''),
    ]),
  );
  return l => map.get(l);
}

const duoHead = (l, r) =>
  `<div class="duo-tabs seg"><button type="button" class="on" data-a="duoGo" data-i="0">${l}</button><button type="button" data-a="duoGo" data-i="1">${r}</button></div>`;

A.duoGo = el => {
  const w = el.closest('.duo-box').querySelector('.duo-scroll');
  w.scrollTo({ left: +el.dataset.i * w.clientWidth, behavior: noMotion() ? 'auto' : 'smooth' });
};

/* phone: the two versions are two pages side by side; the tabs follow the finger */
document.addEventListener(
  'scroll',
  e => {
    const w = e.target;
    if (!w.classList?.contains('duo-scroll')) return;
    const k = w.scrollLeft > w.clientWidth / 2 ? 1 : 0;
    w.closest('.duo-box')
      .querySelectorAll(':scope>.duo-tabs button')
      .forEach((b, i) => b.classList.toggle('on', i === k));
  },
  { capture: true, passive: true },
);
