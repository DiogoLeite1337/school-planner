/* How far a year plan is */
function planProgress(plan) {
  const items = plan.items || [];
  const today = todayISO();
  const dated = items.filter(i => i.date);
  const done = items.filter(i => i.done).length;
  const due = dated.filter(i => i.date < today).length;
  const behind = dated.filter(i => i.date < today && !i.done && i.kind !== 'off').length;
  const next = dated.filter(i => i.date >= today && !i.done).sort(by('date'))[0] || null;
  return {
    total: items.length,
    done,
    due,
    behind,
    next,
    pct: items.length ? Math.round((done / items.length) * 100) : 0,
    expectedPct: items.length ? Math.round((due / items.length) * 100) : 0,
  };
}
