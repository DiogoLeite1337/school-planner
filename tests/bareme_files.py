"""The barème from any file (Excel, CSV, Word, PDF, pasted text) in any layout, another maximum for a test (60 → 30), and marks as
points or percent."""
import base64, pathlib, re, sys

from h import app, go

FX = pathlib.Path(__file__).parent / 'fixtures'
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


SEED = re.search(r'SEED = """(.*?)"""', (pathlib.Path(__file__).parent / 'bareme.py').read_text(encoding='utf-8'), re.S)[1]
READ = """async([n,b,hint])=>{const r=await readBaremeFile(new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n),hint||0);
  return {total:r.total,said:r.students,rules:r.rules.length,rows:bareme_rows(r,'part','Question',['K1','K2','K3','K4']).map(x=>[x.q||'',x.label,x.max,x._vals||[]])}}"""

# a barème made by chance, written as a table in one of many layouts; what is read has to be the same
CHANCE = """seed=>{let s=seed;const R=n=>{s=(s*1103515245+12345)&0x7fffffff;return s%n},P=a=>a[R(a.length)];
const words=['UML','Attributs privés','Constructeur','Méthode surface()','Boucle while','Affichage correct','Farben der Bühne','Figur bewegt sich nach rechts','Kostüm wechseln','Titre et mise en forme','Formule SOMME','Nom du fichier','Schleife mit Abbruch'];
const nq=1+R(4),qs=[];for(let i=0;i<nq;i++){const k=nq===1?2+R(5):1+R(4);qs.push({t:P(words)+' '+i,parts:Array.from({length:k},(_,j)=>({t:P(words)+' x'+j,p:P([1,2,3,4,5,2.5,1.5,6,0.5,0.75,8])}))})}
const total=Math.round(qs.flatMap(q=>q.parts).reduce((a,p)=>a+p.p,0)*100)/100;
const o={head:R(4)>0,no:R(3),sub:P(['none','above','row','below','title']),unit:R(3)===0,total:R(2),title:R(2),blank:R(3)===0,stud:R(4)===0,comma:R(2),extra:R(4)===0};
if(!o.head){if(o.sub==='row')o.sub='title';o.stud=0} if(nq===1)o.sub='none';
const fmt=n=>o.unit?String(n).replace('.',',')+P([' P.',' pts',' points']):(o.comma?String(n).replace('.',','):n);
const H=P([['N°','Critère','Points'],['Nr.','Kriterium','Punkte'],['','Aufgabe','Max.'],['No.','Description','Points max'],['N°','Élément','Barème'],['#','Beschreibung','Pkt.']]);
const c=(no,t,p,st)=>[...(o.no?[no]:[]),t,p,...(o.extra?['']:[]),...(o.stud?st:[])],rows=[];
if(o.title)rows.push([P(['Barème Test 2','Bewertungsschema 5G8','Lycée Test'])]);if(o.blank)rows.push([]);
if(o.head)rows.push(c(H[0],H[1],H[2],['Weber Lea','Muller Tom']));
qs.forEach((q,i)=>{const s=Math.round(q.parts.reduce((a,p)=>a+p.p,0)*100)/100;
 if(o.sub==='title')rows.push([P(['Question ','Aufgabe ','Exercice '])+(i+1)+' : '+q.t]);
 if(o.sub==='row')rows.push(c('',P(['Question ','Aufgabe '])+(i+1)+' : '+q.t,'',['','']));
 if(o.sub==='above')rows.push(c(String(i+1),o.no?q.t:'Question '+(i+1)+' : '+q.t,fmt(s),['','']));
 q.parts.forEach((p,j)=>rows.push(c(o.no===1?(i+1)+'abcdefg'[j]:(o.no===2?(i+1)+'.'+(j+1):''),p.t,fmt(p.p),[0,p.p])));
 if(o.sub==='below')rows.push(c('','Total question '+(i+1),fmt(s),['','']));
 if(o.blank)rows.push([])});
if(o.total)rows.push(c('',P(['Total','Gesamt','Summe','TOTAL']),fmt(total),['','']));
const r=biBest(rows,0),n=qs.flatMap(q=>q.parts).length,g=bareme_rows(r,'part','Question');
return r.total===total&&g.length===n?null:[total,n,r.total,g.length,JSON.stringify(rows)]}"""

# a test with marks made by chance, set to another maximum
SCALE = """seed=>{let s=seed;const R=n=>{s=(s*1103515245+12345)&0x7fffffff;return s%n};
 const k=R(5),list=Array.from({length:k},(_,i)=>{const max=(1+R(20))/2,b={id:'b'+i,label:'L'+i,max};if(max>=2&&R(2))b.rules=[{id:'a'+i,text:'+',pts:max/2},{id:'c'+i,text:'+',pts:max/2},{id:'d'+i,text:'-',pts:-0.5}];return b});
 const old=k?baremeSum({bareme:list}):60,e={id:'sc',classId:'c1',title:'s',maxPoints:old,bareme:list,studentIds:[]};S.exams=S.exams.filter(x=>x.id!=='sc');S.examResults=S.examResults.filter(r=>r.examId!=='sc');S.exams.push(e);
 const sts=studentsOf('c1').slice(0,6);sts.forEach((x,i)=>{const r=G.result('sc',x.id);r.status='written';if(!k)r.points=R(121)/2;else list.forEach(b=>setCritState(r,b,b.rules&&R(2)?{on:b.rules.filter(()=>R(2)).map(z=>z.id)}:{on:[],from:R(b.max*2+1)/2}))});
 CACHE.memo.clear();const pct=()=>sts.map(x=>G.score(e,G.peek('sc',x.id))/e.maxPoints),ticks=()=>JSON.stringify(sts.map(x=>e.bareme.map(b=>ticksOf(b,G.peek('sc',x.id)).length)));
 const p0=pct(),t0=ticks(),max=[30,20,60,15,40,100,12.5][R(7)],exact=!!R(2);rescaleExam(e,max,{marks:true,exact});const p1=pct(),out=[];
 if(e.maxPoints!==max)out.push('max');if(k&&baremeSum(e)!==max)out.push('sum '+baremeSum(e)+' '+max);
 if(e.bareme.some(b=>!(b.max>0)))out.push('nothing left');if(sts.some(x=>e.bareme.some(b=>G.peek('sc',x.id).criteria[b.id]>b.max+1e-9)))out.push('over');
 if(exact&&p0.some((a,i)=>Math.abs(a-p1[i])>0.012+0.02*k*2/max))out.push('percent '+p0+' '+p1);
 if(e.bareme.some(b=>b.rules&&Math.abs(b.rules[0].pts+b.rules[1].pts-b.max)>0.004))out.push('lines');
 if(ticks()!==t0)out.push('ticks');return out.length?[seed,old,max,exact,out]:null}"""

WIDE = 'document.scrollingElement.scrollWidth-innerWidth'
EX = "S.exams.find(e=>e.id==='ex')"

for mode, plat, lang in (('desktop', 'browser', 'fr'), ('phone', 'android', 'de')):
    with app(mode, plat=plat, lang=lang, style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '
        ev(SEED)
        if mode == 'desktop':
            got = [x for x in (ev(CHANCE, i * 7919 + 13) for i in range(600)) if x]
            ok('600 tables made by chance are read right', not got, got[:2])
            got = [x for x in (ev(SCALE, i * 104729 + 7) for i in range(400)) if x]
            ok('400 tests with another maximum: sums, lines, percent stay right', not got, got[:3])
            ev("()=>{S.exams=S.exams.filter(x=>x.id!=='sc');S.examResults=S.examResults.filter(r=>r.examId!=='sc');commit()}")
            read = lambda f: ev(READ, [f, base64.b64encode((FX / f).read_bytes()).decode(), 0])
            r = read('bareme_two_tables.docx')
            want = [['Question 1 : Das Haus', '1a Farben', 5, []], ['Question 1 : Das Haus', '1b Fenster', 25, []], ['Question 2 : Der Baum', '2a Stamm', 10, []], ['Question 2 : Der Baum', '2b Blätter', 20, []]]
            ok('Word: a table per question', r['rows'] == want, r)
            ok('the same as PDF', read('bareme_two_tables.pdf')['rows'] == want, read('bareme_two_tables.pdf'))
            r = read('bareme_latex.pdf')
            ok('PDF made with LaTeX: 3 questions, 11 parts, 60 points, rules', [r['total'], len(r['rows']), len({x[0] for x in r['rows']})] == [60, 11, 3] and r['rules'] > 3, r)
            r = read('bareme_semi.csv')
            ok('CSV as Excel saves it (old letters, comma, title above)', [x[1:3] for x in r['rows']] == [['Diagramme de classes été', 4.5], ['Méthodes', 5.5]], r)
            r = read('bareme_students.xlsx')
            ok('correction grid with the points of the students', r['said'] == ['Lea Weber', 'Tom Muller'] and [x[3] for x in r['rows']] == [[6, 3], [4, 4], [15, 10]], r)
            what = lambda f: ev("async([n,b])=>(await detectFile(new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],n))).type", [f, base64.b64encode((FX / f).read_bytes()).decode()])
            ok('the import page knows a barème', {what(f.name) for f in FX.glob('bareme*')} == {'bareme'}, [(f.name, what(f.name)) for f in FX.glob('bareme*')])
            t = lambda s, h=0: ev("([s,h])=>{const r=readBaremeText(s,h);return [r.total,r.questions.length]}", [s, h])
            ok('values of a template stay', ev("(()=>{const r=readBaremeText('\\\\exo{Le {{club=tennis}}}\\n\\\\critere{a}{Total {{=3*prix|0,00}} €}{4}');return [r.questions[0].title,bareme_rows(r,'part')[0].label]})()") == ['Le {{club=tennis}}', '1a Total {{=3*prix|0,00}} €'], ev("(()=>{const r=readBaremeText('\\\\exo{Le {{club=tennis}}}\\n\\\\critere{a}{Total {{=3*prix|0,00}} €}{4}');return [r.questions[0].title,bareme_rows(r,'part')[0].label]})()"))
            ok('typed lines', t('UML : 10 points\nCode : 7,5 P.\n- Test (2.5 pts)') == [20, 3] and t('UML: 10\nCode: 40\nTests: 10') == [60, 3], t('UML : 10 points\nCode : 7,5 P.\n- Test (2.5 pts)'))
            ok('a table from Markdown', t('| Critère | Points |\n|---|---|\n| UML | 4 |\n| Code | 6 |') == [10, 2])
            ok('text without points: nothing is invented', t('Bonjour,\nvoici le test de demain.\nLaura') == [0, 0])
            p = "([v,m])=>{const x=parseScoreInput(v,m);return x&&[x.status,x.points]}"
            ok('typed marks: only real numbers', [ev(p, [v, 60]) for v in ('45', '45,5', '12/20', '75%', 'a', '-5', '12abc', '4 5', '')] == [['written', 45], ['written', 45.5], ['written', 36], ['written', 45], ['absent', None], None, None, None, ['pending', None]])

        # ---------- pasting, with the points of the students
        ev("()=>{const e=" + EX + ";e.bareme=[];e.maxPoints=60;S.examResults=S.examResults.filter(r=>r.examId!=='ex');commit()}")
        names = ev("studentsOf('c3').slice(0,2).map(s=>s.name)")
        go(pg, 'grades/c3/exam/ex/bareme', 200)
        pg.click('[data-a=bmImport]')
        pg.wait_for_selector('.menu')
        pg.locator('.menu button').nth(1).click()
        pg.fill('[data-paste]', f'N°\tCritère\tMax\t{names[0]}\t{names[1]}\n1a\tUML\t10\t8\t4,5\n1b\tCode\t15\t15\t0\n2\tTest\t5\t2,5\t')
        pg.click('.modal [data-ok]')
        pg.wait_for_selector('[data-fitto]')
        ok(M + 'preview: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        pg.locator('[data-people]').check()
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(300)
        sc = "S.examResults.filter(r=>r.examId==='ex'&&r.status==='written').map(r=>G.score(" + EX + ",r))"
        ok(M + 'pasted: barème, maximum and marks', ev(EX + '.maxPoints') == 30 and ev(EX + '.bareme.map(b=>b.max)') == [10, 15, 5] and ev(sc) == [25.5, 4.5], [ev(EX), ev(sc)])

        # ---------- another maximum
        pg.click('[data-a=examRescale]')
        pg.click('.modal [data-n="60"]')
        ok(M + 'says what happens', '25,5' in pg.inner_text('.modal [data-say]') and '51' in pg.inner_text('.modal [data-say]'), pg.inner_text('.modal [data-say]'))
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(300)
        ok(M + '30 → 60: marks and lines follow', ev(sc) == [51, 9] and ev(EX + '.bareme.map(b=>b.max)') == [20, 30, 10], [ev(sc), ev(EX + '.bareme')])
        ev('A.undo?A.undo():0')
        pg.wait_for_timeout(200)
        ok(M + 'one step back', ev(sc) == [25.5, 4.5] and ev(EX + '.maxPoints') == 30, ev(sc))
        # in the form of the test
        go(pg, 'grades/c3/exam/ex', 200)
        pg.click('[data-a=examEdit]')
        pg.fill('.modal [name=maxPoints]', '20')
        pg.click('.modal [data-ok]')
        pg.wait_for_selector('.modal [data-max]')
        ok(M + 'the form asks what happens to the marks', pg.input_value('.modal [data-max]') == '20' and ev(EX + '.maxPoints') == 30)
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(300)
        ok(M + '30 → 20', ev(sc) == [17, 3] and ev(EX + '.maxPoints') == 20, ev(sc))

        # ---------- points or percent
        pg.locator('[data-a=markView][data-v=percent]').first.click()
        pg.wait_for_timeout(200)
        cell = "document.querySelector('[data-tot]').textContent"
        ok(M + 'a test in percent', ev(cell).replace(' ', ' ') == '85 %', ev(cell))
        go(pg, 'grades/c1', 200)
        inp = pg.locator('.score-in').first
        inp.fill('75')
        inp.press('Enter')
        pg.wait_for_timeout(150)
        ok(M + 'percent typed, points stored', ev("[document.querySelector('.score-in').value,(()=>{const i=document.querySelector('.score-in');return G.peek(i.dataset.ex,i.dataset.sid).points/S.exams.find(e=>e.id===i.dataset.ex).maxPoints})()]") == ['75 %', 0.75])
        ok(M + 'gradebook: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        if mode == 'phone':  # there it is in the menu
            pg.locator('[data-a=gbView]').tap()
            pg.locator('.menu button').first.tap()
        else:
            pg.locator('[data-a=markView][data-v=points]').first.click()
        pg.wait_for_timeout(150)
        ok(M + 'and back to points', '%' not in pg.locator('.score-in').first.input_value())
        ok(M + 'no errors', not a.errors, a.errors[:4])

print('bareme files', 'ok' if not bad else f'{bad} BAD')
sys.exit(bool(bad))
