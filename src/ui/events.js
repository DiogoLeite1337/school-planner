/* Clicks and changes: data-a="name" calls A.name(el), data-c → C.name, data-i → I.name (core/registry.js) */

/* the text of any thrown value — some browsers reject with null or a plain string */
const errMsg = e => (e && (e.message || e.name)) || (e == null ? '' : String(e)) || t('Unknown error');

/* A failed action must never look like “nothing happened”: say so (at most every 8 s) and keep the details in the console. */
let _lastErrToast = 0;

function actionFailed(err, where = '') {
  const msg = String(err?.message || err || '');
  if (!msg || /ResizeObserver loop|AbortError|The user aborted/i.test(msg) || err?.name === 'AbortError') return;
  console.error('[School Planner]', where, err);
  if (Date.now() - _lastErrToast > 8000) {
    _lastErrToast = Date.now();
    try {
      toast(t('That did not work: {e}', { e: msg.slice(0, 120) }), { ms: 7000 });
    } catch {}
  }
}

window.addEventListener('error', e => actionFailed(e.error || e.message, 'error'));
window.addEventListener('unhandledrejection', e => actionFailed(e.reason, 'promise'));

/* run an action; a second tap while its first run is still busy (import, sync, install…) is ignored */
function runAction(fn, el, e, where) {
  if (el.dataset.busy) return;
  let r;
  try {
    r = fn(el, e);
  } catch (err) {
    actionFailed(err, where);
    return;
  }
  if (r && typeof r.then === 'function') {
    el.dataset.busy = '1';
    el.setAttribute('aria-busy', 'true');
    const free = () => {
      delete el.dataset.busy;
      el.removeAttribute('aria-busy');
    };
    const safety = setTimeout(free, 15000); // an action waiting on a dialog for long never leaves its button dead
    r.catch(err => actionFailed(err, where)).finally(() => {
      clearTimeout(safety);
      free();
      /* the field was changed once more meanwhile: its last value counts */
      const again = el._again;
      if (again) {
        el._again = null;
        runAction(fn, el, again, where);
      }
    });
  }
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  const field = e.target.closest('input,select,textarea,label');
  if (el && field && field !== el && el.contains(field)) return; // a field inside a row that opens something: the click is for the field
  if (!el || el.disabled) return;
  const fn = A[el.dataset.a];
  if (!fn) return;
  if (el.tagName === 'A' && el.getAttribute('href') === '#') e.preventDefault();
  runAction(fn, el, e, 'A.' + el.dataset.a);
});

document.addEventListener('change', e => {
  const el = e.target.closest('[data-c]');
  if (!el || !C[el.dataset.c]) return;
  if (el.dataset.busy) el._again = e;
  else runAction(C[el.dataset.c], el, e, 'C.' + el.dataset.c);
});

document.addEventListener('input', e => {
  const el = e.target.closest('[data-i]');
  if (el && I[el.dataset.i]) {
    try {
      I[el.dataset.i](el, e);
    } catch (err) {
      actionFailed(err, 'I.' + el.dataset.i);
    }
  }
});
