/* Preview of a spreadsheet: sheets, formulas, search, import as students or year plan */
VIEWERS.sheet = async w => {
  const { f, ext, blob, m, bar, vb, setBar } = w;
  let sheets = [];
  if (ext === 'csv' || ext === 'tsv') {
    const text = await blobText(blob);
    sheets = [{ name: f.name, rows: parseCsv(text), formulas: null }];
  } else {
    const { X, wb } = await openWorkbook(blob, { cellFormula: true, cellNF: true, cellDates: false });
    sheets = wb.SheetNames.map(n => {
      const ws = wb.Sheets[n];
      const rows = sheetRows(X, ws, { raw: false, defval: '' });
      const formulas = [];
      if (ws['!ref']) {
        const rg = X.utils.decode_range(ws['!ref']);
        for (let R = rg.s.r; R <= Math.min(rg.e.r, 1500); R++)
          for (let Cc = rg.s.c; Cc <= Math.min(rg.e.c, 60); Cc++) {
            const cell = ws[X.utils.encode_cell({ r: R, c: Cc })];
            if (cell?.f) {
              (formulas[R - rg.s.r] ||= [])[Cc - rg.s.c] = cell.f;
            }
          }
      }
      return { name: n, rows, formulas };
    });
  }
  let cur = 0,
    showF = false,
    q = '';
  const draw = () => {
    const sh = sheets[cur];
    const nf = sh.formulas ? sh.formulas.flat().filter(Boolean).length : 0;
    const view = showF ? sh.rows.map((r, i) => r.map((v, j) => (sh.formulas?.[i]?.[j] ? '=' + sh.formulas[i][j] : v))) : sh.rows;
    const { html, col } = sheetTable(view, { formulas: sh.formulas });
    setBar(
      `<div class="search-input" style="width:220px">${icon('search', 'sm')}<input type="search" placeholder="${t('Find in sheet')}" value="${esc(q)}" data-sq></div>${nf ? `<label class="check-row" style="font-size:12.5px"><input type="checkbox" data-sf ${showF ? 'checked' : ''}> ${t('Show formulas')} <span class="badge">${nf}</span></label>` : ''}<span class="faint" style="font-size:12px">${sh.rows.length} ${t('rows')}</span><span class="grow"></span><button class="btn sm" data-imp-stu>${icon('users', 'sm')}${t('Import as students')}</button><button class="btn sm" data-imp-plan>${icon('map', 'sm')}${t('Use as year plan')}</button>`,
    );
    vb.innerHTML = `<div class="cellbar"><span class="ref" data-ref>A1</span><span class="grow ellipsis" data-val></span></div><div style="overflow:auto;height:calc(100% - ${sheets.length > 1 ? 74 : 34}px)">${html}</div>${sheets.length > 1 ? `<div class="sheet-tabs">${sheets.map((s, i) => `<button class="${i === cur ? 'on' : ''}" data-sh="${i}">${esc(s.name)}</button>`).join('')}</div>` : ''}`;
    vb.style.overflow = 'hidden';
    $$('[data-sh]', vb).forEach(
      b =>
        (b.onclick = () => {
          cur = +b.dataset.sh;
          draw();
        }),
    );
    const sq = $('[data-sq]', bar);
    sq.oninput = debounce(() => {
      q = sq.value.toLowerCase();
      let first = null;
      $$('td', vb).forEach(td => {
        const hit = q && td.textContent.toLowerCase().includes(q);
        td.classList.toggle('hit', hit);
        if (hit && !first) first = td;
      });
      first?.scrollIntoView({ block: 'center', inline: 'center' });
    }, 200);
    const sf = $('[data-sf]', bar);
    if (sf)
      sf.onchange = () => {
        showF = sf.checked;
        draw();
      };
    $('table', vb).addEventListener('click', e => {
      const td = e.target.closest('td');
      if (!td) return;
      $$('td.sel', vb).forEach(x => x.classList.remove('sel'));
      td.classList.add('sel');
      const r = +td.dataset.r,
        c = +td.dataset.c;
      $('[data-ref]', vb).textContent = col(c) + (r + 1);
      const fm = sh.formulas?.[r]?.[c];
      $('[data-val]', vb).textContent = fm ? '=' + fm + '   →   ' + (sh.rows[r]?.[c] ?? '') : (sh.rows[r]?.[c] ?? '');
    });
    $('[data-imp-stu]', bar).onclick = () => chooseClass(t('Import students into…'), cid => importStudentsFromRows(sheets[cur].rows, cid));
    $('[data-imp-plan]', bar).onclick = () => {
      m.close();
      importPlanFile(blob, f.name, f.id, f.classId);
    };
  };
  draw();
};
