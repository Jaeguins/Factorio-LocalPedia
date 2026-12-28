"""End-to-end check with an isolated project, a real CLI and a running browser."""
import json
import subprocess
import sys
import tempfile
import threading
from pathlib import Path
from live import Handler,server
from agent import ROOT

browser=Path('C:/Program Files/Google/Chrome/Application/chrome.exe')
events=[]
done=threading.Event()


class Probe(Handler):
    def do_POST(self):
        if self.path=='/probe' and self.allowed():
            events.append(self.rfile.read(int(self.headers['Content-Length'])).decode())
            done.set()
            return self.reply(200,{})
        super().do_POST()


script="""
async function report(s){await fetch('/probe',{method:'POST',body:s})}
start().then(async()=>{
 const style=getComputedStyle(document.body)
 if(style.backgroundColor!=='rgb(23, 23, 23)')throw Error('theme')
 $('movePack').click()
 const waitFor=async test=>{for(let i=0;i<100;i++){if(test())return;await new Promise(r=>setTimeout(r,100))}throw Error('preview timeout')}
 await waitFor(()=>$('sourcePack').options.length)
 $('preview').click()
 await waitFor(()=>$('copyZones'))
 if(!$('report').textContent.includes('636'))throw Error('diff summary')
 $('closeMove').click()
 $('driveBtn').click()
 await waitFor(()=>$('driveMsg').textContent.includes('계정을 연결'))
 if(!$('driveBox').open)throw Error('Drive modal')
 const root=await navigator.storage.getDirectory()
 const staging=await root.getDirectoryHandle('mock-drive',{create:true})
 window.showDirectoryPicker=async()=>staging
 const oldConfirm=window.confirm
 window.confirm=()=>true
 $('driveLocal').click()
 await waitFor(()=>$('saveCloudZones'))
 $('saveCloudZones').click()
 await waitFor(()=>document.querySelector('[data-trash]'))
 document.querySelector('[data-trash]').click()
 await waitFor(()=>$('driveMsg').textContent.includes('휴지통으로 옮겼습니다'))
 const trash=await staging.getDirectoryHandle('FP-Trash')
 const files=[]
 for await(const f of trash.values())files.push(f)
 if(files.length!==1||JSON.parse(await (await files[0].getFile()).text()).dump!==project.dump)throw Error('folder backup')
 window.confirm=oldConfirm
 $('driveClose').click()
 await report('ready')
 let phase=0
 setInterval(async()=>{
  const text=$('workspace').innerText
  if(phase===0&&plan().name==='AI test'&&text.includes('3.33333 / 4')){
   phase=1;await report('created')
  }else if(phase===1&&text.includes('6.66667 / 7')){
   phase=2
   const el=document.querySelector('[data-field="target|item:iron-gear-wheel"]')
   el.value=450
   el.dispatchEvent(new Event('change',{bubbles:true}))
  }else if(phase===2&&revision===3&&text.includes('5 / 5')){
   phase=3
   $('driveBtn').click()
   await waitFor(()=>$('driveMsg').textContent.includes('파일 0개'))
   window.confirm=()=>true
   $('saveCloudZones').click()
   await waitFor(()=>document.querySelector('[data-restore]'))
   document.querySelector('[data-restore]').click()
   await waitFor(()=>revision===4&&project.zones.length===4)
   window.confirm=oldConfirm
   await report('edited')
  }
 },100)
}).catch(e=>report(e.stack))
"""
with tempfile.TemporaryDirectory(dir=ROOT/'data') as folder:
    path=Path(folder)/'test.sqlite3'
    def cli(*args,fail=False):
        p=subprocess.run([sys.executable,'agent.py','--store',str(path),*args],cwd=ROOT,capture_output=True)
        assert (p.returncode!=0)==fail,(p.stdout,p.stderr)
        return json.loads(p.stdout)
    def wait(msg):
        assert done.wait(25) and events[-1]==msg,(msg,events)
        done.clear()
        print(msg,flush=True)
    with server(ROOT/'data/installed.fpack',path,0,Probe) as h:
        h.page=h.page.replace(b'start().catch(error)',script.encode())
        threading.Thread(target=h.serve_forever,daemon=True).start()
        proc=subprocess.Popen([browser,'--headless','--disable-gpu','--disable-background-networking',
            '--no-first-run','--user-data-dir='+folder+'/chrome','http://'+h.host+'/'],stderr=subprocess.DEVNULL)
        try:
            wait('ready')
            res=cli('create','AI test','--add','iron-gear-wheel','--target','item:iron-gear-wheel=300')
            assert res['revision']==1
            wait('created')
            cli('edit','1','--revision','1','--target','item:iron-gear-wheel=600')
            wait('edited')
            assert cli('solve','1')['answer']['counts']==[5]
            assert 'error' in cli('edit','1','--revision','1','--name','bad',fail=True)
            assert cli('list')['revision']==4
            print('PASS: GUI to CLI, stale update rejected')
        finally:
            proc.terminate()
            proc.wait(timeout=8)
            h.shutdown()
