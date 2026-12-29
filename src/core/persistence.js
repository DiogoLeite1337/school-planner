/* commit(): save, drop the caches, draw again */
const listeners = new Set();
let changeGen = 0; // counts commits: a save only clears “dirty” when nothing changed while it ran

function persistNow() {
  const gen = changeGen;
  flags.saving = true;
  updateSaveState();
  try {
    syncStamp();
  } catch (e) {
    console.warn('sync stamp', e);
  } // change times for merge sync (sync/merge.js)
  return saveNextToTabs()
    .then(() => {
      flags.saving = false;
      if (gen === changeGen) flags.dirty = false;
      else persist();
      flags.saveError = false;
      flags.lastSaved = new Date();
      updateSaveState();
      scheduleLinkedBackup();
      try {
        localStorage.setItem('sp-last-change', flags.lastSaved.toISOString());
      } catch {}
      try {
        bc?.postMessage({ type: 'saved', tab: TAB_ID });
      } catch {}
      maybeSnapshot().catch(() => {});
    })
    .catch(e => {
      console.error(e);
      flags.saving = false;
      flags.saveError = true;
      updateSaveState();
      toast(t('Could not save — storage may be full. Export a backup.'), { id: 'save-error' });
      setTimeout(() => flags.saveError && persist(), 20000); // perhaps it works again
    });
}

const persist = debounce(persistNow, 350);

function commit(opts = {}) {
  changeGen++;
  flags.dirty = true;
  updateSaveState();
  persist();
  listeners.forEach(fn => fn()); // first drop the cached counts and statistics, then draw — the other way round every badge was one change behind
  if (opts.render !== false) rerender();
}

function updateSaveState() {
  const el = $('#saveState');
  if (!el) return;
  el.classList.toggle('saving', flags.dirty || flags.saving);
  el.classList.toggle('error', flags.saveError);
  setText($('.label', el), flags.saveError ? t('Not saved') : flags.dirty || flags.saving ? t('Saving…') : t('All changes saved'));
  if (typeof updateSafetyDot === 'function') updateSafetyDot();
}

window.addEventListener('beforeunload', e => {
  const typing = modalStack.some(m => m.guard && m.guard());
  if (flags.dirty) persistNow();
  if (flags.dirty || typing) {
    e.preventDefault();
    e.returnValue = '';
  }
});
