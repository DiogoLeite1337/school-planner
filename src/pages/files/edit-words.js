/* The text of a Word or Excel file, paragraph by paragraph, to be changed here; the look of the file stays */
const canEditWords = name => /\.(docx|xlsx|umz)$/i.test(name) || ['md', 'text', 'code'].includes(fileKind(name));

/* text files have an editor of their own */
async function openWords(fid) {
  const f = S.files.find(x => x.id === fid),
    blob = await getBlob(fid);
  if (!f || !blob) return void toast(t('File not found'));
  if (!/\.(docx|xlsx|umz)$/i.test(f.name)) return openViewer(fid, { edit: true });
  const p = await openParts(blob, f.name);
  if (!p?.parts.length) return void toast(t('No text found'));
  const cell = p.kind === 'xlsx';
  const m = modal({
    title: `<span class="row" style="min-width:0">${fileIcon(f.name)}<span class="ellipsis">${esc(f.name)}</span></span>`,
    size: 'xl',
    body: `<div class="words-bar"><input data-find placeholder="${t('Find')}" aria-label="${t('Find')}" autocomplete="off"><input data-with placeholder="${t('Replace with')}" aria-label="${t('Replace with')}" autocomplete="off"><button class="btn sm" data-swap>${t('Replace')}</button><span class="faint" data-n></span></div>
      <div class="words ${p.kind}">${p.parts
        .map((x, i) => (p.kind === 'zip' && !x.text.trim() ? '' : `${x.where && x.where !== p.parts[i - 1]?.where && !cell ? `<div class="words-where">${esc(x.where)}</div>` : ''}<label class="${x.head ? 'head' : ''} ${x.table ? 'in-table' : ''}">${cell ? `<span>${esc(x.where)}</span>` : ''}<textarea rows="1" data-i="${i}" spellcheck="false">${esc(x.text)}</textarea></label>`))
        .join('')}</div>`,
    foot: `<span class="faint grow hide-xs">${t('Bold, tables and pictures stay as they are.')}</span><button class="btn" data-close>${t('Cancel')}</button><button class="btn primary" data-ok>${t('Save')}</button>`,
    guard: () => changed().length > 0,
  }); // prettier-ignore
  const areas = $$('.words textarea', m.root),
    find = $('[data-find]', m.root),
    say = $('[data-n]', m.root);
  const changed = () => areas.filter(a => a.value !== p.parts[+a.dataset.i].text);
  const grow = a => {
    a.style.height = 'auto';
    a.style.height = a.scrollHeight + 'px';
  };
  if (!GROWS) {
    areas.forEach(grow);
    m.root.addEventListener('input', e => e.target.matches('.words textarea') && grow(e.target));
  }
  find.addEventListener('input', () => {
    const w = find.value;
    let n = 0;
    areas.forEach(a => {
      const k = w ? a.value.split(w).length - 1 : 0;
      n += k;
      a.parentElement.classList.toggle('hit', k > 0);
      a.parentElement.classList.toggle('dim', !!w && !k);
    });
    say.textContent = w ? n + '×' : '';
  });
  $('[data-swap]', m.root).onclick = () => {
    const w = find.value,
      to = $('[data-with]', m.root).value;
    if (!w) return find.focus();
    let n = 0;
    areas.forEach(a => {
      const list = a.value.split(w);
      if (list.length < 2) return;
      n += list.length - 1;
      a.value = list.join(to);
      if (!GROWS) grow(a);
    });
    say.textContent = t('{n} replaced', { n });
  };
  $('[data-ok]', m.root).onclick = async () => {
    const list = changed();
    list.forEach(a => p.set(+a.dataset.i, a.value));
    if (list.length) {
      await storeFile(f, await p.blob());
      commit();
      toast(t('Saved'));
    }
    m.close('ok');
  };
}

/* the button in the preview */
const wordsButton = w =>
  w.f.id && !w.opts.look ? `<button class="btn sm" data-words>${icon('edit', 'sm')}${t('Change the text')}</button>` : '';

function bindWords(w) {
  const b = $('[data-words]', w.bar);
  if (b)
    b.onclick = () => {
      w.m.close();
      openWords(w.f.id);
    };
}
