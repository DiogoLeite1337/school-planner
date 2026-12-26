/* Fields: checklist, choice of students */
FIELD_TYPES.checklist = {
  html: () =>
    `<div class="cl-rows"></div><button type="button" class="btn sm ghost" data-add>${icon('plus', 'sm')}${t('Add item')}</button>`,
  mount(el, f, v) {
    const data = deepClone(v[f.k] || []);
    const rows = $('.cl-rows', el);
    const draw = () => {
      rows.innerHTML = data
        .map(
          (c, i) =>
            `<div class="check-item" data-i="${i}"><input type="checkbox" ${c.done ? 'checked' : ''} data-k="done" aria-label="${t('Done')}: ${esc(c.text)}"><input class="input-sm" value="${esc(c.text)}" data-k="text" placeholder="${t('Item')}" aria-label="${t('Item')} ${i + 1}"><button type="button" class="icon-btn sm" data-del aria-label="${t('Delete')}">${icon('x', 'sm')}</button></div>`,
        )
        .join('');
    };
    rows.addEventListener('input', e => {
      const r = e.target.closest('[data-i]');
      if (!r) return;
      const k = e.target.dataset.k;
      data[+r.dataset.i][k] = k === 'done' ? e.target.checked : e.target.value;
    });
    rows.addEventListener('change', e => {
      const r = e.target.closest('[data-i]');
      if (r && e.target.dataset.k === 'done') data[+r.dataset.i].done = e.target.checked;
    });
    rows.addEventListener('keydown', e => {
      if (e.key === 'Enter' && e.target.dataset.k === 'text') {
        e.preventDefault();
        data.push({ id: uid(), text: '', done: false });
        draw();
        $$('[data-k=text]', rows).pop().focus();
      }
    });
    rows.addEventListener('click', e => {
      if (e.target.closest('[data-del]')) {
        data.splice(+e.target.closest('[data-i]').dataset.i, 1);
        draw();
      }
    });
    $('[data-add]', el).onclick = () => {
      data.push({ id: uid(), text: '', done: false });
      draw();
      $$('[data-k=text]', rows).pop().focus();
    };
    el._get = () => data.filter(c => c.text.trim());
    draw();
  },
  read: el => el._get(),
};

/* ---- Student picker (depends on a classId field in the same form) ---- */
FIELD_TYPES.students = {
  html: () =>
    `<div class="row mb-8"><button type="button" class="btn sm" data-all>${t('Select all')}</button><button type="button" class="btn sm" data-none>${t('Clear')}</button><span data-groups class="row wrap gap-4"></span><span class="faint" data-cnt style="font-size:12px"></span></div><div class="stu-pick"></div>`,
  mount(el, f, v) {
    const form = el.closest('form');
    const box = $('.stu-pick', el);
    let sel = new Set(v[f.k] || []);
    const cid = () => $('[name=classId]', form)?.value || v.classId;
    const draw = () => {
      const sts = studentsOf(cid());
      const all = !sel.size;
      const gb = $('[data-groups]', el);
      const grs = classGroups(cid());
      gb.innerHTML = grs
        .map(g => `<button type="button" class="btn sm" data-only="${esc(g)}">${esc(t('Only {g}', { g: groupLabel(g) }))}</button>`)
        .join('');
      box.innerHTML = sts.length
        ? sts
            .map(
              s =>
                `<label class="check-row"><input type="checkbox" value="${s.id}" ${all || sel.has(s.id) ? 'checked' : ''}> ${esc(s.name)}</label>`,
            )
            .join('')
        : `<span class="faint">${t('No students in this class yet.')}</span>`;
      cnt();
    };
    const cnt = () => {
      const b = $$('input', box);
      $('[data-cnt]', el).textContent = b.length ? `${b.filter(x => x.checked).length} / ${b.length}` : '';
    };
    box.addEventListener('change', cnt);
    $('[data-all]', el).onclick = () => {
      $$('input', box).forEach(x => (x.checked = true));
      cnt();
    };
    $('[data-none]', el).onclick = () => {
      $$('input', box).forEach(x => (x.checked = false));
      cnt();
    };
    $('[data-groups]', el).onclick = e => {
      const b = e.target.closest('[data-only]');
      if (!b) return;
      const ids = new Set(groupStudents(cid(), b.dataset.only).map(s => s.id));
      $$('input', box).forEach(x => (x.checked = ids.has(x.value)));
      cnt();
    };
    form.addEventListener('change', e => {
      if (e.target.name === 'classId') {
        sel = new Set();
        draw();
      }
    });
    el._get = () => {
      const b = $$('input', box);
      const c = b.filter(x => x.checked).map(x => x.value);
      return c.length === b.length ? [] : c;
    }; // [] = the whole class
    el._none = () => {
      const b = $$('input', box);
      return b.length > 0 && !b.some(x => x.checked);
    };
    draw();
  },
  read: el => el._get(),
};
