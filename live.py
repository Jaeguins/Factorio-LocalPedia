"""Loopback-only UI for the active pack and SQLite project."""
import argparse
import os
import tempfile
from pathlib import Path
import threading
from http.cookies import SimpleCookie
from urllib.parse import parse_qs, urlsplit
from drive import Drive, LIMIT
from pc_export import ExportJob
import json
import shutil
import zipfile
from migration import assess
import sqlite3
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from agent import Store, options, ROOT
from bundle import bundle


class Handler(BaseHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def reply(self,status,data,kind='application/json'):
        if not isinstance(data,bytes):
            data=json.dumps(data,ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header('Content-Type',kind)
        self.send_header('Referrer-Policy','no-referrer')
        if getattr(self,'cookie',None):
            self.send_header('Set-Cookie',self.cookie)
        self.send_header('Cache-Control','no-store')
        self.send_header('X-Frame-Options','DENY')
        self.send_header('Cross-Origin-Resource-Policy','same-origin')
        self.send_header('Content-Length',str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def allowed(self):
        return self.headers.get('Host')==self.server.host and self.headers.get('Sec-Fetch-Site','none') in ('none','same-origin')

    def getcookie(self,name):
        jar=SimpleCookie(self.headers.get('Cookie',''))
        return jar[name].value if name in jar else ''

    def do_GET(self):
        if self.path.startswith('/oauth/callback?') and self.headers.get('Host')==self.server.host:
            try:
                state=parse_qs(urlsplit(self.path).query).get('state',[''])[0]
                if not state or state!=self.getcookie('fpstate'+str(self.server.server_port)):
                    raise ValueError('상태 오류')
                sid=self.server.drive.callback(self.path)
                self.cookie=f'fpdrive{self.server.server_port}={sid}; HttpOnly; SameSite=Strict; Path=/drive'
                self.send_response(303)
                self.send_header('Location','/connected')
                self.send_header('Set-Cookie',self.cookie)
                self.send_header('Cache-Control','no-store')
                self.send_header('Referrer-Policy','no-referrer')
                self.end_headers()
                return
            except (ValueError,KeyError,OSError):
                return self.reply(400,'Google 연결 실패 · 앱에서 다시 로그인하세요.'.encode(),'text/plain; charset=utf-8')
        if self.path=='/connected' and self.headers.get('Host')==self.server.host:
            return self.reply(200,'Google 연결 완료 · 이 탭을 닫고 앱에서 새로고침을 누르세요.'.encode(),'text/plain; charset=utf-8')

        if not self.allowed():
            return self.reply(403,{})
        if self.path=='/':
            return self.reply(200,self.server.page,'text/html; charset=utf-8')
        if self.path=='/export/status':
            return self.reply(200,self.server.exporter.state)
        if self.path=='/export/file':
            job=self.server.exporter
            if job.state['phase']!='done':
                return self.reply(404,{})
            with job.path.open('rb') as f:
                self.send_response(200)
                self.send_header('Content-Type','application/octet-stream')
                self.send_header('Cache-Control','no-store')
                self.send_header('Cross-Origin-Resource-Policy','same-origin')
                self.send_header('Content-Disposition','attachment; filename="'+job.path.name+'"')
                self.end_headers()
                shutil.copyfileobj(f,self.wfile)
            return
        if self.server.store is None:
            return self.reply(204,b'')
        if self.path=='/packs':
            return self.reply(200,dict(active=self.server.pack.name,files=list(self.server.sources())))
        if self.path=='/pack':
            with self.server.pack.open('rb') as f:
                self.send_response(200)
                self.send_header('Content-Type','application/octet-stream')
                self.send_header('Cache-Control','no-store')
                self.send_header('Cross-Origin-Resource-Policy','same-origin')
                self.end_headers()
                shutil.copyfileobj(f,self.wfile)
            return
        if self.path.split('?')[0]=='/state':
            since=self.path.partition('?')[2]
            return self.reply(200,self.server.store.read(int(since) if since.isdecimal() else None))
        self.reply(404,{})

    def install_pack(self):
        http=self.server
        if http.store is not None or http.pack.exists():
            raise ValueError('이미 팩이 있습니다. 새로고침하세요.')
        size=int(self.headers.get('Content-Length','0'))
        if not 0<size<=LIMIT:
            raise ValueError('팩은 512 MiB까지 지원합니다.')
        with tempfile.NamedTemporaryFile(dir=http.pack.parent,delete=False) as f:
            path=Path(f.name)
        try:
            with path.open('wb') as f:
                while size:
                    chunk=self.rfile.read(min(size,1024*1024))
                    if not chunk:
                        raise ValueError('전송 중단')
                    f.write(chunk)
                    size-=len(chunk)
            with zipfile.ZipFile(path) as z:
                if (z.getinfo('catalog.json').file_size>128*1024**2 or
                        z.getinfo('manifest.json').file_size>4*1024**2 or
                        sum(i.file_size for i in z.infolist())>1024**3 or z.testzip()):
                    raise ValueError('잘못된 팩 파일')
            store=Store(path,http.dbpath)
            if os.name=='nt':
                path.rename(http.pack)
            else:
                os.link(path,http.pack)
            http.store=store
            self.reply(200,dict(ok=True))
        finally:
            path.unlink(missing_ok=True)

    def do_POST(self):
        if not (self.allowed() and self.path in ('/state','/migration','/drive','/install','/export') and
                self.headers.get('Origin')=='http://'+self.server.host and
                self.headers.get('Content-Type')==('application/octet-stream' if self.path=='/install' else 'application/json')):
            return self.reply(403,{})
        try:
            if self.path=='/install':
                with self.server.install_lock:
                    return self.install_pack()
            if self.path=='/export':
                if self.headers.get('Content-Length')!='2' or self.rfile.read(2)!=b'{}':
                    return self.reply(400,{})
                return self.reply(200,self.server.exporter.start())
            if self.server.store is None and self.path!='/drive':
                return self.reply(409,dict(error='데이터팩이 필요합니다.'))
            size=int(self.headers.get('Content-Length','0'))
            if not 0<size<=4_000_000:
                return self.reply(413,{'error':'프로젝트 크기 초과'})
            req=json.loads(self.rfile.read(size))
            if self.path=='/drive':
                if self.server.store is None and req.get('op') not in ('login','status','disconnect','select','download'):
                    return self.reply(409,dict(error='먼저 팩을 불러오세요.'))
                result=self.server.drive.action(self.getcookie('fpdrive'+str(self.server.server_port)),req,self.server)
                if isinstance(result,bytes):
                    return self.reply(200,result,'application/octet-stream')
                if req['op']=='login':
                    state=parse_qs(urlsplit(result['url']).query)['state'][0]
                    self.cookie=f'fpstate{self.server.server_port}={state}; HttpOnly; SameSite=Lax; Path=/oauth'
                return self.reply(200,result)
            if self.path=='/migration':
                src=self.server.sources()[req['source']]
                target=self.server.store
                return self.reply(200,assess(Store(src,target.path),target,req.get('selected'),req.get('token')))
            rev=self.server.store.commit(req['revision'],req['project'])
            self.reply(200,dict(revision=rev))
        except (ValueError,TypeError,KeyError,AttributeError,sqlite3.Error,OSError,zipfile.BadZipFile) as e:
            self.reply(409,dict(error=str(e)))


def server(pack,path,port=8765,handler=Handler):
    if pack==ROOT/'data/installed.fpack':
        pack.parent.mkdir(exist_ok=True)
    store=None if not pack.exists() and pack.name=='installed.fpack' else Store(pack,path)
    http=ThreadingHTTPServer(('127.0.0.1',port),handler)
    http.host='127.0.0.1:'+str(http.server_port)
    http.drive=Drive(http.host)
    http.dbpath=path
    http.install_lock=threading.Lock()
    http.store=store
    http.pack=pack
    http.exporter=ExportJob(http)
    http.sources=lambda:{f.name:f for f in sorted(pack.parent.glob('*.fpack'))
                         if f.is_file() and not f.is_symlink() and f.resolve()!=pack.resolve()}
    http.page=bundle().replace(b"img-src blob:",b"img-src blob:; connect-src 'self'").replace(
        b'const liveMode=false',b'const liveMode=true')
    return http


def main():
    p=argparse.ArgumentParser()
    options(p)
    p.add_argument('--port',type=int,default=8766 if getattr(__import__('sys'),'frozen',False) else 8765)
    p.add_argument('--no-browser',action='store_true')
    a=p.parse_args()
    with server(a.pack,a.store,a.port) as http:
        url='http://'+http.host+'/'
        print(url,'  Ctrl+C to stop',flush=True)
        if not a.no_browser:
            webbrowser.open(url)
        try:
            http.serve_forever()
        except KeyboardInterrupt:
            pass

if __name__=='__main__':
    main()
