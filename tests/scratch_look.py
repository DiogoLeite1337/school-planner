"""Scratch as it looks in Scratch: every block with its text and its values, the marks of the comparison, variables and bubbles
on the stage, fonts in costumes, and what happens when the library cannot be used."""
import json, subprocess, sys

from h import app, go

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="#f80"/></svg>'
PROJECT = json.loads(subprocess.check_output(['node', '-e', '''
const {proj}=require("./tests/scratch/programs.cjs"),F=["event_whenflagclicked"];
const make=(steps,more)=>proj({list:[{name:"Fisch",x:0,scripts:[
  [F,["data_setvariableto",{VALUE:0},{VARIABLE:["Punkte","v1"]}],["control_forever",{},{},[["motion_movesteps",{STEPS:steps}],...more,["control_wait",{DURATION:0.1}]]]],
  [["event_whenkeypressed",{},{KEY_OPTION:"space"}],["looks_say",{MESSAGE:"Hallo"}]]]}]},{v1:["Punkte",0]});
console.log(JSON.stringify([make(5,[["looks_nextcostume"]]),make(10,[["motion_ifonedgebounce"]])]))'''], cwd=__file__.rsplit('/tests/', 1)[0]))

LABELS = """async()=>{await soReady();const out=[],tidy=s=>s.replace(/[\\s\\u00a0]+/g,' ').trim();
 for(const op of new Set([...Object.keys(SB_LABELS),...SB_MENU_OPS,...SB_SPECIAL])){
  const m=/^procedures_(call|proto)/.test(op)?{proccode:'x %s',argumentids:'["q"]',argumentnames:'["n"]',argumentdefaults:'[""]',warp:'false'}:undefined;
  try{const s=soScript({blocks:{a:{opcode:op,next:null,parent:null,inputs:{},fields:{},topLevel:true,mutation:m}}},'a').svg;
   if(s.querySelector('.planner_unknown'))out.push([op,'unknown']);
   const words=tidy([...s.querySelectorAll('.blocklyLabelField text')].map(t=>t.textContent).join(' ')),mine=tidy((SB_LABELS[op]?.[0]||'').replace(/%\\d+|[⚑↺↻]/g,' '));
   if(mine&&!(words===mine||op==='control_if_else'&&words===mine+' sonst'))out.push([op,mine,words]);
   if([...s.querySelectorAll('image')].some(i=>!i.getAttribute('href').startsWith('data:image')))out.push([op,'picture']);
  }catch(e){out.push([op,e.message])}}return out}"""

VALUES = """async()=>{const T=(op,fields,inputs={})=>[...soScript({blocks:{a:{opcode:op,next:null,parent:null,inputs,fields,topLevel:true}}},'a').svg.querySelectorAll('.blocklyInputField text,.blocklyDropdownText')].map(x=>x.textContent.replace(/\\u00a0/g,' ')).join('|');
 const N=v=>T('motion_movesteps',{},{STEPS:[1,v]});
 return [N([4,'10']),N([4,'abc']),N([4,'']),N([4,'1,5']),N([4,'007']),N([10,'x <b>']),T('event_whenkeypressed',{KEY_OPTION:['ä',null]}),T('event_whenkeypressed',{KEY_OPTION:['any',null]}),T('sensing_of',{PROPERTY:['Leben',null]}),T('event_whenbroadcastreceived',{BROADCAST_OPTION:['los','m']}),T('event_whenbackdropswitchesto',{BACKDROP:['Meer 2',null]})]}"""

ready = "document.querySelectorAll('.so-svg').length>0"
for eng in sys.argv[1:] or ('chromium',):
    M = eng + ': '
    with app('desktop', lang='de', engine=eng) as a:
        pg, ev = a.pg, a.pg.evaluate
        got = ev(LABELS)
        ok(M + 'every block with the text of Scratch', got == [], got)
        got = ev(VALUES)
        ok(M + 'every value as in the project', got == ['10', 'abc', '', '1,5', '007', 'x <b>', 'ä', 'beliebiges', 'Leben', 'los', 'Meer 2'], got)
        got = ev("()=>{const tg={blocks:{a:{opcode:'neu_block',next:'b',parent:null,inputs:{A:[1,[4,'3']]},fields:{B:['x',null]},topLevel:true},b:{opcode:'looks_show',next:null,parent:'a',inputs:{},fields:{}}}};return soScript(tg,'a').svg.textContent.replace(/\\u00a0/g,' ')}")
        ok(M + 'an unknown block is named', 'neu_block' in got and 'zeige dich' in got, got)
        text = 'Ein sehr langer Satz, den ein Schüler schreibt, damit die Figur viel zu sagen hat.'
        got = ev("v=>soScript({blocks:{a:{opcode:'looks_say',next:null,parent:null,inputs:{MESSAGE:[1,[10,v]]},fields:{},topLevel:true}}},'a').long", text)
        ok(M + 'a long text is written out', got == [text], got)

        show = """([a,b,svg])=>{const u=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));for(const p of [a,b]){p.__assets=new Map(p.targets.flatMap(t=>t.costumes.map(c=>[c.md5ext,u])))}
          window.__two=[a,b];const v=document.querySelector('#view');v.innerHTML='<div class="sb3" id="x"></div>';const x=document.querySelector('#x');x.append(sbDuo('Test',{project:b},{name:'Lösung',project:a}));soFill(x)}"""
        ev(show, [*PROJECT, SVG])
        pg.wait_for_function(ready)
        pg.wait_for_timeout(200)
        got = ev("""()=>[...document.querySelectorAll('.so-marks path:not(.so-halo)')].map(p=>{const s=p.closest('svg'),b=p.getBoundingClientRect();
          const g=[...s.querySelectorAll('g[data-id] > .blocklyPath')].filter(q=>!q.closest('.so-marks')&&q.getAttribute('d')===p.getAttribute('d')).map(q=>q.getBoundingClientRect()).find(q=>Math.abs(q.left-b.left)<2&&Math.abs(q.top-b.top)<2);
          return [p.getAttribute('class'),!!g]})""")
        ok(M + 'the marks are on their blocks', len(got) >= 3 and all(g for _, g in got) and {m for m, _ in got} <= {'sb-mod', 'sb-lack', 'sb-extra'}, got)
        ok(M + 'no simple blocks are left', ev("document.querySelectorAll('#x .block').length") == 0)
        ok(M + 'the same script is framed green', ev("document.querySelectorAll('.script.sb-same').length") == 2)
        c = "getComputedStyle(document.querySelector('#x .motion_movesteps > .blocklyPath')).fill"
        light = ev(c), ev("document.querySelector('#x').classList.add('so-paper')") or ev(c)
        ok(M + 'colours of Scratch, light ones for paper', light == ('rgb(76, 151, 255)', 'rgb(128, 181, 255)'), light)

        # ---------- the stage
        got = ev("""async()=>{const p=structuredClone({...window.__two[0],__assets:null});p.monitors=[{id:'v1',mode:'default',opcode:'data_variable',params:{VARIABLE:'Punkte'},visible:true,x:5,y:5},{id:'t',mode:'large',opcode:'sensing_timer',params:{},visible:false}];
          const pl=new SrPlayer(p),v=()=>sgMonitors(p,pl).map(m=>m.label+'='+m.value),a=v();const f=pl.targets.find(o=>!o.isStage);
          const th={target:f,player:pl};srShown(th,{fields:{VARIABLE:['Punkte','v1']}},'vars',false);const b=v();srShown(th,{fields:{VARIABLE:['Punkte','v1']}},'vars',true);return [a,b,v()]}""")
        ok(M + 'variables on the stage: shown, hidden, shown', got == [['Punkte=0'], [], ['Punkte=0']], got)
        got = ev("""()=>{const g=document.createElement('canvas').getContext('2d'),o={x:0,y:0,dir:90,size:100,style:'all around',shape:()=>srBoxShape(40,40),say:{text:'Hallo',type:'say'}},side=x=>(o.x=x,sgBubble(g,o),!!o.sayLeft);
          g.font='14px Helvetica, sans-serif';return [side(0),side(200),side(150),side(-200),sgWrap(g,'eins zwei drei vier fünf sechs sieben acht').length,sgWrap(g,'x'.repeat(100)).length>1,sgWrap(g,'a\\nb')]}""")
        ok(M + 'the bubble changes the side only at the edge', got[:4] == [False, True, True, False], got)
        ok(M + 'long texts in lines', got[4] > 1 and got[5] and got[6] == ['a', 'b'], got)

        # ---------- fonts of the costume editor
        got = ev("""async()=>{const f=async n=>{const r=await sbWithFonts(`<svg xmlns="http://www.w3.org/2000/svg"><text font-family="${n}">x</text></svg>`);return typeof r==='string'&&r.includes('font/woff2')};return [await f('Marker'),await f('Sans Serif'),await f('Arial')]}""")
        ok(M + 'text in costumes has its font', got == [True, True, False], got)

        # ---------- a figure of the library: its picture does not begin at 0, 0; the middle is counted from the zero of the viewBox
        got = ev('''async()=>{const svg=(a)=>`<svg xmlns="http://www.w3.org/2000/svg" ${a}><rect x="40" y="10" width="20" height="30" fill="#f00"/></svg>`,enc=s=>new TextEncoder().encode(s);
          const place=async(attrs,cx,cy)=>{const c={name:'k',assetId:'a',md5ext:'a.svg',dataFormat:'svg',bitmapResolution:1,rotationCenterX:cx,rotationCenterY:cy};
            const z=zipStore([{name:'project.json',data:enc(JSON.stringify({targets:[{isStage:true,name:'Stage'},{name:'A',costumes:[c]}]}))},{name:'a.svg',data:enc(svg(attrs))}]);
            srShapes.clear();const p=await srReadShapes(await sbRead(z instanceof Blob?new Uint8Array(await z.arrayBuffer()):z,[]));await sgLoad(p);
            const k=p.targets[1].costumes[0],q=sgPicture(p,k);return [q.w,q.h,q.cx,q.cy,k.shape.w,k.shape.h,k.shape.cx,k.shape.cy,k.shape.solid(10,15)]};
          return [await place('viewBox="40 10 20 30"',50,25),await place('viewBox="40 10 20 30" width="100%" height="7"',50,25),await place('width="60" height="40"',50,25)]}''')
        ok(M + 'the middle of a costume whose picture begins elsewhere', got[0] == got[1] == [20, 30, 10, 15, 20, 30, 10, 15, True] and got[2][:4] == [60, 40, 50, 25], got)
        ok(M + 'drawing leaves nothing that makes the page longer', ev('''()=>[...document.body.children].every(e=>e.id==='app'||e.offsetHeight===0||getComputedStyle(e).position==='fixed')'''))
        ok(M + 'no messages', not a.errors, a.errors[:4])

    with app('phone', lang='de', engine=eng, plat='android' if eng == 'chromium' else 'browser') as a:
        ev = a.pg.evaluate
        ev("SO.state=Promise.resolve(false)")
        ev(show, [*PROJECT, SVG])
        a.pg.wait_for_timeout(300)
        got = ev("[document.querySelectorAll('#x .so-svg').length,document.querySelectorAll('#x .so-wait').length,document.querySelectorAll('#x .block.sb-mod').length>0,document.scrollingElement.scrollWidth-innerWidth]")
        ok(M + 'without the library: the simple blocks', got[:3] == [0, 0, True] and got[3] <= 0, got)
        go(a.pg, 'help', 200)
        a.pg.click('[data-a=licences]')
        a.pg.wait_for_selector('.licences')
        got = ev("document.querySelector('.licences').textContent")
        ok(M + 'the licences can be read', all(x in got for x in ('Scratch Foundation', 'Apache License', 'Massachusetts Institute', 'SIL OPEN FONT', 'highlight.js')), got[:200])

print('scratch look', f'{bad} BAD' if bad else 'ok')
sys.exit(bool(bad))
