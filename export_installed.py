"""Generate a fresh catalog using a temporary copy of the installed profile."""
import argparse
import hashlib
import json
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from build_pack import build
from verify_pack import verify


def export(args,progress=print):
    game = args.game.resolve()
    mods = args.mods.resolve()
    out = args.out.resolve()
    if out.exists():
        raise FileExistsError(f'새 출력 파일명을 지정하세요: {out}')
    out.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory(dir=out.parent) as folder:
        work = Path(folder).resolve()
        snapshot = work/'mods'
        progress('설정과 모드를 임시 폴더에 복사 중…')
        shutil.copytree(mods,snapshot)
        config = work/'config.ini'
        config.write_text(f'[path]\nread-data={(game/"data").as_posix()}\nwrite-data={work.as_posix()}\n',encoding='utf8')
        cmd = [game/'bin/x64/factorio.exe','--config',config,'--mod-directory',snapshot,'--dump-data']
        progress('Factorio에서 데이터 추출 중…')
        log = work/'run.log'
        with log.open('wb') as f:
            proc = subprocess.run(cmd,cwd=work,stdout=f,stderr=subprocess.STDOUT,timeout=600,
                                  creationflags=subprocess.CREATE_NO_WINDOW)
        dump = work/'script-output/data-raw-dump.json'
        if proc.returncode or not dump.exists():
            raise RuntimeError(log.read_text(errors='replace')[-1600:])
        profile = json.loads((snapshot/'mod-list.json').read_bytes())
        enabled = {m['name'] for m in profile['mods'] if m['enabled']}
        settings = snapshot/'mod-settings.dat'
        args.profile = dict(game_version=json.loads((game/'data/base/info.json').read_bytes())['version'],
                            enabled=sorted(enabled),settings_sha256=hashlib.sha256(settings.read_bytes()).hexdigest()
                            if settings.exists() else None)
        args.mods,args.base,args.extracted = snapshot,game/'data',work/'unused'
        args.dump,args.tmp,args.out = dump,work/'fresh.fpack',work/'fresh.fpack'
        progress('아이콘과 번역을 팩에 저장 중…')
        build(args)
        progress('제작법과 이미지 검증 중…')
        verify(args.tmp)
        with tempfile.NamedTemporaryFile(dir=out.parent,delete=False) as f:
            stage = Path(f.name)
        try:
            shutil.copyfile(args.tmp,stage)
            stage.rename(out)
        finally:
            stage.unlink(missing_ok=True)
        shutil.copyfile(args.tmp.with_suffix('.issues.json'),out.with_suffix('.issues.json'))
        print(out)


if __name__=='__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('--game',type=Path,default=Path('C:/Program Files (x86)/Steam/steamapps/common/Factorio'))
    cli.add_argument('--mods',type=Path,default=Path(os.getenv('APPDATA','.'))/'Factorio/mods')
    cli.add_argument('--out',type=Path,required=True)
    (Path(__file__).parent/'data').mkdir(exist_ok=True)
    export(cli.parse_args())
