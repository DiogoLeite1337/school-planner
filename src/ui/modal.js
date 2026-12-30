/* Dialogs: modal(), confirmBox(), promptBox() */
const modalStack = [];

function modal({
  title = '',
  sub = '',
  body = '',
  foot = '',
  size = '',
  sticky = false,
  onClose,
  className = '',
  headExtra = '',
  top = false,
  guard = null,
  onDiscard = null,
} = {}) {
  if (size === 'md') size = ''; /* medium is the default width — the class “md” is the Markdown style and would restyle the dialog */
  const before = document.activeElement;
  const ov = document.createElement('div');
  ov.className = 'overlay' + (top ? ' top' : '');
  ov.innerHTML = `<div class="modal ${size} ${className}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    ${title ? `<div class="modal-head"><div class="grow"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div>${headExtra}<button type="button" class="icon-btn" data-close aria-label="${t('Close')}">${icon('x')}</button></div>` : ''}
    <div class="modal-body">${typeof body === 'string' ? body : ''}</div>
    ${foot ? `<div class="modal-foot">${foot}</div>` : ''}</div>`;
  if (body instanceof Node) $('.modal-body', ov).appendChild(body);
  nameControls(ov);
  clearToasts();
  document.body.appendChild(ov);
  document.body.style.overflow = 'hidden';
  lockPage(true);
  const api = { root: ov, el: $('.modal', ov), body: $('.modal-body', ov), close, guard };
  function close(reason) {
    if (!ov.isConnected) {
      const i = modalStack.indexOf(api);
      if (i >= 0) {
        modalStack.splice(i, 1);
        onClose && onClose(reason);
      }
      syncModals();
      return;
    }
    if (guard && ['x', 'esc', 'backdrop', 'cancel'].includes(reason) && guard()) {
      if (api._asking) return;
      api._asking = true;
      confirmBox(t('You have unsaved changes. Close without saving?'), { title: t('Discard changes?'), ok: t('Discard') }).then(ok => {
        api._asking = false;
        if (ok) {
          onDiscard && onDiscard();
          guard = null;
          close(reason);
        }
      });
      return;
    }
    ov.remove();
    const i = modalStack.indexOf(api);
    if (i >= 0) modalStack.splice(i, 1);
    syncModals();
    /* with a keyboard: back to where one was (on a phone it would open the keyboard) */
    if (!modalStack.length && before?.isConnected && before !== document.body && !TOUCH.coarse.matches)
      before.focus({ preventScroll: true });
    onClose && onClose(reason);
  }
  // closes only when the press starts and ends on the dim area (a text selection or scroll that ends there does not)
  let downOnOv = false;
  ov.addEventListener('pointerdown', e => {
    downOnOv = e.target === ov;
  });
  ov.addEventListener('click', e => {
    if (e.target === ov && downOnOv && !sticky) close('backdrop');
    downOnOv = false;
  });
  $$('[data-close]', ov).forEach(b => (b.onclick = () => close('x')));
  modalStack.push(api);
  if (typeof layerOpened === 'function') layerOpened();
  setTimeout(() => {
    if ($('.modal', ov)?.contains(document.activeElement) && document.activeElement.matches('input,textarea,select,[contenteditable]'))
      return;
    /* already typing */ const f =
      $('[autofocus]', ov) ||
      (window.matchMedia('(hover:hover)').matches
        ? $('input:not([type=hidden]):not([type=checkbox]):not([type=file]),textarea,select', $('.modal-body', ov))
        : null);
    f && f.focus();
  }, 40);
  return api;
}

/* A modal whose overlay was removed without close() (e.g. the page was rebuilt) must not keep the page locked:
   that left the page unscrollable and disabled shortcuts and drag & drop until a reload. */
/* while a dialog is open the page behind it can be reached neither with Tab nor with a screen reader */
function lockPage(on) {
  const app = $('#app');
  if (app && app.inert !== on) app.inert = on;
}

function syncModals() {
  for (let i = modalStack.length - 1; i >= 0; i--) if (!modalStack[i].root.isConnected) modalStack.splice(i, 1);
  const locked = modalStack.length > 0 || !!document.querySelector('.overlay');
  document.body.style.overflow = locked ? 'hidden' : '';
  lockPage(locked);
}

new MutationObserver(() => {
  if (document.body.style.overflow === 'hidden' || modalStack.length) syncModals();
}).observe(document.body, { childList: true });

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalStack.length) {
    syncModals();
    if (!modalStack.length) return;
    const top = modalStack[modalStack.length - 1];
    top.close('esc');
    e.preventDefault();
  }
});

/* the cursor goes there when the window is open, unless somebody is typing in it already */
const focusSoon = (m, find) =>
  setTimeout(() => {
    if (!m.root.contains(document.activeElement) || !document.activeElement.matches('input,textarea,select')) find()?.focus();
  }, 60);

function confirmBox(msg, { title = t('Are you sure?'), ok = t('Delete'), danger = true } = {}) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title,
      size: 'sm',
      body: `<p style="margin:0;color:var(--text-2)">${esc(msg)}</p>`,
      foot: `<span class="spacer"></span><button class="btn" data-no>${t('Cancel')}</button><button class="btn ${danger ? 'danger solid' : 'primary'}" data-yes>${esc(ok)}</button>`,
      onClose: () => {
        if (!done) res(false);
      },
    });
    $('[data-no]', m.root).onclick = () => {
      done = true;
      m.close();
      res(false);
    };
    $('[data-yes]', m.root).onclick = () => {
      done = true;
      m.close();
      res(true);
    };
    setTimeout(() => $('[data-yes]', m.root).focus(), 50);
  });
}

function promptBox(label, value = '', { title = '', ok = t('Save'), type = 'text', ph = '' } = {}) {
  return new Promise(res => {
    let done = false;
    const m = modal({
      title: title || label,
      size: 'sm',
      body: `<div class="field">${title ? `<label>${esc(label)}</label>` : ''}<input type="${type}" value="${esc(value)}" aria-label="${esc(label)}" ${ph ? `placeholder="${esc(ph)}"` : ''} autofocus></div>`,
      foot: `<span class="spacer"></span><button class="btn" data-no>${t('Cancel')}</button><button class="btn primary" data-yes>${esc(ok)}</button>`,
      onClose: () => {
        if (!done) res(null);
      },
    });
    const inp = $('input', m.root);
    const yes = () => {
      done = true;
      const v = inp.value;
      m.close();
      res(v);
    };
    inp.onkeydown = e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        yes();
      }
    };
    $('[data-no]', m.root).onclick = () => {
      done = true;
      m.close();
      res(null);
    };
    $('[data-yes]', m.root).onclick = yes;
  });
}
