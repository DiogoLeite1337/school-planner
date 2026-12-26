"""Layout check of every page: [STYLE=frost THEME=dark] python sweep.py phone,tablet,desktop en,de,fr [shots] [webkit]"""
from h import *
import sys, os, pathlib
PAGES=['today','week','calendar','tasks','classes','class/c1','class/c1/students','class/c2/students','class/c1/lessons','class/c1/attendance','class/c1/handins','class/c1/files','class/c1/notes','lessons','timetable','plans/c3','plans/c1','exams','grades/c1','grades/c1/exam/e1','grades/c1/exam/e2','grades/c1/exam/e1/mark','grades/c1/exam/e1/bareme','grades/c1/exam/e2/bareme','library','library/tp1','library/tp1/bareme','councils','councils/cc1','programme','programme/c3','reports','reports/examlist','reports/student','assignments','code','scratch','files','notes','training','training/observed','training/documents','training/rules','tools','tools/picker','tools/groups','tools/timer','tools/seating','tools/convert','tools/names','tools/needed','tools/comments','import','help','settings','settings/bells','settings/grading','settings/templates','settings/years','settings/data']
JS="""()=>{
 const out=[]; const vw=document.documentElement.clientWidth; const z=1;
 if(document.documentElement.scrollWidth>vw+1) out.push('PAGE-OVERFLOW '+document.documentElement.scrollWidth+'>'+vw);
 const vis=e=>{if(e.checkVisibility&&!e.checkVisibility())return false;const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.opacity!=='0'};
 const scroller=e=>{let p=e.parentElement;while(p&&p!==document.body){const s=getComputedStyle(p);if(/(auto|scroll)/.test(s.overflowX)&&p.scrollWidth>p.clientWidth+1)return p;p=p.parentElement}return null};
 const name=e=>(e.className&&e.className.baseVal===undefined?e.tagName.toLowerCase()+'.'+String(e.className).trim().split(/\\s+/).slice(0,3).join('.'):e.tagName)+' "'+(e.textContent||e.value||e.getAttribute('aria-label')||'').trim().slice(0,28)+'"';
 const root=document.querySelector('.overlay:last-of-type')||document.querySelector('#app');
 const ctl=[...root.querySelectorAll('button,a[href],input:not([type=hidden]),select,textarea,label.btn')].filter(vis);
 for(const e of ctl){const r=e.getBoundingClientRect(); if(scroller(e))continue; if(r.right>vw+1||r.left<-1) out.push('OFFSCREEN '+name(e)+' '+Math.round(r.left)+'..'+Math.round(r.right));}
 // clipped text in buttons
 for(const e of ctl){ if(e.tagName!=='BUTTON'&&!e.classList.contains('btn'))continue; const s=getComputedStyle(e); if(e.scrollWidth>e.clientWidth+2&&s.overflow!=='visible'&&!e.querySelector('.ellipsis')&&!e.closest('.month,.time-grid,.allday')) out.push('CLIPPED '+name(e)+' '+e.scrollWidth+'>'+e.clientWidth);}
 // text spill
 for(const e of root.querySelectorAll('.card,.callout,.list-row,.kpi,.tab,.chip,.badge,.field,th,td,td>*,th>*')){ if(!vis(e))continue; if(e.scrollWidth>e.clientWidth+3&&getComputedStyle(e).overflowX==='visible'&&!scroller(e)) out.push('SPILL '+name(e)+' '+e.scrollWidth+'>'+e.clientWidth);}
 for(const e of root.querySelectorAll('span,div,strong,p')){ if(!vis(e)||e.children.length>2)continue; const x=e.textContent.trim(); if(x.length<4||x.length>30||![...e.childNodes].some(n=>n.nodeType===3&&n.data.trim()))continue; const rg=document.createRange(); rg.selectNodeContents(e); const lines=new Set([...rg.getClientRects()].map(r=>Math.round(r.top/6))).size; if(lines>3) out.push('SQUEEZED '+name(e)+' '+lines+' lines');}
 // overlap between controls
 const boxes=ctl.filter(e=>!e.closest('.time-grid,.month')&&!e.closest('.bottombar,.sidebar,.guide-map')).slice(0,400).map(e=>[e,e.getBoundingClientRect()]);
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<Math.min(boxes.length,i+25);j++){const [a,ra]=boxes[i],[b,rb]=boxes[j]; if(a.contains(b)||b.contains(a))continue; const w=Math.min(ra.right,rb.right)-Math.max(ra.left,rb.left),h=Math.min(ra.bottom,rb.bottom)-Math.max(ra.top,rb.top); if(w>4&&h>4&&getComputedStyle(a).position!=='sticky'&&!a.closest('.topbar,.sticky-col')&&!b.closest('.sticky-col')) out.push('OVERLAP '+name(a)+' × '+name(b)+' '+Math.round(w)+'x'+Math.round(h));}
 if(matchMedia('(pointer:coarse)').matches) for(const e of ctl){const r=e.getBoundingClientRect(); if(e.closest('.month,.time-grid,.md,.crumb'))continue; if(e.type==='checkbox'||e.type==='radio'){continue} if((r.height<30||r.width<28)&&e.tagName!=='A') out.push('SMALL '+name(e)+' '+Math.round(r.width)+'x'+Math.round(r.height));}
 return [...new Set(out)];
}"""
if __name__=='__main__':
    modes=sys.argv[1].split(',') ; langs=(sys.argv[2] if len(sys.argv)>2 else 'en').split(','); shots=len(sys.argv)>3 and sys.argv[3]=='shots'
    eng=sys.argv[4] if len(sys.argv)>4 else 'chromium'
    for mode in modes:
        for lang in langs:
            with app(mode,lang=lang,engine=eng) as a:
                pg=a.pg; tot=0; pg.evaluate("for(let i=0;i<13;i++)S.tasks.push({id:'late'+i,title:'Late '+i,due:'2026-12-04',done:false,priority:'medium',category:'training',checklist:[],notes:''});commit()"); z=os.environ.get('ZOOM'); z and pg.evaluate('z=>setZoom(+z,true)',z); pg.evaluate("foldState.set(['close','correct','prepare','plans','training'])")
                for p in PAGES:
                    go(pg,p,120)
                    r=pg.evaluate(JS); tot+=len(r)
                    if shots:
                        d=str(pathlib.Path(__file__).parent/'shots'/mode); os.makedirs(d,exist_ok=True); pg.screenshot(path=f"{d}/{p.replace('/','_')}.jpg",type='jpeg',quality=70)
                    if pg.evaluate("!!document.querySelector('#view .callout.danger strong')&&document.querySelector('#view .callout.danger').innerText.includes('wrong')"): print(mode,lang,p,'PAGE ERROR')
                    for x in r[:6]: print(mode,lang,p,x)
                print('==',mode,lang,'issues',tot,'errors',a.errors[:5]); errors=globals().get('errors',0)+len(a.errors)
    sys.exit(errors > 0)
