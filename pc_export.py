"""Local-only, single-flight exporter. Paths are never supplied by HTTP clients."""
import os
import secrets
import threading
from pathlib import Path
from types import SimpleNamespace
from agent import ROOT, Store


class ExportJob:
    def __init__(self,server):
        self.server=server
        self.lock=threading.Lock()
        self.state={'phase':'idle'}
        self.path=None
        self.game=Path(os.environ.get('LOCALPEDIA_GAME','C:/Program Files (x86)/Steam/steamapps/common/Factorio'))
        self.mods=Path(os.environ.get('LOCALPEDIA_MODS',str(Path(os.getenv('APPDATA','.'))/'Factorio/mods')))

    def start(self):
        with self.lock:
            if self.state['phase']=='running':
                return self.state
            if not (self.game/'bin/x64/factorio.exe').is_file():
                raise ValueError('설치 폴더를 찾지 못했습니다. PC에서 LOCALPEDIA_GAME을 지정하고 앱을 다시 여세요.')
            if not (self.mods/'mod-list.json').is_file():
                raise ValueError('모드 목록을 찾지 못했습니다. LOCALPEDIA_MODS 경로를 확인하세요.')
            try:
                from export_installed import export
            except ImportError as e:
                raise ValueError('추출 모듈이 필요합니다. python -m pip install -r requirements.txt') from e
            self.state={'phase':'running','message':'설치본 확인 중…'}
            threading.Thread(target=self.work,args=(export,),daemon=True).start()
            return self.state

    def work(self,export):
        def progress(text):
            self.state={'phase':'running','message':text}
        try:
            http=self.server
            out=http.pack.parent/('LocalPedia-'+secrets.token_hex(6)+'.fpack')
            export(SimpleNamespace(game=self.game,mods=self.mods,out=out),progress)
            with http.install_lock:
                initial=http.store is None and not http.pack.exists()
                if initial:
                    out.rename(http.pack)
                    out=http.pack
                    http.store=Store(out,http.dbpath)
            self.path=out
            self.state={'phase':'done','name':out.name,'initial':initial}
        except Exception as e:
            self.state={'phase':'error','message':str(e)[:1500]}
