/* Fields of the lesson editor: phases, repeating rows, feedback rules */
const SOCIAL = () => [
  ['', '—'],
  ['plenum', t('Whole class')],
  ['individual', t('Individual')],
  ['pairs', t('Pairs')],
  ['groups', t('Group work')],
  ['demo', t('Teacher demo')],
];

/* ---- Phases with times, teacher / students / form / support ---- */
FIELD_TYPES.phases = {
  html: () =>
    `<div class="phase-head"><span>${t('Min')}</span><span>${t('Phase')}</span><span class="ph-x">${t('Teacher does')}</span><span class="ph-x">${t('Students do')}</span><span class="ph-x">${t('Form')}</span><span class="ph-x">${t('Material')}</span><span></span></div><div class="phase-rows"></div><div class="row between mt-8 wrap"><div class="row wrap"><button type="button" class="btn sm" data-ph-add>${icon('plus', 'sm')}${t('Add phase')}</button><button type="button" class="btn sm ghost" data-ph-std>${t('Standard structure')}</button></div><span class="sum-pill" data-ph-sum></span></div>`,
  mount(el, f, v) {
    const rows = $('.phase-rows', el);
    let data = deepClone(v[f.k] || []).map(p => ({ ...p, teacher: p.teacher ?? p.activity ?? '' }));
    const root = el.closest('[data-lesson-root]') || el.closest('form');
    const fieldVal = n => $(`[name=${n}]`, root)?.value;
    const expected = () => {
      const s = fieldVal('start'),
        e = fieldVal('end');
      return s && e ? mins(e) - mins(s) : 0;
    };
    const draw = () => {
      rows.innerHTML = data
        .map(
          (p, i) =>
            `<div class="phase-row" data-i="${i}"><div><input type="number" min="0" step="1" value="${esc(p.min ?? '')}" data-k="min" placeholder="10" aria-label="${t('Min')}"><span class="ph-time"></span></div><input value="${esc(p.title || '')}" data-k="title" placeholder="${t('e.g. Introduction')}" aria-label="${t('Phase')}"><textarea class="ph-x" data-k="teacher" placeholder="${t('What the teacher does, says, asks…')}">${esc(p.teacher || '')}</textarea><textarea class="ph-x" data-k="students" placeholder="${t('What the students do — exact instructions')}">${esc(p.students || '')}</textarea><select class="ph-x" data-k="social">${SOCIAL()
              .map(([a, b]) => `<option value="${a}" ${p.social === a ? 'selected' : ''}>${esc(b)}</option>`)
              .join(
                '',
              )}</select><input class="ph-x" value="${esc(p.support || '')}" data-k="support" placeholder="${t('File, page…')}"><div class="col"><button type="button" class="icon-btn sm" data-ph-up title="${t('Move up')}">${icon('up', 'sm')}</button><button type="button" class="icon-btn sm" data-ph-del aria-label="${t('Remove')}">${icon('x', 'sm')}</button></div></div>`,
        )
        .join('');
      upd();
    };
    const upd = () => {
      const tot = sum(data.map(p => +p.min || 0)),
        ex = expected();
      const s = $('[data-ph-sum]', el);
      s.textContent = ex ? `${tot} / ${ex} min` : `${tot} min`;
      s.className = 'sum-pill ' + (!ex || (tot <= ex - 3 && tot >= ex - 15) ? 'ok' : 'warn');
      s.classList.toggle('hidden', !data.length);
      let t0 = mins(fieldVal('start') || '08:00');
      $$('.phase-row', rows).forEach((r, i) => {
        const a = t0;
        t0 += +data[i].min || 0;
        $('.ph-time', r).textContent = `${hm(a)}–${hm(t0)}`;
      });
    };
    rows.addEventListener('input', e => {
      const r = e.target.closest('[data-i]');
      if (!r) return;
      data[+r.dataset.i][e.target.dataset.k] = e.target.value;
      upd();
    });
    rows.addEventListener('change', e => {
      const r = e.target.closest('[data-i]');
      if (r) data[+r.dataset.i][e.target.dataset.k] = e.target.value;
    });
    rows.addEventListener('click', e => {
      const r = e.target.closest('[data-i]');
      if (!r) return;
      const i = +r.dataset.i;
      if (e.target.closest('[data-ph-del]')) {
        data.splice(i, 1);
        draw();
      }
      if (e.target.closest('[data-ph-up]') && i > 0) {
        [data[i - 1], data[i]] = [data[i], data[i - 1]];
        draw();
      }
    });
    $('[data-ph-add]', el).onclick = () => {
      data.push({ id: uid(), min: '', title: '', teacher: '', students: '', social: '', support: '' });
      draw();
      $$('.phase-row input[data-k=title]', el).pop()?.focus();
    };
    $('[data-ph-std]', el).onclick = () => {
      const old = data;
      const tot = (expected() || +S.settings.period || 50) - 5;
      LANG_OVERRIDE = classLang(fieldVal('classId'));
      let parts;
      try {
        parts = [
          [
            t('Start: log in, reprise question'),
            0.12,
            'plenum',
            t('Asks a question about the last lesson. Says today’s goal and what it is good for.'),
            t('Log in, open the files, answer the reprise question.'),
          ],
          [
            t('New content: demonstration'),
            0.22,
            'demo',
            t('Shows one example, asks students to predict the result before running it.'),
            t('Predict, then compare with the result.'),
          ],
          [
            t('Guided practice'),
            0.38,
            'individual',
            t('Walks around, gives graduated hints, notes typical mistakes.'),
            t('Solve the base task; fast students do the extra task.'),
          ],
          [
            t('Correction together'),
            0.14,
            'plenum',
            t('Shows 1–2 student solutions (also a faulty one), asks prepared questions.'),
            t('Explain, correct their own solution.'),
          ],
          [
            t('End: check questions, homework'),
            0.14,
            'plenum',
            t('Some check questions, announces the homework.'),
            t('Answer, note the homework, save and hand in.'),
          ],
        ];
      } finally {
        LANG_OVERRIDE = null;
      }
      data = parts.map(([title, r, social, teacher, students]) => ({
        id: uid(),
        min: Math.round(tot * r),
        title,
        teacher,
        students,
        social,
        support: '',
      }));
      data[2].min += tot - sum(data.map(p => p.min));
      draw();
      if (old.length)
        toast(t('Standard structure applied'), {
          action: t('Undo'),
          onAction: () => {
            data = old;
            draw();
          },
        });
    };
    root?.addEventListener('change', e => {
      if (['start', 'end'].includes(e.target.name)) upd();
    });
    el._get = () => data.filter(p => p.title || p.min || p.teacher || p.students).map(p => ({ ...p, min: p.min === '' ? '' : +p.min }));
    draw();
  },
  read: el => el._get(),
};

/* ---- Generic repeating rows: f.cols = [{k,label,ph,area}] ---- */
FIELD_TYPES.rows = {
  html: f =>
    `<div class="rows-head" style="grid-template-columns:${f.cols.map(c => c.w || '1fr').join(' ')} 32px">${f.cols.map(c => `<span>${esc(c.label || '')}</span>`).join('')}<span></span></div><div class="rows-body"></div><button type="button" class="btn sm ghost mt-8" data-add>${icon('plus', 'sm')}${esc(f.addLabel || t('Add'))}</button>`,
  mount(el, f, v) {
    const data = deepClone(v[f.k] || []);
    const body = $('.rows-body', el);
    const draw = () => {
      body.innerHTML = data
        .map(
          (r, i) =>
            `<div class="rows-row" data-i="${i}" style="grid-template-columns:${f.cols.map(c => c.w || '1fr').join(' ')} 32px">${f.cols.map(c => (c.area ? `<textarea data-k="${c.k}" rows="1" placeholder="${esc(c.ph || '')}">${esc(r[c.k] || '')}</textarea>` : `<input data-k="${c.k}" value="${esc(r[c.k] || '')}" placeholder="${esc(c.ph || '')}">`)).join('')}<button type="button" class="icon-btn sm" data-del>${icon('x', 'sm')}</button></div>`,
        )
        .join('');
    };
    body.addEventListener('input', e => {
      const r = e.target.closest('[data-i]');
      if (r) data[+r.dataset.i][e.target.dataset.k] = e.target.value;
    });
    body.addEventListener('click', e => {
      if (e.target.closest('[data-del]')) {
        data.splice(+e.target.closest('[data-i]').dataset.i, 1);
        draw();
      }
    });
    body.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') {
        e.preventDefault();
        const r = e.target.closest('[data-i]');
        const k = $$('input,textarea', r);
        const idx = k.indexOf(e.target);
        if (idx < k.length - 1) k[idx + 1].focus();
        else {
          data.push({ id: uid() });
          draw();
          $$('.rows-row', body).pop().querySelector('input,textarea').focus();
        }
      }
    });
    $('[data-add]', el).onclick = () => {
      data.push({ id: uid() });
      draw();
      $$('.rows-row', body).pop()?.querySelector('input,textarea')?.focus();
    };
    el._get = () => data.filter(r => f.cols.some(c => (r[c.k] || '').trim())).map(r => ({ id: r.id || uid(), ...r }));
    draw();
  },
  read: el => el._get(),
};

/* ---- Feedback rules picker ---- */
FIELD_TYPES.rulepick = {
  html: () => `<div class="rule-pick"></div>`,
  mount(el, f, v) {
    const sel = new Set(v[f.k] || []);
    const box = $('.rule-pick', el);
    const rules = S.feedbackRules.filter(r => r.active !== false && r.cat !== 'keep');
    box.innerHTML = rules.length
      ? RULE_CATS()
          .filter(([c]) => c !== 'keep')
          .map(([c, l]) => {
            const rs = rules.filter(r => r.cat === c);
            return rs.length
              ? `<div class="faint" style="font-size:11.5px;font-weight:650;margin:8px 0 4px;text-transform:uppercase;letter-spacing:.05em">${esc(l)}</div>${rs.map(r => `<label class="check-row" style="align-items:flex-start;min-height:28px"><input type="checkbox" value="${r.id}" ${sel.has(r.id) ? 'checked' : ''} style="margin-top:3px"><span>${r.source ? `<span class="badge" style="height:18px;margin-right:6px">${esc(r.source)}</span>` : ''}${esc(ruleText(r))}</span></label>`).join('')}`
              : '';
          })
          .join('')
      : `<span class="faint">${t('No feedback rules yet — add them on the stage page.')}</span>`;
    el._get = () => $$('input:checked', box).map(x => x.value);
  },
  read: el => el._get(),
};
