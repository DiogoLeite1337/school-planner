/* Code review: the code of one student, with comments, next to the solution when there is one */
function codeMain({ r, p, st, phone }) {
  const f = r.filters,
    hasSol = !!CR.solFiles?.length,
    checked = ckOn(r) && p.files.some(y => extOf(y.name) === 'java');
  const files = filesIn(r, p);
  const uml = crFile === UML_TAB && hasUml(p);
  const ckTab = crFile === CHECK_TAB && checked;
  if (!uml && !ckTab && !files.some(x => x.path === crFile)) crFile = '__all';
  const duo = hasSol && !!r.side && !uml && !ckTab;
  const shown = crFile === '__all' ? files : files.filter(x => x.path === crFile);
  const wrap = crWrap() || duo ? ' wrap' : '';
  const lineHtml = (fl, l, cls = '') =>
    `<div class="cr-ln ${cls}"${fl ? ` data-a="crLine" data-f="${esc(fl.path)}" data-n="${l.n}"` : ''}>${fl ? `<button class="cr-no" data-a="crLine" data-f="${esc(fl.path)}" data-n="${l.n}" title="${t('Comment on line {n}', { n: l.n })}">${l.n}</button>` : `<span class="cr-no">${l.n}</span>`}<code>${runsHtml(l.runs, fl ? `data-a="crLine" data-f="${esc(fl.path)}" data-n="${l.n}"` : '') || ' '}</code></div>`;
  const noteHtml = (fl, e, away) =>
    `<div class="cr-note" role="button" tabindex="0" data-a="crLine" data-f="${esc(fl.path)}" data-n="${e.n}"${e.id ? ` data-id="${e.id}"` : ''}>${icon('edit', 'sm')}<span>${away ? `<b>${t('Line {n}', { n: e.n })}:</b> ` : ''}${e.s ? `<q>${esc(crShort(e.s))}</q> ` : ''}${esc(e.note || '')}</span></div>`;
  const code = ckTab
    ? `<div data-cktab></div>${ckTryHtml(r)}`
    : uml
      ? umlTabHtml(r, p)
      : shown
          .map(fl => {
            const lines = fileLines(fl, f);
            const ents = crEntries(st, fl.path),
              wait = [...ents],
              has = new Set(ents.map(e => e.n));
            const own = l => lineHtml(fl, markedLine(fl, l, ents), has.has(l.n) ? 'has' : '');
            /* comments under line l; one on a line that a filter hides goes under the line before it */
            const notes = (l, next) => {
              let h = '';
              while (wait.length && wait[0].n < (next ? next.n : Infinity)) {
                const e = wait.shift();
                if (e.note || e.n !== l.n) h += noteHtml(fl, e, e.n !== l.n);
              }
              return h;
            };
            const sf = duo ? solutionFile(fl, p) : null;
            let body;
            if (sf) {
              const sl = fileLines(sf, f);
              const rows = diffRows(lines, sl, codeKeys(fl, lines), codeKeys(sf, sl));
              const pos = new Map(lines.map((l, i) => [l, i]));
              body = `<div class="duo-scroll"><div class="duo cr-duo">${rows.map(x => `<div class="${x.a ? x.ka && 'd-' + x.ka : 'd-gap'}">${x.a ? own(x.a) + notes(x.a, lines[pos.get(x.a) + 1]) : ''}</div><div class="${x.b ? x.kb && 'd-' + x.kb : 'd-gap'}">${x.b ? lineHtml(null, x.b) : ''}</div>`).join('')}</div></div>`;
            } else
              body =
                lines.map((l, i) => own(l) + notes(l, lines[i + 1])).join('') +
                (duo ? `<div class="faint" style="padding:8px 14px">${t('The solution has no file for this one.')}</div>` : '');
            return `<div class="cr-file ${sf ? 'duo-box' : ''}"><div class="cr-file-head">${fileIcon(fl.name, '')}<strong>${esc(fl.name)}</strong><span class="faint ellipsis grow">${esc(fl.path)}</span><span class="faint cr-count">${t('{n} lines', { n: fl.text.replace(/\n$/, '').split('\n').length })}</span></div>${sf ? duoHead(t('Student'), t('Solution')) : ''}<div class="cr-code${wrap}">${body}</div></div>`;
          })
          .join('') +
        (duo && crFile === '__all'
          ? (() => {
              const used = new Set(files.map(x => solutionFile(x, p)));
              const miss = CR.solFiles.filter(x => !used.has(x));
              return miss.length
                ? `<div class="cr-issue bad mb-12">${icon('alert', 'sm')}<span>${t('Only in the solution: {f}', { f: esc(miss.map(x => x.name).join(', ')) })}</span></div>`
                : '';
            })()
          : '');
  const tabs = `<div class="row wrap cr-tabrow"><div class="tabs cr-tabs grow">${files.length > 1 ? `<a class="tab ${crFile === '__all' ? 'on' : ''}" href="#" data-a="crFile" data-f="__all">${t('All files')}</a>` : ''}${files.map(x => `<a class="tab ${crFile === x.path || (files.length === 1 && !uml && !ckTab) ? 'on' : ''}" href="#" data-a="crFile" data-f="${esc(x.path)}">${esc(x.name)}${crEntries(st, x.path).length ? `<span class="badge warn">${crEntries(st, x.path).length}</span>` : ''}</a>`).join('')}${hasUml(p) ? `<a class="tab ${uml ? 'on' : ''}" href="#" data-a="crFile" data-f="${UML_TAB}">UML</a>` : ''}${checked ? `<a class="tab ${ckTab ? 'on' : ''}" href="#" data-a="crFile" data-f="${CHECK_TAB}">${t('Checks')} <span data-ckcount></span></a>` : ''}</div>${hasSol && !uml && !ckTab ? `<label class="check-row"><input type="checkbox" data-c="crSide" ${duo ? 'checked' : ''}> ${t('Solution side by side')}</label>` : ''}${phone || uml || ckTab ? '' : `<div class="seg cr-fs" role="group" aria-label="${t('Size of the code')}"><button type="button" data-a="codeFs" data-d="-1" title="${t('Smaller code')}" aria-label="${t('Smaller code')}">A−</button><button type="button" data-a="codeFs" data-d="1" title="${t('Bigger code')}" aria-label="${t('Bigger code')}">A+</button></div>`}</div>`;
  const legend = duo
    ? `<div class="cr-legend"><span><i style="background:color-mix(in srgb,var(--accent) 45%,transparent)"></i>${t('different')}</span><span><i style="background:color-mix(in srgb,var(--danger) 45%,transparent)"></i>${t('only in the solution')}</span><span><i style="background:color-mix(in srgb,var(--warn) 45%,transparent)"></i>${t('only at the student’s')}</span></div>`
    : '';
  return { html: tabs + legend + code, wide: duo, after: root => uml && umlTabDraw(root, r, p) };
}
