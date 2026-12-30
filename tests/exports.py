"""What the planner writes, opened by other programs: Word templates, reports in every format, barèmes there and back, the correction grid"""
import base64, csv, io, json, math, random, re, shutil, subprocess, sys, tempfile

import docx
import openpyxl
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls
from docx.shared import RGBColor
from PIL import Image

from h import app

bad = 0
TMP = tempfile.mkdtemp()


def ok(name, cond, info=''):
    global bad
    bad += not cond
    print(('ok   ' if cond else 'FAIL ') + name, '' if cond else str(info)[:900])


CATCH = """()=>{window.out=[];window.coming=0;downloadBlob=async(b,n)=>{coming++;const u=new Uint8Array(await b.arrayBuffer());let s='';for(let i=0;i<u.length;i+=30000)s+=String.fromCharCode(...u.subarray(i,i+30000));out.push([n,btoa(s)]);coming--}}"""


def template():
    """a form the way Word saves it: labels in bold, a placeholder in two pieces, a picture, an empty paragraph, a table in a table"""
    d = docx.Document()
    p = d.add_paragraph()
    p.add_run('Classe : ').bold = True
    p.add_run('{{cla').italic = True
    p.add_run('sse}}')
    p.add_run('\tDate : ').bold = True
    p.add_run('{{ date }}')
    b = io.BytesIO()
    Image.new('RGB', (4, 4), 'red').save(b, 'PNG')
    b.seek(0)
    p = d.add_paragraph('Logo ')
    p.add_run().add_picture(b)
    p.add_run(' {{ecole}} fin')
    d.element.body.insert(2, parse_xml(f'<w:p {nsdecls("w")} w:rsidR="00AB12CD"/>'))
    d.add_paragraph('Titre: {{titre}}')
    t = d.add_table(rows=2, cols=3)
    for c, x in zip(t.rows[0].cells, ('Heure', 'Phase', 'Durée')):
        c.text = x
    for c, x in zip(t.rows[1].cells, ('{{phases.heure}}', '{{phases.titre}}', '{{phases.duree}}')):
        c.paragraphs[0].add_run(x).font.color.rgb = RGBColor(0, 0, 200)
    box = d.add_table(rows=1, cols=1).rows[0].cells[0]
    box.add_table(1, 1).rows[0].cells[0].text = '{{but}}'
    box.add_paragraph('{{objectifs}}')
    d.add_paragraph('Phase {{phases.titre}}: {{phases.support}}')
    d.sections[0].header.paragraphs[0].text = '{{tuteur}} – {{inconnu}}'
    b = io.BytesIO()
    d.save(b)
    return base64.b64encode(b.getvalue()).decode()


LESSON = r"""{topic:'Schleifen & <Tests> "x" \u000b end',goal:'Eine Schleife **lesen**',objList:[{text:'Schleife lesen',check:'Übung 1'},{text:'Schleife schreiben'}],
 phases:[{title:'',min:0},{title:'Einstieg',min:10,teacher:'erklärt\nzeigt',support:'Beamer'},{title:'Übung',min:30,support:'Blatt'},{title:'Schluss',min:''}],
 questions:[{q:'Was ist i?',a:'eine Variable'}],rationale:'Weil **wichtig**.\n\n1. erstens',difficulties:'- eins\n- zwei',homework:'S. 4',full:true}"""

NAME = "O'Brien [Zoë] & Söhne_#1 50% {x} ~^\\ <b>"
TEXT = '[wichtig] =1+1 "Zitat"; a|b\nzweite Zeile – €5 ≥ 3 ✓ → 😀 ' + 'sehr lang ' * 60

WORDS = ['Variable', 'Tableau trié', 'Ausgabe & Format', '50 % der Fälle', 'Punkt a) erklärt', 'Klasse Auto {id}', 'x_1 > 3', '=B4*$C$1', 'if (a) { b(); }', '~ 5 cm']


def bareme(rnd):
    out = []
    for q in range(rnd.randint(1, 4)):
        for _ in range(rnd.randint(1, 4)):
            n = len(out)
            out.append({'id': f'b{n}', 'label': f'{rnd.choice(WORDS)} {n}', 'max': rnd.randint(1, 24) / 2, 'answer': rnd.choice(['', 'eine Antwort', 'A1 = 5']), 'q': f'Frage {q + 1}: Thema {q}',
                        'rules': [{'id': f'r{n}_{i}', 'text': f'Regel {i} {rnd.choice(WORDS)}', 'pts': rnd.choice([1, -0.5, -1, 0.5, 2])} for i in range(rnd.randint(0, 3))]})
    return out


with app('desktop', lang='de') as a:
    ev = a.pg.evaluate
    ev(CATCH)

    def files():
        a.pg.wait_for_function('!coming')  # a file is read after the button is done
        r = ev("()=>{const o=out;out=[];return o}")
        return [(n, base64.b64decode(b)) for n, b in r]

    # ---------- Word
    ev("()=>{const l=materialize(occurrencesOn('2026-12-15').filter(o=>!nonTeaching(classOf(o.classId)))[0]);Object.assign(l," + LESSON + ");window.L=l;S.settings.tutorName='A. Tutor';commit()}")
    keys = ev("async b=>{const [m]=await addFiles([new File([Uint8Array.from(atob(b),c=>c.charCodeAt(0))],'F.docx')],{});window.F=m.id;const k=await templatePlaceholders(m.id);await fillDocxTemplate(m.id,lessonDocCtx(L),'a');await exportLessonDocx(L);return k}", template())
    ok('placeholders of a template', keys == ['classe', 'date', 'ecole', 'titre', 'phases.heure', 'phases.titre', 'phases.duree', 'but', 'objectifs', 'phases.support', 'tuteur', 'inconnu'], keys)
    (_, filled), (_, builtin) = files()
    d = docx.Document(io.BytesIO(filled))
    p = d.paragraphs
    ok('labels stay bold, tab and picture stay', [(r.text, bool(r.bold)) for r in p[0].runs if r.text] == [('Classe : ', True), ('6C8', False), ('\tDate : ', True), ('15.12.2026', False)] and 'pic:pic' in p[1]._p.xml and p[1].text.endswith('Lycée Test fin'), [(r.text, r.bold) for r in p[0].runs])
    ok('a title with signs', any(x.text == 'Titre: Schleifen & <Tests> "x"  end' for x in p), [x.text for x in p])
    rows = [[c.text for c in r.cells] for r in d.tables[0].rows]
    ok('a row for every phase', rows == [['Heure', 'Phase', 'Durée'], ['10:00–10:10', 'Einstieg', '10 min'], ['10:10–10:40', 'Übung', '30 min'], ['10:40–10:40', 'Schluss', '']], rows)
    ok('in the colour of the template', d.tables[0].rows[2].cells[1].paragraphs[0].runs[-1].font.color.rgb == RGBColor(0, 0, 200))
    ok('a table in a table, a list in a paragraph', d.tables[1].rows[0].cells[0].tables[0].rows[0].cells[0].text == 'Eine Schleife lesen' and [x.text for x in p if x.text.startswith('Phase')] == ['Phase Einstieg: Beamer', 'Phase Übung: Blatt', 'Phase Schluss: '], [x.text for x in p])
    ok('header, and nothing left of an unknown name', d.sections[0].header.paragraphs[0].text == 'A. Tutor – ')
    d = docx.Document(io.BytesIO(builtin))
    ok('built-in lesson plan', len(d.tables) >= 4 and any('Einstieg' in c.text for t in d.tables for r in t.rows for c in r.cells))
    ev("async()=>{L.phases=[];await fillDocxTemplate(F,lessonDocCtx(L),'b')}")
    d = docx.Document(io.BytesIO(files()[0][1]))
    ok('no phases: the row stays, empty', [c.text for c in d.tables[0].rows[1].cells] == [''] * 3)

    # ---------- reports
    ev("""([n,t])=>{const s=studentsOf('c1');s[0].name=n;s[1].name='[Klammer] Anna';S.exams.filter(e=>e.classId==='c1').forEach((e,i)=>{if(!i)e.title='Test [1] & 50%_#'});
      s.forEach((x,i)=>{const r=S.examResults.find(r=>r.studentId===x.id);if(r&&i<3)r.comment=t});
      S.lessons.filter(l=>l.classId==='c1').forEach(l=>{l.topic=t;l.attendance={[s[0].id]:'absent',[s[1].id]:'late'}});
      S.customDays.filter(d=>d.kind==='council').forEach(d=>{d.notes=t;d.remarks={[s[0].id]:{text:t,flag:true}}});S.dossier.forEach(d=>d.notes=t);commit()}""", [NAME, TEXT])
    tex = []
    for r in ev("()=>Object.keys(REPORTS)"):
        rep = ev("""async r=>{const k=S.customDays.find(d=>d.kind==='council').id;const o=REPORTS[r].build({classId:'c1',period:'T1',examId:S.exams.find(e=>e.classId==='c1').id,councilId:k,id:k,from:'2026-09-01',to:'2027-07-15',exFrom:'2026-09-01',exTo:'2027-07-15',studentId:studentsOf('c1')[0].id});
          for(const f of ['xlsx','csv','json','tex','md','html','pdf']){await exportReport(o,f);for(let i=0;i<200&&out.length<['xlsx','csv','json','tex','md','html','pdf'].indexOf(f)+1;i++)await new Promise(r=>setTimeout(r,20))}
          return o.sections.filter(s=>s.table).map(s=>({head:s.table.head,rows:s.table.rows.map(x=>x.map(v=>v??'')),foot:s.table.foot}))}""", r)
        got = {n.rsplit('.', 1)[1]: b for n, b in files()}
        texts = {c for t in rep for x in t['rows'] for c in x if isinstance(c, str) and c}
        ok(r + ': rows as long as the headings', all(len(x) == len(t['head']) for t in rep for x in t['rows'] + ([t['foot']] if t['foot'] else [])))
        wb = openpyxl.load_workbook(io.BytesIO(got['xlsx']))
        cells = [c for ws in wb for row in ws.iter_rows() for c in row]
        ok(r + ': Excel', texts <= {c.value for c in cells} and all(c.data_type != 'f' for c in cells), texts - {c.value for c in cells})
        flat = {c for x in csv.reader(io.StringIO(got['csv'].decode('utf-8-sig')), delimiter=';') for c in x}
        ok(r + ': CSV', texts <= flat, texts - flat)
        j = json.loads(got['json'])
        ok(r + ': JSON', sum(len(s.get('rows') or []) for s in j['sections']) == sum(len(t['rows']) for t in rep))
        ok(r + ': PDF, HTML, Markdown', got['pdf'][:5] == b'%PDF-' and b'<b>' not in got['html'].split(b'</h1>')[0].split(b'<h1>')[1] and got['md'].startswith(b'# '))
        open(f'{TMP}/{r}.tex', 'wb').write(got['tex'])
        tex.append(r)
    if shutil.which('pdflatex'):
        for r in tex:
            for _ in range(3):
                x = subprocess.run(['pdflatex', '-interaction=nonstopmode', r + '.tex'], cwd=TMP, capture_output=True)
            log = x.stdout.decode(errors='replace')
            wide = [float(v) for v in re.findall(r'Overfull \\hbox \(([\d.]+)pt', log)]
            ok(r + ': LaTeX', x.returncode == 0 and not re.search(r'^!', log, re.M) and max(wide, default=0) < 12, log[-600:])

    # ---------- a barème there and back
    rnd = random.Random(5)
    wrong = []
    plain = lambda t: re.sub(r'\s+', ' ', re.sub(r'^\d+(\.\d+|[a-z])\+?\s', '', t)).strip()
    for k in range(12):
        bm = bareme(rnd)
        total = sum(b['max'] for b in bm)
        for kind, res_total, rules, res in ev("""async([bm,S0])=>{const e={id:'rt',classId:k0,title:'Runde',date:'2026-12-01',period:'T1',maxPoints:S0,bareme:bm,baremeRules:['Folgefehler zählen nicht'],studentIds:[],flow:{steps:{}}},res=[];
            await baremeDocx(e);for(let i=0;i<100&&!out.length;i++)await new Promise(r=>setTimeout(r,20));const word=new Blob([Uint8Array.from(atob(out.pop()[1]),c=>c.charCodeAt(0))]);
            for(const [x,b] of [['xlsx',await baremeXlsx(e)],['docx',word],['tex',new Blob([reportTex(baremeReport(e))])],['pdf',await reportPdfBlob(baremeReport(e))]]){const r=await readBaremeFile(new File([b],'b.'+x),S0);res.push([x,r.total,r.rules,bareme_rows(r,'part','Frage').map(b=>[b.max,b.label,b.answer||'',(b.rules||[]).map(z=>[z.text,z.pts])])])}return res}""".replace('k0', "'c1'" if k % 2 else "'c2'"), [bm, total]):
            want = [[b['max'], plain(b['label']), b['answer'], [[r['text'], r['pts']] for r in b['rules']]] for b in bm]
            got = [[x[0], plain(x[1]), x[2], x[3]] for x in res]
            if abs(res_total - total) > 0.01 or want != got or rules != ['Folgefehler zählen nicht']:
                wrong.append([kind, [x for x in zip(want, got) if x[0] != x[1]][:2], rules])
    ok('barème → Excel, Word, LaTeX, PDF → the same barème', not wrong, wrong[:2])

    # ---------- the correction grid, worked out again by a spreadsheet program
    exp = {}
    ids = ev("studentsOf('c1').map(s=>s.id)")
    for k in range(6):
        bm = bareme(rnd)
        S = sum(b['max'] for b in bm)
        M, up, res, E = rnd.choice([S, S, max(1, S - 1.5)]), k % 2 == 1, [], []
        for s in ids:
            z = rnd.random()
            if z < 0.3:
                st = ('absent', 'ill', 'pending')[int(z * 10)]
                res.append([s, st, None, {}])
                E.append(None if st == 'pending' else 'text')
            elif z < 0.4:
                res.append([s, 'written', rnd.randint(0, int(M * 4)) / 4, {}])
                E.append(res[-1][2])
            else:
                on = {b['id']: [r['id'] for r in b['rules'] if rnd.random() < 0.4] for b in bm}
                res.append([s, 'written', None, on])
                v = 0
                for b in bm:
                    pts = [r['pts'] for r in b['rules'] if r['id'] in on[b['id']]]
                    v += max(0, min(b['max'], (0 if any(x > 0 for x in pts) else b['max']) + sum(pts)))
                E.append(min(v, M))
            if up and isinstance(E[-1], (int, float)):
                E[-1] = min(math.ceil(E[-1] - 1e-9), max(E[-1], M))
        got = ev("""async([e,res])=>{S.exams.push(e);res.forEach(([s,st,p,on])=>{const r=G.result(e.id,s);r.status=st;if(p!=null)r.points=p;else if(st==='written')e.bareme.forEach(b=>setCritState(r,b,{on:on[b.id]}))});
          saveGridXlsx(e);for(let i=0;i<100&&!out.length;i++)await new Promise(r=>setTimeout(r,20));return studentsOf('c1').map(s=>{const r=G.peek(e.id,s.id);return r.status==='written'?G.score(e,r):null})}""", [{'id': f'x{k}', 'classId': 'c1', 'subjectId': '', 'title': f'Zufall {k}', 'date': '2026-12-01', 'period': 'T1', 'maxPoints': M, 'weight': 1, 'bareme': bm, 'roundUp': up, 'studentIds': [], 'flow': {'steps': {}}}, res])
        ok(f'points of a class ({k + 1})', all((g is None) == (not isinstance(w, (int, float))) and (g is None or abs(g - w) < 1e-6) for g, w in zip(got, E)), list(zip(got, E)))
        open(f'{TMP}/g{k}.xlsx', 'wb').write(files()[0][1])
        exp[k] = E
    if shutil.which('soffice'):
        subprocess.run(['soffice', '--headless', '--convert-to', 'xlsx:Calc MS Excel 2007 XML', '--outdir', TMP + '/lo', *[f'{TMP}/g{k}.xlsx' for k in exp]], capture_output=True)
        for k, E in exp.items():
            ws = openpyxl.load_workbook(f'{TMP}/lo/g{k}.xlsx', data_only=True).active
            row = [r for r in ws.iter_rows(values_only=True) if isinstance(r[0], str) and '/' in r[0] and r[0].split('/')[0].strip().isupper()][0][4:4 + len(E)]
            ok(f'the grid says the same in a spreadsheet program ({k + 1})', all(g in (None, '') if w is None else isinstance(g, str) and g if w == 'text' else isinstance(g, (int, float)) and abs(g - w) < 1e-6 for g, w in zip(row, E)), list(zip(row, E)))
    ok('no errors', not a.errors, a.errors)
shutil.rmtree(TMP, ignore_errors=True)
sys.exit(bad)
