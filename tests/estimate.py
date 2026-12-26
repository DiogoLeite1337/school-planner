"""Points, more or less: the estimate from the checks, with a barème and without one, in the code review (Java, Scratch) and in
the Scratch viewer, up to the gradebook."""
import io, pathlib, sys, zipfile

import java_class as J
import scratch_class as C
from h import app, go

bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


tmp = pathlib.Path('/tmp/estimate')
tmp.mkdir(exist_ok=True)
D = C.load(tmp)
C.pack(C.folders(D), tmp / 'Klasse.zip')
C.pack(C.flat(D), tmp / 'flach.zip')
SOL = [tmp / n for n in C.solution(D)]
for n, b in C.solution(D).items():
    (tmp / n).write_bytes(b)


def umz(files):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        for n, s in files.items():
            z.writestr(f'Test/src/{n}', s)
    return b.getvalue()


with zipfile.ZipFile(tmp / 'Java.zip', 'w') as z:
    for n, (f, _) in J.CLASS.items():
        z.writestr(f'{n}/{n.replace(" ", "_")}.umz', umz(f))
(tmp / 'Solution.umz').write_bytes(umz(J.SOL))
(tmp / 'broken.zip').write_bytes(b'no zip')
zipfile.ZipFile(tmp / 'empty.zip', 'w').writestr('a.txt', 'x')

CLASS = """([names,b,cls,ex])=>{names.forEach((n,i)=>S.students.push({id:'x'+i,classId:cls,name:n,order:50+i,notes:'',group:''}));S.classes.find(c=>c.id===cls).groups=0;
  S.exams.push({...S.exams.find(x=>x.id==='e3'),id:ex,classId:cls,title:'Estimate',maxPoints:60,bareme:b.map((x,i)=>({id:'b'+i,label:x[0],max:x[1],q:x[2]}))});commit()}"""
WIDE = 'document.scrollingElement.scrollWidth-innerWidth'
READY = '(!CR.ck||!CR.ck.busy)&&!ckOpen(curReview()).length'
PICK = "([sel,v])=>{const s=$(sel);s.value=v;s.dispatchEvent(new Event('change',{bubbles:true}))}"


def choose(pg, click, files):
    with pg.expect_file_chooser() as fc:
        pg.click(click)
    fc.value.set_files([str(f) for f in files])


for mode, plat, lang in (('desktop', 'browser', 'en'), ('phone', 'android', 'fr')):
    with app(mode, plat=plat, lang=lang, style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '

        if mode == 'desktop':
            # ---------- the sums themselves
            est = "([crit,st,own])=>{const checks=st.map((s,i)=>({id:'c'+i,crit:s[0],rule:s[2]||''})),results=Object.fromEntries(st.map((s,i)=>['c'+i,typeof s[1]==='string'?{st:s[1],cases:[]}:s[1]]));const e=ckEstimatePoints({crit,checks,results,outOf:60,own:b=>(own||{})[b.id]});return e&&[e.points,e.low,e.high,e.max,e.open]}"
            B = [{'id': 'a', 'max': 10, 'q': '1'}, {'id': 'b', 'max': 20, 'q': '1'}, {'id': 'c', 'max': 30, 'q': '2'}]
            ok('everything right = all points', ev(est, [B, [['a', 'pass'], ['b', 'pass'], ['c', 'pass']]]) == [60, 60, 60, 60, 0])
            ok('nothing there = no points', ev(est, [B, [['a', 'missing'], ['b', 'missing'], ['c', 'missing']]]) == [0, 0, 0, 60, 0])
            ok('a line without a check counts like its question', ev(est, [B, [['a', 'pass'], ['c', 'missing']]]) == [30, 10, 30, 60, 20])
            ok('typed points stay', ev(est, [B, [['a', 'missing'], ['b', 'pass'], ['c', 'pass']], {'a': 7.5}]) == [57.5, 57.5, 57.5, 60, 0])
            ok('without a barème the checks share the total', ev(est, [[], [['', 'pass'], ['', 'pass'], ['', 'missing']]]) == [40, 40, 40, 60, 0])
            ok('three of four calls right are worth more than none', ev(est, [[], [['', {'st': 'fail', 'cases': [{'st': 'pass'}] * 3 + [{'st': 'fail'}]}]]])[0] > ev(est, [[], [['', 'fail']]])[0])
            ok('without results there is no estimate', ev(est, [B, [['a', 'sol']]]) is None)
            R = [{'id': 'a', 'max': 5, 'rules': [{'id': 'r1', 'pts': 2}, {'id': 'r2', 'pts': 3}]}]
            ok('lines that give points count with their points', ev(est, [R, [['a', 'pass', 'r1'], ['a', 'missing', 'r2']]])[0] == 2)
            ok('one = one, not “1 lessons”', ev("[t('{n} lessons moved',{n:1}),t('{n} lessons moved',{n:2})]") == ['1 lesson moved', '2 lessons moved'])
            ok('questions with and without a heading are counted on', ev("baremeGroups([{q:'A',label:'x'},{q:'A',label:'y'},{label:'z'},{label:'w'},{q:'B',label:'v'}]).flatMap(g=>g.items.map(i=>i.no))") == ['1.1', '1.2', '2', '3', '4.1'])

        # ---------- Scratch viewer
        ev(CLASS, [list(D['students']), D['bareme'], 'c2', 'es'])
        go(pg, 'scratch', 200)
        ev("()=>{SBX.classId='c2';SBX.group=''}")
        pg.set_input_files('[data-sb-files]', str(tmp / ('flach.zip' if mode == 'phone' else 'Klasse.zip')))
        pg.wait_for_selector('[data-a=sbReview]', timeout=20000)
        choose(pg, '[data-a=sbSolution]', SOL)
        pg.wait_for_function('SBX.pts?.done', timeout=60000)
        who = "Object.fromEntries([...SBX.pts.who].map(([k,v])=>[k,[v.points,v.max]]))"
        p = ev(who)
        ok(M + 'viewer, no test: points of 60', p['Anna Weber'] == [60, 60] and p['Ben Muller'] == [60, 60] and 25 < p['Hugo Lang'][0] < 45 and p['Jan Kremer'][0] < 20, p)
        ok(M + 'no percent any more', '%' not in pg.inner_text('.sb-overview') and '/ 60' in pg.inner_text('.sb-overview'))
        pg.fill('[data-c=sbOutOf]', '30')
        pg.press('[data-c=sbOutOf]', 'Tab')
        pg.wait_for_function('SBX.pts?.done&&SBX.outOf===30', timeout=60000)
        ok(M + 'viewer: another maximum', ev(who)['Anna Weber'] == [30, 30])
        ev(PICK, ['[data-c=sbExam]', 'es'])
        pg.wait_for_function("SBX.examId==='es'&&SBX.pts?.done", timeout=60000)
        view = {k: v[0] for k, v in ev(who).items()}
        ok(M + 'viewer: with the barème of the test', view['Ben Muller'] == 60 and view['Jan Kremer'] < 15, view)
        ok(M + 'viewer: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        for f in ('broken.zip', 'empty.zip'):
            pg.set_input_files('[data-sb-files]', str(tmp / f))
            pg.wait_for_function("document.querySelectorAll('.toast').length>0")
            ok(M + f'{f}: said, and what is open stays open', ev('sbWho().length') == 11)

        # ---------- on to the code review
        pg.click('[data-a=sbReview]')
        pg.wait_for_function("route.page==='code'&&CR&&CR.id===route.args[0]&&CR.solFiles?.length&&" + READY, timeout=60000)
        rid = ev('curReview().id')
        got = ev("Object.fromEntries(CR.projects.map(p=>[projName(curReview(),p),ckEstimate(curReview(),p).points]))")
        ok(M + 'the review has the test, the checks and the same points', ev("curReview().examId") == 'es' and all(got[k] == v for k, v in view.items()), (got, view))
        ev("()=>{crSel=CR.projects.find(p=>projName(curReview(),p)==='Felix Hoffmann').name;rerender()}")
        pg.wait_for_selector('.ck-est')
        ok(M + 'one copy: the estimate', '/ 60' in pg.inner_text('.ck-est'), pg.inner_text('.ck-est'))
        pg.locator('.ck-guess').first.click()
        pg.wait_for_timeout(150)
        one = ev("(()=>{const s=projState(curReview(),crSel);return [Object.keys(s.crit).length,Object.values(s.auto),stGuessed(s)]})()")
        ok(M + 'one line taken over is marked as estimated', one == [1, [2], True], one)
        go(pg, f'code/{rid}/checks', 250)
        ok(M + 'results: nothing wider than the window', ev(WIDE) <= 0, ev(WIDE))
        pg.click('[data-a=ckGuessClass]')
        pg.click('[data-yes]')
        pg.wait_for_timeout(250)
        pts = ev("Object.fromEntries(CR.projects.map(p=>[projName(curReview(),p),+projState(curReview(),p.name).points]))")
        ok(M + 'the whole class at once', pts == got, (pts, got))
        ok(M + 'nothing left to take over', pg.locator('[data-a=ckGuessClass]').count() == 0)
        go(pg, f'code/{rid}', 250)
        pg.click('[data-a=crToBook]')
        pg.wait_for_selector('.modal [data-ok]')
        ok(M + 'gradebook: says which marks are only estimated', 'Felix Hoffmann' in pg.locator('.modal .callout.warn').inner_text())
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(250)
        book = ev("Object.fromEntries(S.students.filter(s=>/^x\\d/.test(s.id)&&s.classId==='c2').map(s=>[s.name,G.score(S.exams.find(e=>e.id==='es'),G.peek('es',s.id))]))")
        ok(M + 'the marks are in the gradebook', book == got, (book, got))
        ev("()=>{const s=projState(curReview(),crSel);s.done=true;commit()}")
        ok(M + 'corrected = confirmed', ev("[stGuessed(projState(curReview(),crSel)),pointsText(curReview(),projState(curReview(),crSel)).startsWith('≈')]") == [False, False])

        # ---------- Java: one button from nothing to the points
        go(pg, 'code', 200)
        pg.set_input_files('[data-cr-files]', str(tmp / 'Java.zip'))
        pg.wait_for_function("CR&&CR.projects?.length===16&&location.hash.length>7", timeout=20000)
        pg.wait_for_timeout(200)
        choose(pg, '[data-a=ckEstimateStart]', [tmp / 'Solution.umz'])
        pg.wait_for_selector('.ck-about', timeout=60000)
        jav = "Object.fromEntries(CR.projects.map(p=>{const e=ckEstimate(curReview(),p);return [p.name.split('/').pop(),[e.points,e.max]]}))"
        p = ev(jav)
        ok(M + 'Java: solution, checks and points of 60 with one button', p['Adam Alex'] == [60, 60] and p['Berg Bea'] == [60, 60] and p['Orban Ole'][0] <= 25 and 40 < p['Jung Jan'][0] < 56, p)
        pg.fill('.ck-outof', '30')
        pg.press('.ck-outof', 'Tab')
        pg.wait_for_timeout(200)
        ok(M + 'Java: another maximum', ev(jav)['Adam Alex'] == [30, 30])
        pg.click('[data-a=ckGuessClass]')
        pg.click('[data-yes]')
        pg.wait_for_timeout(200)
        ok(M + 'Java: totals taken over', ev("projState(curReview(),CR.projects[0].name).points") == '30')
        # the test comes later: its barème is linked by its words, the totals of 30 are gone
        ev(CLASS, [[], J.BAREME, 'c3', 'ej'])
        ev("()=>{const r=curReview();r.classId='c3';commit()}")
        jid = ev('curReview().id')
        go(pg, f'code/{jid}', 200)
        pg.wait_for_function('CR&&CR.sol&&' + READY, timeout=60000)
        ev(PICK, ['[data-c=crExam]', 'ej'])
        pg.wait_for_function(READY, timeout=60000)
        crit = ev('curReview().checks.map(c=>c.crit)')
        ok(M + 'Java: the barème of a test chosen later is linked', sorted(crit) == sorted(f'b{i}' for i in range(len(J.BAREME))), crit)
        ok(M + 'Java: totals for another maximum are gone', ev("CR.projects.every(p=>!projState(curReview(),p.name).points)"))
        note = pg.inner_text('.ck-est')
        ok(M + 'Java: says that the barème has another sum than the test', '26' in note and '60' in note, note)

        # ---------- a file without a program is no dead end
        go(pg, 'code', 200)
        n = ev('S.reviews.length')
        pg.set_input_files('[data-cr-files]', str(tmp / 'empty.zip'))
        pg.wait_for_function("[...document.querySelectorAll('.toast')].some(x=>x.innerText.includes('.umz'))", timeout=20000)
        ok(M + 'a file without a program makes no empty review and says why', ev('S.reviews.length') == n and not ev('route.args[0]'))
        errs = [e for e in a.errors if 'valid zip' not in e]
        ok(M + 'no errors', not errs, errs[:4])

print('estimate', 'ok' if not bad else f'{bad} BAD')
sys.exit(bool(bad))
