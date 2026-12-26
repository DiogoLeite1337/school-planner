/* Code review: the UML of a hand-in next to the UML of the solution; also for a single .umz or .java file */
const UML_TAB = '__uml';
let umlShow = 'stu'; // phone: which of the two

const hasUml = p => p.outline?.length > 0;

/* the classes of the files that count (Files…) */
function umlOutline(r, p) {
  const files = new Set(filesIn(r, p).map(f => f.path));
  return p.outline.filter(c => files.has(c.file));
}

const umlName = (r, p) => cpFileName(projName(r, p));

/* the tab in the review: drawn after the page is there, because the room decides about the arrangement */
function umlTabHtml(r, p) {
  const sol = CR.sol?.length,
    n = sol ? compareOutline(umlOutline(r, p), CR.sol).length : 0;
  const more = sol ? matchOutline(umlOutline(r, p), CR.sol) : null,
    extra = more ? more.extra.length + sum(more.classes.map(c => c.extra.size)) : 0;
  const state = !sol
    ? `<span class="faint grow">${t('Add your solution to compare the two.')}</span><button class="btn sm" data-a="crSolution">${icon('plus', 'sm')}${t('Add solution')}</button>`
    : n || extra
      ? `<div class="cr-legend uml-legend grow"><span><i class="uml-c-mod"></i>${t('different')}</span><span><i class="uml-c-miss"></i>${t('only in the solution')}</span><span><i class="uml-c-more"></i>${t('only at the student’s')}</span></div>`
      : `<div class="cr-issue ok grow uml-same">${icon('checkcircle', 'sm')}<span>${t('Same UML as the solution')}</span></div>`;
  const pick =
    sol && isMobile()
      ? `<div class="seg uml-pick">${[
          ['stu', t('Student')],
          ['sol', t('Solution')],
        ]
          .map(([k, l]) => `<button type="button" class="${umlShow === k ? 'on' : ''}" data-a="umlPick" data-v="${k}">${l}</button>`)
          .join('')}</div>`
      : '';
  return `<div class="uml-bar">${state}<span class="row gap-4">${isMobile() ? '' : `<button class="btn sm" data-a="umlBig">${icon('max', 'sm')}${t('Bigger')}</button>`}<button class="btn sm" data-a="umlPrint">${icon('print', 'sm')}${t('Print')}</button><button class="btn sm" data-a="umlSave">${icon('download', 'sm')}${t('Picture')}</button></span></div>${pick}<div data-uml></div>`;
}

const umlPane = (title, svg, cls = '') =>
  `<div class="uml-pane ${cls}">${title ? `<div class="uml-title">${title}</div>` : ''}<div class="uml-scroll">${svg}</div></div>`;

/* one or two drawings into a box, arranged for its width */
function umlDraw(box, outline, sol, { jump = false, one = '' } = {}) {
  const room = box.clientWidth - 24;
  if (!sol?.length) {
    box.innerHTML = umlPane('', umlDiagram(outline, { maxW: room, jump }));
    return;
  }
  const d = umlCompare(outline, sol, { maxW: one ? room : room / 2 - 18, jump });
  box.innerHTML = one
    ? umlPane('', one === 'sol' ? d.sol : d.stu)
    : `<div class="uml-two">${umlPane(t('Student'), d.stu)}${umlPane(t('Solution'), d.sol)}</div>`;
}

function umlTabDraw(root, r, p) {
  const box = $('[data-uml]', root);
  if (box) umlDraw(box, umlOutline(r, p), CR.sol, { jump: true, one: isMobile() ? umlShow : '' });
}

const umlProject = () => CR.projects.find(p => p.name === crSel);

A.umlPick = el => {
  const at = $('[data-uml] .uml-scroll')?.scrollLeft || 0;
  umlShow = el.dataset.v;
  rerender();
  $('[data-uml] .uml-scroll').scrollLeft = at; // the same place in the other drawing
};

/* a line of the diagram → the line in the code */
A.umlJump = el => {
  modalStack.slice().forEach(m => m.close('jump'));
  A.crJump(el);
};

A.umlBig = () => {
  const r = curReview(),
    p = umlProject();
  const m = modal({
    title: esc(projName(r, p)),
    sub: t('UML class diagram'),
    size: 'xl',
    className: 'uml-modal',
    body: '<div data-uml></div>',
  });
  umlDraw($('[data-uml]', m.root), umlOutline(r, p), CR.sol, { jump: true });
};

const umlPrintHtml = (title, parts) =>
  `<style>svg{min-width:0!important;max-width:100%;height:auto;break-inside:avoid}h3{break-after:avoid}</style><h1>${esc(title)}</h1>${parts.map(([l, svg]) => `${l ? `<h3>${esc(l)}</h3>` : ''}${svg}`).join('')}`;

A.umlPrint = () => {
  const r = curReview(),
    p = umlProject(),
    outline = umlOutline(r, p);
  const d = CR.sol?.length ? umlCompare(outline, CR.sol, { maxW: 700 }) : { stu: umlDiagram(outline, { maxW: 700 }) };
  printHtml(
    umlPrintHtml(`${projName(r, p)} · ${r.title}`, [[d.sol ? t('Student') : '', d.stu], ...(d.sol ? [[t('Solution'), d.sol]] : [])]),
    'UML ' + umlName(r, p),
  );
};

const umlSavePng = async (outline, name) => downloadBlob(await umlPng(umlDiagram(outline, { maxW: 700 })), name + '.png');

A.umlSave = el => {
  const r = curReview(),
    p = umlProject();
  const mine = () => umlSavePng(umlOutline(r, p), 'UML ' + umlName(r, p));
  if (!CR.sol?.length) return mine();
  popMenu(el, [
    { label: t('UML of {n}', { n: projName(r, p) }), icon: 'user', act: mine },
    { label: t('UML of the solution'), icon: 'checkcircle', act: () => umlSavePng(CR.sol, 'UML ' + cpFileName(t('Solution'))) },
  ]);
};

/* ---------- a file in Files, for example the teacher's own project ---------- */
async function openUmlOf(blob, name) {
  const { projects } = await readProjects(blob, name),
    outline = projects.flatMap(p => projectOutline(p));
  if (!outline.length) return void toast(t('No Java classes found in this file.'));
  const base = cpFileName(name.replace(/\.[^.]+$/, ''));
  const m = modal({
    title: esc(base),
    sub: t('UML class diagram'),
    size: 'xl',
    className: 'uml-modal',
    body: '<div data-uml></div>',
    foot: `<span class="spacer"></span><button class="btn" data-print>${icon('print', 'sm')}${t('Print')}</button><button class="btn primary" data-png>${icon('download', 'sm')}${t('Picture')}</button>`,
  });
  umlDraw($('[data-uml]', m.root), outline, null);
  $('[data-print]', m.root).onclick = () => printHtml(umlPrintHtml(base, [['', umlDiagram(outline, { maxW: 700 })]]), 'UML ' + base);
  $('[data-png]', m.root).onclick = () => umlSavePng(outline, 'UML ' + base);
}
