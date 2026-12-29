"""Every text of the planner, t('…') in src/, needs a German and a French translation (src/i18n/*.json); one.json holds the texts for exactly one."""
import json, pathlib, re, sys

SRC = pathlib.Path(__file__).resolve().parent.parent / 'src'
SAME = {'PDF'}  # the same word in every language

code = '\n'.join(p.read_text(encoding='utf-8') for p in SRC.rglob('*.js'))
keys = set()
for q in '\'`"':
    for m in re.finditer(r'\btk?\(\s*%s((?:\\.|(?!%s)[^\\\n])*)%s' % (q, q, q), code):
        if not (q == '`' and '${' in m[1]):
            keys.add(re.sub(r'\\(.)', lambda e: {'n': '\n'}.get(e[1], e[1]), m[1]))
for m in re.finditer(r"plural\([^;]*?,\s*'([^']+)',\s*'([^']+)'\)", code):
    keys |= {m[1], m[2]}

def names(text):
    """{n}, {name} … but not {{placeholder}} of the Word templates"""
    return set(re.findall(r'(?<!\{)\{\w+\}', text))


bad = 0
for lang in ('de', 'fr'):
    texts = json.loads((SRC / 'i18n' / f'{lang}.json').read_text(encoding='utf-8'))
    for k in sorted(keys - SAME - set(texts)):
        bad += 1
        print(f'{lang}: missing “{k}”')
    for k, v in texts.items():
        if names(k) != names(v):
            bad += 1
            print(f'{lang}: other placeholders in “{k}” → “{v}”')
one = json.loads((SRC / 'i18n' / 'one.json').read_text(encoding='utf-8'))
for k, v in one.items():
    if (k not in keys and f"'{k}'" not in code) or set(v) != {'en', 'de', 'fr'} or any(names(x) - names(k) for x in v.values()):
        bad += 1
        print(f'one: not used or wrong “{k}”')
print(len(keys), 'texts, missing or wrong:', bad)
sys.exit(bad > 0)
