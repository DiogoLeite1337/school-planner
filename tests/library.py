"""Templates: values and formulas, changing texts without losing the look, a new test from a template, packs, a new school year."""
import base64
import io
import subprocess
import sys
import tempfile
import zipfile

from docx import Document
from docx.shared import RGBColor
from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font

from h import app, go

SHOTS = '--shots' in sys.argv
bad = 0


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else info)


def docx():
    d = Document()
    d.add_heading('{{titre}}', 1)
    p = d.add_paragraph('a) Un cahier coûte ')
    p.add_run('{{prix=4').bold = True
    p.add_run(',50}} €').bold = True
    p.add_run('. Combien coûtent ')
    r = p.add_run('{{nombre=12}}')
    r.font.color.rgb = RGBColor(200, 0, 0)
    p.add_run(' cahiers à Mersch ?')
    d.add_paragraph('b) Le loyer est de 850 € par mois, 1850 € avec les charges.')
    t = d.add_table(2, 2)
    t.cell(0, 0).text = 'Classe'
    t.cell(0, 1).text = '{{classe}}'
    t.cell(1, 0).text = 'Résultat'
    t.cell(1, 1).text = '{{=prix*nombre|0,00}} €'
    d.sections[0].header.paragraphs[0].text = 'Informatique {{annee}}'
    b = io.BytesIO()
    d.save(b)
    return b.getvalue()


def xlsx():
    w = Workbook()
    s = w.active
    s.title = 'Facture'
    s.append(['Article', 'Prix', 'Nombre', 'Total'])
    s.append(['Cahier', 4.5, 12, '=B2*C2'])
    s.append(['Loyer', 850, 1, '=B3*C3'])
    s['A5'] = '{{classe}}'
    s['B2'].font = Font(bold=True)
    b = io.BytesIO()
    w.save(b)
    return b.getvalue()


def umz():
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        z.writestr('T/src/Loyer.java', 'public class Loyer {\r\n    private double prix = 850;\r\n    // {{prix}} {{=prix*2}}\r\n}\r\n')
        z.writestr('T/unimozer.json', '{}')
    return b.getvalue()


def sb3():
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        z.writestr('project.json', '{"x":"4,50","n":[4,"{{prix}}"],"y":850}')
    return b.getvalue()


TEX = r'''\documentclass{exam}
\classe{ {{classe}} }
\part[4] Calcule {{remise=5 %}} de 850 €.
\formule|=SUM(A1:A3)*{{prix=4,50}}|
Résultat : {{=prix*nombre|0.0}}
'''
FILES = {'Test 2.docx': docx(), 'Test 2.pdf': b'%PDF-1.4 old', 'Test 2 corrige.tex': TEX.encode(), 'Facture.xlsx': xlsx(), 'Loyer.umz': umz(), 'Jeu.sb3': sb3()}
B64 = lambda b: base64.b64encode(b).decode()
GET = """async n=>{const f=S.files.filter(f=>f.name===n).at(-1);const b=await getBlob(f.id);const u=new Uint8Array(await b.arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}"""

for mode, plat, lang in (('desktop', 'browser', 'en'), ('phone', 'android', 'fr')):
    with app(mode, plat=plat, lang=lang, style='frost') as a:
        pg, ev = a.pg, a.pg.evaluate
        M = mode + ': '
        got = lambda name: base64.b64decode(ev(GET, name))
        if mode == 'desktop':
            # ---------- values and formulas
            calc = lambda s, **v: ev("([s,v])=>{try{return tvCalc(s,n=>v[n])}catch(e){return 'ERR'}}", [s, v])
            for s, want in {'a*3': 13.5, 'round(a/7;2)': 0.64, 'sum(a,1,2)': 7.5, 'max(1;2)+2^3': 10, '-a+10': 5.5, 'if(a>4;"ja";"nein")': 'ja', '(1+2)*3': 9, '17%5': 2, '7/2-1': 2.5, '"n: "&a': 'n: 4,50', 'mean(2;4)': 3, 'a*': 'ERR', 'b+1': 'ERR', 'zz(1)': 'ERR', 'count(a>4;a>5)': 1, 'serie(2;10;3)': '2 5 8', 'serie(3;1;-1;"\\n")': '3\n2\n1', 'len(2027)': 4}.items():
                ok('formula ' + s, calc(s, a='4,50') == want, calc(s, a='4,50'))
            ok('numbers', ev("['1 234,50 €','45.5','−3','1.234,5','12 %','12.03.2027','Mersch'].map(tvNumber).map(x=>x!==x?null:x)") == [1234.5, 45.5, -3, 1234.5, 12, None, None])
            ok('results as text', ev("[tvText(54),tvText(54.128),tvText(54,{pattern:'0,00'}),tvText(2.5,{comma:false}),tvText(2.345,{pattern:'0.0'})]") == ['54', '54,13', '54,00', '2.5', '2.3'])
            ok('45 is not found in 145, 45,5 or 4.45', ev("tvFind('145 45,5 4.45 45 45. (45) x45','45').length") == 3, ev("tvFind('145 45,5 4.45 45 45. (45) x45','45')"))
            ok('numbers of a paper: no points, no numbering', ev("tvNumbers([{text:'1) Le loyer est de 850 € (4 points) le 12.03.2027'},{text:'Question 3 : 27 élèves, 850 €'},{text:'\\\\part[5] 60 km'}]).map(x=>x.what+' '+x.n)") == ['850 € 2', '12.03.2027 1', '27 1', '60 km 1'], ev("tvNumbers([{text:'1) Le loyer est de 850 € (4 points) le 12.03.2027'},{text:'Question 3 : 27 élèves, 850 €'},{text:'\\\\part[5] 60 km'}])"))
            # ---------- programmes and other reference data
            ev("()=>{S.settings.reference=null;commit()}")
            go(pg, 'programme', 150)
            ok('no programme is built in', pg.locator('[data-a=progAdd]').count() == 1 and ev('allProgrammes().length') == 0)
            ok('a programme from text', ev("(()=>{const p=programmeFromText('# 6e Info\\n## 1 Fichiers (6 h)\\n- 1.1 Dossiers\\n- 1.2 Copier\\nSans cloud.\\n## Images\\n- Formats');takeReference({programmes:[p]});return [p.title,p.sections.map(s=>[s.code,s.title,s.hours||0,s.items,s.notes]),allProgrammes().length]})()") == ['6e Info', [['1', 'Fichiers', 6, [['1.1', 'Dossiers'], ['1.2', 'Copier']], ['Sans cloud.']], ['2', 'Images', 0, [['2.1', 'Formats']], []]], 1])
            ok('rules of a pack come once, in the language of the planner', ev("(()=>{const r={rules:[{cat:'lesson',key:'Own rule',de:'Eigene Regel',fr:'Règle à moi'}]};takeReference(r);takeReference(r);const x=S.feedbackRules.filter(y=>y.key==='Own rule');S.settings.language='fr';const t1=ruleText(x[0]);S.settings.language='en';return [x.length,t1,ruleText(x[0])]})()") == [1, 'Règle à moi', 'Own rule'])
        # ---------- a new template from files
        ev('()=>{S.library=[];commit()}')
        go(pg, 'library', 200)
        ok(M + 'empty page explains itself', pg.locator('[data-a=libImport]').count() == 1)
        pg.locator('[data-a=libNew]').first.click()
        pg.fill('.modal [name=title]', 'Pourcentages')
        pg.locator('.modal [data-cls=c1]').click()
        pg.set_input_files('.modal [data-field=files] input[type=file]', [{'name': n, 'mimeType': 'application/octet-stream', 'buffer': b} for n, b in FILES.items()])
        pg.wait_for_function("document.querySelectorAll('.modal .file-chip').length===6")
        pg.locator('.modal .modal-foot .btn.primary, .modal [data-ok]').first.click()
        pg.wait_for_function("location.hash.startsWith('#/library/')&&document.querySelectorAll('[data-values] input').length===3")
        tid = ev('S.library[0].id')
        ok(M + 'files know what they are for', ev("libFiles(S.library[0]).map(f=>f.role+' '+f.name)") == ['paper Test 2.docx', 'paper Test 2.pdf', 'key Test 2 corrige.tex', 'data Facture.xlsx', 'data Jeu.sb3', 'data Loyer.umz'], ev("libFiles(S.library[0]).map(f=>f.role+' '+f.name)"))
        ok(M + 'its values', ev("[...document.querySelectorAll('[data-values] input')].map(i=>i.dataset.name+'='+i.value)") == ['prix=4,50', 'nombre=12', 'remise=5 %'], ev("[...document.querySelectorAll('[data-values] input')].map(i=>i.dataset.name+'='+i.value)"))
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-one.png')
        # ---------- a number becomes a value
        pg.click('[data-a=libNumbers]')
        pg.locator('.modal [data-n="850 €"]').click()
        pg.fill('.modal [data-name]', 'loyer')
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-value.png')
        pg.click('.modal [data-ok]')
        pg.wait_for_function("document.querySelectorAll('[data-values] input').length===4")
        d = Document(io.BytesIO(got('Test 2.docx')))
        ok(M + 'in Word and LaTeX, not in 1850 €', 'est de {{loyer=850 €}} par mois, 1850 €' in d.paragraphs[2].text and '{{loyer}}' in got('Test 2 corrige.tex').decode(), d.paragraphs[2].text)
        # ---------- another usual value
        pg.fill('[data-values] [data-name=nombre]', '15')
        pg.locator('[data-values] [data-name=nombre]').blur()
        for _ in range(50):
            pg.wait_for_timeout(100)
            if ev("async()=>(await libFields(S.library[0])).fields.find(f=>f.name==='nombre').value") == '15':
                break
        d = Document(io.BytesIO(got('Test 2.docx')))
        run = [r for r in d.paragraphs[1].runs if '15' in r.text]
        ok(M + 'another usual value keeps the look', run and run[0].font.color.rgb == RGBColor(200, 0, 0) and [r.text for r in d.paragraphs[1].runs if r.bold] == ['{{prix=4', ',50}} €'], [r.text for r in d.paragraphs[1].runs])
        # ---------- the text of a Word file
        go(pg, f'library/{tid}', 200)
        pg.locator('.lib-file', has_text='Test 2.docx').locator('[data-a=libWords]').click()
        pg.wait_for_selector('.words textarea')
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-words.png')
        area = pg.locator('.words textarea').nth(1)
        area.fill(area.input_value().replace('Un cahier', 'Un stylo'))
        pg.click('.modal [data-ok]')
        pg.wait_for_function("!document.querySelector('.words')")
        d = Document(io.BytesIO(got('Test 2.docx')))
        ok(M + 'typed in the planner, bold stays', d.paragraphs[1].text.startswith('a) Un stylo') and len([r for r in d.paragraphs[1].runs if r.bold]) == 2, d.paragraphs[1].text)
        ok(M + 'the PDF is older now', pg.locator('.lib-file', has_text='Test 2.pdf').locator('span[style*=warn]').count() == 1)
        # ---------- the barème of the template
        ev("()=>{const x=S.library[0];x.bareme=[{id:'k1',q:'Question 1',label:'a Prix de {{nombre}} cahiers',max:20,answer:'{{=prix*nombre}} €',rules:[{id:'k2',text:'sans €',pts:-1}]},{id:'k3',label:'b Loyer',max:40}];commit()}")
        go(pg, f'library/{tid}/bareme', 250)
        ok(M + 'the page of the barème works for a template', pg.locator('.bm-row[data-crit]').count() == 2 and pg.locator('.tabs a').count() == 2)
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-bareme.png')
        mx = pg.locator('[data-crit=k3] .bm-max input')
        mx.fill('30')
        mx.blur()
        ok(M + 'and saves', ev('S.library[0].bareme[1].max') == 30)
        # ---------- a new test
        go(pg, 'library', 200)
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-list.png')
        pg.locator('[data-a=libUse]').click()
        pg.wait_for_selector('.lib-use')
        ok(M + 'the class of the template, an outdated PDF is left out', ev("document.querySelector('[data-class]').value") == 'c1' and ev("[...document.querySelectorAll('[data-file]')].filter(b=>!b.checked).length") == 1)
        pg.fill('[data-value=prix]', '5,20')
        pg.fill('[data-value=loyer]', '910 €')
        pg.fill('.lib-use [data-title]', 'Test 3 : pourcentages')
        pg.fill('.lib-use [data-max]', '25')
        pg.click('[data-addpair]')
        pg.fill('.lib-pair [data-from]', '850')
        pg.fill('.lib-pair [data-to]', '910')
        ok(M + 'counts the places', pg.locator('[data-count]').inner_text() == '2×', pg.locator('[data-count]').inner_text())
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-use.png')
        pg.locator('.lib-pick .list-row', has_text='Test 2 corrige.tex').locator('[data-see]').click()
        pg.wait_for_selector('.viewer')
        ok(M + 'preview of what comes out, nothing to edit', pg.locator('.viewer [data-edit]').count() == 0)
        ev('modalStack.at(-1).close()')
        pg.click('.modal [data-ok]')
        pg.wait_for_function("location.hash.includes('/exam/')")
        e = ev("()=>{const e=S.exams.at(-1);return {t:e.title,m:e.maxPoints,b:e.bareme.map(b=>[b.label,b.max,b.answer||'',(b.rules||[]).map(r=>r.pts)]),c:e.classId,f:filesOf('exam:'+e.id).map(f=>f.name),p:e.period}}")
        ok(M + 'the test with its barème for 25 points', e['t'] == 'Test 3 : pourcentages' and e['m'] == 25 and e['c'] == 'c1' and e['b'] == [['a Prix de 15 cahiers', 10, '78 €', [-0.5]], ['b Loyer', 15, '', []]], e)
        ok(M + 'its files', sorted(e['f']) == ['Facture.xlsx', 'Jeu.sb3', 'Loyer.umz', 'Test 2 corrige.tex', 'Test 2.docx'], e['f'])
        new = lambda n: base64.b64decode(ev("async n=>{const e=S.exams.at(-1);const f=filesOf('exam:'+e.id).find(f=>f.name===n);const u=new Uint8Array(await (await getBlob(f.id)).arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}", n))
        d = Document(io.BytesIO(new('Test 2.docx')))
        txt = [p.text for p in d.paragraphs] + [c.text for r in d.tables[0].rows for c in r.cells] + [d.sections[0].header.paragraphs[0].text]
        ok(M + 'Word: every value, also the results', txt == ['Test 3 : pourcentages', 'a) Un stylo coûte 5,20 €. Combien coûtent 15 cahiers à Mersch ?', 'b) Le loyer est de 910 € par mois, 1850 € avec les charges.', 'Classe', '6C8', 'Résultat', '78,00 €', 'Informatique 2026–2027'], txt)
        ok(M + 'Word: bold only where it was', ''.join(r.text for r in d.paragraphs[1].runs if r.bold) == '5,20 €' and [r.text for r in d.paragraphs[1].runs if r.font.color.rgb] == ['15'], [(r.text, r.bold) for r in d.paragraphs[1].runs])
        tex = new('Test 2 corrige.tex').decode()
        ok(M + 'LaTeX: % is written as \\%, a formula in \\formule|…| not', '\\classe{ 6C8 }' in tex and '5 \\% de 910 €' in tex and '|=SUM(A1:A3)*5,20|' in tex and 'Résultat : 78.0' in tex, tex)
        w = load_workbook(io.BytesIO(new('Facture.xlsx')))['Facture']
        ok(M + 'Excel: number cell changed, formula there, bold stays', w['B3'].value == 910 and w['D3'].value == '=B3*C3' and w['A5'].value == '6C8' and w['B2'].font.bold and w['B2'].value == 4.5, [w['B3'].value, w['D3'].value, w['A5'].value])
        java = zipfile.ZipFile(io.BytesIO(new('Loyer.umz'))).read('T/src/Loyer.java').decode()
        ok(M + 'Java: inside the project, with a point', 'prix = 910;\r\n' in java and '// 5.20 10.4\r\n' in java, java)
        ok(M + 'Scratch: only the values, with a point', zipfile.ZipFile(io.BytesIO(new('Jeu.sb3'))).read('project.json') == b'{"x":"4,50","n":[4,"5.20"],"y":850}')
        with tempfile.TemporaryDirectory() as t:
            open(t + '/a.docx', 'wb').write(new('Test 2.docx'))
            open(t + '/b.xlsx', 'wb').write(new('Facture.xlsx'))
            r = subprocess.run(['soffice', '--headless', '--convert-to', 'csv', '--outdir', t, t + '/b.xlsx'], capture_output=True, text=True) if mode == 'desktop' else None
            if r and r.returncode == 0:
                ok('a spreadsheet program opens it and works out the formulas', '910,1,910' in open(t + '/b.csv').read(), open(t + '/b.csv').read())
        SHOTS and pg.screenshot(path=f'/tmp/sh/lib-{mode}-exam.png')
        ok(M + 'the template remembers it', ev("S.library[0].used.length===1&&S.exams.at(-1).fromTemplate===S.library[0].id"))
        # ---------- a test becomes a template
        ev("()=>{S.exams.at(-1).bareme[1].label='b Loyer annuel';commit()}")
        pg.locator('[data-a=examToTemplate]').click()
        pg.locator('.menu button, .popmenu button, [role=menuitem]').nth(1).click()
        pg.wait_for_function("S.library[0].bareme[1].label==='b Loyer annuel'")
        ok(M + 'the test updates its template', ev("S.library.length===1&&libFiles(S.library[0]).length===6&&S.library[0].maxPoints===25"))
        # ---------- undo, pack, another planner
        pack = ev("async()=>{const b=await libPack(S.library);const u=new Uint8Array(await b.arrayBuffer());let s='';for(const x of u)s+=String.fromCharCode(x);return btoa(s)}")
        z = zipfile.ZipFile(io.BytesIO(base64.b64decode(pack)))
        ok(M + 'a pack has the files and no students', len(z.namelist()) == 7 and z.testzip() is None and b'used' not in z.read('templates.json') and b'"6C8"' in z.read('templates.json'), z.namelist())
        ev("()=>{const x=S.library[0];S.library=[];S.files=S.files.filter(f=>f.owner!=='tpl:'+x.id);commit()}")
        go(pg, 'import', 200)
        pg.set_input_files('[data-imp-files]', {'name': 'Modeles.zip', 'mimeType': 'application/zip', 'buffer': base64.b64decode(pack)})
        pg.wait_for_selector('[data-a=impOne]')
        ok(M + 'the import page knows a pack', ev("IMPQ.at(-1).type") == 'templates')
        pg.locator('[data-a=impOne]').first.click()
        pg.wait_for_function("S.library.length===1&&location.hash==='#/library'")
        ok(M + 'files, barème and class are back', ev("(()=>{const x=S.library[0];return [libFiles(x).length,x.bareme.length,libClasses(x).map(c=>c.id).join()]})()") == [6, 2, 'c1'])
        # ---------- a new school year
        ev("()=>{const x=S.library[0];x.classIds=['c1'];x.wanted=[];startNewYear(nextYear(),{c1:{mode:'new',name:'6C1'}});commit()}")
        ok(M + 'next year it belongs to the new class', ev("libClasses(S.library[0]).map(c=>c.name).join()") == '6C1')
        ok(M + 'saved and read again', ev("(()=>{const s=normalize(JSON.parse(JSON.stringify(S)));return s.library.length===1&&s.library[0].bareme.length===2})()"))
        ok(M + 'no errors', not a.errors, a.errors)

print('failed:', bad)
sys.exit(bad > 0)
