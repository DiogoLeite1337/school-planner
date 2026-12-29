/* Links, print views and printing in the apps */
if (IS_APP) {
  document.documentElement.classList.add('is-app', IS_ANDROID ? 'is-android' : 'is-desktop-app');
  /* external links open in the system browser, not inside the app window */
  document.addEventListener(
    'click',
    e => {
      const a = e.target.closest?.('a[href]');
      if (!a) return;
      const href = a.getAttribute('href') || '';
      if (/^(https?:|mailto:|tel:)/i.test(href)) {
        e.preventDefault();
        P.openUrl(href);
      }
    },
    true,
  );
  /* print windows: collected and opened in the system browser */
  const _open = window.open.bind(window);
  window.open = (url, target, feat) => {
    if (!url || url === 'about:blank') {
      let buf = '';
      const title = () => (buf.match(/<title>([^<]*)<\/title>/i) || [])[1] || 'print';
      const doc = {
        write: s => {
          buf += s;
        },
        writeln: s => {
          buf += s + '\n';
        },
        close: () => {
          if (!IS_ANDROID) buf = buf.replace(/<\/body>/i, () => '<script>setTimeout(()=>print(),300)<\/script></body>');
          P.openHtml(buf, title()).catch(e => toast(t('Could not open the print view: {e}', { e: String(e) })));
        },
        open: () => {},
        body: null,
      };
      return { document: doc, focus() {}, print() {}, close() {}, addEventListener() {} };
    }
    if (/^(https?:|mailto:)/i.test(url)) {
      P.openUrl(url);
      return null;
    }
    return _open(url, target, feat);
  };
}

/* Android's WebView has no window.print(): the app opens the system's print screen (also “Save as PDF”) */
if (IS_ANDROID && window.SPAndroid?.print) {
  window.print = () => window.SPAndroid.print(document.title || 'School Planner');
  window.__spPrintFailed = e => toast(t('Could not open the print view: {e}', { e }));
}
