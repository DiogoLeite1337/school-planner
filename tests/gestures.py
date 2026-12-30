"""Phone: date strip, swiped rows, both calendars (python gestures.py)"""
import h; from h import *
P=[0,0]
def ok(n,c,i=''):
    P[0 if c else 1]+=1
    if not c: print('  FAIL',n,str(i)[:300])
IFEN="BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//IFEN\r\n"+''.join(f"BEGIN:VEVENT\r\nUID:{i}\r\nSUMMARY:{s}\r\nDTSTART:{a}\r\nDTEND:{b}\r\nLOCATION:Mersch\r\nEND:VEVENT\r\n" for i,(s,a,b) in enumerate([('Stimme und Auftritt (ES-M7-4)','20270111T130000Z','20270111T160000Z'),('Praxisaufgabe (ES-P8-1)','20261201T080000Z','20270111T220000Z')]))+"END:VCALENDAR\r\n"
UNTIS="BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//WebUntis//iCal4j//EN\r\n"+''.join(f"BEGIN:VEVENT\r\nUID:{900+i}-1\r\nSUMMARY:6C8 INFOR\r\nDTSTART;TZID=Europe/Luxembourg:{d}T095500\r\nDTEND;TZID=Europe/Luxembourg:{d}T113500\r\nLOCATION:B204\r\nEND:VEVENT\r\n" for i,d in enumerate(['20270105','20270112','20270119','20270126']))+"END:VCALENDAR\r\n"
BASE=h.MOCK_TAURI
def cal(ifen='ok'): h.MOCK_TAURI=BASE.replace("if(c==='fetch_text')throw 'offline';","if(c==='fetch_text'){if(a.url.includes('untis'))return %s;%s}"%(json.dumps(UNTIS),"return "+json.dumps(IFEN) if ifen=='ok' else "throw 'HTTP 403'"))
cal()
def T(c,typ,x=0,y=0): c.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[] if typ in('touchEnd','touchCancel') else [{'x':x,'y':y}]})
def drag(pg,c,a,b,end='touchEnd',steps=8):
    T(c,'touchStart',*a)
    for i in range(1,steps+1): T(c,'touchMove',a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps); pg.wait_for_timeout(14)
    if end: T(c,end); pg.wait_for_timeout(420)
with app('phone',plat='android') as a:
    pg=a.pg; c=a.ctx.new_cdp_session(pg); ev=pg.evaluate
    ev("()=>{S.settings.untisIcsUrl='https://untis';S.settings.ifenIcsUrl='https://ifen';commit()}")
    # both calendars with one button
    go(pg,'timetable',200); pg.tap('[data-a=calSync]'); pg.wait_for_timeout(400)
    ok('one button, both calendars',ev("S.lessons.some(l=>classOf(l.classId).training&&l.date==='2027-01-11')&&S.timetable.some(s=>s.source==='untis')"),ev("[...document.querySelectorAll('.toast')].map(x=>x.innerText)"))
    ev("()=>{ttDay=ttCursor='2027-01-11';rerender()}"); ok('IFEN in the timetable',ev("document.querySelector('.tt-table').innerText.includes('IFEN')")); ok('IFEN dot on Monday',ev("!!document.querySelector('.day-strip [data-d=\"2027-01-11\"] i .t')")); ok('no IFEN dot on Tuesday',not ev("!!document.querySelector('.day-strip [data-d=\"2027-01-12\"] i .t')"))
    go(pg,'calendar',200)
    for v in ['day','agenda','month']:
        ev("v=>{calCursor='2027-01-11';S.settings.viewMobile=v;commit()}",v); pg.wait_for_timeout(80); ok('IFEN in the calendar: '+v,ev("document.querySelector('#view .cal').textContent.includes('IFEN')"))
    # strip
    go(pg,'timetable',150); ev("()=>{ttDay=ttCursor='2026-12-15';rerender()}"); pg.wait_for_timeout(400)
    b=pg.locator('.day-strip').bounding_box(); y=b['y']+30; ok('chosen day in the middle',abs(ev("(()=>{const r=document.querySelector('.day-strip .on').getBoundingClientRect();return r.left+r.width/2})()")-195)<20)
    n0=ev("document.querySelectorAll('.day-strip button').length"); s0=ev("document.querySelector('.day-strip').scrollLeft"); drag(pg,c,(340,y),(60,y)); pg.wait_for_timeout(500); s1=ev("document.querySelector('.day-strip').scrollLeft"); ok('slides with the finger',s1>s0+150,(s0,s1)); ok('sliding does not choose a day',ev("ttDay")=='2026-12-15'); ok('title follows',ev("document.querySelector('[data-strip-title]').textContent").startswith('Januar') or ev("document.querySelector('[data-strip-title]').textContent").startswith('December'),ev("document.querySelector('[data-strip-title]').textContent"))
    x=ev("y=>{let x=195;while(!document.elementFromPoint(x,y).closest('[data-d]'))x++;return x+4}",y); d=ev("document.elementFromPoint(%f,%f).closest('[data-d]').dataset.d"%(x,y)); pg.touchscreen.tap(x,y); pg.wait_for_timeout(500); ok('tap chooses it',ev("ttDay")==d,(d,ev("ttDay"))); ok('the strip stays where it was',abs(ev("document.querySelector('.day-strip').scrollLeft")-s1)<60)
    ev("()=>{const e=document.querySelector('.day-strip');e.scrollLeft=e.scrollWidth}"); pg.wait_for_timeout(200); n1=ev("document.querySelectorAll('.day-strip button').length"); ok('grows at the end',n1>n0,(n0,n1)); first=ev("document.querySelector('.day-strip button').dataset.d"); ev("()=>{document.querySelector('.day-strip').scrollLeft=0}"); pg.wait_for_timeout(200); ok('grows at the start',ev("document.querySelector('.day-strip button').dataset.d")<first); ok('no day twice',ev("(()=>{const x=[...document.querySelectorAll('.day-strip button')].map(b=>b.dataset.d);return x.length===new Set(x).size&&x.join()===x.slice().sort().join()})()"))
    pg.tap('[data-a=ttToday]'); pg.wait_for_timeout(500); ok('Today goes back',ev("document.querySelector('.day-strip .on').dataset.d")=='2026-12-15')
    # rows
    go(pg,'tasks',200); row=lambda s:pg.locator(s).first.bounding_box(); mid=lambda r:r['y']+r['height']/2
    r=row('[data-swipe="task:k1"]'); drag(pg,c,(60,mid(r)),(300,mid(r)+4)); ok('right = done',ev("S.tasks.find(x=>x.id==='k1').done")); ok('undo offered',ev("[...document.querySelectorAll('.toast button')].length")>0); ok('no dialog opened',ev("modalStack.length")==0)
    ev("()=>{taskFilter.showDone=true;rerender();document.querySelectorAll('.toast').forEach(t=>t.remove())}"); pg.locator('.task.done[data-swipe="task:k1"]').first.evaluate('e=>e.scrollIntoView({block:"center"})'); pg.wait_for_timeout(80); r=row('[data-swipe="task:k1"]'); drag(pg,c,(60,mid(r)),(300,mid(r))); ok('done task: right = not done',not ev("S.tasks.find(x=>x.id==='k1').done"))
    ev("()=>{taskFilter.showDone=false;scrollTo(0,0);rerender();document.querySelectorAll('.toast').forEach(t=>t.remove())}"); r=row('[data-swipe="task:k1"]'); drag(pg,c,(60,mid(r)),(110,mid(r))); ok('short swipe springs back',not ev("S.tasks.find(x=>x.id==='k1').done") and ev("!document.querySelector('.swiping,.swipe-act,.swipe-clip')"))
    drag(pg,c,(60,mid(r)),(320,mid(r)),end='touchCancel'); ok('interrupted swipe changes nothing',not ev("S.tasks.find(x=>x.id==='k1').done") and ev("!document.querySelector('.swiping,.swipe-act')"))
    drag(pg,c,(320,mid(r)),(80,mid(r))); ok('left = postpone menu',ev("!!openMenuEl")); pg.tap('.menu button:has-text("Tomorrow")'); pg.wait_for_timeout(200); ok('moved to tomorrow',ev("S.tasks.find(x=>x.id==='k1').due")=='2026-12-16')
    ev("scrollTo(0,0)"); sy=ev("scrollY"); r=row('.task'); drag(pg,c,(200,500),(206,200)); ok('scrolling up and down still works',ev("scrollY")>sy or ev("document.documentElement.scrollHeight<=innerHeight+5")); ok('and changes nothing',ev("!document.querySelector('.swipe-act')"))
    go(pg,'tasks',150); pg.locator('[data-swipe^="step:"]').first.evaluate('e=>e.scrollIntoView({block:"center"})'); pg.wait_for_timeout(80); sid=pg.locator('[data-swipe^="step:"]').first.get_attribute('data-swipe')[5:]; r=row('[data-swipe^="step:"]'); drag(pg,c,(60,mid(r)),(310,mid(r))); ok('test step done',ev("i=>{const[e,k]=i.split('|');return !!S.exams.find(x=>x.id===e).flow.steps[k].done}",sid))
    ev("()=>{S.dossier.push({id:'dz',title:'Doc',due:todayISO(),status:'todo'});commit()}"); go(pg,'week',200); pg.locator('[data-swipe="doc:dz"]').first.evaluate('e=>e.scrollIntoView({block:"center"})'); pg.wait_for_timeout(80); w=ev("weekCursor"); r=row('[data-swipe="doc:dz"]'); drag(pg,c,(60,mid(r)),(310,mid(r))); ok('document handed in',ev("S.dossier.find(x=>x.id==='dz').status")=='sent'); ok('the week did not change',ev("weekCursor")==w)
    ok('no errors',not a.errors,a.errors)
cal('403')
with app('phone',plat='android') as a:
    pg=a.pg; ev=pg.evaluate; ev("()=>{S.settings.untisIcsUrl='https://untis';commit()}"); go(pg,'timetable',200); ok('says that MyIFEN is not linked',ev("document.querySelector('.cal-note')?.innerText||''").startswith('MyIFEN is not linked'))
    ev("()=>{S.settings.ifenIcsUrl='https://ifen';commit()}"); pg.tap('[data-a=calSync]'); pg.wait_for_timeout(400); ok('says why MyIFEN failed',ev("document.querySelector('.cal-note')?.innerText||''").find('403')>0,ev("document.querySelector('.cal-note')?.innerText")); go(pg,'calendar',100); ok('also in the calendar',ev("!!document.querySelector('.cal-note')")); ok('no errors',not a.errors,a.errors)
print('PASS',P[0],'FAIL',P[1])
import sys; sys.exit(P[1] > 0)
