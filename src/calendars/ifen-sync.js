/* MyIFEN: link and update */
function ifenTake(text) {
  const n = applyFrag(ifenFragment(text, 'MyIFEN'));
  S.settings.ifenSyncedAt = new Date().toISOString();
  commit();
  return n;
}

async function ifenUpdate() {
  const text = await calText(S.settings.ifenIcsUrl);
  calSeen('ifen', text);
  return ifenTake(text);
}

async function ifenSync({ quiet = false } = {}) {
  const url = S.settings.ifenIcsUrl;
  if (!url) {
    openIfenLinkForm();
    return;
  }
  try {
    const n = await calRun('ifen', quiet);
    toast(t('MyIFEN calendar updated: {a} new, {u} updated', { a: n.ifen + n.training, u: n.updated }));
  } catch (e) {
    if (quiet) return calFailed();
    modal({
      title: t('Update the MyIFEN calendar'),
      size: 'sm',
      body: `<p style="margin-top:0">${IS_APP ? esc(t('{c} could not be updated: {e}', { c: 'MyIFEN', e: errMsg(e) })) + ' ' + t('Check the link, or load the file by hand:') : t('Your browser does not allow the planner to read MyIFEN directly. Two clicks instead:')}</p>
      <ol style="padding-left:18px;line-height:1.7"><li>${t('Download your calendar file (.ics) — it opens in a new tab or lands in Downloads.')}</li><li>${t('Drop the file here or on the Import page. Events are updated, never duplicated.')}</li></ol>
      <div class="row wrap"><a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener">${icon('download', 'sm')}${t('Download .ics')}</a><a class="btn" href="${esc(url.replace(/^https?:/, 'webcal:'))}">${icon('calendar', 'sm')}${t('Subscribe in Outlook / phone')}</a></div>
      <label class="drop mt-12" data-dropzone style="display:block;text-align:center;padding:18px;border:2px dashed var(--border-strong);border-radius:12px;cursor:pointer">${icon('upload')}<div>${TOUCH_ONLY ? t('Tap to choose the .ics file') : t('Drop the .ics file here or click to choose it')}</div><input type="file" accept=".ics,text/calendar" hidden></label>`,
    });
    const m = modalStack[modalStack.length - 1];
    const dz = $('.drop', m.root);
    const inp = $('input', dz);
    const take = async f => {
      if (!f) return;
      const text = await blobText(f);
      const fr = ifenFragment(text, f.name);
      const n = applyFrag(fr);
      S.settings.ifenSyncedAt = new Date().toISOString();
      calError.set('ifen', '');
      commit();
      m.close();
      toast(t('MyIFEN calendar updated: {a} new, {u} updated', { a: n.ifen + n.training, u: n.updated }));
    };
    inp.onchange = () => take(inp.files[0]);
    fileDropZone(dz, fs => take(fs[0]), {
      onOver: v => {
        dz.style.borderColor = v ? 'var(--accent)' : '';
      },
    });
  }
}

function openIfenLinkForm() {
  formModal({
    title: t('Link your MyIFEN calendar'),
    size: 'sm',
    fields: [
      {
        k: 'url',
        label: t('Calendar link (.ics) from MyIFEN'),
        ph: 'https://ssl.education.lu/ifen/apps/calendar/mycalendar.ics?…',
        hint: t('MyIFEN → Calendar → export / subscribe. The link contains a personal key — it stays in this browser.'),
      },
    ],
    value: { url: S.settings.ifenIcsUrl || '' },
    onSave(d) {
      if (d.url.trim() !== S.settings.ifenIcsUrl) calBase.set('ifen', []);
      S.settings.ifenIcsUrl = d.url.trim();
      commit();
      setTimeout(() => ifenSync(), 50);
    },
  });
}

A.ifenSync = () => ifenSync();
A.ifenLink = () => openIfenLinkForm();
