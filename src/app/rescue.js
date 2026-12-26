/* The stored data cannot be read at the start: nothing is overwritten, the teacher chooses what happens */
function bootRescue(err, st) {
  console.error('start', err);
  S = null;
  LANG_OVERRIDE = LANGUAGES.find(l => l === (st?.settings?.language || navigator.language?.slice(0, 2))) || null;
  document.body.innerHTML = `<div class="rescue"><h1>${esc(APP_NAME)}</h1>
    <p><strong>${t('Your data could not be opened.')}</strong> ${t('Nothing was deleted or overwritten.')}</p>
    <p class="mono">${esc(errMsg(err))}</p>
    <div class="row wrap"><button class="btn primary" data-r="again">${t('Try again')}</button>${st ? `<button class="btn" data-r="save">${icon('download', 'sm')}${t('Download the data as a file')}</button>` : ''}</div>
    <div data-old></div></div>`;
  $('[data-r=again]').onclick = () => location.reload();
  if (st) $('[data-r=save]').onclick = () => rescueDownload(st);
  rescueVersions(st).catch(e => console.warn('versions', e));
}

function rescueDownload(st) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ app: 'ifen-planner', version: 7, exported: new Date().toISOString(), state: st, files: {} })], {
      type: 'application/json',
    }),
  );
  a.download = `planner-backup-${new Date().toISOString().slice(0, 10)}-nofiles.json`;
  a.click();
}

/* the versions of the last days; the data that does not open is kept as a version too */
async function rescueVersions(st) {
  const list = (await store.get('kv', 'snapIndex')) || [];
  if (!list.length) return;
  $('[data-old]').innerHTML =
    `<p>${t('Or go back to a saved version:')}</p><div class="list">${list.map((v, i) => `<button class="list-row" data-v="${i}">${icon('clock', 'sm')}<span class="grow">${esc(new Date(v.at).toLocaleString())}</span><span class="faint">${esc(v.lessons)} · ${esc(v.students)}</span></button>`).join('')}</div>`;
  $$('[data-v]').forEach(
    b =>
      (b.onclick = async () => {
        const json = await store.get('kv', list[+b.dataset.v].key);
        if (!json) return b.remove();
        if (st) {
          const key = 'snap:broken:' + Date.now();
          await store.put('kv', key, JSON.stringify(st));
          list.push({ key, day: '', at: new Date().toISOString(), size: 0, label: t('could not be opened'), lessons: 0, students: 0, exams: 0, fileIds: (st.files || []).map(f => f?.id) }); // prettier-ignore
          await store.put('kv', 'snapIndex', list);
        }
        await store.put('kv', 'state', JSON.parse(json));
        location.reload();
      }),
  );
}
