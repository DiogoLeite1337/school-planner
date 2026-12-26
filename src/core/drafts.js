/* Typed text survives a closed tab; undoable changes */
const DRAFTS_KEY = 'ifen-planner-drafts';

function getDrafts() {
  try {
    return JSON.parse(localStorage.getItem(DRAFTS_KEY) || '{}');
  } catch {
    return {};
  }
}

function getDraft(k) {
  return k ? getDrafts()[k] || null : null;
}

function setDraft(k, d) {
  if (!k) return;
  const all = getDrafts();
  if (d) all[k] = d;
  else delete all[k];
  try {
    localStorage.setItem(DRAFTS_KEY, JSON.stringify(all));
  } catch {}
}

function draftBanner(d) {
  return `<div class="callout warn mb-12" data-draft-banner>${icon('save', 'sm')}<div class="grow"><strong>${t('Unsaved changes found')}</strong><div>${t('Typed on {d} at {t} but not saved.', { d: fmtShort(dayOf(d.at)), t: new Date(d.at).toTimeString().slice(0, 5) })}</div></div><button type="button" class="btn sm primary" data-draft-restore>${t('Restore')}</button><button type="button" class="btn sm ghost" data-draft-discard>${t('Discard')}</button></div>`;
}

/* The window closes or the phone shows another app: a mark or a remark that is still being typed counts as entered (dialogs keep drafts) */
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'hidden' || !S) return;
  const field = document.activeElement;
  if (typingNow() && field.closest('#view')) field.dispatchEvent(new Event('change', { bubbles: true }));
  if (flags.dirty) persistNow();
});

/* an action with its message and an Undo button; the step also goes to the undo / redo buttons (history.js) */
function withUndo(label, fn) {
  syncStamp(); // what was changed before is a step of its own
  fn();
  commit();
  toastUndo(typeof label === 'function' ? label() : label);
}
