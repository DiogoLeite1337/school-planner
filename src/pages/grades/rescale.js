/* Another maximum for a test: asks what happens to the barème and to the marks that are there */
function openRescale(e, to = 0) {
  const old = +e.maxPoints || G.max(),
    marked = examResultsOf(e).filter(r => r.status === 'written'),
    has = e.bareme?.length > 0;
  return new Promise(res => {
    let done = false;
    const quick = [...new Set([G.max(), 60, 40, 30, 20, 15, 10, 100])].filter(n => n !== old);
    const m = modal({
      title: t('Another maximum'),
      sub: `${esc(e.title)} · /${ptsText(old)}`,
      size: 'sm',
      body: `<div class="stack gap-12"><div class="field" style="margin:0"><label>${t('Max points')}</label><input data-max inputmode="decimal" autocomplete="off" value="${to ? ptsText(to) : ''}" placeholder="${ptsText(old)}"><div class="row wrap gap-4 mt-8">${quick.map(n => `<button type="button" class="chip xs" data-n="${n}">${n}</button>`).join('')}</div></div>
        ${marked.length ? `<label class="check-row"><input type="checkbox" data-marks checked> ${t('Convert the marks of {n} too', { n: plural(marked.length, 'student', 'students') })}</label>` : ''}
        ${has ? `<label class="check-row"><input type="checkbox" data-round ${marked.length ? '' : 'checked'}> ${t('Round the lines of the barème (steps of {n})', { n: ptsText(+S.settings.pointStep || 0.5) })}</label>` : ''}
        <div class="faint" data-say></div></div>`,
      foot: `<span class="spacer"></span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Change')}</button>`,
      onClose: () => done || res(false),
    });
    const box = $('[data-max]', m.root),
      now = () => readSignedPts(box.value),
      on = k => !!$(`[data-${k}]`, m.root)?.checked;
    const say = () => {
      const n = now(),
        first = marked.map(r => G.exactScore(e, r)).find(x => x > 0),
        lines = [];
      if (n > 0 && n !== old) {
        if (has) lines.push(scaledBareme(e.bareme, n, on('round') ? undefined : 0.01).slice(0, 3).map((b, i) => `${esc(biShort(e.bareme[i].label, 24))}: ${ptsText(e.bareme[i].max)} → ${ptsText(b.max)}`).join('<br>')); // prettier-ignore
        if (first != null && on('marks')) lines.push(`${ptsText(first)} / ${ptsText(old)} → ${ptsText(pts2((first * n) / old))} / ${ptsText(n)}`);
        const over = on('marks') ? 0 : marked.filter(r => G.exactScore(e, r) > n).length;
        if (over) lines.push(`<span style="color:var(--danger-text)">${t('More than that: {n}. They get the new maximum.', { n: plural(over, 'student', 'students') })}</span>`);
      }
      $('[data-say]', m.root).innerHTML = lines.join('<div class="mt-8"></div>');
      $('[data-ok]', m.root).disabled = !(n > 0) || n === old;
    };
    m.root.addEventListener('input', say);
    $$('[data-n]', m.root).forEach(b => (b.onclick = () => ((box.value = b.dataset.n), say())));
    $('[data-ok]', m.root).onclick = () => {
      const max = now();
      done = true;
      const o = { marks: on('marks'), exact: !on('round') };
      m.close('ok');
      withUndo(t('The test has {n} points now', { n: ptsText(max) }), () => rescaleExam(e, max, o));
      res(true);
    };
    box.addEventListener('keydown', ev => ev.key === 'Enter' && !$('[data-ok]', m.root).disabled && $('[data-ok]', m.root).click());
    say();
    box.focus();
  });
} // prettier-ignore

A.examRescale = el => openRescale(el.dataset.id ? examById(el.dataset.id) : bmExam());
