/* Status of a lesson; printing HTML */
const STATUS = () => [
  ['planned', t('Planned')],
  ['ready', t('Prepared')],
  ['done', t('Done')],
  ['cancelled', t('Cancelled')],
];

const statusBadge = st =>
  ({
    planned: `<span class="badge">${t('Planned')}</span>`,
    ready: `<span class="badge info">${t('Prepared')}</span>`,
    done: `<span class="badge ok">${t('Done')}</span>`,
    cancelled: `<span class="badge danger">${t('Cancelled')}</span>`,
    virtual: `<span class="badge outline">${t('Not planned')}</span>`,
  })[st] || '';

function printHtml(inner, title = 'Print') {
  const w = window.open('', '_blank');
  if (!w) {
    toast(t('Allow pop-ups to print'));
    return;
  }
  w.document.write(
    `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>body{font:13px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#111;margin:28px}h1{font-size:20px}h3{font-size:14px;margin:18px 0 6px;border-bottom:1px solid #ddd;padding-bottom:3px}table{border-collapse:collapse;width:100%;font-size:12px;margin:6px 0}th,td{border:1px solid #ccc;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f3f3f3}.num{text-align:right}.fail{color:#b91c1c;font-weight:600}.md p{margin:4px 0}@page{margin:14mm}</style></head><body>${inner}</body></html>`,
  );
  w.document.close();
  printSoon(w);
}

/* the print window of the browser; in the apps the page itself asks for it (platform/app-window.js) */
function printSoon(w) {
  if (!IS_APP) setTimeout(() => w.closed || w.print?.(), 350);
}
