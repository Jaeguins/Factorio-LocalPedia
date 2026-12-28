from pathlib import Path
import shutil
import subprocess
import sys
import os

here=Path(__file__).resolve().parent
os.chdir(here)
os.environ['PYTHONPATH']=str(here/'.builddeps')
os.environ['PYINSTALLER_CONFIG_DIR']=str(here/'build')
out=here/'dist/FactorioPlanets'
if (out/'data').exists() and any(f.name not in ('installed.fpack','multiplanet.fpack') for f in (out/'data').iterdir()):
    raise SystemExit('Use a clean output directory. Existing project data must be preserved.')
args=[sys.executable,'-m','PyInstaller','--distpath','build/stage','--noconfirm','--name','FactorioPlanets','--log-level','WARN',
      '--specpath','build','--exclude-module','tkinter','--exclude-module','numpy','--exclude-module','PIL']
for f in ['viewer.html','district.js','matrix.js','live.js','drive.js','plan_core.js','package/LICENSE','package/dist/solver.global.js']:
    args+=['--add-data',str(here/f)+';'+str(Path(f).parent)]
subprocess.run([*args,str(here/'app.py')],check=True)
release=here/'build/stage/FactorioPlanets'
out=release
(out/'data').mkdir(exist_ok=True)
for f in ['installed.fpack','multiplanet.fpack']:
    if (here/'data'/f).is_file():
        shutil.copyfile(here/'data'/f,out/'data'/f)
shutil.copyfile(next((here/'.builddeps').glob('quickjs_ng*/licenses/LICENSE')),out/'QuickJS-LICENSE.txt')
shutil.copyfile(Path(sys.base_prefix)/'LICENSE.txt',out/'Python-LICENSE.txt')
shutil.copyfile('PORTABLE.md',out/'README.md')
shutil.copyfile('DRIVE.md',out/'DRIVE.md')
shutil.copytree(release,here/'dist/FactorioPlanets',dirs_exist_ok=True)
shutil.make_archive('dist/FactorioPlanets-Windows-x64','zip',release.parent,'FactorioPlanets')

