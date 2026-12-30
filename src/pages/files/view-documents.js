/* Preview of Word, PowerPoint and PDF files, pictures, sound, video and archives */
VIEWERS.doc = async w => {
  const { f, ext, blob, bar, vb, setBar } = w;
  if (ext !== 'docx') {
    vb.innerHTML = emptyState('file', t('Old Word format (.doc) cannot be previewed'), t('Download it, or save it as .docx in Word.'));
    return;
  }
  const mm = await loadLib('mammoth');
  const res = await mm.convertToHtml({ arrayBuffer: await blob.arrayBuffer() });
  vb.innerHTML = `<div class="docx-view md">${sanitizeHtml(res.value) || `<p class="faint">${t('Empty document')}</p>`}</div>`;
  setBar(
    `<span class="faint" style="font-size:12px">${t('Preview — layout may differ from Word.')}</span><span class="grow"></span>${wordsButton(w)}<button class="btn sm" data-print>${icon('print', 'sm')}${t('Print')}</button>`,
  );
  bindWords(w);
  $('[data-print]', bar).onclick = () => printHtml(`<div class="md">${sanitizeHtml(res.value)}</div>`, f.name);
};

VIEWERS.slides = async w => {
  const { ext, blob, vb, setBar } = w;
  if (ext !== 'pptx') return VIEWERS.other(w);
  const X = await loadLib('xlsx');
  const z = X.CFB.read(new Uint8Array(await blob.arrayBuffer()), { type: 'array' });
  const slides = z.FullPaths.map((p, i) => ({ p, i }))
    .filter(x => /ppt\/slides\/slide\d+\.xml$/i.test(x.p))
    .sort((a, b) => +a.p.match(/(\d+)\.xml$/)[1] - +b.p.match(/(\d+)\.xml$/)[1]);
  const dec = new TextDecoder();
  const html = slides
    .map((s, n) => {
      const xml = dec.decode(z.FileIndex[s.i].content);
      const paras = xml
        .split(/<\/a:p>/)
        .map(pp => [...pp.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map(mm => mm[1]).join(''))
        .filter(Boolean);
      const tmp = document.createElement('textarea');
      return `<div class="card pad mb-12"><div class="faint" style="font-size:11.5px;font-weight:700">${t('Slide')} ${n + 1}</div>${
        paras
          .map((p, i) => {
            tmp.innerHTML = p;
            return i === 0 ? `<h3 style="margin:6px 0">${esc(tmp.value)}</h3>` : `<div>${esc(tmp.value)}</div>`;
          })
          .join('') || `<span class="faint">—</span>`
      }</div>`;
    })
    .join('');
  vb.innerHTML = `<div style="padding:20px;max-width:860px;margin:0 auto">${html || emptyState('file', t('No text found'))}</div>`;
  setBar(
    `<span class="faint" style="font-size:12px">${t('Text outline of {n} slides — download to see the design.', { n: slides.length })}</span>`,
  );
};

VIEWERS.pdf = w => {
  const { f, url, vb, setBar } = w;
  if (navigator.pdfViewerEnabled === false) {
    // the Android app cannot draw PDFs itself: offer the file instead of a blank page
    vb.innerHTML = emptyState(
      'file',
      t('This device shows PDFs in its own PDF app'),
      t('Save the file, then open it from your downloads.'),
      `<a class="btn primary" href="${url}" download="${esc(f.name)}">${icon('download', 'sm')}${t('Save the PDF')}</a>`,
    );
    return;
  }
  vb.innerHTML = `<iframe src="${url}" title="${esc(f.name)}"></iframe>`;
  if (isMobile()) setBar(`<a class="btn sm" href="${url}" target="_blank" rel="noopener">${icon('ext', 'sm')}${t('Open full PDF')}</a>`);
};

VIEWERS.image = w => {
  const { f, url, vb } = w;
  vb.innerHTML = `<div style="display:grid;place-items:center;min-height:100%;padding:16px;background:var(--surface-2)"><img src="${url}" alt="${esc(f.name)}" style="max-height:78vh;border-radius:8px;box-shadow:var(--shadow)"></div>`;
};

VIEWERS.video = w => {
  w.vb.innerHTML = `<video src="${w.url}" controls style="width:100%;max-height:78vh;background:#000"></video>`;
};

VIEWERS.audio = w => {
  w.vb.innerHTML = `<div style="padding:40px"><audio src="${w.url}" controls style="width:100%"></audio></div>`;
};

VIEWERS.zip = async w => {
  const { f, ext, blob, m, bar, vb, setBar } = w;
  const ents = zipList(new Uint8Array(await blob.arrayBuffer())).filter(e => !e.dir && !isJunkPath(e.name));
  const isSb = ext === 'sb3' || ents.some(e => /\.sb3$/i.test(e.name));
  const isCode = ['umz'].includes(ext) || ents.some(e => /\.(umz|java)$/i.test(e.name));
  vb.innerHTML =
    ext === 'sb3'
      ? emptyState('grid', t('Scratch project'), t('Open it in the Scratch viewer to see the blocks.'))
      : `<div class="list">${ents.map((e, i) => `<button class="list-row" data-zi="${i}">${fileIcon(e.name.split('/').pop(), '')}<div class="grow"><div class="title ellipsis">${esc(e.name)}</div></div><span class="faint">${formatBytes(e.usize || 0)}</span></button>`).join('')}</div>`;
  setBar(
    `<span class="faint" style="font-size:12px">${ext === 'sb3' ? '' : t('{n} files in archive — click a text file to view it.', { n: ents.length })}</span><span class="grow"></span>${isSb ? `<button class="btn sm primary" data-open-sb>${icon('grid', 'sm')}${t('Open in Scratch viewer')}</button>` : ''}${ext === 'umz' ? `<button class="btn sm" data-uml-of>${icon('grid', 'sm')}UML</button>` : ''}${isCode ? `<button class="btn sm primary" data-open-cr>${icon('code', 'sm')}${t('Open in Code review')}</button>` : ''}`,
  );
  $$('[data-zi]', vb).forEach(
    b =>
      (b.onclick = async () => {
        const e = ents[+b.dataset.zi];
        const nm = e.name.split('/').pop();
        const txt = await zipText(e);
        modal({
          title: esc(nm),
          size: 'xl',
          body: `<div style="max-height:75vh;overflow:auto">${codeView(txt, extOf(nm))}</div>`,
        }).body.style.padding = '0';
      }),
  );
  const osb = $('[data-open-sb]', bar);
  if (osb)
    osb.onclick = () => {
      m.close();
      openScratchFile(f.id);
    };
  const um = $('[data-uml-of]', bar);
  if (um) um.onclick = () => openUmlOf(blob, f.name);
  const ocr = $('[data-open-cr]', bar);
  if (ocr)
    ocr.onclick = () => {
      m.close();
      newReviewFrom([new File([blob], f.name)], { classId: f.classId });
    };
};

/* any other kind of file: offer the download */
VIEWERS.other = w => {
  const { f, url, vb } = w;
  vb.innerHTML = emptyState(
    'file',
    t('No preview for this file type'),
    t('Download it to open it in its app.'),
    `<a class="btn primary" href="${url}" download="${esc(f.name)}">${icon('download', 'sm')}${t('Download')}</a>`,
  );
};
