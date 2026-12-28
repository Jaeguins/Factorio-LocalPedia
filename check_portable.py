"""Smoke test a standalone build using a temporary store, with no Python or Node on PATH."""
import json, os, subprocess, tempfile, time, urllib.request, urllib.error
from pathlib import Path

root=Path(__file__).resolve().parent
exe=root/'dist/FactorioPlanets/FactorioPlanets.exe'
old=root/'data/multiplanet.fpack'
env=dict(os.environ,PATH=os.environ['SystemRoot']+'\\System32',PYTHONPATH='',PYTHONHOME='')
with tempfile.TemporaryDirectory(dir=root/'data') as folder:
    store=Path(folder)/'isolated.sqlite3'
    def start(mode,*args):
        return subprocess.Popen([exe,*mode,'--store',store,*args],cwd=folder,env=env,stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE,stderr=subprocess.STDOUT)
    mcp=start(['mcp'],'--pack',old)
    def send(method,params=None,notification=False):
        msg=dict(jsonrpc='2.0',method=method,params=params or {})
        if not notification:
            msg['id']=1
        mcp.stdin.write(json.dumps(msg).encode()+b'\n')
        mcp.stdin.flush()
        if not notification:
            data=mcp.stdout.readline()
            assert data.startswith(b'{'),data
            return json.loads(data)['result']
    def tool(name,/,**args):
        data=send('tools/call',dict(name=name,arguments=args))
        assert not data.get('isError'),data
        return json.loads(data['content'][0]['text'])
    try:
        assert send('initialize',dict(protocolVersion='2025-11-25'))['capabilities']['tools']=={}
        send('notifications/initialized',notification=True)
        assert len(send('tools/list')['tools'])==7
        assert tool('search',query='철판')
        assert tool('recipes',direction='produces',name='iron-plate')
        assert tool('lookup',group='recipe',name='iron-plate')['energy_required']==3.2
        state=tool('project')
        digest=state['project']['dump']
        req=dict(name='MCP 기어',recipes=['iron-gear-wheel','iron-plate'],per_minute={'item:iron-gear-wheel':300},revision=0,dump=digest)
        assert tool('create_zone',dry_run=True,**req)['revision']==0
        z=tool('create_zone',**req)['zone']
        z['targets']['item:iron-gear-wheel']=10
        assert tool('replace_zone',index=1,revision=1,dump=digest,zone=z)['revision']==2
        assert tool('solve',index=1)['answer']['counts'][1]==32
        print('MCP PASS',flush=True)
        gui=start([],'--pack',root/'data/installed.fpack','--port','0','--no-browser')
        try:
            url=gui.stdout.readline().decode().split()[0]
            def fetch(route,data=None):
                req=urllib.request.Request(url+route,data=json.dumps(data).encode() if data else None,
                       headers={'Origin':url.rstrip('/'),'Content-Type':'application/json'})
                return urllib.request.urlopen(req,timeout=25).read()
            assert b'const liveMode=true' in fetch('')
            assert old.name in json.loads(fetch('packs'))['files']
            params=dict(source=old.name)
            preview=json.loads(fetch('migration',params))
            assert preview['zones'][1]['after'][1]==32,preview
            params.update(selected=[1],token=preview['token'])
            assert json.loads(fetch('migration',params))['revision']==1
            try:
                fetch('migration',params)
                raise AssertionError('stale migration')
            except urllib.error.HTTPError as e:
                assert e.code==409
            assert json.loads(fetch('state'))['project']['zones'][1]==z
            assert tool('project')['revision']==2
            print('PACK MIGRATION PASS',preview['recipes'])
        finally:
            gui.terminate()
            gui.wait()
    finally:
        mcp.stdin.close()
        mcp.wait(timeout=10)

