/* Dialogs made of fields: formModal({fields, value, onSave}); FIELD_TYPES holds the special fields (forms/fields) */
/* ---------- Form builder ----------
   fields: [{k,label,type,req,opts,ph,hint,span,min,max,step,rows,show(v),value}]
   types: text,textarea,date,time,number,select,color,check,md,custom,heading,info */
const FIELD_TYPES = {};

function fieldHtml(f, v) {
  const val = v[f.k] ?? f.def ?? '';
  const id = 'f_' + f.k;
  const req = f.req ? ' required' : '';
  const ph = f.ph ? ` placeholder="${esc(f.ph)}"` : '';
  const lab = f.label ? `<label for="${id}">${esc(f.label)}${f.req ? ' *' : ''}</label>` : '';
  const hint = f.hint ? `<div class="hint">${f.hint}</div>` : '';
  const span = f.span ? ' span2' : '';
  const wrap = inner => `<div class="field${span}" data-field="${f.k}">${lab}${inner}${hint}</div>`;
  if (FIELD_TYPES[f.type])
    return `<div class="field${span}" data-field="${f.k}" data-ftype="${f.type}">${lab}${FIELD_TYPES[f.type].html(f, val, v)}${hint}</div>`;
  switch (f.type) {
    case 'heading':
      return `<div class="field span2"><div class="section-title" style="margin:6px 0 0">${esc(f.label)}</div></div>`;
    case 'info':
      return `<div class="field span2"${f.k ? ` data-field="${f.k}"` : ''}>${f.html || ''}</div>`; // data-field: “show” works for info boxes too
    case 'textarea':
    case 'md':
      return wrap(`<textarea id="${id}" name="${f.k}" rows="${f.rows || 4}"${ph}${req}>${esc(val)}</textarea>`);
    case 'select': {
      const opts = typeof f.opts === 'function' ? f.opts(v) : f.opts || [];
      return wrap(
        `<select id="${id}" name="${f.k}"${req}>${opts
          .map(o => {
            const [ov, ol] = Array.isArray(o) ? o : [o, o];
            return `<option value="${esc(ov)}" ${String(ov) === String(val) ? 'selected' : ''}>${esc(ol)}</option>`;
          })
          .join('')}</select>`,
      );
    }
    case 'check':
      return `<div class="field${span}" data-field="${f.k}"><label class="check-row" style="font-weight:500;color:var(--text)"><input type="checkbox" name="${f.k}" ${val ? 'checked' : ''}> ${esc(f.label)}</label>${hint}</div>`;
    case 'color':
      return wrap(
        `<div class="color-swatches" data-color-field="${f.k}">${PALETTE.map(c => `<button type="button" style="background:${c}" data-c="${c}" class="${c.toLowerCase() === String(val).toLowerCase() ? 'on' : ''}" aria-label="${c}"></button>`).join('')}<input type="color" name="${f.k}" value="${esc(val || PALETTE[0])}" style="width:36px;height:30px;padding:2px"></div>`,
      );
    case 'number':
      return wrap(
        `<input id="${id}" type="number" name="${f.k}" value="${esc(val)}"${f.min != null ? ` min="${f.min}"` : ''}${f.max != null ? ` max="${f.max}"` : ''} step="${f.step || 'any'}"${ph}${req}>`,
      );
    default:
      return wrap(
        `<input id="${id}" type="${f.type || 'text'}" name="${f.k}" value="${esc(val)}"${ph}${req}${f.list ? ` list="${id}_l"` : ''}>${f.list ? `<datalist id="${id}_l">${f.list.map(x => `<option value="${esc(x)}">`).join('')}</datalist>` : ''}`,
      );
  }
}

function readFields(root, fields, prev = {}) {
  const out = { ...prev };
  for (const f of fields) {
    if (!f.k || f.type === 'heading' || f.type === 'info') continue;
    if (FIELD_TYPES[f.type]) {
      const el = $(`[data-field="${f.k}"]`, root);
      if (el) out[f.k] = FIELD_TYPES[f.type].read(el, f);
      continue;
    }
    const el = $(`[name="${f.k}"]`, root);
    if (!el) continue;
    if (f.type === 'check') out[f.k] = el.checked;
    else if (f.type === 'number') out[f.k] = el.value === '' ? '' : +el.value;
    else out[f.k] = el.value.trim ? (f.type === 'textarea' || f.type === 'md' ? el.value : el.value.trim()) : el.value;
  }
  return out;
}

/* attachment fields keep a promise while they store dropped files */
const formReady = root =>
  Promise.all(
    $$('[data-ftype="files"]', root)
      .map(el => el._pending)
      .filter(Boolean),
  );

/* phone: two short fields (date, time, number, list) that follow each other share a line — half the scrolling in every form */
const SHORT_FIELD = ':scope > input[type=date],:scope > input[type=time],:scope > input[type=number],:scope > select';

function pairFields(form) {
  let first = null;
  for (const el of $$(':scope > .field', form)) {
    el.classList.remove('half');
    if (el.classList.contains('hidden')) continue;
    if (!el.querySelector(SHORT_FIELD) || el.classList.contains('span2')) {
      first = null;
      continue;
    }
    if (first) {
      first.classList.add('half');
      el.classList.add('half');
      first = null;
    } else first = el;
  }
}

function formModal(opts) {
  const {
    title,
    sub = '',
    fields,
    value = {},
    size = '',
    submit = t('Save'),
    onSave,
    onDelete,
    deleteLabel = t('Delete'),
    extraFoot = '',
    onMount,
    cols = 2,
    draftKey = '',
  } = opts;
  const v = { ...value };
  const draft = draftKey && !opts._restored ? getDraft(draftKey) : null;
  let dirty = !!opts._restored;
  const body = `${draft ? draftBanner(draft) : ''}<form class="form-grid ${cols === 3 ? 'three' : ''}" novalidate>${fields.map(f => fieldHtml(fields.length === 1 ? { ...f, span: true } : f, v)).join('')}<button type="submit" hidden></button></form>`;
  const m = modal({
    title,
    sub,
    size,
    body,
    sticky: true,
    guard: () => dirty,
    onDiscard: () => draftKey && setDraft(draftKey, null),
    foot: `${onDelete ? `<button type="button" class="btn danger" data-del>${icon('trash', 'sm')}<span class="hide-xs">${esc(deleteLabel)}</span></button>` : ''}${extraFoot}<span class="spacer"></span><button type="button" class="btn" data-close>${t('Cancel')}</button><button type="button" class="btn primary" data-ok>${esc(submit)}</button>`,
  });
  const form = $('form', m.root);
  $$('[data-close]', m.root).forEach(b => (b.onclick = () => m.close('cancel')));
  const saveDraft = debounce(() => {
    if (!draftKey || !form.isConnected || !dirty) return;
    const d = readFields(form, fields, {});
    fields.forEach(f => {
      if (f.type === 'files') delete d[f.k];
    });
    setDraft(draftKey, { title: String(title).replace(/<[^>]+>/g, ''), at: new Date().toISOString(), data: d });
  }, 500);
  const markDirty = e => {
    if (e.type === 'click' && !e.target.closest('button,[role=button]')) return;
    dirty = true;
    saveDraft();
  };
  ['input', 'change', 'click'].forEach(ev => form.addEventListener(ev, markDirty));
  if (draft) {
    $('[data-draft-restore]', m.root).onclick = () => {
      m.close();
      formModal({ ...opts, value: { ...value, ...draft.data }, _restored: true });
    };
    $('[data-draft-discard]', m.root).onclick = () => {
      setDraft(draftKey, null);
      $('[data-draft-banner]', m.root).remove();
    };
  }
  // color swatch behaviour
  $$('[data-color-field]', form).forEach(box => {
    const inp = $('input', box);
    $$('button', box).forEach(
      b =>
        (b.onclick = () => {
          inp.value = b.dataset.c;
          $$('button', box).forEach(x => x.classList.toggle('on', x === b));
        }),
    );
    inp.oninput = () => $$('button', box).forEach(x => x.classList.remove('on'));
  });
  // custom field mount
  fields.forEach(f => {
    if (FIELD_TYPES[f.type]?.mount) FIELD_TYPES[f.type].mount($(`[data-field="${f.k}"]`, form), f, v, m);
  });
  // conditional visibility
  const applyShow = () => {
    const cur = readFields(form, fields, v);
    fields.forEach(f => {
      if (f.show) {
        const el = $(`[data-field="${f.k}"]`, form);
        if (el) el.classList.toggle('hidden', !f.show(cur));
      }
    });
    pairFields(form);
  };
  form.addEventListener('change', applyShow);
  applyShow();
  let saving = false; // a second tap on Save while the first is still storing files must not save twice
  const doSave = async () => {
    if (saving) return;
    saving = true;
    const btn = $('[data-ok]', m.root);
    btn.setAttribute('aria-busy', 'true');
    try {
      await save();
    } finally {
      saving = false;
      btn.removeAttribute('aria-busy');
    }
  };
  const save = async () => {
    await formReady(form); // documents that are still being stored
    const data = readFields(form, fields, v);
    for (const f of fields) {
      if (f.req && (f.show ? f.show(data) : true)) {
        const val = data[f.k];
        if (val === '' || val == null || (Array.isArray(val) && !val.length)) {
          toast(t('Please fill in: {f}', { f: f.label }));
          const el = $(`[name="${f.k}"]`, form);
          el && el.focus();
          return;
        }
      }
    }
    const r = await onSave(data, m);
    if (r !== false) {
      dirty = false;
      if (draftKey) setDraft(draftKey, null);
      m.close('saved');
    }
  };
  $('[data-ok]', m.root).onclick = doSave;
  form.onsubmit = e => {
    e.preventDefault();
    doSave();
  };
  form.addEventListener('keydown', e => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      doSave();
    }
  });
  if (onDelete)
    $('[data-del]', m.root).onclick = async () => {
      const r = await onDelete(m);
      if (r !== false) {
        dirty = false;
        if (draftKey) setDraft(draftKey, null);
        m.close('deleted');
      }
    };
  onMount && onMount(m, form);
  return m;
}
