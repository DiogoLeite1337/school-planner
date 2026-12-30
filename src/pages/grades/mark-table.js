/* Tables for marks: the head stays in sight while the page scrolls, and the arrow keys move between the fields */

/* A table that is wider than the page scrolls sideways in its own box, so its head cannot stick to the page by itself (CSS).
   A copy of the head lies above the box, sticks below the top bar and follows the box sideways. */
let tableHead = null;

function keepHead(root) {
  const wrap = $('.table.gb', root)?.closest('.table-wrap');
  if (!wrap || ASIDE) return;
  const box = document.createElement('div'),
    copy = document.createElement('div');
  box.className = 'head-keep';
  copy.className = 'head-copy';
  copy.setAttribute('aria-hidden', 'true');
  copy.innerHTML = `<div><table class="table gb">${$('thead', wrap).outerHTML}</table></div>`;
  wrap.before(box);
  box.append(copy, wrap);
  tableHead = { wrap, copy };
  headFollow();
}

/* visible only while the real head is above the edge; the columns take over their widths */
function headFollow() {
  if (!tableHead) return;
  const { wrap, copy } = tableHead;
  if (!wrap.isConnected) return void (tableHead = null);
  const inner = copy.firstElementChild,
    r = wrap.getBoundingClientRect(),
    h = $('thead', wrap).offsetHeight,
    z = pageZoom();
  const top = parseFloat(getComputedStyle(copy).top) * z;
  const on = r.top < top && r.bottom > top + h * z * 2;
  copy.classList.toggle('on', on);
  if (!on) return;
  const from = $$('thead th', wrap),
    widths = from.map(x => x.getBoundingClientRect().width / z).join();
  if (copy._widths !== widths) {
    copy._widths = widths;
    $$('th', copy).forEach((x, i) => {
      x.style.width = x.style.minWidth = x.style.maxWidth = widths.split(',')[i] + 'px';
    });
    $('table', copy).style.width = $('table', wrap).offsetWidth + 'px';
  }
  if (inner.scrollLeft !== wrap.scrollLeft) inner.scrollLeft = wrap.scrollLeft;
}

document.addEventListener('scroll', headFollow, { passive: true, capture: true });
window.addEventListener('resize', headFollow);

/* Enter, ↑ ↓ = next or previous student; ← → = next or previous test, unless the cursor still moves inside the number */
function markKeys(ev, sel) {
  const inp = ev.target,
    side = { ArrowLeft: -1, ArrowRight: 1 }[ev.key],
    down = { Enter: 1, ArrowDown: 1, ArrowUp: -1 }[ev.key];
  if ((!side && !down) || ev.shiftKey || ev.ctrlKey || ev.altKey || ev.metaKey) return;
  if (side) {
    const all = inp.selectionStart === 0 && inp.selectionEnd === inp.value.length;
    if (!all && (inp.selectionStart !== inp.selectionEnd || inp.selectionStart !== (side > 0 ? inp.value.length : 0))) return;
  }
  ev.preventDefault();
  const list = side ? $$(sel, inp.closest('tr')) : $$(`${sel}[data-col="${inp.dataset.col}"]`, inp.closest('table'));
  const can = list.filter(x => !x.disabled);
  const next = can[can.indexOf(inp) + (side || down)];
  if (next) next.focus();
  else if (!side) inp.blur();
}
