/* Classroom tools: grade converter, points needed to pass, comment bank, name finder */
TOOL_VIEWS.convert = (root, nav) => {
  const max = +S.settings.convMax || 60;
  const scale = G.max();
  const pm = G.passMark(max);
  root.innerHTML =
    nav +
    `<div class="grid c2"><div class="card"><div class="card-head"><h3>${t('Convert a score')}</h3></div><div class="card-body form-grid"><div class="field"><label>${t('Test out of')}</label><input type="number" min="1" step="0.5" value="${max}" data-c="convMax"></div><div class="field"><label>${t('Points scored')}</label><input type="number" min="0" step="0.5" id="convPts" data-i="convPts" placeholder="0"></div><div class="field span2"><div class="kpi card" id="convOut"><span class="label">${t('Result')}</span><span class="value">—</span></div></div></div></div>
    <div class="card"><div class="card-head"><h3>${t('Full table for a test out of {n}', { n: max })}</h3><span class="sub">${t('pass from {p}', { p: pm })}</span></div><div style="max-height:420px;overflow:auto"><table class="table"><thead><tr><th class="num">${t('Points')}</th><th class="num">/ ${scale}</th><th class="num">%</th></tr></thead><tbody>${Array.from(
      { length: Math.floor(max * 2) + 1 },
      (_, i) => max - i / 2,
    )
      .filter(p => p >= 0 && (max <= 30 || p % 1 === 0))
      .map(
        p =>
          `<tr style="${p < pm ? 'color:var(--danger-text)' : ''}"><td class="num">${p}</td><td class="num">${numText(round1((p / max) * scale))}</td><td class="num">${Math.round((p / max) * 100)}%</td></tr>`,
      )
      .join('')}</tbody></table></div></div></div>`;
};

TOOL_VIEWS.needed = (root, nav, cid) => {
  const per = S.settings.needPer && periodKeys(periodTypeOf(cid)).includes(S.settings.needPer) ? S.settings.needPer : currentPeriod(cid);
  const M = +S.settings.needMax || G.max();
  const scale = G.max(),
    pm = G.passMark(scale);
  const passes = f => f != null && bulletinRound(f) >= pm; // what stands in the bulletin decides
  const rows = studentsOf(cid).map(s => {
    const exams = G.examsFor(cid, '', per);
    const list = exams.map(e => G.contribution(e, s.id)).filter(Boolean);
    const adj = +G.peekAdj(cid, s.id, '', per)?.value || 0;
    const fin = extra => {
      const pct = G.average(extra ? [...list, extra] : list);
      return pct == null ? null : clamp((pct / 100) * scale + adj, 0, scale);
    };
    const now = fin(null);
    const st = +S.settings.pointStep > 0 ? +S.settings.pointStep : 0.5;
    let need = null;
    for (let x = 0; x <= M + 1e-9; x += st) {
      const f = fin({ earned: x, max: M, ratio: x / M, weight: 1 });
      if (passes(f)) {
        need = roundStep(x);
        break;
      }
    }
    return { s, now, need };
  });
  root.innerHTML =
    nav +
    `<div class="toolbar mb-16">${toolClassSelect(cid)}<select class="select-inline" data-c="needPer">${periodKeys(periodTypeOf(cid))
      .map(k => `<option ${k === per ? 'selected' : ''}>${k}</option>`)
      .join(
        '',
      )}</select><label class="row" style="gap:6px;font-size:13px">${t('Next test out of')} <input type="number" min="1" step="any" value="${M}" data-c="needMax" style="width:80px"></label><span class="faint" style="font-size:13px">${t('Pass mark {p} / {m}', { p: pm, m: scale })}</span></div>
    <div class="card"><div class="table-wrap"><table class="table"><thead><tr><th>${t('Student')}</th><th class="num">${t('Now')} /${scale}</th><th class="num">${t('Needed in the next test')}</th></tr></thead><tbody>${rows.map(r => `<tr><td><strong>${esc(r.s.name)}</strong></td><td class="num" style="${r.now != null && !passes(r.now) ? 'color:var(--danger-text);font-weight:650' : ''}">${r.now != null ? G.fmt(r.now) : '—'}</td><td class="num"><span class="need">${r.need === 0 ? `<span class="badge ok">${t('safe')}</span>` : r.need == null ? `<span class="badge danger">${t('not reachable with one test')}</span>` : r.need > M * 0.8 ? `<span class="badge warn">${t('hard')}</span>` : ''}<strong>${r.need == null ? '—' : `${ptsText(r.need)} / ${ptsText(M)}`}</strong></span></td></tr>`).join('')}</tbody></table></div></div>
    <div class="hint mt-12">${t('Calculated with your average setting ({m}) and the adjustments of the period. The next test counts like one more test.', { m: S.settings.gradeAverage || 'equal' })}</div>`;
};

TOOL_VIEWS.comments = (root, nav) => {
  const list = S.settings.commentBank || DEFAULT_COMMENTS();
  root.innerHTML =
    nav +
    `<div class="grid c2"><div class="card"><div class="card-head"><h3>${t('Comment bank')}</h3><span class="sub">${t('Click to copy')}</span></div><div class="card-body row wrap" style="gap:6px">${list.map(p => `<button class="chip" data-copy-phrase="${esc(p)}">${esc(p)}</button>`).join('')}</div></div>
    <div class="card"><div class="card-head"><h3>${t('Edit')}</h3></div><div class="card-body stack"><textarea rows="14" data-bank>${esc(list.join('\n'))}</textarea><div class="hint">${t('One remark per line. Used in the class council sheet too.')}</div><div class="row"><button class="btn primary" data-bank-save>${t('Save')}</button><button class="btn ghost" data-bank-reset>${t('Default list')}</button></div></div></div></div>`;
  $$('[data-copy-phrase]', root).forEach(
    b =>
      (b.onclick = () => {
        copyText(b.dataset.copyPhrase, t('Copied'));
      }),
  );
  $('[data-bank-save]', root).onclick = () => {
    S.settings.commentBank = $('[data-bank]', root)
      .value.split('\n')
      .map(x => x.trim())
      .filter(Boolean);
    commit();
    toast(t('Saved'));
  };
  $('[data-bank-reset]', root).onclick = () => {
    delete S.settings.commentBank;
    commit();
  };
};

TOOL_VIEWS.names = (root, nav) => {
  root.innerHTML = nav + nameFinderHtml();
  bindNameFinder(root);
};

C.convMax = el => {
  S.settings.convMax = +el.value || 60;
  commit();
};

I.convPts = el => {
  const max = +S.settings.convMax || 60;
  const p = +el.value;
  const out = $('#convOut');
  if (!out) return;
  if (el.value === '') {
    out.innerHTML = `<span class="label">${t('Result')}</span><span class="value">—</span>`;
    return;
  }
  const g = (p / max) * G.max();
  const pass = p >= G.passMark(max);
  out.innerHTML = `<span class="label">${t('Result')}</span><span class="value" style="color:${pass ? 'var(--ok-text)' : 'var(--danger-text)'}">${numText(round1(g))} / ${G.max()}</span><span class="meta">${Math.round((p / max) * 100)}% · ${pass ? t('pass') : t('below pass mark')}</span>`;
};

C.needPer = el => {
  S.settings.needPer = el.value;
  commit();
};

C.needMax = el => {
  const v = parseFloat(String(el.value).replace(',', '.'));
  if (v > 0) {
    S.settings.needMax = v;
    commit();
  }
};
