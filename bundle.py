from pathlib import Path
root = Path(__file__).parent
def bundle():
    js = ['package/dist/solver.global.js','matrix.js','plan_core.js','district.js','live.js','drive.js']
    text = (root/'viewer.html').read_text(encoding='utf8')
    license = (root/'package/LICENSE').read_text(encoding='utf8')
    scripts = '\n'.join((root/f).read_text(encoding='utf8') for f in js)
    return text.replace('/*DISTRICT*/','/* javascript-lp-solver 1.2.0\n'+license+'*/\n'+scripts).encode()
