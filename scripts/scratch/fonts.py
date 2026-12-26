"""The fonts of the Scratch costume editor → { name in the costume: woff2 as base64 }; used by build.mjs"""
import base64, io, json, pathlib, sys

from fontTools.ttLib import TTFont

FONTS = {
    'Sans Serif': 'NotoSans-Medium.ttf',
    'Serif': 'SourceSerifPro-Regular.otf',
    'Handwriting': 'handlee-regular.ttf',
    'Marker': 'Knewave.ttf',
    'Curly': 'Griffy-Regular.ttf',
    'Pixel': 'Grand9K-Pixel.ttf',
    'Scratch': 'Scratch.ttf',
}
out = {}
for name, file in FONTS.items():
    font = TTFont(pathlib.Path(sys.argv[1]) / file)
    font.flavor = 'woff2'
    b = io.BytesIO()
    font.save(b)
    out[name] = base64.b64encode(b.getvalue()).decode()
pathlib.Path(sys.argv[2]).write_text(json.dumps(out), encoding='utf-8')
