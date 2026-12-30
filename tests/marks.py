"""Marks from a code review and from Excel into the gradebook."""
import pathlib, sys

from h import app, go

FX = pathlib.Path(__file__).parent / 'fixtures'
SHOTS = '--shots' in sys.argv
bad = 0
NAMES = ['Lea Steffen', 'Mia Lopes', 'Noah Müller-Hoffmann', 'Tom Pinto', "Zoé O'Brien", 'Ben Weber', 'Inês Pinto']
SEED = """([c,ns])=>{S.students=S.students.filter(s=>s.classId!==c);ns.forEach((n,i)=>S.students.push({id:c+'z'+i,classId:c,firstName:n.split(' ')[0],lastName:n.split(' ').slice(1).join(' '),name:n,order:i}));
 S.exams.push({id:'ex',classId:c,title:'Test 3',date:'2026-12-14',period:'T1',maxPoints:20,weight:1,studentIds:[],flow:{steps:{}},bareme:[{id:'b1',label:'UML',max:5},{id:'b2',label:'Classe Rectangle',max:9},{id:'b3',label:'Main',max:6}]},
  {id:'ey',classId:c,title:'Quiz',date:'2026-12-10',period:'T1',maxPoints:60,weight:1,studentIds:[],flow:{steps:{}},bareme:[]});invalidateCaches();commit()}"""


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


PASTE = """([sel,text])=>{const el=document.querySelector(sel);el.focus();const d=new DataTransfer();d.setData('text/plain',text);el.dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))}"""

for mode, plat in (('desktop', 'browser'), ('phone', 'android'), ('wide', 'browser')):
    with app(mode, plat=plat, style='frost') as a:
        pg = a.pg
        ev = pg.evaluate
        M = mode + ': '
        shot = lambda n: SHOTS and pg.screenshot(path=f'/tmp/sh/{mode}-{n}.png')
        ev(SEED, ['c3', NAMES])
        # ---------- code review
        go(pg, 'code', 250)
        pg.set_input_files('[data-cr-files]', str(FX / '3GIG_Rectangle.zip'))
        pg.wait_for_function('CR&&CR.projects&&location.hash.length>7')
        pg.wait_for_timeout(300)
        ev("()=>{const r=curReview();r.classId='c3';CR=null;commit()}")
        pg.wait_for_function('CR&&CR.projects')
        pg.wait_for_timeout(200)
        ok(M + 'no gradebook button without a test', ev("!document.querySelector('[data-a=crToBook]')"))
        if mode == 'phone':
            ev("document.querySelector('.cr-set').open=true")
        pg.select_option('[data-c=crExam]', 'ex')
        pg.wait_for_timeout(200)
        ok(M + 'a box per question', ev("document.querySelectorAll('.cr-crit input').length") == 3)
        who = ev("projState(curReview(),crSel).studentId")
        for i, v in enumerate(('4,5', '20', '')):
            pg.locator('.cr-crit input').nth(i).fill(v)
            pg.locator('.cr-crit input').nth(i).dispatch_event('change')
            pg.wait_for_timeout(120)
        ok(M + 'too many points are cut to the question', ev("projState(curReview(),crSel).crit") == {'b1': 4.5, 'b2': 9}, ev("projState(curReview(),crSel).crit"))
        ok(M + 'total follows', ev("document.querySelector('[data-c=crPoints]').value") == '13.5')
        ev("()=>{projState(curReview(),crSel).remark='Revoir les constructeurs.';commit()}")
        ok(M + 'printed with the questions', ev("pointsText(curReview(),projState(curReview(),crSel))") == '13.5 / 20 (UML 4.5/5 · Classe Rectangle 9/9)', ev("pointsText(curReview(),projState(curReview(),crSel))"))
        ok(M + 'button says how many', ev("document.querySelector('[data-a=crToBook] .badge').textContent") == '1')
        ok(M + 'page fits', ev('document.documentElement.scrollWidth<=innerWidth+1'))
        pg.wait_for_timeout(300)
        shot('review')
        ev("document.querySelector('[data-a=crToBook]').click()")
        pg.wait_for_timeout(250)
        shot('preview')
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(200)
        r = ev("s=>{const r=G.peek('ex',s);return [r.status,r.criteria,r.comment,G.score(S.exams.find(e=>e.id==='ex'),r)]}", who)
        ok(M + 'in the gradebook, with the remark', r == ['written', {'b1': 4.5, 'b2': 9}, 'Revoir les constructeurs.', 13.5], r)
        ok(M + 'nothing left to do', ev("!document.querySelector('[data-a=crToBook] .badge')"))
        ev('A.undo()')
        pg.wait_for_timeout(200)
        ok(M + 'can be undone', (ev("s=>G.peek('ex',s)?.status||'pending'", who)) == 'pending')
        # ---------- from Excel
        go(pg, 'grades/c3/exam/ey', 250)
        ev(PASTE, ['.score-in', '45\n38,5\n\nabs\n70\n12/20\n'])
        pg.wait_for_timeout(250)
        g = lambda: ev("ns=>ns.map((n,i)=>{const r=G.peek('ey','c3z'+i);return r?(r.status==='written'?r.points:r.status):''})", NAMES)
        ok(M + 'column pasted into a cell goes down; an empty row and 70/60 are left out', g()[:4] == [45, 38.5, '', 'absent'] and g()[4] in ('', 'pending') and g()[5] == 36, g())
        ok(M + 'says what was left out', '70' in ev("[...document.querySelectorAll('.toast')].map(x=>x.innerText).join('|')"), ev("[...document.querySelectorAll('.toast')].map(x=>x.innerText).join('|')"))
        go(pg, 'grades/c3', 200)
        go(pg, 'grades/c3/exam/ey', 250)
        pg.locator('[data-a=pasteMarks]').click()
        pg.wait_for_timeout(200)
        pg.fill('[data-paste]', "Nom\tNote\nPINTO Ines\t51\nPinto Tom\t22\nO'Brien Zoe\t70\nMüller-Hoffmann Noah\t45\nSteffen Lea\t45\nInconnu Max\t30")
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(250)
        shot('paste')
        ok(M + 'preview: 3 to change, others say why', ev("[...document.querySelectorAll('.modal [data-mk]')].map(c=>c.checked)") == [True, True, False, True, False, False], ev("document.querySelector('.modal').innerText"))
        pg.click('.modal [data-ok]')
        pg.wait_for_timeout(200)
        ok(M + 'right students, whatever the order and accents', g() == [45, 38.5, 45, 22, g()[4], 36, 51], g())
        ok(M + 'a list typed by hand', ev("readPastedMarks(S.exams.find(e=>e.id==='ey'),'Lea Steffen 12\\nMia Lopes: 13,5\\nTom Pinto abs',[]).map(x=>[x.sid,x.mark.points,x.mark.status])") == [['c3z0', 12, 'written'], ['c3z1', 13.5, 'written'], ['c3z3', None, 'absent']], ev("readPastedMarks(S.exams.find(e=>e.id==='ey'),'Lea Steffen 12\\nMia Lopes: 13,5\\nTom Pinto abs',[])"))
        ok(M + 'questions of a barème, with a total behind', ev("readPastedMarks(S.exams.find(e=>e.id==='ex'),'Name\\tUML\\tKlasse\\tMain\\tTotal\\nLea Steffen\\t5\\t8\\t6\\t19\\nMia Lopes\\tabs\\t\\t\\t0',[]).map(x=>[x.sid,x.mark.status,x.mark.criteria])") == [['c3z0', 'written', {'b1': 5, 'b2': 8, 'b3': 6}], ['c3z1', 'absent', {}]], ev("readPastedMarks(S.exams.find(e=>e.id==='ex'),'Name\\tUML\\tKlasse\\tMain\\tTotal\\nLea Steffen\\t5\\t8\\t6\\t19\\nMia Lopes\\tabs\\t\\t\\t0',[])"))
        go(pg, 'grades/c3/exam/ex', 250)
        ev(PASTE, ['.score-in[data-sid="c3z2"][data-col="1"]', '7\t5\n3\t2,5'])
        pg.wait_for_timeout(200)
        ok(M + 'two columns into the barème', ev("['c3z2','c3z3'].map(s=>G.peek('ex',s).criteria)") == [{'b2': 7, 'b3': 5}, {'b2': 3, 'b3': 2.5}], ev("['c3z2','c3z3'].map(s=>G.peek('ex',s).criteria)"))
        go(pg, 'grades/c3', 250)
        ok(M + 'one mark is still typed as before', ev("()=>{const i=document.querySelector('.score-in[data-ex=ey]');i.value='50';i.dispatchEvent(new Event('change'));return G.peek('ey',i.dataset.sid).points}") == 50)
        ok(M + 'no errors', not a.errors, a.errors)
print('bad', bad)
sys.exit(bad > 0)
