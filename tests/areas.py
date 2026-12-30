"""Menu areas, Today, looks: python tests/areas.py"""
from h import *
P=F=0
def ok(n,c,x=''):
    global P,F
    if c: P+=1
    else: F+=1; print('  FAIL',n,x)
with app('desktop') as a:
    pg=a.pg; ev=pg.evaluate
    ok('ten areas',ev("document.querySelectorAll('#sidebar nav a').length")==10)
    ok('every page is in one area',ev("()=>{const p=AREAS().flatMap(a=>a.pages);return p.length===new Set(p).size&&Object.keys(PAGE_DEFS()).every(k=>p.includes(k)&&PAGES[k])}"))
    for page in ev("Object.keys(PAGE_DEFS())"):
        go(pg,page); n=ev("areaOf(route.page).pages.length"); ok(page+' tabs',ev("document.querySelectorAll('#subnav a').length")==(n if n>1 else 0)); ok(page+' marked',ev("document.querySelectorAll('#sidebar nav .active').length")==1)
        ok(page+' tab chosen',n==1 or ev("document.querySelector('#subnav .on').getAttribute('href')")=='#/'+page)
    go(pg,'grades/c1/exam/e1'); ok('no tabs on one test',ev("document.querySelector('#subnav').hidden")); ok('back button',ev("!document.querySelector('#backBtn').hidden"))
    go(pg,'class/c1/students'); ok('class: menu marked, no tabs',ev("document.querySelector('#sidebar .active').dataset.area==='classes'&&document.querySelector('#subnav').hidden"))
    go(pg,'reports'); go(pg,'today'); pg.click('#sidebar [data-area=marks]'); pg.wait_for_timeout(80); ok('area opens on the last page',ev("route.page")=='reports')
    ev("()=>{S.settings.hideNav=['reports','councils','library','grades','notes','training','week'];commit()}"); pg.wait_for_timeout(60)
    ok('hidden pages',ev("areaOf('exams').label")==ev("PAGE_DEFS().exams.label")); ok('area without pages gone',ev("!document.querySelector('[data-area=training]')")); go(pg,'exams'); ok('one page left: no tabs',ev("document.querySelector('#subnav').hidden")); go(pg,'today'); pg.click('#sidebar [data-area=marks]'); pg.wait_for_timeout(60); ok('hidden last page is not reopened',ev("route.page")=='exams')
    go(pg,'grades/c1'); ok('hidden page still opens by address',ev("route.page")=='grades' and not a.errors)
    ev("()=>{S.settings.hideNav=[];commit()}")
    # today
    go(pg,'today'); ok('one line per test',ev("()=>{const r=[...document.querySelectorAll('.todo-card [data-kind=examStep]')].map(x=>x.dataset.id.split('|')[0]);return r.length>0&&r.length===new Set(r).size}"))
    ok('no test twice',ev("()=>{const x=dueItems(30).filter(i=>['exam','examStep'].includes(i.kind)).map(i=>i.ref.id);return x.length===new Set(x).size}"))
    ok('one current lesson',ev("document.querySelectorAll('.tl-item.next').length")==1)
    n=ev("document.querySelectorAll('.todo-card .tl-done').length"); sid=ev("document.querySelector('.todo-card .tl-done').dataset.id"); k=ev("document.querySelector('.todo-card .tl-done').dataset.k"); pg.click('.todo-card .tl-done >> nth=0'); pg.wait_for_timeout(100); ok('tick a step: the next one follows',ev("([i,k])=>examFlow(S.exams.find(e=>e.id===i)).find(s=>s.k===k).done",[sid,k]))
    pg.click('[data-fold=correct] summary'); pg.wait_for_timeout(60); ev("rerender()"); ok('open line stays open',ev("document.querySelector('[data-fold=correct]').open")); pg.click('[data-fold=correct] summary'); pg.wait_for_timeout(60); ev("rerender()"); ok('and closed',not ev("document.querySelector('[data-fold=correct]').open"))
    pg.fill('[data-qtask] input','Copies #6C8 fri !high'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100); ok('quick task',ev("S.tasks.some(x=>/^Copies/.test(x.title)&&x.classId==='c1')"))
    # looks: per device, colours readable, nothing written into the synced data
    go(pg,'settings')
    for st in ['frost','glass','material','standard']:
        pg.click(f'[data-a=pickStyle][data-v={st}]'); pg.wait_for_timeout(60); ok('look '+st,ev("[uiStyle(),document.documentElement.dataset.style,document.querySelector('.style-tile.on').dataset.v].join()")==','.join([st]*3)); ok(st+' bar colour',ev("/^#[0-9a-f]{6}$/i.test(document.querySelector('meta[name=theme-color]').content)"))
    ok('look is not synced',ev("!('uiStyle' in S.settings)")); ev("localStorage.removeItem('sp-style')"); ok('frosted glass without a choice',ev("uiStyle()")=='frost'); ev("setStyle('standard')")
    pg.click('label:has([data-c=setHints])'); go(pg,'exams'); ok('explanations on',ev("getComputedStyle(document.querySelector('.intro')).display")!='none')
    ok('no errors',not a.errors,a.errors)
for now,want in [('2026-12-15T06:00:00+01:00','today'),('2026-12-15T21:00:00+01:00','next'),('2026-12-26T10:00:00+01:00','next'),('2027-08-01T10:00:00+02:00','none')]:
    with app('phone',now=now) as a:
        d=a.pg.evaluate("document.querySelector('.day-card h3').textContent"); ok('day shown '+now[:13],{'today':'Today' in d,'next':'Next school day' in d,'none':True}[want] and not a.errors,(d,a.errors))
with app('phone',seed=False) as a: ok('empty planner',a.pg.evaluate("!!document.querySelector('.todo-card')") and not a.errors,a.errors)
print('PASS',P,'FAIL',F)
import sys; sys.exit(F > 0)
