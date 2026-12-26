"""Android, whole display: nothing to tap or read sits behind the status bar, camera hole or navigation bar (python edge.py)"""
import h; from h import *
def ins(t,r,b,l,k=2): h.MOCK_AND="window.SPAndroid={insets:()=>JSON.stringify({top:%d,right:%d,bottom:%d,left:%d}),storageState:()=>JSON.stringify({granted:true,allFiles:true}),requestStorage(){},pickFolder(id){},setBars(){}};"%tuple(x*k for x in (t,r,b,l))
# buttons and fields that end up behind the status bar, camera or navigation bar
CHK="""([T,R,B,L,scr])=>{const out=[];const W=innerWidth,H=innerHeight;const root=document.querySelector('.menu')||[...document.querySelectorAll('.overlay')].pop()||document.querySelector('.projector,.full-tool')||document.querySelector('#app');
 for(const e of root.querySelectorAll('button,a[href],input,select,textarea,h1,h2')){if(!e.checkVisibility())continue;const r=e.getBoundingClientRect();if(!r.width||e.closest('.tabs')||r.bottom<0||r.top>H)continue;
  const pinned=(()=>{for(let p=e;p&&p!==document.body;p=p.parentElement){const s=getComputedStyle(p).position;if(s==='fixed'||s==='sticky')return true}return false})();
  const n=(e.className||e.tagName)+' '+(e.textContent||'').trim().slice(0,18);
  if(r.left<L-1&&pinned||r.right>W-R+1&&pinned)out.push('SIDE '+n);
  if(pinned&&r.top<T-1&&!scr)out.push('TOP '+n+' '+Math.round(r.top)); if(pinned&&r.bottom>H-B+1&&!e.closest('.sidebar nav,.modal-body,.sel-list,.sheet,.palette-list,.menu'))out.push('BOTTOM '+n+' '+Math.round(r.bottom)+'>'+(H-B))}
 return [...new Set(out)].slice(0,6)}"""
tot=0
for mode,I in [('phone',(48,0,24,0)),('phone',(48,0,48,0)),('land',(24,0,20,48)),('tablet',(30,0,24,0))]:
    ins(*I,k=1 if mode=='tablet' else 2)
    for st in ['standard','frost','material','glass']:
        with app(mode,plat='android',style=st,theme='dark' if I[2]==24 else 'light') as a:
            pg=a.pg; ev=pg.evaluate
            def chk(n):
                global tot
                pg.wait_for_timeout(260); r=ev(CHK,[*I,False])
                if r: pg.wait_for_timeout(900); r=ev(CHK,[*I,False]) # a slow computer: the sheet was still moving
                tot+=len(r)
                for x in r: print(mode,I,st,n,x)
            ok=ev("getComputedStyle(document.documentElement).getPropertyValue('--inset-t')"); assert ok==f'{I[0]}px',ok
            chk('today'); ev("scrollTo(0,400)"); chk('scrolled'); ev("scrollTo(0,document.body.scrollHeight)"); pg.wait_for_timeout(100)
            # the last line of the page must be readable above the bar
            last=ev("()=>{const v=document.querySelector('#view');const r=v.lastElementChild.getBoundingClientRect();const b=document.querySelector('.bottombar');const bt=b&&getComputedStyle(b).display!=='none'?b.getBoundingClientRect().top:innerHeight-%d;return [Math.round(r.bottom),Math.round(bt)]}"%I[2]); 
            if last[0]>last[1]: print('LAST LINE HIDDEN',mode,st,last)
            ev("scrollTo(0,0)")
            ev("A.quickAdd(document.querySelector(innerWidth>820?'.topbar [data-a=quickAdd]':'.fab'))"); chk('menu'); ev("closeMenu()")
            ev("openLessonEditor(null,{date:todayISO()})"); chk('lesson'); ev("modalStack.slice().forEach(m=>{m.guard=null;m.close()})"); pg.wait_for_timeout(150)
            ev("A.palette&&A.palette(document.body)"); chk('search'); ev("modalStack.slice().forEach(m=>m.close())"); pg.wait_for_timeout(150)
            go(pg,'grades/c1/exam/e1'); chk('exam'); ev("toast('Saved')"); chk('toast')
            ev("()=>{const o=occurrencesOn(todayISO())[0];A.teach({dataset:{id:o.id}})}"); chk('teach')
            if a.errors: print('ERR',a.errors)
print('problems',tot)
import sys; sys.exit(tot > 0)
