/* Code review: Print / PDF */
let cpv = { scope: '', page: 0, zoom: false }; // preview: who, which page, enlarged
const cpSet = () => ({ ...CP_DEF, ...(S.settings.codePrint || {}) });

function cpProjects(r) {
  const all = CR.projects.filter(p => filesIn(r, p).length);
  return cpv.scope === 'one' ? all.filter(p => p.name === crSel) : cpv.scope === 'done' ? all.filter(p => projState(r, p.name).done) : all;
}

/* pages of one project, each file starts on a new page */
function cpPages(r, p, o, font) {
  const st = projState(r, p.name);
  const out = [];
  filesIn(r, p).forEach((fl, i) => {
    const pts = hasPoints(st.points) ? t('Points: {n}', { n: pointsText(r, st) }) : '';
    const box = !i && o.notes && (pts || st.remark?.trim()) ? { points: pts, remark: (st.remark || '').trim() } : null;
    const ents = o.notes ? crEntries(st, fl.path) : [],
      lines = fileLines(fl, r.filters),
      seen = new Set(lines.map(l => l.n));
    cpLayout(
      {
        lines: lines.map(l => markedLine(fl, l, ents)),
        maxN: fl.text.split('\n').length,
        notes: ents.filter(e => e.note || !seen.has(e.n)).map(e => [e.n, crEntryText(e)]),
        left: projName(r, p),
        right: fl.name,
        path: fl.path,
        box,
      },
      o,
      font,
    ).forEach((ops, k) => out.push({ ops, p, fl, k }));
  });
  return out;
}

const cpPad = (pages, n) => {
  while (pages.length % n) pages.push({ ops: [], pad: true, p: pages[0]?.p });
  return pages;
};

function cpAll(r, o, font) {
  const ps = cpProjects(r);
  return ps.flatMap((p, i) => {
    const x = cpPages(r, p, o, font);
    return i < ps.length - 1 ? cpPad(x, o.pad) : x;
  });
}

const cpFileName = s =>
  String(s)
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_')
    .replace(/[. ]+$/g, '') || 'code';

function renderCodePrint(root, r) {
  const o = cpSet(),
    f = (r.filters ||= { ...DEF_FILTERS });
  if (!cpv.scope) cpv.scope = 'all';
  if (cpv.scope === 'one' && !CR.projects.some(p => p.name === crSel)) crSel = CR.projects[0]?.name;
  const chk = (k, l, d = '') =>
    `<label class="check-row ${d}"><input type="checkbox" data-c="cpOpt" data-k="${k}" ${o[k] ? 'checked' : ''}> ${l}</label>`;
  const sel = (k, list) =>
    `<select data-c="cpOpt" data-k="${k}">${list.map(([v, l]) => `<option value="${v}" ${String(o[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const range = (k, min, max, st) => `<input type="range" min="${min}" max="${max}" step="${st}" value="${o[k]}" data-cpr="${k}">`;
  const fold = (k, title, body) =>
    isMobile()
      ? `<details class="fold" data-fold="${k}" ${cpv['f' + k] ? 'open' : ''}><summary><span class="fold-title">${title}</span><span class="fold-info"></span>${icon('right', 'sm')}</summary><div class="fold-body fold-pad stack gap-12">${body}</div></details>`
      : `<div class="cp-group stack gap-12"><strong>${title}</strong>${body}</div>`;
  root.innerHTML = `<div class="cp-grid"><div class="cp-side"><div class="card cp-top"><div class="card-body stack gap-12">
      <div class="field" style="margin:0"><label>${t('Who')}</label><select data-c="cpScope">${[
        ['all', t('All students')],
        ['one', t('Only {n}', { n: projName(r, CR.projects.find(p => p.name === crSel) || CR.projects[0]) })],
        ['done', t('Only corrected')],
      ]
        .map(([v, l]) => `<option value="${v}" ${v === cpv.scope ? 'selected' : ''}>${esc(l)}</option>`)
        .join('')}</select></div>
      <div class="row wrap"><button class="btn primary grow" data-a="cpSave">${icon('download', 'sm')}${t('Save PDF')}</button><button class="btn" data-a="cpPrint">${icon('print', 'sm')}${t('Print')}</button></div>
      <button class="btn" data-a="cpCode" title="${t('The students can open it in Unimozer: your comments are in the code as // >>> …')}">${icon('code', 'sm')}${t('Save code with my comments')}</button></div></div>
    <div class="card cp-sets">${fold(
      'out',
      t('Output'),
      `<div class="field" style="margin:0"><label>${t('PDF')}</label>${sel('single', [
        ['true', t('One PDF for everybody')],
        ['false', t('One PDF per student (zip)')],
      ])}</div>${chk('nums', t('Line numbers'))}${chk('notes', t('My comments, remark and points'))}${chk('project', t('Student in the header'))}${chk('file', t('File name in the header'))}${chk('path', t('Full path in the header'), o.file ? '' : 'faint')}${chk('pages', t('Page numbers'))}<div class="field" style="margin:0"><label>${t('Fill up each student to a multiple of')}</label>${sel(
        'pad',
        [
          [1, t('1 page (no empty pages)')],
          [2, t('2 pages (both sides)')],
          [4, t('4 pages')],
          [8, t('8 pages')],
        ],
      )}</div>`,
    )}
      ${fold(
        'look',
        t('Design'),
        `<div class="field" style="margin:0"><label>${t('Font size')} <b data-v="fontSize">${o.fontSize} px</b></label>${range('fontSize', 9, 18, 1)}</div><div class="field" style="margin:0"><label>${t('Line height')} <b data-v="lineHeight">${o.lineHeight}</b></label>${range('lineHeight', 1.2, 2, 0.1)}</div><div class="field" style="margin:0"><label>${t('Color scheme')}</label>${sel(
          'theme',
          Object.entries(CODE_THEMES).map(([k, v]) => [k, v.label]),
        )}</div><div class="field" style="margin:0"><label>${t('Font')}</label>${sel('font', Object.entries(CODE_FONTS))}</div>`,
      )}
      ${fold(
        'filt',
        t('Content'),
        `${FILTER_ITEMS()
          .map(
            ([k, l]) =>
              `<label class="check-row"><input type="checkbox" data-c="cpFilter" data-k="${k}" ${f[k] ? 'checked' : ''}> ${l}</label>`,
          )
          .join(
            '',
          )}<button class="btn sm" data-a="crFiles">${icon('file', 'sm')}${t('Files')}${(r.skip || []).length ? ` <span class="badge warn">−${r.skip.length}</span>` : ''}</button>`,
      )}
      <div class="fold-pad"><button class="btn sm ghost" data-a="cpReset">${t('Reset to defaults')}</button></div></div></div>
    <div class="cp-view"><div class="row cp-pager"><button class="icon-btn" data-a="cpStep" data-d="-1" title="${t('Previous')}">${icon('left')}</button><select data-c="cpJump" aria-label="${t('File')}"></select><button class="icon-btn" data-a="cpStep" data-d="1" title="${t('Next')}">${icon('right')}</button><span class="faint" data-cp-count></span></div><div class="cp-paper" data-cp-paper><div class="empty">${t('Loading…')}</div></div></div></div>`;
  $$('[data-cpr]', root).forEach(x => {
    x.oninput = () => {
      const k = x.dataset.cpr;
      $(`[data-v="${k}"]`, root).textContent = k === 'fontSize' ? x.value + ' px' : x.value;
      cpKeep(k, +x.value, false);
      cpDraw();
    };
    x.onchange = () => commit({ render: false });
  });
  $$('[data-fold]', root).forEach(
    d =>
      (d.ontoggle = () => {
        cpv['f' + d.dataset.fold] = d.open;
      }),
  );
  cpDraw();
}

let cpNow = []; // the pages on show

async function cpDraw() {
  const r = curReview();
  const o = cpSet();
  let font;
  try {
    font = await codeFont(o.font);
  } catch (e) {
    const b = $('[data-cp-paper]');
    if (b) b.innerHTML = emptyState('alert', t('Could not open this file'), esc(errMsg(e)));
    return;
  }
  const paper = $('[data-cp-paper]');
  if (!paper || curReview() !== r || route.args[1] !== 'print') return;
  cpNow = cpAll(r, o, font);
  cpv.page = Math.max(0, Math.min(cpv.page, cpNow.length - 1));
  const pg = cpNow[cpv.page];
  const jump = $('[data-c="cpJump"]');
  const firsts = cpNow.map((x, i) => [x, i]).filter(([x]) => !x.pad && !x.k);
  let g = null,
    h = '';
  firsts.forEach(([x, i], z) => {
    if (x.p !== g) {
      if (g) h += '</optgroup>';
      h += `<optgroup label="${esc(projName(r, x.p))}">`;
      g = x.p;
    }
    const end = firsts[z + 1] ? firsts[z + 1][1] : Infinity;
    h += `<option value="${i}" ${cpv.page >= i && cpv.page < end ? 'selected' : ''}>${esc(projName(r, x.p))} · ${esc(x.fl.name)}</option>`;
  });
  jump.innerHTML = h + (g ? '</optgroup>' : '');
  $('[data-cp-count]').textContent = cpNow.length ? `${cpv.page + 1} / ${cpNow.length}` : '';
  const [prev, next] = $$('[data-a="cpStep"]');
  prev.disabled = !cpv.page;
  next.disabled = cpv.page >= cpNow.length - 1;
  $$('[data-a="cpSave"],[data-a="cpPrint"],[data-a="cpCode"]').forEach(b => {
    b.disabled = !cpNow.length;
  });
  paper.innerHTML = pg
    ? cpSvg(pg.ops, font, cpv.zoom ? 'zoom' : '') + (pg.pad ? `<div class="cp-empty">${t('Empty page')}</div>` : '')
    : emptyState('file', t('Nothing to print'), cpv.scope === 'done' ? t('Nobody is marked as corrected yet.') : '');
}

function cpKeep(k, v, save = true) {
  S.settings.codePrint = { ...(S.settings.codePrint || {}), [k]: v };
  if (save) commit({ render: false });
}

C.cpOpt = el => {
  const k = el.dataset.k;
  cpKeep(k, el.type === 'checkbox' ? el.checked : k === 'single' ? el.value === 'true' : k === 'pad' ? +el.value : el.value);
  cpDraw();
};

C.cpFilter = el => {
  curReview().filters[el.dataset.k] = el.checked;
  commit({ render: false });
  cpDraw();
};

C.cpScope = el => {
  cpv.scope = el.value;
  cpv.page = 0;
  if (curReview().kind === 'scratch') rerender();
  else cpDraw();
};

C.cpJump = el => {
  cpv.page = +el.value;
  cpDraw();
};

A.cpStep = el => {
  cpv.page += +el.dataset.d;
  cpDraw();
};

A.cpReset = () => {
  delete S.settings.codePrint;
  curReview().filters = { ...DEF_FILTERS };
  commit();
};

A.cpZoom = () => {
  cpv.zoom = !cpv.zoom;
  cpDraw();
};

document.addEventListener('click', e => {
  if (e.target.closest?.('[data-cp-paper] svg')) A.cpZoom();
});

A.cpSave = async () => {
  const r = curReview(),
    o = cpSet(),
    font = await codeFont(o.font),
    ps = cpProjects(r),
    title = cpFileName(r.title);
  if (o.single || ps.length < 2) {
    const name = ps.length === 1 ? `${title} - ${cpFileName(projName(r, ps[0]))}` : title;
    await downloadBlob(
      await cpPdf(
        cpAll(r, o, font).map(x => x.ops),
        font,
        name,
      ),
      name + '.pdf',
    );
    return;
  }
  const used = new Set();
  const parts = [];
  for (const p of ps) {
    let n = cpFileName(projName(r, p));
    const b = n;
    for (let i = 2; used.has(n.toLowerCase()); i++) n = `${b} (${i})`;
    used.add(n.toLowerCase());
    parts.push({
      name: n + '.pdf',
      data: new Uint8Array(
        await (
          await cpPdf(
            cpPages(r, p, o, font).map(x => x.ops),
            font,
            `${r.title} - ${n}`,
          )
        ).arrayBuffer(),
      ),
    });
  }
  await downloadBlob(zipStore(parts), title + '.zip');
};

A.cpPrint = async () => {
  const r = curReview(),
    o = cpSet();
  const w = window.open('', '_blank');
  if (!w) {
    toast(t('Allow pop-ups to print'));
    return;
  }
  const font = await codeFont(o.font);
  w.document.write(
    cpPrintHtml(
      cpAll(r, o, font).map(x => x.ops),
      font,
      r.title,
    ),
  );
  w.document.close();
  printSoon(w);
};
