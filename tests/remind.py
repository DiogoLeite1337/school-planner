"""Notifications (plan, delivery on every system, clicks, calendar changes) and the touchpad / mouse version of the swipes."""
from h import *
import h
from caldata import A as CAL_A, B as CAL_B, ics
bad=0
def ok(n,c,x=''):
    global bad; bad+=not c; print('ok ' if c else 'BAD',n,'' if c else x)
ON="()=>{localStorage.setItem('sp-remind',JSON.stringify({on:true}));remindSend(true)}"
PLAN="()=>remindPlan().map(x=>({...x,w:new Date(x.at).toLocaleString('sv',{timeZone:'Europe/Luxembourg'}).slice(0,16)}))"
SETUP="""()=>{S.tasks=[{id:'a',title:'Send F1 to Herr Muster',due:'2026-12-16',done:false,priority:'high',checklist:[]},{id:'b',title:'Copy tests',due:'2026-12-16',done:false,priority:'low',classId:'c1',checklist:[]},{id:'c',title:'Call parents',due:'2026-12-15',dueTime:'16:30',done:false,priority:'low',checklist:[]},{id:'d',title:'Finished',due:'2026-12-16',done:true,priority:'low',checklist:[]}];commit()}"""
# ---------------------------------------------------------------- the plan
with app('desktop') as a:
    pg=a.pg; ev=pg.evaluate; ev(SETUP); ok('off: nothing planned',ev(PLAN)==[]); ev(ON); P=ev(PLAN); by={x['key']:x for x in P}
    ok('one notification per day, evening before',by['e:2026-12-16']['w']=='2026-12-15 18:00' and 'things due' in by['e:2026-12-16']['title'],by.get('e:2026-12-16'))
    ok('and in the morning','m:2026-12-16' in by and by['m:2026-12-16']['w']=='2026-12-16 07:00'); b=by['e:2026-12-16']['body']; ok('names what is due','Send F1 to Herr Muster' in b and 'Copy tests (6C8)' in b and 'Finished' not in b,b)
    ok('task with a time: 60 min before',any(x['w']=='2026-12-15 15:30' and '16:30 · Call parents'==x['title'] for x in P),[x['title'] for x in P if x['key'].startswith('t:')])
    les=[x for x in P if x['ch']=='lesson']; ok('lessons 10 min before',any(x['w']=='2026-12-15 13:20' and x['title'].startswith('13:30') for x in les),[(x['w'],x['title']) for x in les][:5])
    ok('nothing in the past',all(x['until']>ev('Date.now()') for x in P)); ok('no lessons in the holidays',not any('2026-12-19'<=x['w'][:10]<='2027-01-03' for x in les)); ok('sorted, keys once',P==sorted(P,key=lambda x:x['at']) and len(by)==len(P))
    ok('council before it starts',any('ouncil' in x['title'] and x['ch']=='due' and x['w']=='2026-12-16 12:30' for x in P),[(x['w'],x['title']) for x in P if x['key'].startswith('t:2026-12-16')])
    ev("()=>{A.toggleTask({dataset:{id:'a'}})}"); ok('ticked = gone from the plan','Send F1' not in ''.join(x['body']+x['title'] for x in ev(PLAN)))
    ev("()=>remindSave({evening:'',morning:'',lesson:0,timed:0})"); ok('everything can be switched off',ev(PLAN)==[]); ev("()=>remindSave({evening:'20:00'})"); ok('own time',all(x['w'].endswith('20:00') for x in ev(PLAN)) and len(ev(PLAN))>0)
    ev("remindOpen('ref:task:b')"); pg.wait_for_timeout(200); ok('click opens the task',pg.locator('.overlay input').first.input_value()=='Copy tests'); ev("modalStack.slice().forEach(m=>{m.guard=null;m.close()})")
    ev("remindOpen('day:2027-01-07')"); pg.wait_for_timeout(250); ok('click opens the week',ev("route.page")=='timetable' and '4' in pg.locator('#view').inner_text()[:200] and 'Jan' in pg.locator('#view').inner_text()[:300],pg.locator('#view').inner_text()[:200])
    ev("remindOpen('nonsense:1')"); ok('no errors',not a.errors,a.errors)
# ---------------------------------------------------------------- browser: shown while open, once
with app('desktop',extra=None) as a:
    pg=a.pg; ev=pg.evaluate; ev("()=>{window.__n=[];window.Notification=class{constructor(t,o){window.__n.push([t,o.body])}static permission='granted';static requestPermission=async()=>'granted';close(){}}}"); ev(SETUP); ev(ON); ok('browser: opened late, the morning one still comes',[x[0] for x in ev('__n')]==['Today: Call parents'],ev('__n')); ev('__n.length=0')
    pg.clock.set_system_time('2026-12-15T18:00:30+01:00'); ev('remindTick()'); ev('remindTick()'); n=ev('__n'); ok('browser: shown once at its time',len(n)==1 and n[0][0].startswith('Tomorrow'),n)
# ---------------------------------------------------------------- computer app
with app('desktop',plat='tauri') as a:
    pg=a.pg; ev=pg.evaluate; ev(SETUP); ev("()=>{window.__TAURI__.notification.isPermissionGranted=async()=>true}"); go(pg,'settings',300); pg.locator('[data-c=remindSwitch]').click(); pg.wait_for_timeout(400); calls=ev('__calls.map(c=>[c[0],c[1]])'); plans=[c[1]['items'] for c in calls if c[0]=='remind_plan']; ok('app: plan handed over',plans and len(plans[-1])>3,len(plans))
    ok('app: window closes as before',[c[1]['on'] for c in calls if c[0]=='background_set'][-1] is False); pg.locator('[data-c=remindSet][data-k=bg]').click(); pg.wait_for_timeout(100); ok('app: background',ev("__calls.filter(c=>c[0]==='background_set').pop()[1].on") is True)
    ev("__spFired([remindPlan()[0].key])"); ev("remindSend(true)"); k=ev("remindPlan()[0].key"); ok('app: shown is not sent again',all(x['key']!=k for x in ev("__calls.filter(c=>c[0]==='remind_plan').pop()[1].items")))
    pg.locator('[data-c=remindAuto]').click(); pg.wait_for_timeout(100); ok('app: start with the computer',ev("__calls.filter(c=>c[0]==='autostart_set').pop()[1].on") is True)
    pg.locator('[data-a=remindTest]').click(); ok('app: example',ev("__calls.filter(c=>c[0]==='remind_now').length")==1)
    # calendars: silent when nothing changed, one notification when something did
    ev("""([a,b])=>{window.__ics=a;const inv=window.__TAURI__.core.invoke;window.__TAURI__.core.invoke=async(c,x)=>c==='fetch_text'?window.__ics:inv(c,x);S.settings.untisIcsUrl='https://x/ics';S.settings.untisSyncedAt='';document.activeElement.blur();window.__b=b;window.__spFired([]);}""",[ics(CAL_A),ics(CAL_B)])
    pg.clock.set_system_time('2027-01-02T10:00:00+01:00'); N="__calls.filter(c=>c[0]==='remind_now').map(c=>c[1])"
    ev('calPoll()'); pg.wait_for_timeout(300); ok('calendar: first look says nothing',len(ev(N))==1 and ev("calBase.get('untis').length")==8,ev(N)); at=ev('S.settings.untisSyncedAt'); ok('calendar: imported',bool(at))
    ev("localStorage.setItem('sp-cal-check','0');calPoll()"); pg.wait_for_timeout(200); ok('calendar: same = planner untouched',ev('S.settings.untisSyncedAt')==at and len(ev(N))==1)
    ev("window.__ics=__b;localStorage.setItem('sp-cal-check','0');calPoll()"); pg.wait_for_timeout(300); n=ev(N); ok('calendar: changes = one notification',len(n)==2 and n[-1]['title']=='WebUntis: 7 changes' and n[-1]['open']=='day:2027-01-04',n[1:])
    ev("closeMenu()"); pg.click('#bellBtn'); pg.wait_for_timeout(200); ok('calendar: list under the bell',pg.locator('.notif-panel [data-a=calLogOpen]').count()==7); pg.locator('.notif-panel [data-a=calLogOpen]').first.click(); pg.wait_for_timeout(250); ok('calendar: leads to the week',ev('route.page')=='timetable'); pg.click('#bellBtn'); pg.click('[data-a=calLogClear]'); ok('calendar: seen',pg.locator('[data-a=calLogOpen]').count()==0); ev('closeMenu()')
    # other program
    ev("""async()=>{const [f]=await addFiles([new File(['abc'],'Notes.txt',{type:'text/plain'}),new File(['x'],'run.bat')]);commit();window.__f=S.files.slice(-2).map(x=>x.id);window.__mt=1;const inv=window.__TAURI__.core.invoke;window.__TAURI__.core.invoke=async(c,x)=>c==='open_copy'?(inv(c,x),'/c/open/Notes.txt'):c==='fs_stat'?{mtime:__mt,size:5,dir:false}:c==='fs_read_b64'?btoa('changed'):inv(c,x);await openOutside(__f[0]);await openOutside(__f[1]);}"""); ok('file: opened outside, scripts not',ev("__calls.filter(c=>c[0]==='open_copy').map(c=>c[1].name)")==['Notes.txt'])
    ev("__mt=2;outsideCheck()"); pg.wait_for_timeout(100); pg.locator('.toast[data-id^=outside] button').click(); pg.wait_for_timeout(200); ok('file: changed version taken over',ev("async()=>(await getBlob(__f[0])).text()")=='changed')
    ok('app: no errors',not a.errors,a.errors)
# ---------------------------------------------------------------- Android
h.MOCK_AND="window.__a=[];window.SPAndroid={insets:()=>'{\"top\":0,\"right\":0,\"bottom\":0,\"left\":0}',storageState:()=>JSON.stringify({granted:true,allFiles:true}),requestStorage(){},pickFolder(){},setBars(){},remindPlan:j=>window.__a.push(['plan',JSON.parse(j)]),remindNow:j=>window.__a.push(['now',JSON.parse(j)]),remindOpened:()=>{const o=window.__o||'';window.__o='';return o},calBase:k=>(window.__base||{})[k]||'',calBaseSet:(k,j)=>{(window.__base||={})[k]=j},calFound:()=>{const f=window.__found||'[]';window.__found='[]';return f}};"
with app('phone',plat='android') as a:
    pg=a.pg; ev=pg.evaluate; ev(SETUP); ev("()=>{window.__TAURI__.notification.isPermissionGranted=async()=>false;window.__TAURI__.notification.requestPermission=async()=>'denied'}"); ev('A.remindOn()'); pg.wait_for_timeout(200); ok('phone: not allowed = off',ev('remindCfg().on') is False)
    ev("()=>{window.__TAURI__.notification.requestPermission=async()=>'granted';S.settings.untisIcsUrl='https://x/ics'}"); ev('A.remindOn()'); pg.wait_for_timeout(300); p=ev("__a.filter(x=>x[0]==='plan').pop()[1]"); ok('phone: plan, calendar and words',len(p['items'])>3 and p['cal'][0]['k']=='untis' and p['tz']=='Europe/Luxembourg' and len(p['text']['days'])==7 and set(p['channels'])=={'due','lesson','cal'},p)
    ev("()=>{window.__o='ref:task:b';window.__spOpened()}"); pg.wait_for_timeout(300); ok('phone: tap opens the task',pg.locator('.overlay input').first.input_value()=='Copy tests'); ev("modalStack.slice().forEach(m=>{m.guard=null;m.close()})")
    ev("()=>{window.__found=JSON.stringify([{k:'untis',list:[{t:'gone',a:'2027-01-07|08:00|08:50|3GIG INFOR|B2',b:''}]}]);calFromPhone()}"); ok('phone: changes found while closed',ev("calLog.all()[0].line")=='Thu 07.01 08:00 3GIG INFOR: does not take place',ev('calLog.all()'))
    go(pg,'settings',300); ev("document.querySelector('#remindCard').scrollIntoView()"); ok('phone: no computer settings',pg.locator('[data-c=remindAuto]').count()==0); ev("C.remindSwitch({checked:false})"); ok('phone: off = empty plan',ev("__a.filter(x=>x[0]==='plan').pop()[1]")['items']==[] and ev("__a.filter(x=>x[0]==='plan').pop()[1].cal")==[]); ok('phone: no errors',not a.errors,a.errors)
# ---------------------------------------------------------------- touchpad and mouse
def pad(pg,x,y,dx,steps,dy=0,gap=8):
    pg.mouse.move(x,y)
    for _ in range(steps): pg.mouse.wheel(dx,dy); pg.wait_for_timeout(gap)
with app('desktop') as a:
    pg=a.pg; ev=pg.evaluate; ev(SETUP); go(pg,'tasks',300)
    mid=lambda sel:(lambda b:(b['x']+b['width']/2,b['y']+b['height']/2))(pg.locator(sel).bounding_box())
    B='.task[data-swipe="task:b"]'; pad(pg,*mid(B),-20,4); pg.wait_for_timeout(500); ok('touchpad: a little = nothing',ev("S.tasks.find(x=>x.id==='b').done") is False and ev(f"!document.querySelector('.swiping')"))
    pad(pg,*mid(B),-30,14); pg.wait_for_timeout(700); ok('touchpad: to the right = done',ev("S.tasks.find(x=>x.id==='b').done") is True)
    A_='.task[data-swipe="task:a"]'; pad(pg,*mid(A_),30,14); pg.wait_for_timeout(600); ok('touchpad: to the left = postpone menu',pg.locator('.menu .menu-title').count()==1 and ev("S.tasks.find(x=>x.id==='a').done") is False); ev('closeMenu()')
    pg.wait_for_timeout(500); y0=ev('scrollY'); pg.mouse.wheel(0,60); pg.wait_for_timeout(200); ok('scrolling up and down stays',not ev("document.querySelector('.swiping')")) 
    pg.mouse.move(5,5); pg.mouse.move(*mid(A_)); pg.wait_for_timeout(80); q=pg.locator(A_+' .row-quick button'); ok('mouse: Postpone on the row',q.count()==1 and q.inner_text().strip()=='Postpone',q.all_inner_texts()); q.click(); pg.wait_for_timeout(150); m=pg.locator('.menu').bounding_box(); ok('mouse: menu at the button',pg.locator('.menu .menu-title').inner_text().lower()=='send f1 to herr muster' and abs(m['x']-mid(A_)[0])<700 and m['y']>50,m)
    pg.locator('.menu button').first.click(); pg.wait_for_timeout(200); ok('mouse: postponed to tomorrow',ev("S.tasks.find(x=>x.id==='a').due")=='2026-12-16'); 
    pg.locator(A_).click(button='right'); pg.wait_for_timeout(100); ok('right mouse button',[x.strip() for x in pg.locator('.menu button').all_inner_texts()]==['Done','Postpone …','Open','Priority …','Class …','Select several','Delete'],pg.locator('.menu button').all_inner_texts()); pg.locator('.menu button').first.click(); pg.wait_for_timeout(200); ok('right mouse button: done',ev("S.tasks.find(x=>x.id==='a').done") is True)
    for p,get in (('calendar','calCursor'),('timetable','ttCursor'),('week','weekCursor')):
        go(pg,p,300); w=ev("document.querySelector('#view .cal-title,#view h2,#view [data-page-head]')?.innerText"); pad(pg,700,450,35,9); pg.wait_for_timeout(700); v=ev("document.querySelector('#view .cal-title,#view h2,#view [data-page-head]')?.innerText"); one=ev(get); ok(f'touchpad: {p} turns once',v!=w and ev('!pager') and ('21' in v or '52' in v),(w,v,one))
        pg.wait_for_timeout(300); pad(pg,700,450,-35,9); pg.wait_for_timeout(700); ok(f'touchpad: {p} back',ev("document.querySelector('#view .cal-title,#view h2,#view [data-page-head]')?.innerText")==w)
        pad(pg,700,450,18,3); pg.wait_for_timeout(500); ok(f'touchpad: {p} a little = stays',ev("document.querySelector('#view .cal-title,#view h2,#view [data-page-head]')?.innerText")==w and ev('!pager'))
    ok('no errors',not a.errors,a.errors)
print('bad',bad)
import sys; sys.exit(bad > 0)
