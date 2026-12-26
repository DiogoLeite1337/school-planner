/* Short messages at the bottom, copying text */
function toast(msg, opts = {}) {
  let host = $('.toast-host');
  if (!host) {
    host = document.createElement('div');
    host.className = 'toast-host';
    document.body.appendChild(host);
  }
  if (opts.id) $$(`.toast[data-id="${opts.id}"]`, host).forEach(x => x.remove());
  /* the same message is not shown twice, and never a pile that covers the page */
  const shown = $$('.toast', host).filter(x => (x.firstChild.textContent === String(msg) ? x.remove() : true));
  shown.slice(0, Math.max(0, shown.length - (isMobile() ? 1 : 2))).forEach(x => x.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  if (opts.id) el.dataset.id = opts.id;
  if (opts.here) el.dataset.here = '1'; // is about this page: goes with it
  el.innerHTML = `<span>${esc(msg)}</span>${opts.action ? `<button type="button">${esc(opts.action)}</button>` : ''}`;
  host.appendChild(el);
  const kill = () => {
    el.style.opacity = '0';
    el.style.transition = 'opacity .2s';
    setTimeout(() => el.remove(), 200);
  };
  if (opts.action)
    $('button', el).onclick = () => {
      kill();
      opts.onAction && opts.onAction();
    };
  setTimeout(kill, opts.ms || (opts.action ? 6500 : 2600));
}

/* A window that opens starts clean: an older message would lie on its title (undo is also in the top bar) */
const clearToasts = () => $$('.toast').forEach(x => x.remove());

/* Copy text: the clipboard API (refused in some app windows), then the old copy command, then a box to copy from by hand */
async function copyText(txt, msg = t('Copied to clipboard')) {
  txt = String(txt ?? '');
  try {
    await navigator.clipboard.writeText(txt);
    toast(msg);
    return true;
  } catch {}
  try {
    const ta = document.createElement('textarea');
    ta.value = txt;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    if (ok) {
      toast(msg);
      return true;
    }
  } catch {}
  const m = modal({
    title: t('Copy'),
    size: 'sm',
    body: `<textarea readonly style="width:100%;min-height:160px">${esc(txt)}</textarea>`,
    foot: `<span class="spacer"></span><button class="btn primary" data-close>${t('Close')}</button>`,
  });
  const ta = $('textarea', m.root);
  ta.focus();
  ta.select();
  return false;
}
