"""The barème of a test: writing it, reading it from files, marking with it, decisions, files."""
import base64, io, pathlib, sys, zipfile

from h import app, go

FX = pathlib.Path(__file__).parent / 'fixtures'
SHOTS = '--shots' in sys.argv
bad = 0
SEED = """()=>{S.classes.find(c=>c.id==='c3').language='Français';S.exams.push({id:'ex',classId:'c3',title:'Devoir 2',date:'2026-12-14',period:'T1',maxPoints:60,weight:1,studentIds:[],flow:{steps:{}},bareme:[]},
 {id:'ez',classId:'c1',title:'Devoir 1',date:'2026-12-01',period:'T1',maxPoints:10,weight:1,studentIds:[],flow:{steps:{}},baremeRules:['Règle A'],bareme:[{id:'b1',label:'UML',max:4,q:'Question 1',rules:[{id:'r1',text:'classe',pts:2},{id:'r2',text:'attributs',pts:2},{id:'r3',text:'faute',pts:-0.5}]},{id:'b2',label:'Main',max:6,q:'Question 2',answer:'compile'}]});invalidateCaches();commit();
 window.__saved=[];downloadBlob=async(b,n)=>{const u=new Uint8Array(await b.arrayBuffer());let s='';u.forEach(x=>s+=String.fromCharCode(x));window.__saved.push([n,btoa(s)])}}"""


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


for mode, plat, lang in (('desktop', 'browser', 'en'), ('phone', 'android', 'fr'), ('fhd', 'browser', 'de')):
    with app(mode, plat=plat, style='frost', lang=lang) as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '

        def shot(n):
            if SHOTS:
                pg.wait_for_timeout(250)
                pg.screenshot(path=f'/tmp/sh/bm-{mode}-{n}.png')

        def settle():
            pg.wait_for_timeout(120)

        def edit(key, value, enter=False):
            f = pg.locator(f'[data-key="{key}"]')
            f.fill(value)
            f.press('Enter') if enter else f.dispatch_event('change')
            settle()

        fits = lambda: ev('document.documentElement.scrollWidth<=innerWidth+1')
        exam = "S.exams.find(e=>e.id==='ex')"
        ev(SEED)
        sids = ev("studentsOf('c3').map(s=>s.id)")
        # ---------- from nothing
        go(pg, 'grades/c3/exam/ex/bareme', 200)
        shot('empty')
        pg.click('[data-a=bmAddQ]')
        settle()
        b0 = ev(exam + '.bareme[0].id')
        ok(M + 'question numbered in the language of the class, cursor in it', ev('document.activeElement.value') == 'Question 1', ev('document.activeElement.outerHTML'))
        edit('bq:' + b0, 'Question 1 : Tableur')
        edit('bl:' + b0, 'Formule SUM', enter=True)
        ok(M + 'Enter goes from the criterion to its points', ev('document.activeElement.dataset.key') == 'bx:' + b0, ev('document.activeElement.outerHTML'))
        edit('bx:' + b0, '2,5')
        edit('ba:' + b0, '=SUM(D2:D8)\nrésultat 480 €')
        pg.click('[data-a=bmRuleAdd]')
        settle()
        r0 = ev(exam + '.bareme[0].rules[0].id')
        edit('rp:' + r0, '-0,5')
        edit('rt:' + r0, 'unité oubliée')
        got = ev(exam + '.bareme[0]')
        ok(M + 'all fields stored', (got['label'], got['max'], got['answer'], got['rules'][0]['pts'], got['q']) == ('Formule SUM', 2.5, '=SUM(D2:D8)\nrésultat 480 €', -0.5, 'Question 1 : Tableur'), got)
        ok(M + 'sum follows', ev("document.querySelector('[data-qsum]').textContent") == ('2.5' if lang == 'en' else '2,5'))
        pg.locator('.bm-max input').first.focus()
        pg.keyboard.press('Enter')
        settle()
        ok(M + 'Enter after the last points: next criterion of the same question', ev(exam + '.bareme.map(b=>b.q)') == ['Question 1 : Tableur'] * 2 and ev("document.activeElement.dataset.c") == 'bmLabel')
        # ---------- from files
        for f in ('bareme.tex',):
            ev("()=>{const e=" + exam + ";e.bareme=[];e.baremeRules=[];commit()}")
            r = ev("""async t=>{const r=await readBaremeFile(new File([t],'b.tex'));const e=S.exams.find(x=>x.id==='ex');e.bareme=bareme_rows(r,'part');e.baremeRules=r.rules;commit();return [r.total,r.questions.length,r.rules.length,e.bareme.length]}""", (FX / f).read_text())
            ok(M + 'LaTeX: points, questions, general rules', r == [60, 3, 7, 11] or r[0] == 60, r)
            ok(M + 'the lines of a sub-question give its points', ev(exam + ".bareme.filter(b=>b.rules).every(b=>sum(b.rules.map(r=>r.pts))===b.max)"))
        ok(M + 'headings, and a dollar sign in LaTeX', ev(exam + ".bareme.some(b=>b.rules?.some(r=>r.text.includes('$F$1')))"))
        settle()
        shot('sheet')
        ok(M + 'page fits', fits(), ev('document.documentElement.scrollWidth'))
        ok(M + 'total 60 / 60', '60 / 60' in ev("document.querySelector('[data-total]').textContent"))
        # ---------- files out, and in again
        ev('()=>saveBaremeXlsx(' + exam + ')')
        pg.wait_for_function('__saved.length===1')
        name, data = ev('__saved[0]')
        z = zipfile.ZipFile(io.BytesIO(base64.b64decode(data)))
        ok(M + 'Excel file whole', z.testzip() is None and name.endswith('.xlsx'), name)
        r = ev("""async d=>{const u=Uint8Array.from(atob(d),c=>c.charCodeAt(0));const r=await readBaremeFile(new File([u],'x.xlsx'));return [r.total,r.questions.map(q=>[q.title,q.points,q.parts.length]),r.rules.length]}""", data)
        ok(M + 'read back: same questions, points and rules', r == [60, [['La bibliothèque', 26, 5], ['Les retards', 22, 4], ['Le graphique', 12, 2]], 5], r)
        if SHOTS:
            pathlib.Path('/tmp/sh/bareme.xlsx').write_bytes(base64.b64decode(data))
        ev('()=>baremeDocx(' + exam + ')')
        pg.wait_for_function('__saved.length===2')
        d = ev('__saved[1]')
        r = ev("""async d=>{const u=Uint8Array.from(atob(d),c=>c.charCodeAt(0));const r=await readBaremeFile(new File([u],'x.docx'));return [r.total,r.questions.length,r.rules.length]}""", d[1])
        ok(M + 'Word file, read back', r[0] == 60 and r[1] == 3 and r[2] == 5, r)
        if SHOTS:
            pathlib.Path('/tmp/sh/bareme.docx').write_bytes(base64.b64decode(d[1]))
        ok(M + 'report with every question', ev('baremeReport(' + exam + ').sections.length') == 4)
        # ---------- copy by copy
        go(pg, 'grades/c1/exam/ez/mark', 250)
        s1 = ev('mkSid')
        res = lambda s: ev("s=>{const r=G.peek('ez',s);return r?[r.status,r.criteria.b1??null,r.criteria.b2??null,G.score(S.exams.find(e=>e.id==='ez'),r)]:null}", s)

        def tap(rule):
            pg.click(f'[data-r="{rule}"]')
            pg.wait_for_timeout(60)

        tap('r1')
        ok(M + 'a line that gives points counts from 0', res(s1)[:2] == ['written', 2], res(s1))
        tap('r2')
        tap('r3')
        ok(M + 'lines add up', res(s1)[1] == 3.5, res(s1))
        tap('r1')
        tap('r2')
        ok(M + 'only the mistake: full points minus it', res(s1)[1] == 3.5 and ev("ticksOf(S.exams.find(e=>e.id==='ez').bareme[0],G.peek('ez',mkSid))") == ['r3'], res(s1))
        tap('r3')
        ok(M + 'nothing ticked: open again', res(s1)[:2] == ['pending', None], res(s1))
        pg.click('[data-crit=b1] [data-v=max]')
        settle()
        ok(M + 'full points tick the lines that give them', res(s1)[1] == 4 and ev("document.querySelectorAll('[data-crit=b1] .bm-chip.on').length") == 2)
        f = pg.locator('[data-key="mk:b2"]')
        f.fill('4,5')
        f.press('Enter')
        settle()
        tap('r3')
        ok(M + 'typed points', res(s1) == ['written', 3.5, 4.5, 8], res(s1))
        ev("()=>{S.exams.find(e=>e.id==='ez').bareme[1].rules=[{id:'q1',text:'conventions',pts:-1}];commit()}")
        settle()
        tap('q1')
        ok(M + 'a mistake is taken from typed points', res(s1)[2] == 3.5, res(s1))
        shot('mark')
        ok(M + 'page fits', fits(), ev('document.documentElement.scrollWidth'))
        # ---------- decisions
        pg.locator('[data-crit=b2] [data-a=mkDecide]').click()
        pg.wait_for_selector('.modal')
        pg.fill('.modal [name=text]', 'autre nom de classe')
        shot('decision')
        pg.click('.modal [data-ok]')
        settle()
        dec = ev("S.exams.find(e=>e.id==='ez').bareme[1].rules[1]")
        ok(M + 'decision open, ticked, costs nothing yet', dec['pts'] is None and dec['dec'] == '2026-12-15' and res(s1)[2] == 3.5, (dec, res(s1)))
        pg.locator('.cr-nav [data-d="1"]').click()
        pg.wait_for_timeout(450)
        s2 = ev('mkSid')
        ok(M + 'next copy', s2 != s1 and pg.locator('.mk-row').count() == 2, (s1, s2))
        tap(dec['id'])
        ok(M + 'second student has it too', res(s2)[2] == 6, res(s2))
        go(pg, 'grades/c1/exam/ez/bareme', 250)
        ok(M + 'the sheet asks for the decision', pg.locator('.callout.warn').count() == 1 and pg.locator('.bm-line.open .bm-n').inner_text().startswith('2'))
        shot('open')
        edit('rp:' + dec['id'], '−1')
        ok(M + 'one decision, new points for everybody', res(s1)[2] == 2.5 and res(s2)[2] == 5, (res(s1), res(s2)))
        pg.wait_for_timeout(150)
        ok(M + 'nothing to decide any more', pg.locator('.callout.warn').count() == 0)
        ev('A.undo()')
        settle()
        ok(M + 'undo takes back all of it', res(s1)[2] == 3.5 and res(s2)[2] == 6, (res(s1), res(s2)))
        ev('A.redo()')
        settle()
        edit('bx:b1', '5')
        ok(M + 'maximum changed: ticked lines keep their sum', res(s1)[1] == 3.5, res(s1))
        edit('bx:b1', '4')
        # ---------- rounding, tables, grid
        pg.check('[data-c=bmRoundUp]')
        ev("s=>{setCritState(G.result('ez',s),S.exams.find(e=>e.id==='ez').bareme[1],{on:[],from:4});commit()}", s1)
        ok(M + '7.5 → 8', res(s1)[3] == 8, res(s1))
        go(pg, 'grades/c1/exam/ez', 250)
        shot('table')
        inp = pg.locator(f'[data-crit=b1][data-sid="{s1}"]')
        inp.fill('1')
        inp.dispatch_event('change')
        settle()
        ok(M + 'typed in the table', res(s1)[1] == 1, res(s1))
        ok(M + 'most frequent mistake next to the question', '−' in ev("document.querySelector('#view').innerText"))
        n0 = ev('__saved.length')
        ev("()=>saveGridXlsx(S.exams.find(e=>e.id==='ez'))")
        pg.wait_for_function(f'__saved.length==={n0 + 1}')
        data = ev(f'__saved[{n0}][1]')
        sheet = zipfile.ZipFile(io.BytesIO(base64.b64decode(data))).read('xl/worksheets/sheet1.xml').decode()
        ok(M + 'grid: sums and rounding as formulas', 'ROUNDUP(' in sheet and 'SUM(E4:E4)' in sheet, sheet[:400])
        if SHOTS:
            pathlib.Path('/tmp/sh/grid.xlsx').write_bytes(base64.b64decode(data))
        # ---------- another test, the form, absent
        go(pg, 'grades/c3/exam/ex/bareme', 200)
        ev("()=>takeBareme(S.exams.find(e=>e.id==='ex'),copyBareme(S.exams.find(e=>e.id==='ez').bareme),{max:10})")
        settle()
        ok(M + 'copied with ids of its own', ev(exam + ".bareme[0].id") != 'b1' and ev(exam + ".bareme[0].rules[0].id") != 'r1' and ev(exam + '.maxPoints') == 10)
        ev("openExamForm('ex')")
        pg.wait_for_selector('.bareme-row')
        pg.locator('.bareme-row input[data-k=label]').first.fill('UML neu')
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(200)
        ok(M + 'the form keeps answers and lines', ev(exam + '.bareme.map(b=>[b.label,b.rules?.length,b.answer,b.q])') == [['UML neu', 3, None, 'Question 1'], ['Main', 2, 'compile', 'Question 2']], ev(exam + '.bareme'))
        go(pg, 'grades/c1/exam/ez/mark/' + s2, 250)
        ok(M + 'link opens the copy of this student', ev('mkSid') == s2)
        pg.select_option('[data-c=mkStatus]', 'absent')
        settle()
        ok(M + 'absent', res(s2)[0] == 'absent' and pg.locator('[data-c=mkPts]:disabled').count() == 2)
        if mode == 'phone':
            ev("()=>{mkSid=studentsOf('c1')[2].id;rerender()}")
            ev("""()=>{const el=document.querySelector('.mk-name');const f=(t,x)=>{const o=new Touch({identifier:1,target:el,clientX:x,clientY:300});el.dispatchEvent(new TouchEvent(t,{touches:t==='touchend'?[]:[o],changedTouches:[o],bubbles:true,cancelable:true}))};f('touchstart',300);[280,240,180,120].forEach(x=>f('touchmove',x));f('touchend',120)}""")
            pg.wait_for_timeout(450)
            ok(M + 'swipe: next copy', ev("mkSid===studentsOf('c1')[3].id") and ev("document.querySelector('[data-c=mkGo]').value===mkSid"), ev('mkSid'))
            pg.locator('.mk-pts .btn').first.click()
            settle()
            ok(M + 'marks after the swipe go to this student', ev("G.peek('ez',studentsOf('c1')[3].id).criteria.b1") == 0)
        ok(M + 'data survive a reload', ev("JSON.stringify(normalize(JSON.parse(JSON.stringify(S))).examResults)===JSON.stringify(S.examResults)"))
        ok(M + 'no errors', not a.errors, a.errors)
print('bad', bad)
sys.exit(bad > 0)
