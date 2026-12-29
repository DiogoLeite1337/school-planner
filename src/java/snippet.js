/* Java runner, step 9: a few lines of Java that use a program, and what comes out of them.

   “Rectangle r = new Rectangle(3, 4); r.surface()” → every value that stands alone and every line that is printed is noted. */

/* Splits test calls into cases that are run one by one: an empty line starts a new case, and when a part has only values
   (“new R(2).surface()” line by line) every line is a case. → [{ list, text }] or { errs } / { unsup } */
function jvCases(code) {
  const T = jvLex(code),
    cuts = [0];
  let deep = 0;
  T.forEach((t, i) => {
    if (t.t === 'op' && '({['.includes(t.v)) deep++;
    else if (t.t === 'op' && ')}]'.includes(t.v)) deep--;
    const b = T[i - 1];
    if (b && !deep && t.t !== 'eof' && t.l - b.l > 1) cuts.push(t.s);
  });
  const src = code.replace(/\r\n?/g, '\n'),
    out = [];
  try {
    for (let i = 0; i < cuts.length; i++) {
      const text = src.slice(cuts[i], cuts[i + 1]),
        list = jvParser(text).snippet();
      if (!list.length) continue;
      const alone =
        list.length > 1 &&
        list.every(s => s.k === 'expr' && !['asg', 'inc'].includes(s.e.k) && !(s.e.k === 'call' && s.e.n.startsWith('print')));
      const lines = text.split('\n');
      if (alone && new Set(list.map(s => s.l)).size === list.length)
        list.forEach((s, k) =>
          out.push({
            list: [s],
            text: lines
              .slice(s.l - 1, list[k + 1] ? list[k + 1].l - 1 : lines.length)
              .join('\n')
              .trim(),
          }),
        );
      else out.push({ list, text: text.trim() });
    }
  } catch (e) {
    if (e instanceof JvFail) return { errs: [e] };
    if (e instanceof JvUnsup) return { unsup: e };
    throw e;
  }
  return out;
}

/* → { run() } or { errs, unsup } when these lines do not fit to the program.
   alias: names of the solution → names of the student (jvAlias) */
function jvSnippet(project, code, alias = null) {
  let list;
  try {
    list = typeof code === 'string' ? jvParser(code).snippet() : code;
  } catch (e) {
    if (e instanceof JvFail) return { errs: [e], syntax: true };
    if (e instanceof JvUnsup) return { unsup: e };
    throw e;
  }
  const cx = new JvCx(project, { stat: true, free: true, alias });
  cx.see = (n, s) => {
    const ty = n.ty,
      text = ty === JV_T.null ? () => 'null' : jvToText(ty),
      run = n.run;
    return {
      run: f => {
        const v = run(f);
        JVM.out.push({ k: 'val', v: text(v), ty: ty.id, line: s.l });
        return 0;
      },
      ok: true,
    };
  };
  let body;
  try {
    body = jvList(list, cx).run;
  } catch (e) {
    if (e instanceof JvUnsup) return { unsup: e };
    throw e;
  }
  if (cx.broken) return { errs: cx.errs, depends: !cx.errs.length };
  return { run: o => jvRun(body, cx.slots, o) };
}

let jvRunId = 0;

/* Runs it with a limit: → { state, out, … }
   state: 'ok' · 'crash' (exception) · 'loop' · 'deep' · 'broken' (a method that does not compile) · 'unsup'
   out: [{ k: 'out', v: printed text } | { k: 'val', v: value as text, ty }] */
function jvRun(body, slots, { limit = 2000000, seed = 1, hit = null } = {}) {
  Object.assign(JVM, { id: ++jvRunId, steps: 0, limit, depth: 0, out: [], size: 0, cells: 0, flags: { random: false, hash: false }, ret: undefined, seed, hit });
  const end = more => ({ out: JVM.out.map(o => (o.k === 'out' ? { k: 'out', v: o.v.join('') } : o)), steps: JVM.steps, flags: { ...JVM.flags }, ...more });
  try {
    body(new Array(slots));
    return end({ state: 'ok' });
  } catch (e) {
    if (e instanceof JvThrow) return end({ state: 'crash', type: e.type, msg: e.msg, line: e.line });
    if (e instanceof JvStop) return end({ ...e, state: e.kind });
    if (e instanceof RangeError) return end({ state: 'deep' });
    throw e;
  }
} // prettier-ignore
