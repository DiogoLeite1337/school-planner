"""Runs the tests against the built page, two at a time, and says which failed.

python3 tests/run.py               all of them (about 20 minutes)
python3 tests/run.py code touch    only these
The full output of every test is in tests/out/. caldiff compares with the Kotlin code when KOTLINC is set."""
import concurrent.futures, pathlib, re, subprocess, sys, time

HERE = pathlib.Path(__file__).resolve().parent
ALL = {
    'translations': [],
    'features': [],
    'areas': [],
    'code': [],
    'touch': [],
    'gestures': [],
    'history': [],
    'pager': [],
    'wide': [],
    'remind': [],
    'caldiff': [],
    'ics': [],
    'untis': [],
    'sync': [],
    'safety': [],
    'storage': [],
    'small_things': [],
    'comfort': [],
    'editing': [],
    'hostile': ['all'],
    'names': [],
    'hand_ins': [],
    'imports': [],
    'exports': [],
    'dates': [],
    'marks': [],
    'bareme': [],
    'bareme_files': [],
    'uml': [],
    'checks': [],
    'estimate': [],
    'scratch_checks': [],
    'scratch_look': [],
    'damaged': [],
    'move': [],
    'newyear': [],
    'library': [],
    'phone_bridge': [],
    'edge': [],
    'sweep': ['phone,tablet,desktop', 'en,de,fr'],
    'clicks': [],
}


def run(name):
    start = time.time()
    r = subprocess.run([sys.executable, HERE / f'{name}.py', *ALL[name]], stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    text = r.stdout.decode(errors='replace')
    (HERE / 'out').mkdir(exist_ok=True)
    (HERE / 'out' / f'{name}.log').write_text(text, encoding='utf-8')
    print(f"{'ok    ' if r.returncode == 0 else 'FAILED'} {name:13} {time.time() - start:4.0f} s", flush=True)
    if r.returncode:
        failed = [l for l in text.splitlines() if re.search(r'FAIL|BAD|Error|missing', l)] or text.splitlines()
        print('       ' + '\n       '.join(l[:300] for l in failed[-12:]), flush=True)
    return r.returncode == 0


names = sys.argv[1:] or list(ALL)
if unknown := [n for n in names if n not in ALL]:
    sys.exit(f'No such test: {", ".join(unknown)}. There are: {", ".join(ALL)}')
with concurrent.futures.ThreadPoolExecutor(2) as pool:
    results = list(pool.map(run, names))
print(f'{sum(results)} of {len(results)} passed')
sys.exit(not all(results))
