/* One test: marking, statistics, printing */
/* the four boxes above the marking table — redrawn after every mark */
function examKpis(e) {
  const st = G.stats(e),
    pm = G.passMark(e.maxPoints);
  return `
      <div class="card kpi"><span class="label">${t('Marked')}</span><span class="value">${st.n} / ${st.total}</span><span class="meta">${st.absent ? t('{n} absent', { n: st.absent }) + ' · ' : ''}${st.ill ? t('{n} ill', { n: st.ill }) + ' · ' : ''}${st.pending ? t('{n} open', { n: st.pending }) : t('complete')}</span></div>
      <div class="card kpi"><span class="label">${t('Average')}</span><span class="value" style="${st.mean != null && st.mean < pm ? 'color:var(--danger-text)' : ''}">${showMark(st.mean == null ? null : round1(st.mean), e.maxPoints)}</span><span class="meta">${t('median')} ${showMark(st.median == null ? null : round1(st.median), e.maxPoints)}</span></div>
      <div class="card kpi"><span class="label">${t('Passed')}</span><span class="value">${st.n ? Math.round((st.pass / st.n) * 100) + '%' : '—'}</span><span class="meta">${st.pass} / ${st.n}</span></div>
      <div class="card kpi"><span class="label">${t('Range')}</span><span class="value">${st.min == null ? '—' : inPercent() ? `${pctOf(st.min, e.maxPoints)}–${pctOf(st.max, e.maxPoints)} %` : `${ptsText(st.min)}–${ptsText(st.max)}`}</span><span class="meta">/ ${ptsText(e.maxPoints)}</span></div>`;
}

/* the mistake that cost the most students points in this question */
function oftenLost(e, b) {
  const n = ruleCounts(e);
  const top = (b.rules || []).filter(r => r.pts < 0 && n[r.id]).sort((x, y) => n[y.id] - n[x.id])[0];
  return top ? ` · ${n[top.id]}× ${signedPts(top.pts)} ${esc(top.text)}` : '';
}

function renderExamView(root, cid, eid) {
  const e = S.exams.find(x => x.id === eid);
  if (!e) {
    root.innerHTML = emptyState('award', t('Test not found'), '', `<a class="btn" href="#/grades/${cid}">${t('Back')}</a>`);
    return;
  }
  const sts = studentsOf(e.classId);
  const bm = G.bareme(e);
  const multi = Array.isArray(e.bareme) && e.bareme.length > 0;
  const st = G.stats(e);
  const pm = G.passMark(e.maxPoints);
  const showAll = !!S.settings.examShowAll;
  const rows = sts.filter(s => showAll || G.sits(e, s.id));
  const hmax = Math.max(1, ...st.buckets);
  const files = filesOf('exam:' + e.id);
  root.innerHTML = `
    <div class="page-head"><div><h2>${esc(e.title)}</h2><p>${classTag(e.classId)} · ${e.date ? fmtLong(e.date) : t('No date')} · ${e.period ? e.period + ' · ' : ''}/${e.maxPoints} · ${t('Pass mark')} ${pm}${G.weight(e) > 1 ? ' · ×' + G.weight(e) : ''}</p></div>
      <div class="toolbar"><button class="btn" data-a="examPrint" data-id="${e.id}">${icon('print', 'sm')}<span class="hide-xs">${t('Print results')}</span></button><button class="btn" data-a="examExport" data-id="${e.id}">${icon('download', 'sm')}<span class="hide-xs">${t('Export')}</span></button><button class="btn" data-a="examToTemplate" data-id="${e.id}" title="${t('Save as template')}">${icon('layers', 'sm')}<span class="hide-xs">${t('Save as template')}</span></button><button class="btn" data-a="examEdit" data-id="${e.id}">${icon('edit', 'sm')}${t('Edit')}</button></div></div>
    ${examTabs(e, '')}
    <div class="row wrap mb-12">${files.map(f => `<button class="chip" data-a="viewFile" data-id="${f.id}">${icon('file', 'sm')}${esc(f.name)}</button>`).join('')}${handInChips('exam:' + e.id)}<button class="chip" data-a="hiUpload" data-to="exam:${e.id}">${icon('upload', 'sm')}${t('Add files of the students')}</button></div>
    <div class="grid c4 mb-16" data-exkpi>${examKpis(e)}</div>
    ${examWorkflowCard(e)}
    <div class="card mb-16"><div class="card-head"><h3>${t('Marking')}</h3><div class="row wrap">${markViewSeg()}<label class="check-row" style="font-size:12.5px;min-height:0"><input type="checkbox" data-c="examShowAll" ${showAll ? 'checked' : ''}> ${t('Show students not sitting')}</label><button class="btn sm" data-a="pasteMarks" data-id="${e.id}">${icon('clipboard', 'sm')}${t('Paste marks')}</button></div></div>
        <div class="table-wrap" style="border:0;border-radius:0"><table class="table gb"><thead><tr><th class="sticky-col">${t('Student')}</th>${bm.map(b => `<th class="center" title="${esc(b.label)}"><div class="ellipsis" style="max-width:110px;margin:auto">${esc(b.label)}</div><small style="display:block;font-weight:500;color:var(--text-3)">/${numText(b.max)}</small></th>`).join('')}${multi ? `<th class="center">${t('Total')}</th>` : ''}<th>${t('Status')}</th><th>${t('Comment')}</th></tr></thead>
          <tbody>${rows
            .map((s, i) => {
              const sits = G.sits(e, s.id);
              const r = G.peek(e.id, s.id) || { status: 'pending', criteria: {} };
              const sc = G.score(e, r);
              const dis = !sits || r.status === 'absent' || r.status === 'ill';
              return `<tr style="${sits ? '' : 'opacity:.5'}"><td class="sticky-col">${multi && sits ? `<a class="gb-name" href="#/grades/${e.classId}/exam/${e.id}/mark/${s.id}" title="${t('Mark this copy with the barème')}"><strong>${esc(s.name)}</strong></a>` : `<strong>${esc(s.name)}</strong>`}</td>${bm.map((b, j) => `<td class="score"><input class="score-in" data-crit="${b.id}" data-sid="${s.id}" data-col="${j}" data-key="ex:${b.id}:${s.id}" inputmode="decimal" value="${esc(multi ? (hasPoints(r.criteria?.[b.id]) ? ptsText(r.criteria[b.id]) : '') : r.status === 'written' && sc != null ? showMark(sc, e.maxPoints) : '')}" ${dis ? 'disabled' : ''} placeholder="${dis ? '' : '·'}"></td>`).join('')}${multi ? `<td class="avg ${r.status === 'written' && sc != null ? (sc >= pm ? 'pass' : 'fail') : ''}" data-tot="${s.id}">${r.status === 'written' ? showMark(sc, e.maxPoints) : '—'}</td>` : ''}
              <td><select class="cell" data-status="${s.id}" ${sits ? '' : 'disabled'}>${[
                ['pending', t('Pending')],
                ['written', t('Written')],
                ['absent', t('Absent (0)')],
                ['ill', t('Ill / excused')],
              ]
                .map(([k, l]) => `<option value="${k}" ${r.status === k ? 'selected' : ''}>${l}</option>`)
                .join('')}</select>${sits ? '' : ` <span class="faint" style="font-size:11px">${t('not sitting')}</span>`}</td>
              <td><input class="input-sm" style="min-width:160px" value="${esc(r.comment || '')}" data-comment="${s.id}" placeholder="${t('Remark…')}" data-key="cm:${s.id}" ${sits ? '' : 'disabled'}></td></tr>`;
            })
            .join('')}</tbody></table></div></div>
    <div class="grid c2 mb-16">
        <div class="card"><div class="card-head"><h3>${t('Distribution')}</h3><span class="sub">${t('red = below pass mark')}</span></div><div class="card-body"><div class="hist">${st.buckets.map((n, i) => `<div class="${((i + 1) / 10) * e.maxPoints <= pm ? 'fail' : ''}" style="height:${(n / hmax) * 100}%" title="${n}"></div>`).join('')}</div><div class="hist-labels">${st.buckets.map((_, i) => `<span>${inPercent() ? i * 10 : Math.round((i / 10) * e.maxPoints)}</span>`).join('')}</div></div></div>
        ${
          multi
            ? `<div class="card"><div class="card-head"><h3>${t('Per question')}</h3><span class="sub">${t('weakest first')}</span></div><div class="card-body stack">${
                [...st.crit]
                  .sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101))
                  .map(
                    cr =>
                      `<div><div class="row between" style="font-size:13px"><span class="ellipsis">${esc(cr.label)}</span><strong style="${cr.pct != null && cr.pct < 50 ? 'color:var(--danger-text)' : ''}">${cr.pct != null ? Math.round(cr.pct) + '%' : '—'}</strong></div><div class="progress thin mt-8"><span style="width:${cr.pct ?? 0}%;${cr.pct != null && cr.pct < 50 ? 'background:var(--danger)' : ''}"></span></div><div class="faint" style="font-size:11.5px;margin-top:3px">Ø ${cr.avg != null ? numText(round1(cr.avg)) : '—'} / ${numText(cr.max)}${oftenLost(e, cr)}</div></div>`,
                  )
                  .join('') || `<span class="faint">—</span>`
              }</div></div>`
            : `<div class="callout">${icon('sparkle', 'sm')}<div>${t('With a barème (questions with points) you mark faster and see which question was missed most.')}<div class="mt-8"><a class="btn sm" href="#/grades/${e.classId}/exam/${e.id}/bareme">${t('Write the barème')}</a></div></div></div>`
        }
    </div>`;
  // bind marking
  const drawKpis = () => {
    const box = $('[data-exkpi]', root);
    if (box) box.innerHTML = examKpis(e);
  };
  const recalc = sid => {
    const r = G.result(e.id, sid);
    const sc = G.score(e, r);
    const td = $(`[data-tot="${sid}"]`, root);
    if (td) {
      td.textContent = r.status === 'written' ? showMark(sc, e.maxPoints) : '—';
      td.className = 'avg ' + (sc != null && r.status === 'written' ? (sc >= pm ? 'pass' : 'fail') : '');
    }
  };
  $$('[data-crit]', root).forEach(inp => {
    inp.addEventListener('focus', () => inp.select());
    inp.addEventListener('change', () => {
      const sid = inp.dataset.sid;
      const r = G.result(e.id, sid);
      const b = bm.find(x => x.id === inp.dataset.crit);
      const v = inp.value.trim().replace(',', '.');
      if (multi) {
        const p = parseScoreInput(v, +b.max),
          shown = () => (inp.value = hasPoints(r.criteria[b.id]) ? ptsText(r.criteria[b.id]) : '');
        if (!p) {
          shown();
          toast(t('Enter a number, “a” (absent) or “i” (ill)'));
          return;
        }
        if (p.status === 'absent' || p.status === 'ill') {
          // “a” / “i” in a criterion = the whole test, like in the class table
          setNotWritten(r, p.status);
          commit();
          return;
        }
        if (markNumber(v) > b.max) toast(t('This question has {n} points at most.', { n: ptsText(b.max) }));
        setCritState(r, b, p.status === 'pending' ? null : typePoints(b, critState(b, r), p.points));
        shown();
        const any = Object.values(r.criteria).some(x => x !== '' && x != null);
        if (any && r.status === 'pending') r.status = 'written';
        if (!any && r.status === 'written') r.status = 'pending';
      } else {
        const p = parseTyped(v, +e.maxPoints || G.max()),
          shown = () => (inp.value = r.status === 'written' && G.score(e, r) != null ? showMark(G.score(e, r), e.maxPoints) : '');
        if (!p) {
          shown();
          toast(t('Enter a number, “a” (absent) or “i” (ill)'));
          return;
        }
        r.status = p.status;
        r.points = p.points;
        r.criteria = {};
        delete r.ticks;
        if (p.status === 'absent' || p.status === 'ill') {
          commit();
          return;
        }
        shown();
      }
      const sel = $(`[data-status="${sid}"]`, root);
      if (sel) sel.value = r.status;
      commit({ render: false });
      recalc(sid);
      drawKpis();
    });
    inp.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' || ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
        ev.preventDefault();
        const col = $$(`[data-crit][data-col="${inp.dataset.col}"]:not([disabled])`, root);
        const i = col.indexOf(inp);
        const nx = col[i + (ev.key === 'ArrowUp' ? -1 : 1)];
        if (nx) nx.focus();
        else inp.blur();
      }
    });
  });
  $$('[data-status]', root).forEach(sel =>
    sel.addEventListener('change', () => {
      const r = G.result(e.id, sel.dataset.status);
      if (sel.value === 'absent' || sel.value === 'ill') setNotWritten(r, sel.value);
      else r.status = sel.value;
      commit();
    }),
  );
  $$('[data-comment]', root).forEach(inp =>
    inp.addEventListener('change', () => {
      G.result(e.id, inp.dataset.comment).comment = inp.value;
      commit({ render: false });
    }),
  );
}

C.examShowAll = el => {
  S.settings.examShowAll = el.checked;
  commit();
};

A.examEdit = el => openExamForm(el.dataset.id);
A.viewFile = el => openViewer(el.dataset.id);

function examRows(e) {
  const bm = G.bareme(e);
  const multi = Array.isArray(e.bareme) && e.bareme.length > 0;
  const head = [
    t('Student'),
    ...(multi ? bm.map(b => `${b.label} (/${b.max})`) : []),
    `${t('Total')} (/${e.maxPoints})`,
    t('Status'),
    t('Comment'),
  ];
  const rows = studentsOf(e.classId)
    .filter(s => G.sits(e, s.id))
    .map(s => {
      const r = G.peek(e.id, s.id) || { status: 'pending', criteria: {} };
      const sc = G.score(e, r);
      return [
        s.name,
        ...(multi ? bm.map(b => r.criteria?.[b.id] ?? '') : []),
        r.status === 'written' && sc != null ? sc : r.status === 'absent' ? 0 : '',
        { pending: t('Pending'), written: t('Written'), absent: t('Absent'), ill: t('Ill / excused') }[r.status] || '',
        r.comment || '',
      ];
    });
  return { head, rows };
}

A.examExport = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  if (e)
    reportMenu(
      el,
      () => REPORTS.exam.build({ examId: e.id }),
      e.bareme.length ? [{ label: t('Correction grid (Excel)'), icon: 'sheet', act: () => saveGridXlsx(e) }] : [],
    );
};

A.examPrint = el => {
  const e = S.exams.find(x => x.id === el.dataset.id);
  const { head, rows } = examRows(e);
  const st = G.stats(e);
  const pm = G.passMark(e.maxPoints);
  printHtml(
    `<h1>${esc(e.title)}</h1><p style="color:#555">${esc(classOf(e.classId).name)} · ${e.date ? fmtLong(e.date) : ''} · /${e.maxPoints} · ${t('Pass mark')} ${pm}</p><p>${t('Average')}: <b>${st.mean != null ? numText(round1(st.mean)) : '—'}</b> · ${t('median')} ${st.median != null ? numText(round1(st.median)) : '—'} · ${t('Passed')}: ${st.pass}/${st.n}</p><table><thead><tr>${head.map(h => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map((v, i) => `<td class="${i && i < head.length - 2 ? 'num' : ''} ${i === head.length - 3 && v !== '' && +v < pm ? 'fail' : ''}">${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
    e.title,
  );
};
