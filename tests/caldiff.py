"""What changed in a calendar: the rules in calendars.js, and (KOTLINC=/path/to/kotlinc) the same calendars through CalDiff.kt of the Android app."""
from h import *
import subprocess, tempfile, random, re
from caldata import *
WANT=['Mon 04.01 08:00 3GIG INFOR: does not take place','Tue 05.01 10:00 6C8 SCNAT → Room A007','Wed 06.01 13:30 5G8; 5G9 INFOR → 14:30–15:20','Thu 07.01 08:00 1TPEL ATELI1 → PERMA PERM, Room X12','Fri 08.01 14:30 7X1+7X2: does not take place','Mon 11.01 08:30 Fortbildung, Teil 1 → 09:30–11:00','Wed 13.01 08:50 6C8 SCNAT: new · B2']
JS="([a,b,today,time,days])=>{const l=calDiff(calSigs(a),calSigs(b),today,time,days);return {sigs:calSigs(b),lines:l.map(x=>calLine(x)),note:l.length?calNote('WebUntis',l):null}}"
random.seed(4); cases=[(ics(A),ics(B),'2027-01-02','10:00',14)]
names=['3GIG INFOR','6C8 SCNAT','5G8 INFOR GR1','Prüfung É "x"','A\\\\B']; days=[f'2027-01-{d:02d}' for d in range(4,30)]; st=['08:00','08:50','10:00','13:30']
for k in range(60):
    a=[ev(random.choice(days),s:=random.choice(st),s[:3]+'59',random.choice(names),random.choice(['','B1','B2']),tz=random.choice(['TZID=Europe/Brussels','TZID=Europe/London','TZID="Europe/Berlin"'])) for _ in range(30)]
    b=[x for x in a if random.random()>.15]+[ev(random.choice(days),s:=random.choice(st),s[:3]+'59',random.choice(names),random.choice(['B1','B2'])) for _ in range(4)]; cases.append((ics(a),ics(b),random.choice(days[:12]),random.choice(['08:00','12:00']),random.choice([3,14,45])))
bad=0
with app('desktop') as a:
    ev_=a.pg.evaluate; res=[ev_(JS,list(c)) for c in cases]; words=ev_('calWords()')
    if res[0]['lines']!=WANT: bad+=1; print('BAD lines',res[0]['lines'])
    n=res[0]['note']; print(n)
    if n['open']!='day:2027-01-04' or n['title']!='WebUntis: 7 changes' or n['body'].split('\n')[-1]!='+2 more': bad+=1; print('BAD note')
    for x,y,why in ((cases[0][0],cases[0][0],'same'),(cases[0][0],'BEGIN:VCALENDAR\nEND:VCALENDAR','empty export'),('',cases[0][1],'first time')):
        if ev_(JS,[x,y,'2027-01-02','10:00',14])['lines']: bad+=1; print('BAD',why)
kc=os.environ.get('KOTLINC')
if kc:
    d=pathlib.Path(tempfile.mkdtemp()); src=(pathlib.Path(__file__).resolve().parent.parent/'src-tauri/android/CalDiff.kt').read_text(encoding='utf-8').replace('__PACKAGE__','t'); (d/'CalDiff.kt').write_text(src,encoding='utf-8')
    (d/'Main.kt').write_text('''package t
import java.io.File
fun main(a: Array<String>) { val w = File(a[0], "w").readText().split("\\u0001"); val words = CalDiff.Words(w[0].split(","), w[1], w[2], w[3], w[4], w[5], w[6]); val out = StringBuilder()
  val z = java.time.ZoneId.of("Europe/Luxembourg")
  for (f in File(a[0]).listFiles()!!.filter { it.name.startsWith("c") }.sortedBy { it.name }) { val p = f.readText().split("\\u0001"); val s = CalDiff.sigs(p[1], z); val l = CalDiff.diff(CalDiff.sigs(p[0], z), s, p[2], p[3], p[4].toInt()); out.append(s.joinToString("\\n")).append("\\u0001").append(l.joinToString("\\n") { CalDiff.line(it, words) }).append("\\u0001").append(if (l.isEmpty()) "" else CalDiff.title("WebUntis", l.size, words) + "\\n" + CalDiff.body(l, words)).append("\\u0002") }
  File(a[0], "out").writeText(out.toString()) }''',encoding='utf-8')
    e=d/'data'; e.mkdir(); (e/'w').write_text('\x01'.join([','.join(words['days'])]+[words[k] for k in ('gone','fresh','room','one','many','more')]),encoding='utf-8')
    for i,c in enumerate(cases): (e/f'c{i:03d}').write_bytes('\x01'.join(map(str,c)).encode())
    subprocess.run([kc,'-cp','.','-include-runtime','-d',str(d/'t.jar'),str(d/'CalDiff.kt'),str(d/'Main.kt')],check=True,capture_output=True)
    subprocess.run(['java','-Dfile.encoding=UTF-8','-cp',str(d/'t.jar'),'t.MainKt',str(e)],check=True,capture_output=True)
    for i,(r,o) in enumerate(zip(res,(e/'out').read_text(encoding='utf-8').split('\x02'))):
        s,l,n=o.split('\x01'); w=('\n'.join(r['sigs']),'\n'.join(r['lines']),r['note']['title']+'\n'+r['note']['body'] if r['note'] else '')
        for q,(x,y) in zip(('sigs','lines','note'),zip(w,(s,l,n))):
            if x!=y: bad+=1; print('BAD case',i,q,'\n JS',x[:300],'\n KT',y[:300])
    print('Kotlin compared:',len(cases),'cases,',sum(len(r['lines']) for r in res),'changes')
print('bad',bad)
import sys; sys.exit(bad > 0)
