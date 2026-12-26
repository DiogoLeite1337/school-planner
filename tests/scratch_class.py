"""The files of the invented Scratch class (scratch/class.cjs): used by scratch_checks.py"""
import io, json, pathlib, subprocess, zipfile

HERE = pathlib.Path(__file__).resolve().parent


def load(tmp):
    subprocess.run(['node', HERE / 'scratch' / 'class.cjs', tmp / 'class.json'], check=True)
    return json.loads((tmp / 'class.json').read_text(encoding='utf-8'))


def sb3(data, p):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w', zipfile.ZIP_DEFLATED) as z:
        z.writestr('project.json', json.dumps(p['project']))
        for f in p['pictures']:
            z.writestr(f, data['pictures'][f])
    return b.getvalue()


def solution(data):
    return {n + '.sb3': sb3(data, p) for n, p in data['solution'].items()}


def folders(data):
    """one folder per student, with the starter project"""
    out = {}
    for n, s in data['students'].items():
        out[f'Klassenarbeit/{n}/Vorlage.sb3'] = sb3(data, data['starter'])
        if s['first']:
            out[f'Klassenarbeit/{n}/Der_Vogel.sb3'] = sb3(data, s['first'])
        if s['second']:
            out[f'Klassenarbeit/{n}/Die_Rakete.sb3'] = sb3(data, s['second'])
    return out


def flat(data):
    """all files next to each other, the student is in the name of the file"""
    out = {}
    for n, s in data['students'].items():
        for k, t in (('first', 'Der_Vogel'), ('second', 'Die_Rakete')):
            if s[k]:
                out[f'{t}_{n.replace(" ", "_")}.sb3'] = sb3(data, s[k])
    return out


def pack(files, path):
    with zipfile.ZipFile(path, 'w') as z:
        for n, d in files.items():
            z.writestr(n, d)
    return path
