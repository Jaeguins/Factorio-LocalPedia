"""Build an allowlisted static app and serve only those assets on loopback."""
import argparse
import os
import re
from catalog_fields import FIELDS
import hashlib
import io
import json
import mimetypes
import webbrowser
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from bundle import bundle, root

WEB = root/'web'


def sample():
    items = {'clay':'점토', 'tile':'타일', 'mosaic':'모자이크'}
    data = dict(item={k:dict(name=k,ko=v) for k,v in items.items()},recipe={},technology={},
                machine={'workshop':dict(name='workshop',ko='작업대',crafting_categories=['crafting'],crafting_speed=1)})
    for src,dest,amount in [('clay','tile',2),('tile','mosaic',3)]:
        data['recipe'][dest]=dict(name=dest,ko=items[dest],energy_required=1,
            ingredients=[dict(type='item',name=src,amount=amount)],results=[dict(type='item',name=dest,amount=1)])
    raw=json.dumps(data).encode()
    meta=dict(schema=1,dump_sha256=hashlib.sha256(raw).hexdigest(),counts={k:len(v) for k,v in data.items()})
    buf=io.BytesIO()
    with zipfile.ZipFile(buf,'w') as z:
        for name,body in [('catalog.json',raw),('manifest.json',json.dumps(meta))]:
            z.writestr(zipfile.ZipInfo(name),body,compress_type=zipfile.ZIP_DEFLATED)
    return buf.getvalue()


def assets():
    client=os.getenv('GOOGLE_WEB_CLIENT_ID','').strip()
    if client and not re.fullmatch(r'[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com',client):
        raise ValueError('Invalid Google web client ID')
    page=bundle(pwa=True).decode().replace('const pwaMode=false','const pwaMode=true')
    page=page.replace('__WEB_CLIENT_ID__',client)
    page=page.replace("script-src 'unsafe-inline'", "script-src 'unsafe-inline' https://accounts.google.com/gsi/client; frame-src https://accounts.google.com/gsi/")
    page=page.replace("style-src 'unsafe-inline'", "style-src 'unsafe-inline' https://accounts.google.com/gsi/style")
    page=page.replace("img-src blob:", "img-src blob: 'self'; manifest-src 'self'; connect-src 'self' https://accounts.google.com/gsi/ https://www.googleapis.com; worker-src 'self'")
    page=page.replace('<title>Factorio Planets · 백과사전</title>', '''<title>Factorio LocalPedia</title>
<meta name="theme-color" content="#171717">
<meta name="apple-mobile-web-app-capable" content="yes">
<link rel="manifest" href="./app.webmanifest">
<link rel="apple-touch-icon" href="./icon-180.png">
<link rel="icon" href="./icon-192.png">''')
    page=page.replace('</style>',(WEB/'mobile.css').read_text(encoding='utf8')+'\n</style>')
    page=page.replace('FACTORIO PLANETS','LOCALPEDIA')
    page=page.replace('accept=".fpack"','').replace('accept=".json"','')
    files={'index.html':page.encode(),'demo.fpack':sample()}
    for f in ('app.webmanifest','icon-180.png','icon-192.png','icon-512.png'):
        files[f]=(WEB/f).read_bytes()
    files['pack-worker.js']=(WEB/'pack-worker.js').read_text(encoding='utf8').replace('__CATALOG_FIELDS__',' '.join(sorted(FIELDS))).encode()
    script=(WEB/'localpedia-export.cmd').read_bytes().replace(b'\r\n',b'\n')
    files['localpedia-export.cmd']=script.replace(b'\n',b'\r\n')
    for f in ('about.html','privacy.html','terms.html'):
        files[f]=(WEB/f).read_bytes()
    files['LICENSE.txt']=(root/'LICENSE').read_bytes()
    files['NOTICE.txt']=(root/'THIRD_PARTY.md').read_bytes()
    worker=(WEB/'sw.js').read_text(encoding='utf8').replace('__FILES__',json.dumps(list(files)))
    version=hashlib.sha256(worker.encode()+b''.join(files.values())).hexdigest()[:20]
    files['sw.js']=worker.replace('__VERSION__',version).encode()
    return files


def server(port=8770):
    files=assets()
    class Static(BaseHTTPRequestHandler):
        def do_GET(self):
            name=self.path.split('?',1)[0][1:] or 'index.html'
            if self.headers.get('Host') not in (f'localhost:{self.server.server_port}',f'127.0.0.1:{self.server.server_port}') or name not in files:
                return self.send_error(404)
            mime={'app.webmanifest':'application/manifest+json','sw.js':'text/javascript','pack-worker.js':'text/javascript'}.get(name)
            self.send_response(200)
            self.send_header('Content-Type',mime or mimetypes.guess_type(name)[0] or 'application/octet-stream')
            self.send_header('Cache-Control','no-cache')
            self.send_header('X-Content-Type-Options','nosniff')
            self.send_header('Content-Length',str(len(files[name])))
            self.end_headers()
            self.wfile.write(files[name])
    return ThreadingHTTPServer(('127.0.0.1',port),Static)


if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('--build',action='store_true')
    cli.add_argument('--port',type=int,default=8770)
    cli.add_argument('--no-browser',action='store_true')
    args=cli.parse_args()
    if args.build:
        out=root/'build/pwa'
        out.mkdir(parents=True,exist_ok=True)
        files=assets()
        if any(p.name not in files or p.is_symlink() for p in out.iterdir()):
            raise SystemExit('Unexpected files in build/pwa. Use a clean build directory.')
        for name,content in files.items():
            (out/name).write_bytes(content)
        print(out)
    else:
        with server(args.port) as http:
            url=f'http://localhost:{http.server_port}/'
            print(url,'Ctrl+C to stop',flush=True)
            if not args.no_browser:
                webbrowser.open(url)
            try:
                http.serve_forever()
            except KeyboardInterrupt:
                pass
