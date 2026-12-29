#!/usr/bin/env python3
"""Puts the planner together:

  School-Planner.html   the whole planner in one file, libraries included (browser version, also used by the tests)
  dist/                 the same page for the Tauri app, with the libraries as separate files (starts faster)

python3 build.py            normal build; JavaScript and CSS are made smaller when esbuild is there (npm install)
python3 build.py --plain    leaves them readable, for looking for errors in the browser
"""
import base64, gzip, hashlib, json, pathlib, re, shutil, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent
SRC, VENDOR, DIST = ROOT / 'src', ROOT / 'vendor', ROOT / 'dist'
LANGUAGES = ('de', 'fr')
ESBUILD = ROOT / 'node_modules' / 'esbuild' / 'bin' / 'esbuild'
NOTICE = (
    '<!-- Bundled for offline use: SheetJS xlsx 0.18.5 (Apache-2.0), mammoth 1.8.0 (BSD-2-Clause), pdfmake 0.2.10 (MIT) with Roboto (Apache-2.0), '
    'KaTeX 0.16.11 (MIT), qrcode-generator 1.4.4 (MIT), jsQR 1.4.0 (Apache-2.0), fflate 0.8.2 (MIT), highlight.js 11.12.0 (BSD-3-Clause), '
    'JetBrains Mono, Fira Code, Source Code Pro, IBM Plex Mono and Inconsolata (SIL OFL 1.1, reduced to the needed characters and renamed). -->'
)


def read(path):
    return path.read_text(encoding='utf-8')


def source_files():
    """The list in src/files.txt, checked against the folder: a forgotten or misspelled file stops the build."""
    names = [l.strip() for l in read(SRC / 'files.txt').splitlines() if l.strip() and not l.startswith('#')]
    there = {p.relative_to(SRC).as_posix() for ext in ('js', 'css') for p in SRC.rglob('*.' + ext) if p.parent.name != 'projector'}
    problems = [f'twice in files.txt: {n}' for n in sorted({n for n in names if names.count(n) > 1})]
    problems += [f'in files.txt, but not in src/: {n}' for n in names if n not in there]
    problems += [f'in src/, but not in files.txt: {n}' for n in sorted(there - set(names))]
    if problems:
        sys.exit('build: ' + '\n       '.join(problems))
    return [n for n in names if n.endswith('.js')], [n for n in names if n.endswith('.css')]


def smaller(text, kind):
    """White space and comments out. Names stay as they are, so error messages remain readable and the tests can call functions."""
    if '--plain' in sys.argv or not ESBUILD.exists():
        return text
    args = ['--minify'] if kind == 'css' else ['--minify-whitespace', '--minify-syntax']
    cmd = [str(ESBUILD)] if ESBUILD.read_bytes()[:2] != b'#!' else ['node', str(ESBUILD)]
    r = subprocess.run([*cmd, *args, f'--loader={kind}', '--charset=utf8', '--log-level=warning'], input=text.encode(), capture_output=True)
    if r.returncode:
        sys.exit('build: ' + r.stderr.decode())
    return r.stdout.decode()


def katex_css():
    """KaTeX styles with their fonts inside"""

    def font(m):
        data = base64.b64encode((VENDOR / 'katex-fonts' / m[1]).read_bytes()).decode()
        return f'url(data:font/woff2;base64,{data}) format("woff2")'

    css = re.sub(
        r'url\(fonts/([\w-]+\.woff2)\) format\("woff2"\)(,url\(fonts/[\w-]+\.woff\) format\("woff"\))?(,url\(fonts/[\w-]+\.ttf\) format\("truetype"\))?',
        font,
        read(VENDOR / 'katex.min.css'),
    )
    assert 'fonts/' not in css, 'KaTeX font not found'
    return css.encode()


def libraries():
    """name → compressed file; unpacked by core/libs.js when a feature needs it for the first time"""
    files = {
        'xlsx': 'xlsx.full.min.js',
        'mammoth': 'mammoth.browser.min.js',
        'pdfmake': 'pdfmake.min.js',
        'pdffonts': 'vfs_fonts.js',
        'katex': 'katex.min.js',
        'qrcode': 'qrcode.js',
        'jsqr': 'jsqr.min.js',
        'hljs': 'hljs.min.js',
        'pdfread': 'pdf.min.js',
        'pdfwork': 'pdf.worker.min.js',
        'codefonts': 'codefonts.json',
        'scratch': 'scratch-blocks.min.js',
        'scratchdata': 'scratch-original.json',
        'scratchfonts': 'scratch-fonts.json',
    }
    data = {name: (VENDOR / f).read_bytes() for name, f in files.items()} | {'katexcss': katex_css()}
    data['licences'] = '\n\n'.join(read(f) for f in sorted(VENDOR.glob('LICENSES-*.txt'), reverse=True)).encode()
    return {name: gzip.compress(d, 9, mtime=0) for name, d in data.items()}


def script_safe(js):
    return js.replace('</script', '<\\/script')


def page(js, css, head):
    """index.html with everything inside. The extra blocks stand in <head>: the app draws <body> itself."""
    html = read(SRC / 'index.html').replace('/*__CSS__*/', css).replace('/*__JS__*/', js)
    main_script = re.findall(r'<script>(.*?)</script>', html, re.S)[-1]
    html = html.replace('__CSP__', policy(main_script), 1)
    return html.replace('</head>', head + '\n</head>', 1)


def policy(script):
    """The rules of the page: only this one script runs, and what core/libs.js unpacks (blob:). No code from the internet, no onclick="…" in texts."""
    code = base64.b64encode(hashlib.sha256(script.encode()).digest()).decode()
    rules = [
        "default-src 'none'",
        f"script-src 'sha256-{code}' blob:",
        "style-src 'unsafe-inline' https:",  # https: = style sheets of a student's page in the preview
        'img-src data: blob: https: http:',
        'font-src data: blob: https:',
        'media-src data: blob:',
        "connect-src 'self' data: blob: https: http: ipc:",  # calendars, the lib/ files of the app, Tauri
        "frame-src 'self' file: blob:",
        'object-src blob:',  # the PDF viewer of the browser
        "base-uri 'none'",
        "form-action 'none'",
    ]
    return json.dumps('; '.join(rules))


def projector():
    """The window on the beamer, a page of its own: it only shows what the planner sends to it"""
    js = script_safe(smaller(read(SRC / 'projector' / 'window.js'), 'js'))
    css = smaller(read(SRC / 'styles' / 'projector.css'), 'css')
    html = read(SRC / 'projector' / 'window.html').replace('/*__CSS__*/', css).replace('/*__JS__*/', js)
    code = base64.b64encode(hashlib.sha256(re.search(r'<script>(.*?)</script>', html, re.S)[1].encode()).digest()).decode()
    rules = f"default-src 'none'; style-src 'unsafe-inline'; script-src 'sha256-{code}'; connect-src ipc: http://ipc.localhost"
    return html.replace('__CSP__', rules)


def write_version(version):
    """APP_VERSION (src/core/util.js) is the only place for the version; the app and the release take it from package.json"""
    path = ROOT / 'package.json'
    pkg = json.loads(read(path))
    if pkg['version'] != version:
        pkg['version'] = version
        path.write_text(json.dumps(pkg, indent=2, ensure_ascii=False) + '\n', encoding='utf-8')


def main():
    js_files, css_files = source_files()
    js = script_safe(smaller("'use strict';\n" + '\n'.join(f'/* ===== {f} ===== */\n{read(SRC / f)}' for f in js_files), 'js'))
    css = smaller('\n'.join(read(SRC / f) for f in css_files), 'css')
    texts = [
        f'<script type="application/json" id="i18n-{l}">'
        + json.dumps(json.loads(read(SRC / 'i18n' / f'{l}.json')), ensure_ascii=False, separators=(',', ':')).replace('<', '\\u003c')
        + '</script>'
        for l in (*LANGUAGES, 'one')
    ]
    # decompressor for systems without DecompressionStream (older Linux WebKit)
    fflate = '<script type="text/plain" id="lib-fflate">' + script_safe(read(VENDOR / 'fflate.min.js')) + '</script>'
    libs = libraries()
    inline = [f'<script type="application/gzip" id="lib-{n}">{base64.b64encode(d).decode()}</script>' for n, d in libs.items()]

    out = ROOT / 'School-Planner.html'
    out.write_text(page(js, css, '\n'.join([NOTICE, *texts, *inline, fflate])), encoding='utf-8')

    shutil.rmtree(DIST, ignore_errors=True)
    (DIST / 'lib').mkdir(parents=True)
    (DIST / 'index.html').write_text(page(js, css, '\n'.join([NOTICE, *texts, fflate])), encoding='utf-8')
    (DIST / 'projector.html').write_text(projector(), encoding='utf-8')
    for n, d in libs.items():
        (DIST / 'lib' / f'{n}.bin').write_bytes(d)

    version = re.search(r"APP_VERSION = '([\d.]+)'", read(SRC / 'core' / 'util.js'))[1]
    version += '.0' * (2 - version.count('.'))
    write_version(version)
    kb = lambda p: f'{p.stat().st_size // 1024} KB'
    print(f'School Planner {version}: {len(js_files)} scripts, {len(css_files)} style files')
    print(f'  {out.name} {kb(out)} · dist/index.html {kb(DIST / "index.html")} + {len(libs)} libraries')


if __name__ == '__main__':
    main()
