/* Teacher training: forms, course codes, dates; the lists themselves are reference data (data/programmes.js) */
function formCodeOf(name) {
  const f = refData().forms.find(x => x.rx.test(name));
  return f ? f.code : '';
}

function ifenCodeInfo(code) {
  const m = refData().codes.find(([rx]) => rx.test(code || ''));
  if (m) return { mod: m[1], name: m[2] };
  const own = String(code || '').match(/^ES-(M\d)/i); // the module stands in the code itself
  return own
    ? { mod: own[1].toUpperCase(), name: own[1].toUpperCase() }
    : /^FC-/i.test(code || '')
      ? { mod: t('Choice'), name: t('Training of your choice') }
      : null;
}

/* the drop box of a module that closes nearest to this day; the calendar often closes a few days earlier */
function o2Window(mod, due) {
  let best = null,
    bd = 9;
  refData().windows.forEach(w => {
    if (w[0] !== mod) return;
    const d = Math.abs(daysBetween(w[1], due));
    if (d < bd) {
      bd = d;
      best = w;
    }
  });
  return best;
}
