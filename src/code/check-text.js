/* The results of the checks in words */
const CK_ICON = { ok: 'check', look: 'eye', bad: 'x', none: 'alert' };

const ckMemberText = m => (m.ctor ? t('the constructor {c}()', { c: m.n }) : `${m.n}()`);

const CK_NEAR = {
  printed: () => t('right value, but printed instead of returned'),
  returned: () => t('right value, but returned instead of printed'),
  type: () => t('right value, but another type'),
  text: () => t('same content, written differently'),
  digits: () => t('same value, rounded differently'),
};

const CK_USE_TEXT = {
  loop: () => t('any loop'),
  while: () => 'while',
  for: () => 'for',
  do: () => 'do … while',
  if: () => 'if',
  switch: () => 'switch',
  array: () => t('array'),
  '%': () => '% (modulo)',
  Math: () => 'Math.…',
  recursion: () => t('calls itself'),
};

const ckErrList = errs => (errs || []).slice(0, 2).map(jvErrText).join(' · ');

/* one case: what happened, in one line ('' = right) */
function ckCaseText(c) {
  if (c.need) return t('{x} is not used', { x: CK_USE_TEXT[c.need]() });
  if (c.not) return t('{x} is used', { x: CK_USE_TEXT[c.not]() });
  if (c.issues) return c.issues.join(' · ');
  const text = {
    pass: () => '',
    near: () => CK_NEAR[c.why]?.() || '',
    name: () => t('works, under another name: {n}', { n: (c.used || []).join(', ') }),
    repair: () => t('works as soon as the missing “;” is there'),
    random: () => t('works with chance: compare it yourself'),
    hand: () => (c.err ? jvErrText(c.err) : t('the planner does not know “{x}”', { x: c.what })),
    broken: () => t('does not compile: {e}', { e: ckErrList(c.errs) }),
    fail: () => t('other result'),
    crash: () => t('stops with {e}', { e: jvCrashText(c) }),
    loop: () => (c.deep ? t('calls itself without end') : t('does not come to an end')),
    call: () => jvErrText(c.err),
    missing: () => (c.err ? jvErrText(c.err) : t('is missing')),
  }[c.st];
  return text ? text() : '';
} // prettier-ignore

/* the whole check in one line */
function ckText(res) {
  if (res.got) return skText(res); // Scratch
  if (res.st === 'pass') return t('right');
  if (res.st === 'sol') return t('The solution has a problem with this check');
  if (res.unread) return t('The code could not be read completely: look at it yourself');
  if (res.st === 'follow')
    return res.cause
      ? t('right by itself, the mistake is in {m}', { m: ckMemberText(res.cause) })
      : t('right by itself, the mistake is somewhere else');
  const bad = res.cases.filter(c => c.st !== 'pass'),
    first = bad.find(c => c.st === res.st) || bad[0];
  if (!first) return res.what || '';
  const n = res.cases.length > 1 && bad.length < res.cases.length ? ` (${t('{n} of {m} right', { n: res.cases.length - bad.length, m: res.cases.length })})` : ''; // prettier-ignore
  return ckCaseText(first) + n;
}

/* why the solution cannot be used for a check */
function ckProblemText(p) {
  if (p.empty) return t('Write a call, e.g. new Rectangle(3, 4).surface()');
  if (p.silent) return t('Nothing comes out here. Add a call that returns or prints something.');
  if (p.st) return `${p.text ? p.text.split('\n').pop() + ' → ' : ''}${ckCaseText(p)}`;
  if (p.err) return jvErrText(p.err);
  return t('the planner does not know “{x}”', { x: p.what });
}

/* a mistake that was put into the solution on purpose and that the check does not notice */
const ckMissedText = m =>
  m.from ? t('line {n}: {a} instead of {b}', { n: m.line, a: m.to, b: m.from }) : t('line {n} left out', { n: m.line });

/* the name of a check, or what it does when it has none */
function ckCheckTitle(r, c) {
  if (c.title) return c.title;
  if (c.kind === 'stage') return skTitle(c);
  const about = ckMember(c.about);
  if (about) return `${about.n}()`;
  if (c.kind === 'has' && c.cls) return c.what === 'attrs' ? t('Attributes of {c}', { c: c.cls }) : c.what === 'methods' ? t('Methods of {c}', { c: c.cls }) : c.what;
  const uses = [...(c.need || []).map(k => CK_USE_TEXT[k]()), ...(c.not || []).map(k => t('without {x}', { x: CK_USE_TEXT[k]() }))];
  return uses.join(', ') || t('Check {n}', { n: r.checks.findIndex(x => x.id === c.id) + 1 });
} // prettier-ignore

/* the calls and results of all students as a table for Excel */
function ckRows(r) {
  const head = [
    t('Student'),
    ...r.checks.map(c => ckCheckTitle(r, c)),
    t('Right'),
    t('Points, more or less'),
    t('at least'),
    t('at most'),
    t('Out of'),
  ];
  return [
    head,
    ...CR.projects.map(p => {
      const res = r.checks.map(c => ckResult(r, p, c)),
        e = ckEstimate(r, p);
      return [
        projName(r, p),
        ...res.map(x => (x ? (x.st === 'pass' ? '✓' : ckText(x)) : '')),
        res.filter(x => x?.st === 'pass').length,
        ...(e ? [e.points, e.low, e.high, e.max] : ['', '', '', '']),
      ];
    }),
  ];
}
