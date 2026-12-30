"""Phone and Android app: swipes, long-press drag, sheets, back button, rotation."""
from h import *
import sys
P=[0,0]
def ok(n,c,i=''):
    P[0 if c else 1]+=1
    if not c: print('  FAIL',n,str(i)[:300])
def T(cdp,typ,x,y): cdp.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[] if typ=='touchEnd' else [{'x':x,'y':y}]})
def drag(pg,cdp,a,b,hold=0,steps=8,dt=12):
    T(cdp,'touchStart',*a); 
    if hold: pg.wait_for_timeout(hold)
    for i in range(1,steps+1): T(cdp,'touchMove',a[0]+(b[0]-a[0])*i/steps,a[1]+(b[1]-a[1])*i/steps); pg.wait_for_timeout(dt)
    T(cdp,'touchEnd',0,0); pg.wait_for_timeout(280)
for plat in ['browser','android']:
  with app('phone',plat=plat) as a:
    pg=a.pg; cdp=a.ctx.new_cdp_session(pg); ev=pg.evaluate
    print('swipe',plat)
    go(pg,'calendar'); c0=ev("calCursor"); ly=int(ev("(()=>{const r=document.querySelector('.agenda-items [data-a=openLesson]').getBoundingClientRect();return r.top+r.height/2})()")); drag(pg,cdp,(300,ly),(80,ly+5)); ok('agenda next',ev("calCursor")=='2026-12-29',ev("calCursor")); drag(pg,cdp,(80,500),(300,505)); ok('agenda back',ev("calCursor")==c0)
    ok('swipe opens nothing',ev("modalStack.length")==0 and not ev("!!openMenuEl"))
    drag(pg,cdp,(200,600),(205,200)); ok('vertical scroll does not change page',ev("calCursor")==c0 and ev("scrollY")>50,ev("scrollY")); ev("scrollTo(0,0)")
    drag(pg,cdp,(5,500),(250,500)); ok('screen edge is left to the phone',ev("typeof calCursor!=='undefined'&&calCursor")==c0)
    ev("()=>{S.settings.viewMobile='day';commit()}"); drag(pg,cdp,(300,500),(80,505)); ok('day next',ev("calCursor")=='2026-12-16'); ev("()=>{calCursor='2026-12-15';S.settings.viewMobile='month';commit()}"); drag(pg,cdp,(300,300),(80,305)); ok('month next',ev("calCursor").startswith('2027-01')); ev("()=>{calCursor='2026-12-15';S.settings.viewMobile='day';commit()}")
    go(pg,'timetable'); drag(pg,cdp,(300,600),(80,605)); ok('timetable next day',ev("ttDay")=='2026-12-16',ev("ttDay")); [drag(pg,cdp,(300,600),(80,605)) for _ in range(3)]; ok('over the weekend',ev("ttDay")=='2026-12-21',ev("ttDay")); drag(pg,cdp,(80,600),(300,605)); ok('and back to Friday',ev("ttDay")=='2026-12-18',ev("ttDay"))
    go(pg,'week'); w=ev("weekCursor"); ev("document.querySelector('.week-days').scrollIntoView()"); drag(pg,cdp,(300,500),(80,505)); ok('my week next',ev("weekCursor")>w); go(pg,'grades/c1'); h=ev("location.hash"); drag(pg,cdp,(300,650),(80,655)); ok('tables scroll, page stays',ev("location.hash")==h)
    print('sheets')
    go(pg,'today'); pg.tap('.fab'); pg.wait_for_timeout(300); g=pg.locator('.sheet-grip').bounding_box(); drag(pg,cdp,(195,g['y']+2),(195,g['y']+40)); ok('short pull springs back',ev("!!openMenuEl")); pg.wait_for_timeout(200); drag(pg,cdp,(195,g['y']+2),(195,g['y']+220)); pg.wait_for_timeout(150); ok('pull down closes',not ev("!!openMenuEl"))
    pg.tap('.fab'); pg.wait_for_timeout(300); pg.go_back(); pg.wait_for_timeout(200); ok('back closes the sheet',not ev("!!openMenuEl") and ev("route.page")=='today')
    pg.tap('.fab'); pg.wait_for_timeout(300); pg.tap('.menu button:has-text("Task")'); pg.wait_for_timeout(350); pg.fill('.modal [name=title]','abc'); pg.go_back(); pg.wait_for_timeout(250); ok('back asks when text was typed',pg.locator('.overlay').count()==2,pg.locator('.overlay').count()); pg.tap('[data-no]'); pg.wait_for_timeout(200); ok('text still there',pg.input_value('.modal [name=title]')=='abc')
    pg.tap('.modal [data-ok]'); pg.wait_for_timeout(200); ok('task saved',ev("S.tasks.some(t=>t.title==='abc')"))
    pg.tap('.bottombar [data-a=moreMenu]'); pg.wait_for_timeout(300); pg.tap('.menu button:has-text("Planning")'); pg.wait_for_timeout(300); ok('more menu goes',ev("areaOf(route.page).id")=='planning'); pg.tap('#subnav a[href="#/plans"]'); pg.wait_for_timeout(200); ok('tab goes',ev("route.page")=='plans'); pg.go_back(); pg.wait_for_timeout(200); pg.go_back(); pg.wait_for_timeout(300); ok('back returns',ev("route.page")=='today',ev("route.page"))
    print('hold and drag')
    go(pg,'calendar'); ev("()=>{calCursor='2026-12-15';S.settings.viewMobile='day';commit()}"); pg.wait_for_timeout(100); e=pg.locator('.time-grid .ev[data-a=openLesson]').last; ev("document.querySelectorAll('.toast').forEach(t=>t.remove())"); e.scroll_into_view_if_needed(); pg.wait_for_timeout(400); b=e.bounding_box(); s0=ev("occurrencesOn('2026-12-15').map(o=>o.start).join()")
    ev("()=>{window.__rr=0;const o=rerender;}"); drag(pg,cdp,(b['x']+60,b['y']+12),(b['x']+60,b['y']-80),hold=520); ok('long press moves the lesson',ev("occurrencesOn('2026-12-15').map(o=>o.start).join()")!=s0,ev("occurrencesOn('2026-12-15').map(o=>o.start).join()"))
    ok('no dialog after dragging',ev("modalStack.length")==0); ev("document.querySelectorAll('.toast').forEach(t=>t.remove())")
    e=pg.locator('.time-grid .ev[data-a=openLesson]').first; e.scroll_into_view_if_needed(); pg.wait_for_timeout(60); e.tap(); pg.wait_for_timeout(350); ok('tap opens the lesson',ev("modalStack.length")==1); ev("modalStack[0].close('x2')")
    # month: task to another day
    ev("()=>{S.settings.viewMobile='month';commit()}"); pg.wait_for_timeout(100); m=pg.locator('.month [data-drag="task:k1"]'); ok('task visible in month',m.count()==1)
    if m.count():
        b=m.bounding_box(); t=pg.locator('[data-drop="day:2026-12-23"]').bounding_box(); drag(pg,cdp,(b['x']+8,b['y']+6),(t['x']+20,t['y']+30),hold=520); ok('task dragged to the 23rd',ev("S.tasks.find(t=>t.id==='k1').due")=='2026-12-23',ev("S.tasks.find(t=>t.id==='k1').due"))
    print('selects, attendance')
    ev("()=>openLessonEditor(S.lessons.find(l=>l.classId==='c1').id,{},{tab:'att'})"); pg.wait_for_timeout(350); pg.locator('[data-att][data-v=late]').nth(2).tap(); pg.tap('.modal [data-ok]'); pg.wait_for_timeout(200); ok('attendance saved',ev("Object.values(S.lessons.find(l=>l.classId==='c1').attendance).includes('late')"))
    go(pg,'tasks'); pg.tap('select[data-c=taskClass]'); pg.wait_for_timeout(300); ok('own list instead of the system one',pg.locator('.menu.sheet .sel-list').count()==1); pg.tap('.sel-list button:has-text("3GIG")'); pg.wait_for_timeout(200); ok('filter applied',ev("taskFilter.classId")=='c3')
    # rotate
    pg.set_viewport_size({'width':844,'height':390}); pg.wait_for_timeout(300); go(pg,'calendar'); ok('landscape: icon bar',ev("document.querySelector('.sidebar').offsetWidth")<90,ev("document.querySelector('.sidebar').offsetWidth")); pg.set_viewport_size({'width':390,'height':844}); pg.wait_for_timeout(300); ok('portrait again: bottom bar',ev("getComputedStyle(document.querySelector('.bottombar')).display")=='flex' and ev("document.querySelector('#bottombar').children.length")==5)
    ok('no errors',not a.errors,a.errors)
print('PASS',P[0],'FAIL',P[1])
sys.exit(1 if P[1] else 0)
