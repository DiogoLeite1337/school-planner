"""Clicks through every page with a full year of data and reports errors, pages wider than the screen and slow pages."""
from h import *
from sweep import PAGES
import sys,time
HEAVY="""()=>{const T=todayISO();for(let i=0;i<260;i++)S.tasks.push({id:'h'+i,title:'Task '+i+' lorem ipsum',due:addDaysISO(T,(i%90)-45),priority:['low','medium','high'][i%3],done:i%4===0,doneAt:T,checklist:[],notes:'x',category:'prep',classId:'c'+(i%4+1)});for(let i=0;i<120;i++)S.notes.push({id:'hn'+i,title:'Note '+i,text:'# A\\n'+'- line **b**\\n'.repeat(30),classId:'c1',studentId:'',importance:'low',pinned:false,created:T,updated:T});for(let d=0;d<200;d++){const day=addDaysISO(T,-d-60);['c1','c2','c3'].forEach((c,j)=>{const l={id:'hl'+d+c,classId:c,subjectId:'s1',date:day,start:['08:00','10:00','13:30'][j],end:['08:50','11:40','14:20'][j],topic:'Topic '+d,status:'done',attendance:{},phases:[{title:'A',min:10}],objectives:'- a\\n- b',notes:''};studentsOf(c).forEach((s,k)=>{if((k+d)%9===0)l.attendance[s.id]='absent'});S.lessons.push(l)})}for(let i=0;i<14;i++){const e={id:'he'+i,classId:'c'+(i%4+1),subjectId:'s1',title:'Test H'+i,date:addDaysISO(T,-i*9-3),period:'T1',maxPoints:60,weight:1,bareme:[],studentIds:[],flow:{steps:{}},created:T};S.exams.push(e);studentsOf(e.classId).forEach((s,k)=>S.examResults.push({examId:e.id,studentId:s.id,points:20+k,status:'written',criteria:{},comment:''}))}S=normalize(S);commit()}"""
SKIP={'resetAll','exportBackup','exportBackupLight','linkBackupDir','linkFile','untisSync','ifenSync','enableNotify','protectStorage','teachProjector','tmFull','grpFull','appUpdate'}
CL="""()=>{modalStack.slice().forEach(m=>{m.guard=null;m.close('x2')});closeMenu();document.querySelectorAll('.toast,.full-tool').forEach(t=>t.remove())}"""
LIST="""()=>{const v=[...document.querySelectorAll('#view [data-a],#view a[href^="#/"],#view select[data-c],#view input[type=checkbox][data-c]')].filter(e=>e.offsetParent);const seen={};const out=[];v.forEach((e,i)=>{const k=(e.dataset.a||e.dataset.c||'a')+'|'+(e.dataset.v||e.dataset.k||e.dataset.dir||'');seen[k]=(seen[k]||0)+1;if(seen[k]<=2)out.push([i,e.dataset.a||e.dataset.c||'link',(e.textContent||'').trim().slice(0,30)])});return out}"""
for mode,plat,lang in [('desktop','browser','en'),('phone','android','de'),('desktop','desktop','fr')]:
    with app(mode,plat=plat,lang=lang) as a:
        pg=a.pg; ev=pg.evaluate; ev("()=>{window.print=()=>{};window.confirm=()=>true;downloadBlob=async()=>{};HTMLInputElement.prototype.click=function(){if(this.type!=='file')this.dispatchEvent(new MouseEvent('click',{bubbles:true}))};window.open=()=>({document:{write(){},close(){}},focus(){},print(){}})}"); ev(HEAVY)
        snap=ev("JSON.stringify(S)"); n=0; slow=[]
        for p in PAGES:
            go(pg,p,30); ev(CL); items=ev(LIST); 
            for i,act,txt in items:
                if act in SKIP: continue
                e0=len(a.errors)
                r=ev("""([i,p])=>{location.hash='#/'+p;route=parseHash();renderPage();const v=[...document.querySelectorAll('#view [data-a],#view a[href^="#/"],#view select[data-c],#view input[type=checkbox][data-c]')].filter(e=>e.offsetParent);const e=v[i];if(!e)return -1;const t=performance.now();e.click();if(e.tagName==='SELECT'&&e.options.length>1){e.selectedIndex=(e.selectedIndex+1)%e.options.length;e.dispatchEvent(new Event('change',{bubbles:true}))}return performance.now()-t}""",[i,p]); n+=1
                if r>150: slow.append((p,act,round(r)))
                pg.wait_for_timeout(12)
                # one level deeper: the buttons of the dialog / menu that opened
                m=ev("""()=>{const box=document.querySelector('.menu')||[...document.querySelectorAll('.modal')].pop();if(!box)return 0;const b=[...box.querySelectorAll('button:not([data-close]):not([data-yes])')].filter(e=>e.offsetParent&&!/Delete|Löschen|Supprimer|danger/.test(e.className+e.textContent)).slice(0,6);let k=0;b.forEach(x=>{if(x.isConnected){x.click();k++}});return k}"""); n+=m
                bad=ev("document.querySelector('#view .callout.danger strong')?.textContent||''")
                if len(a.errors)>e0 or 'wrong' in bad: print(mode,p,act,txt,a.errors[e0:e0+1],bad)
                ev(CL)
                lay=ev("document.documentElement.scrollWidth-document.documentElement.clientWidth")
                if lay>2: print('WIDE',mode,p,act,txt,lay)
            ev("s=>{S=normalize(JSON.parse(s));invalidateCaches();applyTheme();rebuildShell()}",snap)
        # speed with a full year
        T={}
        if mode=='phone': c=a.ctx.new_cdp_session(pg); c.send('Emulation.setCPUThrottlingRate',{'rate':4})
        for p in ['today','week','calendar','tasks','lessons','classes','class/c1','class/c1/attendance','grades/c1','exams','notes','timetable','reports','plans/c3','councils']:
            T[p]=ev("p=>{location.hash='#/'+p;route=parseHash();const a=[];for(let i=0;i<5;i++){invalidateCaches();const t=performance.now();renderPage();document.body.offsetHeight;a.push(performance.now()-t)}return Math.round(a.sort((x,y)=>x-y)[2])}",p)
        total=globals().get('total',0)+len(a.errors); print('==',mode,plat,lang,'clicks',n,'errors',len(a.errors),'slow',slow[:6]); print('   ms per page',T)
sys.exit(total > 0)
