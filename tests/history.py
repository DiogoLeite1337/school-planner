"""Undo / redo buttons, reminders panel, search, defaults (python history.py)"""
from h import *
P=[0,0]
def ok(n,c,i=''):
    P[0 if c else 1]+=1
    if not c: print('  FAIL',n,str(i)[:400])
with app('desktop') as a:
    pg=a.pg; ev=pg.evaluate; go(pg,'tasks',500); S=lambda:ev("JSON.stringify([...syncIndex(S)].filter(([k])=>!k.startsWith('notified')).sort())"); ev("()=>{S=normalize(S);commit()}")
    ok('nothing to undo at first',ev("document.querySelector('#undoBtn').disabled&&document.querySelector('#redoBtn').disabled") or ev("HIST.undo.length")<=1,ev("HIST.undo.length")); ev("()=>{syncStamp();HIST.undo=[];HIST.redo=[];histButtons()}")
    for p in ev("Object.keys(PAGE_DEFS())")+['grades/c1/exam/e1','class/c1','settings']: go(pg,p,40); 
    ev("()=>{commit();syncStamp()}"); ok('looking at pages makes no step',ev("HIST.undo.length")==0,ev("HIST.undo.map(e=>[...e.ch].slice(0,2).map(x=>x[0]+JSON.stringify(x[1]).slice(0,300)))"))
    ev("()=>{S.settings.viewMobile='day';S.settings.theme='dark';commit();syncStamp()}"); ok('views and theme make no step',ev("HIST.undo.length")==0); ev("()=>{S.settings.theme='light';applyTheme();commit()}")
    go(pg,'tasks',60); s0=S()
    pg.click('[data-a=toggleTask][data-id=k1]'); pg.wait_for_timeout(500); s1=S(); ok('button active after a change',not ev("document.querySelector('#undoBtn').disabled")); pg.click('#undoBtn'); pg.wait_for_timeout(100); ok('undo',S()==s0); ok('says what',ev("[...document.querySelectorAll('.toast')].pop().innerText").startswith('Undone: Task'),ev("[...document.querySelectorAll('.toast')].pop().innerText")); ok('redo active',not ev("document.querySelector('#redoBtn').disabled")); pg.click('#redoBtn'); pg.wait_for_timeout(100); ok('redo',S()==s1); pg.keyboard.press('Control+z'); pg.wait_for_timeout(80); ok('Ctrl Z',S()==s0); pg.keyboard.press('Control+y'); pg.wait_for_timeout(80); ok('Ctrl Y',S()==s1); pg.keyboard.press('Control+z'); pg.wait_for_timeout(500)
    # a chain of different actions, back and forth
    st=[S()]
    for js in ["()=>withUndo('x',()=>{S.tasks=S.tasks.filter(x=>x.id!=='k1')})","()=>{S.lessons.push({id:'zz',classId:'c1',date:'2026-12-17',start:'08:00',end:'08:50',topic:'New',status:'planned',attendance:{},phases:[]});commit()}","()=>{const r=G.result('e1',studentsOf('c1')[0].id);r.points=12;r.status='written';commit()}","()=>withUndo('x',()=>{S.classes=S.classes.filter(c=>c.id!=='c2');S.students=S.students.filter(s=>s.classId!=='c2')})","()=>{S.settings.gradeMax=50;commit()}","()=>markLessonDone(occurrencesOn('2026-12-15')[0])&&commit()"]:
        ev(js); pg.wait_for_timeout(450); st.append(S())
    for i in range(6): ev("A.undo()"); pg.wait_for_timeout(30); ok(f'back {i}',S()==st[5-i])
    for i in range(6): ev("A.redo()"); pg.wait_for_timeout(30); ok(f'forth {i}',S()==st[i+1])
    ev("()=>{A.undo();A.undo()}"); ev("()=>{S.notes.push({id:'nn',title:'N',text:''});commit()}"); pg.wait_for_timeout(450); ok('a new change ends redo',ev("HIST.redo.length")==0)
    pg.reload(); pg.wait_for_timeout(700); ok('saved after undo',ev("S.notes.some(n=>n.id==='nn')&&S.settings.gradeMax!==50")); ok('empty after start',ev("HIST.undo.length")==0,ev("HIST.undo.map(e=>[...e.ch].slice(0,2).map(x=>x[0]+JSON.stringify(x[1]).slice(0,300)))"))
    # the message's Undo and the button are the same step
    ev("()=>withUndo('Gone',()=>{S.notes=S.notes.filter(n=>n.id!=='nn')})"); pg.click('.toast button:has-text("Undo")'); pg.wait_for_timeout(80); ok('Undo in the message',ev("S.notes.some(n=>n.id==='nn')&&HIST.undo.length===0&&HIST.redo.length===1"))
    # another device
    ev("()=>{const k=S.tasks.filter(x=>!x.done);k[0].title='mine';k[1].title='mine too';commit();syncStamp()}"); ev("async()=>{const d=JSON.parse(JSON.stringify(S));const k=d.tasks.filter(x=>!x.done);k[0].title='from the phone';d.syncMeta.t['tasks\\u0001'+k[0].id]=Date.now()+5000;window.__k=[k[0].id,k[1].id];await applyRemote({state:d,device:'other',syncAt:0})}"); pg.wait_for_timeout(100); ok('merged',ev("S.tasks.find(x=>x.id===__k[0]).title")=='from the phone'); ev("A.undo()"); ok('undo leaves the other device alone',ev("[S.tasks.find(x=>x.id===__k[0]).title,S.tasks.find(x=>x.id===__k[1]).title!=='mine too'].join()")=='from the phone,true',ev("[S.tasks.find(x=>x.id===__k[0]).title,S.tasks.find(x=>x.id===__k[1]).title]"))
    # a deleted document comes back with its content
    ev("async()=>{const [f]=await addFiles([new File(['hello'],'a.txt')]);commit();syncStamp();await removeFile(f.id);commit();syncStamp();window.__f=f.id;A.undo()}"); pg.wait_for_timeout(100); ok('document back with content',ev("async()=>S.files.some(f=>f.id===__f)&&await (await getBlob(__f)).text()")=='hello')
    # a form that is open goes on with the same thing after an undo
    ok('undo keeps the thing itself',ev("()=>{const k=S.tasks[0];k.title='one';commit();syncStamp();k.title='two';commit();syncStamp();A.undo();return S.tasks[0]===k&&k.title==='one'}"))
    # the browser closes the store by itself: the next save opens it again
    ok('store closed by the browser',ev("async()=>{store.db.close();S.tasks[0].title='after';flags.dirty=true;await persistNow();return !flags.saveError&&(await store.get('kv','state')).tasks[0].title==='after'}"))
    ok('no errors',not a.errors,a.errors)
    # data that cannot be opened: nothing is written over it, a saved version helps
    ev("async()=>{await maybeSnapshot('x');const s=JSON.parse(JSON.stringify(S));s.lessons=[7,{get date(){return 1}}].map(x=>x);s.classes=[Object.freeze({name:'x'})];s.students=['a'];s.settings.language='fr';Object.defineProperty(window,'x',{value:1});await store.put('kv','state',{...s,exams:[{id:1,studentIds:3,bareme:2}],lessons:['boom']})}"); pg.reload(); pg.wait_for_timeout(900)
    broken=ev("!!document.querySelector('.rescue')")
    if broken:
        ok('rescue page in his language','Rien n’a été supprimé' in pg.inner_text('.rescue')); pg.click('[data-v]'); pg.wait_for_timeout(1500)
    ok('data that cannot be opened: back to a version',broken and ev("!!document.querySelector('#view')&&S.tasks[0].title")=='after',broken)
def T(c,typ,x=0,y=0): c.send('Input.dispatchTouchEvent',{'type':typ,'touchPoints':[] if typ=='touchEnd' else [{'x':x,'y':y}]})
def drag(pg,c,x1,x2,y):
    T(c,'touchStart',x1,y)
    for i in range(1,9): T(c,'touchMove',x1+(x2-x1)*i/8,y); pg.wait_for_timeout(14)
    T(c,'touchEnd'); pg.wait_for_timeout(450)
with app('phone',plat='android') as a:
    pg=a.pg; c=a.ctx.new_cdp_session(pg); ev=pg.evaluate; ev("()=>document.querySelectorAll('.toast').forEach(t=>t.remove())")
    for p in ['today','week','grades/c1/exam/e1','class/c1','exams']: go(pg,p,60); ok('buttons and title fit '+p,ev("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('#pageTitle').offsetWidth>=60"),ev("[document.documentElement.scrollWidth,document.querySelector('#pageTitle').offsetWidth]"))
    ok('undo is left of the search',ev("document.querySelector('#redoBtn').getBoundingClientRect().right<=document.querySelector('.search-btn').getBoundingClientRect().left+1"))
    ok('no scroll bar',ev("getComputedStyle(document.documentElement).scrollbarWidth")=='none')
    pg.tap('#bellBtn'); pg.wait_for_timeout(350); n=ev("document.querySelectorAll('.notif-panel [data-swipe]').length"); ok('reminders can be swiped',n>3,n)
    r=pg.locator('.notif-panel [data-swipe^="task:"]').first; tid=r.get_attribute('data-swipe')[5:]; b=r.bounding_box(); drag(pg,c,60,300,b['y']+b['height']/2); ok('right = done',ev("i=>S.tasks.find(x=>x.id===i).done",tid)); ok('panel stays, line is gone',ev("i=>!!openMenuEl&&!document.querySelector(`.notif-panel [data-swipe=\"task:${i}\"]`)",tid))
    r=pg.locator('.notif-panel [data-swipe^="task:"]').first; tid=r.get_attribute('data-swipe')[5:]; b=r.bounding_box(); drag(pg,c,320,80,b['y']+b['height']/2); ok('left = postpone',ev("!!openMenuEl&&!openMenuEl.classList.contains('notif-panel')")); pg.tap('.menu button:has-text("In a week")'); pg.wait_for_timeout(300); ok('postponed',ev("i=>S.tasks.find(x=>x.id===i).due",tid)=='2026-12-22'); ok('reminders are back',ev("!!openMenuEl?.classList.contains('notif-panel')")); ev("closeMenu()"); pg.wait_for_timeout(250); ev("()=>document.querySelectorAll('.toast').forEach(t=>t.remove())")
    pg.tap('#undoBtn'); pg.wait_for_timeout(100); ok('undo on the phone',ev("i=>S.tasks.find(x=>x.id===i).due",tid)!='2026-12-22')
    pg.tap('.search-btn'); pg.wait_for_timeout(300); ok('search starts at the top edge',ev("document.querySelector('.palette').getBoundingClientRect().top")==0); ok('no errors',not a.errors,a.errors)
print('PASS',P[0],'FAIL',P[1])
import sys; sys.exit(P[1] > 0)
