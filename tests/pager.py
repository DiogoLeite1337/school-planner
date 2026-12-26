"""Going from day to day by swiping: only the day slides, the bars stay as they are."""
import sys, h
from h import app, go
bad=0
def ok(n,c,i=''):
    global bad; bad+=not c; print(('ok   ' if c else 'FAIL ')+n,'' if c else i)
def T(c,typ,x=0,y=0): c.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[] if typ in('touchEnd','touchCancel') else [{'x':x,'y':y}]})
def drag(pg,c,a,b,end='touchEnd',steps=8,wait=14,hold=0):
    T(c,'touchStart',*a)
    for i in range(1,steps+1): T(c,'touchMove',a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps); pg.wait_for_timeout(wait)
    if hold: pg.wait_for_timeout(hold); T(c,'touchMove',b[0]+1,b[1]); pg.wait_for_timeout(200); T(c,'touchMove',b[0],b[1])
    if end: T(c,end); pg.wait_for_timeout(420)
MARK="""()=>{window.__m=[];for(const s of ['#bottombar','#topbar','#subnav']){const e=document.querySelector(s);e.querySelectorAll('*').forEach(x=>x.__k=1);
 new MutationObserver(l=>l.forEach(r=>{if(r.type==='childList')r.target.className!=='label'&&window.__m.push(s+' '+(r.target.id||r.target.className||r.target.tagName))})).observe(e,{childList:true,subtree:true})}
 const st=document.querySelector('#view [data-strip]'); if(st)st.__k=1; document.querySelector('#view').__first=document.querySelector('#view').firstElementChild;}"""
LEFT="()=>document.querySelectorAll('.paging,.page-run,.page-next').length+(document.querySelectorAll('#view [data-page-slide]').length-1)+(document.querySelector('#view [data-page-slide]').style.transform?1:0)"
for style in ('','frost'):
  with app('phone',plat='android',style=style) as a:
    pg=a.pg; ev=pg.evaluate; c=a.ctx.new_cdp_session(pg)
    def start(p): go(pg,p,350); ev("()=>{document.querySelectorAll('.toast').forEach(t=>t.remove());scrollTo(0,0)}"); ev(MARK)
    def clean(n): ok(n+': bars untouched',ev("window.__m.length")==0,ev("window.__m")); ok(n+': nothing left behind',ev(LEFT)==0,ev(LEFT))
    y=560
    # timetable
    start('timetable'); d0=ev("ttShown"); sl0=ev("document.querySelector('[data-strip]').scrollLeft")
    drag(pg,c,(300,y),(170,y),end=None); m=ev("()=>{const s=[...document.querySelectorAll('#view [data-page-slide]')].map(e=>Math.round(e.getBoundingClientRect().left));return s}")
    ok('timetable follows the finger',len(m)==2 and m[0]<-50 and m[1]>200,m); ok('day not changed before letting go',ev("ttShown")==d0); T(c,'touchEnd'); pg.wait_for_timeout(120); hp=ev("document.querySelector('.page-next').firstElementChild.getBoundingClientRect().top"); pg.wait_for_timeout(420); ok('no jump at the end',abs(hp-ev("document.querySelector('[data-page-slide]').firstElementChild.getBoundingClientRect().top"))<.6)
    d1=ev("ttShown"); ok('timetable next day',d1>d0,(d0,d1)); ok('header shows the day',ev("document.querySelector('.tt-day').textContent").find(str(int(d1[8:])))>=0)
    ok('strip marks the day',ev("[...document.querySelectorAll('[data-strip] .on')].map(x=>x.dataset.d)")==[d1]); ok('strip is the same element',ev("document.querySelector('[data-strip]').__k===1")); clean('timetable')
    drag(pg,c,(100,y),(260,y)); ok('timetable back',ev("ttShown")==d0,ev("ttShown"))
    drag(pg,c,(260,y),(205,y),hold=250); ok('small slow pull goes back',ev("ttShown")==d0,ev("ttShown")); clean('pull back')
    drag(pg,c,(300,y),(150,y),end='touchCancel'); ok('interrupted swipe keeps the day',ev("ttShown")==d0); clean('interrupted')
    for _ in range(6): drag(pg,c,(300,y),(150,y),steps=4,wait=6)
    d=ev("ttShown"); ok('six quick swipes = six school days',d>d0,d); clean('six swipes')
    sel=ev("()=>{const o=document.querySelector('[data-strip] .on'),s=o.parentElement;const a=o.getBoundingClientRect(),b=s.getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1}"); pg.wait_for_timeout(300); ok('chosen day in sight',sel)
    ok('same picture as drawn anew',ev("()=>{const a=document.querySelector('#view [data-page-slide]').innerHTML;rerender();return a===document.querySelector('#view [data-page-slide]').innerHTML}"))
    start('timetable'); pg.locator('[data-strip] .on + button').tap(); pg.wait_for_timeout(420); ok('tap on a date',ev("ttShown===document.querySelector('[data-strip] .on').dataset.d")); clean('tap')
    ev("document.querySelector('[data-a=ttToday]').click()"); pg.wait_for_timeout(420); ok('Today',ev("ttShown")==ev("ttStart()")); clean('today')
    pg.locator('.tt-ev').first.tap(); pg.wait_for_timeout(400); ok('a lesson still opens after sliding',ev("modalStack.length>0||route.page==='lesson'"),ev("route.page")); ev("modalStack.slice().forEach(m=>m.close())")
    # calendar
    for v,n in (('day',1),('agenda',14),('month',0)):
        ev(f"()=>{{calCursor='2026-12-15';}}"); go(pg,'calendar',200); ev(f"document.querySelector('[data-a=calView][data-v={v}]').click()"); pg.wait_for_timeout(200); start('calendar'); t0=ev("document.querySelector('.cal-title').textContent")
        drag(pg,c,(300,y),(120,y)); d=ev("calCursor"); ok(f'calendar {v} forward',d=={'day':'2026-12-16','agenda':'2026-12-29','month':'2027-01-01'}[v],d); ok(f'calendar {v} title',ev("document.querySelector('.cal-title').textContent")!=t0); clean('calendar '+v)
        drag(pg,c,(100,y),(280,y)); ok(f'calendar {v} back',ev("calCursor")<d)
        ok(f'calendar {v} same as drawn anew',ev("()=>{const q=()=>document.querySelector('#view [data-page-slide]').innerHTML+document.querySelector('.cal-title').textContent;const a=q();rerender();return a===q()}"))
    ev("document.querySelector('[data-a=calView][data-v=day]').click()"); pg.wait_for_timeout(200)
    # vertical scrolling and the screen edge
    d=ev("calCursor"); drag(pg,c,(200,650),(215,300)); ok('vertical scroll does not turn the page',ev("calCursor")==d); drag(pg,c,(8,y),(200,y)); ok('screen edge left to the phone',ev("calCursor")==d)
    ev("document.querySelector('[data-a=calNav][data-dir=\"1\"]')?.click()"); pg.wait_for_timeout(420); ok('arrow',ev("calCursor")>d); clean('arrow')
    # week
    start('week'); w=ev("weekCursor"); drag(pg,c,(300,240),(100,240),end=None); T(c,'touchEnd'); pg.wait_for_timeout(100); hp=ev("document.querySelector('.page-next .week-grid').getBoundingClientRect().top"); pg.wait_for_timeout(420); ok('week: no jump at the end',abs(hp-ev("document.querySelector('.week-grid').getBoundingClientRect().top"))<.6,hp); ok('my week forward',ev("weekCursor")>w,ev("weekCursor")); ok('word button has the new week',ev("document.querySelector('[data-a=weekWord]').dataset.ws===iso(startOfWeek(weekCursor))")); clean('week')
    # leaving the page in the middle of a slide
    start('timetable'); drag(pg,c,(300,y),(120,y),end=None); T(c,'touchEnd'); ev("location.hash='#/today'"); pg.wait_for_timeout(400); ok('leaving in between',ev("route.page")=='today' and ev("!pager&&!document.querySelector('.paging')"))
    # reports: chips as wide as their text
    go(pg,'reports',400); w=ev("()=>[...document.querySelectorAll('.rep-item')].map(e=>{const r=document.createRange();r.selectNodeContents(e.querySelector('strong'));return Math.round(e.getBoundingClientRect().width-r.getBoundingClientRect().width)})"); ok('report buttons fit their text',len(w)>3 and max(w)<62 and min(w)>20,w)
    ok('no sideways page scroll',ev("document.documentElement.scrollWidth<=innerWidth"))
    errs=getattr(a,'errors',[]) ; ok('no errors',not errs,errs)
print('bad',bad); sys.exit(bad>0)
