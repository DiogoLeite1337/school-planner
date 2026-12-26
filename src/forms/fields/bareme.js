/* Field: barème of a test: names and points; expected answers and rules are on the page “Barème” (pages/grades/bareme-page.js) */
FIELD_TYPES.bareme = {
  html: () =>
    `<div class="row wrap mb-8"><select data-tpl class="select-inline input-sm" style="height:30px"><option value="">${t('Template…')}</option>${Object.keys(
      BAREME_TEMPLATES,
    )
      .map(k => `<option value="${k}">${esc(baremeTemplateName(k))}</option>`)
      .join(
        '',
      )}</select><button type="button" class="btn sm" data-bfile title="${t('Read the points per question from an Excel, Word, PDF, LaTeX or Markdown file')}">${icon('upload', 'sm')}${t('From a test file…')}</button><button type="button" class="btn sm" data-fit>${t('Fit to max')}</button><button type="button" class="btn sm" data-add>${icon('plus', 'sm')}${t('Criterion')}</button><span class="grow"></span><span class="sum-pill" data-sum></span></div><div class="bm-rows"></div><div class="hint">${t('Split the test into questions or criteria. You then mark each one and the total is added up for you.')} ${t('Expected answers and what gives or takes points: on the page “Barème” of the test.')}</div>`,
  mount(el, f, v) {
    const form = el.closest('form');
    let data = deepClone(v[f.k] || []),
      rules = null;
    const maxP = () => +$('[name=maxPoints]', form)?.value || G.max();
    const rows = $('.bm-rows', el);
    const comps = () => parseCompetences(classOf($('[name=classId]', form)?.value || v.classId).competences);
    const draw = () => {
      const cs = comps();
      rows.innerHTML = data
        .map(
          (b, i) =>
            `<div class="bareme-row ${cs.length ? 'with-comp' : ''}" data-i="${i}"><input value="${esc(b.label)}" data-k="label" placeholder="${t('Criterion')}" aria-label="${t('Criterion')} ${i + 1}">${cs.length ? `<select data-k="comp" aria-label="${t('Competence')} ${i + 1}"><option value="">—</option>${cs.map(c => `<option ${b.comp === c.k ? 'selected' : ''}>${esc(c.k)}</option>`).join('')}</select>` : ''}<input type="number" min="0" step="any" value="${esc(b.max)}" data-k="max" aria-label="${t('Points')} ${i + 1}"><button type="button" class="icon-btn sm" data-del aria-label="${t('Delete')}">${icon('x', 'sm')}</button></div>`,
        )
        .join('');
      upd();
    };
    const upd = () => {
      const s = pts2(sum(data.map(b => +b.max || 0))),
        mx = maxP();
      const p = $('[data-sum]', el);
      const cs = comps();
      let ctext = '';
      if (cs.length && data.length) {
        const got = {};
        data.forEach(b => {
          if (b.comp) got[b.comp] = (got[b.comp] || 0) + (+b.max || 0);
        });
        const ok = cs.every(c => Math.abs((got[c.k] || 0) - c.pts) < 0.01);
        ctext = ' · ' + cs.map(c => `${c.k} ${got[c.k] || 0}/${c.pts}`).join(' ') + (ok ? ' ✓' : '');
      }
      p.textContent = (data.length ? `${s} / ${mx} pts` : t('Single total')) + ctext;
      p.className = 'sum-pill ' + (!data.length || Math.abs(s - mx) < 0.01 ? 'ok' : 'warn');
    };
    rows.addEventListener('change', e => {
      const r = e.target.closest('[data-i]');
      if (r && e.target.dataset.k === 'comp') {
        data[+r.dataset.i].comp = e.target.value;
        upd();
      }
    });
    form.addEventListener('change', e => {
      if (e.target.name === 'classId') draw();
    });
    rows.addEventListener('input', e => {
      const r = e.target.closest('[data-i]');
      if (!r) return;
      data[+r.dataset.i][e.target.dataset.k] = e.target.dataset.k === 'max' ? +e.target.value : e.target.value;
      upd();
    });
    rows.addEventListener('click', e => {
      if (e.target.closest('[data-del]')) {
        data.splice(+e.target.closest('[data-i]').dataset.i, 1);
        draw();
      }
    });
    $('[data-add]', el).onclick = () => {
      const q = data[data.length - 1]?.q; // the new one belongs to the last question
      data.push({ id: uid(), label: '', max: 0, ...(q ? { q } : {}) });
      draw();
      $$('.bareme-row input', el).slice(-2)[0]?.focus();
    };
    $('[data-tpl]', el).onchange = e => {
      if (!e.target.value) return;
      data = scaleBareme(BAREME_TEMPLATES[e.target.value], maxP());
      e.target.value = '';
      draw();
    };
    /* barème from the test paper or barème file (attached to the test, or any file) */
    $('[data-bfile]', el).onclick = async e => {
      const use = async file => {
        const r = await bareme_fromFileDialog(file, maxP(), $('[name=classId]', form)?.value || v.classId, { people: false });
        if (!r) return;
        data = r.rows;
        rules = r.rules;
        if (r.max && $('[name=maxPoints]', form)) $('[name=maxPoints]', form).value = r.max;
        draw();
        toast(t('{n} criteria from {f}', { n: r.rows.length, f: file.name }));
      };
      const pick = () => pickBaremeFile(use);
      const fg = $('[data-field="files"]', form)?._get?.() || {};
      const ok = n => BAREME_FILES.includes(extOf(n || ''));
      const att = S.files.filter(f => (fg.keep || v.files || []).includes(f.id) && ok(f.name)),
        added = (fg.add || []).filter(f => ok(f.name));
      if (!att.length && !added.length) return pick();
      popMenu(
        e.currentTarget,
        [
          { title: t('Attached to this test') },
          ...att.map(f => ({
            label: f.name,
            icon: 'file',
            act: async () => {
              const b = await getBlob(f.id);
              if (b) use(new File([b], f.name, { type: b.type }));
            },
          })),
          ...added.map(f => ({
            label: f.name,
            icon: 'file',
            act: async () => {
              const b = await getBlob(f.id);
              if (b) use(new File([b], f.name, { type: b.type }));
            },
          })),
          { label: t('Another file…'), icon: 'upload', act: pick },
        ],
        { align: 'left' },
      );
    };
    $('[data-fit]', el).onclick = () => {
      if (!data.length) return;
      data = scaledBareme(data.some(b => +b.max) ? data : data.map(b => ({ ...b, max: 1 })), maxP());
      draw();
    };
    form.addEventListener('input', e => {
      if (e.target.name === 'maxPoints') upd();
    });
    form.addEventListener('click', e => {
      const b = e.target.closest('[data-pts]');
      if (b) {
        $('[name=maxPoints]', form).value = b.dataset.pts;
        upd();
      }
    });
    el._get = () =>
      data
        .filter(b => (b.label || '').trim() || +b.max)
        .map(b => ({
          ...b,
          id: b.id || uid(),
          label: (b.label || '').trim() || t('Criterion'),
          max: Math.round((+b.max || 0) * 100) / 100,
        }));
    el._rules = () => rules;
    draw();
  },
  read: el => el._get(),
};
