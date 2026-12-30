/* Preview and editing of text: Markdown, LaTeX, JSON, HTML, code, plain text */
VIEWERS.text = async w => {
  const { f, k, ext, m, bar, vb, setBar } = w;
  let text = await blobText(w.blob);
  let editing = !!w.opts.edit;
  let mode = 'view';
  w.unsaved = () => editing && !!$('textarea', vb) && $('textarea', vb).value !== text;
  const isHtml = ['html', 'htm'].includes(ext),
    isTex = ['tex', 'latex', 'sty', 'cls'].includes(ext) && ext !== 'sty' && ext !== 'cls',
    isJson = ext === 'json';
  let jsonRep = null;
  if (isJson) {
    try {
      jsonRep = reportFromJson(JSON.parse(text));
    } catch {}
  }
  const draw = () => {
    setBar(
      `${editing ? `<button class="btn sm primary" data-save>${icon('save', 'sm')}${t('Save')}</button><button class="btn sm" data-cancel>${t('Cancel')}</button>${TOUCH_ONLY ? '' : '<span class="faint" style="font-size:12px">Ctrl+S</span>'}` : w.opts.look ? '' : `<button class="btn sm" data-edit>${icon('edit', 'sm')}${t('Edit')}</button>`}${isHtml && !editing ? `<div class="seg"><button class="${mode === 'view' ? 'on' : ''}" data-mode="view">${t('Preview')}</button><button class="${mode === 'run' ? 'on' : ''}" data-mode="run">${t('Run scripts')}</button><button class="${mode === 'src' ? 'on' : ''}" data-mode="src">${t('Source')}</button></div>` : ''}${(isTex || isJson || k === 'md') && !editing ? `<div class="seg"><button class="${mode !== 'src' ? 'on' : ''}" data-mode="view">${t('Preview')}</button><button class="${mode === 'src' ? 'on' : ''}" data-mode="src">${t('Source')}</button></div>` : ''}<span class="grow"></span>${k === 'md' && !editing ? `<button class="btn sm" data-plan>${icon('map', 'sm')}${t('Use as year plan')}</button><button class="btn sm" data-note>${icon('note', 'sm')}${t('Save as note')}</button>` : ''}${(isTex || k === 'md' || jsonRep) && !editing ? `<button class="btn sm" data-print title="${t('Print / save as PDF')}">${icon('print', 'sm')}PDF</button>` : ''}${jsonRep && !editing ? `<button class="btn sm" data-rexp>${icon('download', 'sm')}${t('Export')}</button>` : ''}<span class="faint" style="font-size:12px">${text.split('\n').length} ${t('lines')}</span>${ext === 'java' && !editing ? `<button class="btn sm" data-uml-of>${icon('grid', 'sm')}UML</button><button class="btn sm" data-open-cr>${icon('code', 'sm')}${t('Code review')}</button>` : ''}`,
    );
    if (editing) {
      vb.innerHTML = `<textarea class="code-edit" spellcheck="${k === 'md' || k === 'text'}">${esc(text)}</textarea>`;
      const ta = $('textarea', vb);
      ta.focus();
      ta.addEventListener('keydown', e => {
        if (e.key === 'Tab') {
          e.preventDefault();
          const s = ta.selectionStart;
          ta.setRangeText('    ', s, ta.selectionEnd, 'end');
        }
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
          e.preventDefault();
          $('[data-save]', bar).click();
        }
      });
    } else if (k === 'md' && mode !== 'src')
      vb.innerHTML = `<div class="md" style="padding:24px clamp(16px,4vw,48px);max-width:900px;margin:0 auto">${renderMarkdown(text)}</div>`;
    else if (isTex && mode !== 'src') {
      vb.innerHTML = `<div class="empty">${t('Loading…')}</div>`;
      texToHtml(text).then(r => {
        if (mode !== 'src' && !editing)
          vb.innerHTML = `<div class="md tex-doc" style="padding:24px clamp(16px,4vw,48px);max-width:900px;margin:0 auto">${r.html}${r.questions ? `<div class="callout mt-16">${icon('flag', 'sm')}<div>${t('{q} questions · {p} points', { q: r.questions, p: r.points })}</div></div>` : ''}</div>`;
      });
    } else if (isJson && mode !== 'src') {
      let d = null;
      try {
        d = JSON.parse(text);
      } catch (e) {
        vb.innerHTML = `<div class="callout danger" style="margin:16px">${icon('alert', 'sm')}<div>${t('Not valid JSON')}: ${esc(errMsg(e))}</div></div>`;
      }
      if (d)
        vb.innerHTML = jsonRep
          ? `<div style="padding:20px"><style>${REPORT_CSS.replace(/body\{[^}]*\}/, '')}</style>${reportHtml(jsonRep)}</div>`
          : `<div class="json-tree" style="padding:16px 20px">${jsonTree(d)}</div>`;
    } else if (isHtml && mode === 'run') runHtml(vb, text);
    else if (isHtml && mode !== 'src') vb.innerHTML = `<iframe sandbox srcdoc="${esc(text)}" title="${t('Preview')}"></iframe>`;
    else vb.innerHTML = codeView(text, ext);
    const ed = $('[data-edit]', bar);
    if (ed)
      ed.onclick = () => {
        editing = true;
        draw();
      };
    const cc = $('[data-cancel]', bar);
    if (cc)
      cc.onclick = () => {
        editing = false;
        draw();
      };
    const sv = $('[data-save]', bar);
    if (sv)
      sv.onclick = async () => {
        text = $('textarea', vb).value;
        const nb = new Blob([text], { type: f.type || guessMime(f.name) });
        await store.put('files', f.id, nb);
        w.blob = nb;
        URL.revokeObjectURL(w.url);
        w.url = URL.createObjectURL(nb);
        $$('a[download]', m.root).forEach(a => (a.href = w.url)); // Download gives the edited text
        f.size = nb.size;
        f.modified = new Date().toISOString();
        editing = false;
        commit();
        draw();
        toast(t('Saved'));
      };
    $$('[data-mode]', bar).forEach(
      b =>
        (b.onclick = () => {
          mode = b.dataset.mode;
          draw();
        }),
    );
    const um = $('[data-uml-of]', bar);
    if (um) um.onclick = () => openUmlOf(w.blob, f.name);
    const ocr = $('[data-open-cr]', bar);
    if (ocr)
      ocr.onclick = () => {
        m.close();
        newReviewFrom([new File([w.blob], f.name)], { classId: f.classId });
      };
    const pl = $('[data-plan]', bar);
    if (pl)
      pl.onclick = () => {
        m.close();
        importPlanFromText(text, f.name, f.id);
      };
    const pr = $('[data-print]', bar);
    if (pr)
      pr.onclick = async () => {
        if (jsonRep) return reportPrint(jsonRep);
        const html = isTex ? (await texToHtml(text)).html : renderMarkdown(text);
        printHtml(
          `${isTex ? '<style>' + (await katexCss()) + '</style>' : ''}<style>.tex-q{margin:14px 0 4px;font-weight:700;display:flex;justify-content:space-between}.tex-sol{border:1px dashed #999;padding:6px 10px;margin:6px 0}.tex-table td,.tex-table th{border:1px solid #ccc;padding:3px 6px}</style><div class="md">${html}</div>`,
          f.name,
        );
      };
    const rx = $('[data-rexp]', bar);
    if (rx) rx.onclick = e => reportMenu(e.currentTarget, () => jsonRep);
    const nt = $('[data-note]', bar);
    if (nt)
      nt.onclick = () => {
        S.notes.push({
          id: uid(),
          title: f.name.replace(/\.\w+$/, ''),
          text,
          classId: f.classId || '',
          studentId: '',
          importance: 'medium',
          pinned: false,
          created: new Date().toISOString(),
          updated: new Date().toISOString(),
        });
        commit();
        toast(t('Saved as a note'));
      };
  };
  draw();
};
VIEWERS.md = VIEWERS.code = VIEWERS.text;
