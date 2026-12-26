/* Settings: the page. Every tab is a file of its own: SETTINGS.data = { html(), after(root) } */
const SET_TABS = () => [
  ['general', t('General'), 'settings'],
  ['bells', t('Calendar & bell times'), 'clock'],
  ['grading', t('Grading'), 'award'],
  ['templates', t('Documents'), 'file'],
  ['years', t('School years & holidays'), 'palm'],
  ['data', t('Data & backup'), 'database'],
];

const SETTINGS = {};

/* ---------- fields ---------- */
const setField = (label, inner, hint = '') =>
  `<div class="field">${label ? `<label>${label}</label>` : ''}${inner}${hint ? `<div class="hint">${hint}</div>` : ''}</div>`;
const setInp = (k, type = 'text', extra = '') =>
  `<input type="${type}" value="${esc(S.settings[k] ?? '')}" data-c="setVal" data-k="${k}" data-t="${type}" ${extra}>`;
/* presets + “Custom…”: any value can be typed in (scale = 100 → shown in %, stored as a ratio) */
const setCombo = (k, presets, { min = 0, max = 9999, step = 1, scale = 1, unit = '' } = {}) => {
  const cur = S.settings[k] == null || S.settings[k] === '' ? '' : Math.round(+S.settings[k] * scale * 1000) / 1000;
  const isPre = presets.some(([v]) => +v === +cur);
  return `<div class="combo"><select data-c="comboPick" data-k="${k}" data-scale="${scale}">${presets.map(([v, l]) => `<option value="${v}" ${isPre && +v === +cur ? 'selected' : ''}>${esc(l)}</option>`).join('')}<option value="__custom" ${isPre ? '' : 'selected'}>${t('Custom…')}</option></select><span class="combo-in" ${isPre ? 'hidden' : ''}><input type="number" min="${min}" max="${max}" step="${step}" value="${cur}" data-c="comboVal" data-k="${k}" data-scale="${scale}" aria-label="${t('Custom value')}">${unit ? `<span class="faint">${unit}</span>` : ''}</span></div>`;
};
const setSel = (k, opts) =>
  `<select data-c="setVal" data-k="${k}">${opts.map(([v, l]) => `<option value="${esc(v)}" ${String(S.settings[k]) === String(v) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;

PAGES.settings = {
  title: () => t('Settings'),
  render(root, [tab0]) {
    const tab = SET_TABS().some(x => x[0] === tab0) ? tab0 : 'general';
    const nav = `<div class="tabs">${SET_TABS()
      .map(([k, l, ic]) => `<a class="tab ${tab === k ? 'on' : ''}" href="#/settings/${k}">${icon(ic, 'sm')}${l}</a>`)
      .join('')}</div>`;
    root.innerHTML = nav + `<div class="set-page">${SETTINGS[tab].html()}</div>`;
    SETTINGS[tab].after?.(root);
  },
};

C.setVal = el => {
  const k = el.dataset.k;
  let v = el.value;
  if (
    el.dataset.t === 'number' ||
    ['period', 'gradeMax', 'gradeDecimals', 'passRatio', 'dayStart', 'dayEnd', 'reminderDays', 'pointStep'].includes(k)
  ) {
    v = +v || 0;
    if (el.min !== '' && el.min != null) v = Math.max(v, +el.min);
    if (el.max !== '' && el.max != null) v = Math.min(v, +el.max);
  }
  if (k === 'trainingLabel') renameTrainingClass(S.settings.trainingLabel, v);
  S.settings[k] = v;
  if (['language', 'trainingLabel'].includes(k)) rebuildShell();
  applyTheme();
  commit();
};

C.comboPick = el => {
  const box = el.closest('.combo'),
    inn = $('.combo-in', box);
  if (el.value === '__custom') {
    inn.hidden = false;
    const i = $('input', inn);
    i.focus();
    i.select?.();
    return;
  }
  inn.hidden = true;
  S.settings[el.dataset.k] = +el.value / (+el.dataset.scale || 1);
  applyTheme();
  commit();
};

C.comboVal = el => {
  const v = parseFloat(String(el.value).replace(',', '.'));
  if (!(v > 0)) {
    toast(t('Enter a number greater than 0.'));
    return;
  }
  const mn = +el.min || 0,
    mx = +el.max || Infinity;
  S.settings[el.dataset.k] = clamp(v, mn, mx) / (+el.dataset.scale || 1);
  commit();
};

C.setCheck = el => {
  S.settings[el.dataset.k] = el.checked;
  if (el.dataset.k === 'abWeeks' && el.checked && !S.settings.abRef) S.settings.abRef = iso(startOfWeek(todayISO()));
  commit();
};
