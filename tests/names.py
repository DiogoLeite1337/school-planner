"""Every button and field says what it is, also the ones that show only an icon: on all pages and in the dialogs they open."""
from h import *
from sweep import PAGES

FIND = """()=>{const out=[],root=[...document.querySelectorAll('.overlay')].pop()||document,seen=e=>e.checkVisibility?e.checkVisibility():e.offsetParent;
 for(const e of root.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea')){if(!seen(e)||e.closest('.md'))continue;
  let n=e.getAttribute('aria-label')||e.title||[...(e.labels||[])].map(l=>l.textContent).join('');
  if(!n.trim()&&!/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName))n=e.innerText;
  if(!n.trim())out.push(e.outerHTML.replace(/<svg.*?<\\/svg>/gs,'◉').slice(0,140))}
 return out}"""

if __name__ == '__main__':
    bad = {}
    for mode in ('desktop', 'phone'):
        with app(mode, lang='de') as a:
            pg = a.pg
            pg.evaluate("window.open=()=>null;window.print=()=>{};HTMLInputElement.prototype.click=function(){};window.downloadBlob=async()=>{}")
            look = lambda where: [bad.setdefault(x[:70], (mode, where, x)) for x in pg.evaluate(FIND)]
            for p in PAGES:
                go(pg, p, 90)
                look(p)
                for n in pg.evaluate("[...new Set([...document.querySelectorAll('#view [data-a]')].map(e=>e.dataset.a))]") if mode == 'desktop' else []:
                    go(pg, p, 15)
                    pg.evaluate("n=>{const e=document.querySelector(`#view [data-a=${n}]`);if(e)e.click()}", n)
                    pg.wait_for_timeout(60)
                    if pg.evaluate('modalStack.length'):
                        look(f'{p} → {n}')
                    pg.evaluate("()=>{modalStack.slice().forEach(m=>m.close('x2'));closeMenu()}")
            if a.errors:
                bad['errors'] = (mode, '', str(a.errors[:4]))
    for v in bad.values():
        print('BAD ', *v)
    print('controls without a name:', len(bad))
    sys.exit(bool(bad))
