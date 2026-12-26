"""Typed text is never read as HTML: every text of the data gets <u class=xx>, a quote and an &, then all pages and their dialogs are opened.
python hostile.py [phone] [all]   (all = also a click on every button)"""
from h import *
from sweep import PAGES

EVIL = """()=>{const T='<u class=xx>"\\'&amp;{n}</u>';
 const SKIP=/^(id|.*Ids?|type|kind|status|date|start|end|due|dueTime|time|endTime|created|updated|added|modified|period|periodType|color|language|theme|owner|priority|importance|repeat|day|week|key|importKey|untisKey|icsUid|source|at|to|from|image|url|.*Url|timeZone|name_|flow|view|.*View|.*Average|.*Round|schoolType|activeYear|version|abRef|crit|rule|state|group|ref|data|v|k|pinned|comp|lang|role|ft|cat|category|code|parentExamId|mode|stage|recur|slotId|step|submitted|done|accent|uiStyle|app|level|status_)$/;
 let n=0;const walk=(o,d)=>{if(!o||typeof o!=='object'||d>8)return;for(const k of Object.keys(o)){const v=o[k];if(typeof v==='string'){if(!SKIP.test(k)&&(!v||!/^\\d{4}-\\d\\d-\\d\\d/.test(v))&&(v||/name|title|label|note|text|room|topic|remark/i.test(k))){o[k]=v+T;n++}}else if(typeof v==='object'&&!SKIP.test(k))walk(v,d+1)}};
 for(const k of ARRAY_KEYS)if(k!=='years')walk(S[k],0);
 for(const k of ['teacherName','schoolName','tutorName','codiName','trainingLabel'])S.settings[k]=(S.settings[k]||'')+T;
 invalidateCaches();commit();return n}"""
FOUND = """()=>[...document.querySelectorAll('u.xx')].map(e=>{const p=e.parentElement;return (p.closest('[data-a],[class]')?.outerHTML||p.outerHTML).slice(0,150)})"""

if __name__ == '__main__':
    mode = 'phone' if 'phone' in sys.argv else 'desktop'
    bad = {}
    with app(mode) as a:
        pg = a.pg
        print('texts changed:', pg.evaluate(EVIL))
        pg.evaluate("window.open=()=>null;window.print=()=>{};HTMLInputElement.prototype.click=function(){};window.downloadBlob=async()=>{}")

        def look(where):
            for x in pg.evaluate(FOUND):
                bad.setdefault(x[:90], (where, x))

        for p in PAGES:
            go(pg, p, 60)
            look(p)
            if 'all' not in sys.argv:
                continue
            names = pg.evaluate("[...new Set([...document.querySelectorAll('#view [data-a]')].map(e=>e.dataset.a))]")
            for n in names:
                if n in ('exportBackup',):
                    continue
                go(pg, p, 20)
                pg.evaluate("n=>{const e=document.querySelector('#view [data-a=\"'+n+'\"]');if(e)e.click()}", n)
                pg.wait_for_timeout(70)
                look(f'{p} → {n}')
                for i in range(min(8, pg.evaluate("document.querySelectorAll('.menu button').length"))):
                    pg.evaluate("i=>document.querySelectorAll('.menu button')[i]?.click()", i)
                    pg.wait_for_timeout(60)
                    look(f'{p} → {n} → {i}')
                    pg.evaluate("n=>{modalStack.slice().forEach(m=>m.close('x2'));closeMenu();document.querySelector('#view [data-a=\"'+n+'\"]')?.click()}", n)
                    pg.wait_for_timeout(40)
                pg.evaluate("()=>{modalStack.slice().forEach(m=>m.close('x2'));closeMenu()}")
        print('errors', a.errors[:8])
    for where, x in bad.values():
        print('BAD ', where, '|', x)
    print('places where a text was read as HTML:', len(bad))
    sys.exit(bool(bad or a.errors))
