/* Field: Markdown text with preview */
/* ---- Markdown textarea with preview ---- */
FIELD_TYPES.md = {
  html: (f, val) =>
    `<div class="md-field"><div class="row" style="justify-content:flex-end;margin:-26px 0 4px"><div class="seg" style="padding:2px"><button type="button" class="on" data-mdtab="w">${t('Write')}</button><button type="button" data-mdtab="p">${t('Preview')}</button></div></div><textarea rows="${f.rows || 4}" placeholder="${esc(f.ph || '')}">${esc(val)}</textarea><div class="md card pad hidden" style="min-height:80px"></div></div>`,
  mount(el) {
    const ta = $('textarea', el),
      pv = $('.md', el);
    $$('[data-mdtab]', el).forEach(
      b =>
        (b.onclick = () => {
          const p = b.dataset.mdtab === 'p';
          $$('[data-mdtab]', el).forEach(x => x.classList.toggle('on', x === b));
          ta.classList.toggle('hidden', p);
          pv.classList.toggle('hidden', !p);
          if (p) pv.innerHTML = renderMarkdown(ta.value) || `<span class="faint">${t('Nothing to preview')}</span>`;
        }),
    );
  },
  read: el => $('textarea', el).value,
};
