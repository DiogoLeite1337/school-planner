/* Every control has a name. A button that shows only an icon gets one from the icon (or from the text that is left out on narrow screens), a field
   from its label, its column or its placeholder: as a tip under the mouse and for screen readers. Called after a page or a dialog was drawn;
   what already has a name is left alone. Test: tests/names.py */
const ICON_NAMES = () => ({
  plus: t('Add'),
  edit: t('Edit'),
  trash: t('Delete'),
  copy: t('Copy'),
  more: t('More'),
  print: t('Print'),
  download: t('Download'),
  upload: t('Upload'),
  search: t('Search'),
  x: t('Close'),
  check: t('Done'),
  checkcircle: t('Done'),
  circle: t('Done'),
  left: t('Previous'),
  right: t('Next'),
  up: t('Move up'),
  down: t('Move down'),
  info: t('More information'),
  eye: t('Open'),
  ext: t('Open'),
  refresh: t('Update now'),
  settings: t('Settings'),
  camera: t('Scan QR code'),
});

const plainText = el => (el?.textContent || '').replace(/\s+/g, ' ').trim();

function iconName(b, icons) {
  const kind = [...(b.querySelector('svg.i')?.classList || [])].find(c => c.startsWith('i-'));
  return icons[kind?.slice(2)] || '';
}

function fieldName(f) {
  const label = f.closest('.field')?.querySelector('label, .label');
  if (plainText(label)) return plainText(label);
  /* in a table: the row and the heading of the column */
  const td = f.closest('td'),
    table = td?.closest('table');
  if (table) {
    const head = plainText(table.tHead?.rows[0]?.cells[td.cellIndex]),
      row = plainText(td.parentElement.cells[0]).slice(0, 60);
    if (head || row) return [row, head].filter(Boolean).join(' · ');
  }
  if (f.placeholder && f.placeholder !== '·') return f.placeholder;
  if (f.type === 'file') return t('Choose files');
  const line = f
    .closest('.set-row, .safety-row, .list-row, .check-row, .row, .card')
    ?.querySelector('strong, .title, label, h3, .section-title');
  return plainText(line).slice(0, 80) || (f.tagName === 'SELECT' ? plainText(f.options[0]) : '');
}

function nameControls(root) {
  /* only what still needs a name is looked at: this runs after every drawing */
  let icons = null;
  for (const b of root.querySelectorAll(':is(button, a.btn, a.icon-btn):not([aria-label], [title])')) {
    if (b.textContent.trim()) continue;
    const name = iconName(b, (icons ||= ICON_NAMES()));
    if (name) {
      b.title = name;
      b.setAttribute('aria-label', name);
    }
  }
  /* buttons whose text is left out on a narrow screen (.hide-xs) */
  if (innerWidth <= 420)
    for (const x of root.querySelectorAll('.btn:not([aria-label]) > .hide-xs')) x.parentElement.setAttribute('aria-label', plainText(x));
  for (const f of root.querySelectorAll(':is(input:not([type=hidden]), select, textarea):not([aria-label], [aria-labelledby])')) {
    if (f.labels?.length && plainText(f.labels[0])) continue;
    const name = f.title || fieldName(f);
    if (name) f.setAttribute('aria-label', name);
  }
}
