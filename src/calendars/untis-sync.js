/* WebUntis: link and update */
function untisTake(text) {
  const n = applyFrag(untisFragment(text));
  commit();
  return n;
}

async function untisUpdate() {
  const text = await calText(S.settings.untisIcsUrl);
  calSeen('untis', text);
  return untisTake(text);
}

async function untisSync({ quiet = false } = {}) {
  const url = S.settings.untisIcsUrl;
  if (!url) {
    openUntisLinkForm();
    return;
  }
  const say = n =>
    toast(
      t('WebUntis timetable updated: {s} weekly lessons, {o} lessons that do not take place', {
        s: (n.slots || 0) + n.updated,
        o: n.off || 0,
      }),
    );
  const done = async text => {
    const n = applyFrag(untisFragment(text));
    calError.set('untis', '');
    commit();
    say(n);
  };
  try {
    say(await calRun('untis', quiet));
  } catch (e) {
    if (quiet) return calFailed();
    const m = modal({
      title: t('Update the WebUntis timetable'),
      size: 'sm',
      body: `<p style="margin-top:0">${IS_APP ? esc(t('{c} could not be updated: {e}', { c: 'WebUntis', e: errMsg(e) })) + ' ' + t('Check the link, or load the file by hand:') : t('Your browser does not allow the planner to read WebUntis directly. Two clicks instead:')}</p>
      <ol style="padding-left:18px;line-height:1.7"><li>${t('Download your calendar file (.ics) — it opens in a new tab or lands in Downloads.')}</li><li>${t('Drop the file here or on the Import page. Events are updated, never duplicated.')}</li></ol>
      <div class="row wrap"><a class="btn primary" href="${esc(url)}" target="_blank" rel="noopener">${icon('download', 'sm')}${t('Download .ics')}</a><a class="btn" href="${esc(url.replace(/^https?:/, 'webcal:'))}">${icon('calendar', 'sm')}${t('Subscribe in Outlook / phone')}</a></div>
      <label class="drop mt-12" data-dropzone style="display:block;text-align:center;padding:18px;border:2px dashed var(--border-strong);border-radius:12px;cursor:pointer">${icon('upload')}<div>${TOUCH_ONLY ? t('Tap to choose the .ics file') : t('Drop the .ics file here or click to choose it')}</div><input type="file" accept=".ics,text/calendar" hidden></label>`,
    });
    const dz = $('.drop', m.root);
    const inp = $('input', dz);
    const take = async f => {
      if (!f) return;
      await done(await blobText(f));
      m.close();
    };
    inp.onchange = () => take(inp.files[0]);
    fileDropZone(dz, fs => take(fs[0]), {
      onOver: v => {
        dz.style.borderColor = v ? 'var(--accent)' : '';
      },
    });
  }
}

function openUntisLinkForm() {
  formModal({
    title: t('Link your WebUntis timetable'),
    size: 'sm',
    fields: [
      {
        k: 'url',
        label: t('WebUntis calendar link (iCal export)'),
        ph: 'https://…webuntis.com/WebUntis/ical_export?…',
        hint: t('WebUntis → your timetable → share / iCal. The link contains a personal key — it stays in this browser.'),
      },
    ],
    value: { url: S.settings.untisIcsUrl || '' },
    onSave(d) {
      if (d.url.trim() !== S.settings.untisIcsUrl) calBase.set('untis', []);
      S.settings.untisIcsUrl = d.url.trim();
      commit();
      setTimeout(() => untisSync(), 50);
    },
  });
}

A.untisSync = () => untisSync();
A.untisLink = () => openUntisLinkForm();
