/* Browser-only storage and install controls. No desktop API or credentials. */
const liveMode=false
let storage,restoredPlan,lastPlan,writeQueue=Promise.resolve(),installEvent,activePack,loading=false

// Only the central directory and JSON enter JS memory. All PNGs in v1
// are stored without compression, with plain ASCII local filenames.
async function openPack(file){
 if(file.size<22||file.size>512*1024**2)throw Error('팩 크기를 확인하세요 (최대 512 MiB).')
 const view=async(start,end)=>new DataView(await file.slice(start,end).arrayBuffer())
 const tail=await view(file.size-22,file.size)
 if(tail.getUint32(0,true)!==0x06054b50)throw Error('LocalPedia .fpack 파일을 선택하세요.')
 const start=tail.getUint32(16,true)
 if(file.size-start>16*1024**2)throw Error('팩 파일 목록이 너무 큽니다.')
 const directory=await view(start,file.size-22),decoder=new TextDecoder(),idx=new Map()
 let i=0
 for(let n=0;n<tail.getUint16(10,true);n++){
  if(directory.getUint32(i,true)!==0x02014b50)throw Error('잘못된 파일 목록')
  const len=directory.getUint16(i+28,true)
  const path=decoder.decode(new Uint8Array(directory.buffer,i+46,len))
  const offset=directory.getUint32(i+42,true),size=directory.getUint32(i+20,true)
  const method=directory.getUint16(i+10,true),plain=directory.getUint32(i+24,true)
  if(offset+30+len+size>start||idx.has(path))throw Error('파일 위치 오류')
  idx.set(path,{offset,size,method,plain,len})
  i+=46+len+directory.getUint16(i+30,true)+directory.getUint16(i+32,true)
 }
 return {
  async json(path){
   const part=idx.get(path)
   if(!part||part.plain>128*1024**2||![0,8].includes(part.method))throw Error('지원하지 않는 데이터팩입니다.')
   const hdr=await view(part.offset,part.offset+30)
   const at=part.offset+30+hdr.getUint16(26,true)+hdr.getUint16(28,true)
   const blob=file.slice(at,at+part.size)
   if(!part.method)return JSON.parse(await blob.text())
   let stream
   try{stream=blob.stream().pipeThrough(new DecompressionStream('deflate-raw'))}
   catch{throw Error('압축 해제를 지원하는 최신 브라우저로 업데이트하세요.')}
   return new Response(stream).json()
  },
  icon(hash){
   const part=idx.get('icons/'+hash+'.png')
   if(!part||part.method!==0)return null
   const at=part.offset+30+part.len
   return file.slice(at,at+part.size,'image/png')
  }
 }
}

function openStorage(){
 return new Promise((ok,fail)=>{
  const r=indexedDB.open('factorio-localpedia-v1',1)
  r.onupgradeneeded=()=>{for(const name of ['files','info','plans','settings'])r.result.createObjectStore(name)}
  r.onsuccess=()=>ok(r.result)
  r.onerror=()=>fail(r.error)
 })
}
function read(name,key){
 return new Promise((ok,fail)=>{
  const store=storage.transaction(name).objectStore(name)
  const r=key==null?store.getAll():store.get(key)
  r.onsuccess=()=>ok(r.result)
  r.onerror=()=>fail(r.error)
 })
}
function update(stores,work){
 return new Promise((ok,fail)=>{
  const tx=storage.transaction(stores,'readwrite')
  tx.oncomplete=()=>ok()
  tx.onabort=()=>fail(tx.error||Error('다른 창에서 수정했습니다. JSON으로 백업한 뒤 다시 여세요.'))
  work(tx)
 })
}
function savePWA(){
 const key=project.dump,body=JSON.stringify(project),el=$('saveState')
 el.textContent='저장 중…'
 writeQueue=writeQueue.then(async()=>{
  if(lastPlan!==body){
   await update(['plans'],tx=>{
    const store=tx.objectStore('plans'),current=store.get(key)
    current.onsuccess=()=>{
     if(current.result!==lastPlan){tx.abort();return}
     store.put(body,key)
    }
   })
   lastPlan=body
  }
  el.textContent='기기에 저장됨'
 }).catch(e=>{el.textContent='저장 실패 · '+e.message+' · JSON 저장을 사용하세요.'})
}
// Some WebKit stores reject Blob values. Stage binary chunks under a
// fresh key, then publish their descriptor and active selection together.
function removeFile(store,id,descriptor){
 store.delete(id)
 if(descriptor?.prefix)store.delete(IDBKeyRange.bound([descriptor.prefix,0],[descriptor.prefix,descriptor.count]))
}
async function persistPack(info,blob){
 const id=info.id
 function publish(value){
  return update(['files','info','settings'],tx=>{
   const store=tx.objectStore('files'),prev=store.get(id)
   prev.onsuccess=()=>{
    removeFile(store,id,prev.result)
    store.put(value,id)
    tx.objectStore('info').put(info,id)
    tx.objectStore('settings').put(id,'active')
   }
  })
 }
 const chunk=4*1024*1024, prefix=crypto.randomUUID(),count=Math.ceil(blob.size/chunk)
 try{
  for(let i=0;i<count;i++){
   const buf=await blob.slice(chunk*i,chunk*(i+1)).arrayBuffer()
   await update(['files'],tx=>tx.objectStore('files').put(buf,[prefix,i]))
   $('deviceMessage').textContent='기기에 저장 중 · '+(i+1)+' / '+count
  }
  await publish({prefix,count})
 }catch(e){
  await update(['files'],tx=>tx.objectStore('files').delete(IDBKeyRange.bound([prefix,0],[prefix,count])))
  throw e
 }
}
async function storedFile(id){
 const data=await read('files',id)
 if(!data?.prefix)return data
 const parts=[]
 for(let i=0;i<data.count;i++){
  const buf=await read('files',[data.prefix,i])
  if(!buf)throw Error('팩 일부가 누락되었습니다. 원본 파일을 다시 여세요.')
  parts.push(new Blob([buf]))
 }
 return new Blob(parts)
}
async function preparePack(meta,data,blob,name){
 if(!/^[a-f0-9]{64}$/.test(meta.dump_sha256)||!data.recipe||!data.item||!data.machine||
   !Object.keys(data.item).length||meta.counts.recipe!==Object.keys(data.recipe).length)throw Error('카탈로그를 확인하세요.')
 await writeQueue
 const id=meta.dump_sha256
 if(activePack!==id&&meta.raw_only&&await read('info',id)&&!confirm('이 덤프의 팩이 이미 있습니다. 기존 팩의 아이콘과 번역을 잃을 수 있습니다. 경량 팩으로 교체할까요?'))throw Error('기존 팩을 유지합니다.')
 const saved=await read('plans',id)
 const info={id,name,bytes:blob.size,recipes:meta.counts.recipe,version:meta.profile?.game_version}
 if(activePack===id){
  await update(['settings'],tx=>tx.objectStore('settings').put(id,'active'))
 }else{
  await persistPack(info,blob)
 }
 restoredPlan=saved?JSON.parse(saved):null
 lastPlan=saved
}
async function openDevice(blob,name,id=null){
 if(loading)return
 loading=true
 document.body.inert=true
 $('deviceMessage').textContent='팩을 여는 중…'
 try{
  if(!blob)throw Error('파일을 다시 선택하세요.')
  activePack=id
  await load(blob,name)
  document.body.classList.add('loaded')
  $('library').close()
  $('deviceMessage').textContent=''
  if(matchMedia('(max-width:820px)').matches){mobilePage('search')}
 }catch(e){
  $('deviceMessage').textContent=e.name==='QuotaExceededError'?'기기 저장 공간이 부족합니다.':e.message
  if(!$('library').open)$('library').showModal()
 }finally{loading=false;document.body.inert=false}
}
function mobilePage(name){
 document.body.dataset.view=name
 for(const [id,tab] of [['mobileSearch','search'],['bookTab','book'],['plannerTab','plan']]){
  $(id).classList.toggle('gold',name===tab)
 }
}
async function sharePlan(){
 const file=new File([JSON.stringify(project,null,2)],'LocalPedia-project.json',{type:'application/json'})
 try{
  if(!navigator.canShare?.({files:[file]}))throw Error()
  await navigator.share({files:[file]})
 }catch(e){if(e.name!=='AbortError')alert('이 기기에서는 JSON 저장 후 파일을 공유하세요.')}
}
async function library(){
 $('deviceMessage').textContent=''
 const list=await read('info')
 $('packs').innerHTML=list.map((p,i)=>'<section><strong>'+esc(p.name)+'</strong><small>'+esc(p.version||'')+' · 제작법 '+p.recipes.toLocaleString()+'개 · '+(p.bytes/1048576).toFixed(1)+' MiB</small><div class="flex wrap"><button data-open="'+i+'">'+(project?.dump===p.id?'현재 팩':'열기')+'</button><button data-download="'+i+'">파일 저장</button><button data-erase="'+i+'">팩 제거</button></div></section>').join('')
 $('packs').onclick=async e=>{
  const el=e.target.dataset
  if(loading)return
  if(el.open!=null){
   const p=list[el.open]
   await openDevice(await storedFile(p.id),p.name,p.id)
  }else if(el.download!=null){
   const p=list[el.download]
   downloadBlob(await storedFile(p.id),p.name.endsWith('.fpack')?p.name:'LocalPedia-'+p.id.slice(0,12)+'.fpack')
  }else if(el.erase!=null){
   const p=list[el.erase]
   if(!confirm(p.name+' 팩을 이 기기에서 제거할까요? 생산구역은 같은 팩을 다시 열면 복원됩니다.'))return
   await writeQueue
   await update(['files','info','settings'],tx=>{
    const files=tx.objectStore('files'),old=files.get(p.id)
    old.onsuccess=()=>removeFile(files,p.id,old.result)
    tx.objectStore('info').delete(p.id)
    const prefs=tx.objectStore('settings'),r=prefs.get('active')
    r.onsuccess=()=>{if(r.result===p.id)prefs.delete('active')}
   })
   if(project?.dump===p.id)location.reload()
   else library()
  }
 }
 if(!$('library').open)$('library').showModal()
}
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault();installEvent=e
 if($('install'))$('install').hidden=false
})
async function startPWA(){
 $('packed').remove()
 document.body.classList.remove('loaded')
 const header=document.querySelector('header')
 const tabs=document.createElement('div')
 tabs.id='tabs'
 tabs.innerHTML='<button id="mobileSearch">검색</button>'
 tabs.append($('bookTab'),$('plannerTab'))
 header.append(tabs)
 $('file').parentElement.hidden=true
 header.insertAdjacentHTML('beforeend','<small id="pwaOffline">앱 준비 중</small><button id="device">내 기기</button>')
 document.querySelector('.layout').insertAdjacentHTML('beforebegin',`
 <div id="welcome"><div class="tag">FACTORIO  /  LOCALPEDIA</div><h1>내 모드팩으로<br>생산 계획 세우기</h1>
 <p>제작법을 검색하고 필요한 원료와 설비 수를 계산하세요. 파일은 이 기기에 저장됩니다.</p>
 <div class="flex wrap"><button class="gold" id="pick">데이터팩 열기</button><button id="examplePack">예제로 시작</button></div>
 <p><small>기존 .fpack을 열거나 게임 덤프에서 직접 만들 수 있습니다.</small></p></div>
 <dialog id="library"><div class="flex"><h2>내 기기</h2><button style="margin-left:auto" id="closeLib">닫기</button></div>
 <p id="offlineText" role="status">오프라인 준비 중</p><p id="deviceMessage" role="alert"></p>
 <div class="flex wrap"><button id="pickMore" class="gold">팩 가져오기</button><button id="install" hidden>앱 설치</button></div>
 <div id="packs"></div><p>Android는 Chrome 메뉴의 앱 설치, iPhone은 Safari 공유 메뉴의 홈 화면에 추가를 사용하세요. 설치한 앱에서 팩을 열어 주세요.</p>
 <small>브라우저 데이터 삭제 시 작업이 사라질 수 있습니다. 중요한 구역은 JSON으로 백업하세요.</small>
 <p><a href="about.html">소개</a> · <a href="privacy.html">개인정보처리방침</a> · <a href="terms.html">서비스 약관</a> · <a href="LICENSE.txt">MIT</a> · <a href="NOTICE.txt">출처 및 라이선스</a></p></dialog>`)
 installCloud()
 installBuilder()
 $('mobileSearch').onclick=()=>{mobilePage('search');$('query').focus()}
 $('device').onclick=library
 $('closeLib').onclick=()=>$('library').close()
 $('install').hidden=!installEvent
 $('install').onclick=async()=>{if(installEvent)await installEvent.prompt();installEvent=null;$('install').hidden=true}
 $('pick').onclick=$('pickMore').onclick=()=>$('file').click()
 $('file').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  navigator.storage?.persist?.().catch(()=>{})
  await openDevice(f.slice(0,f.size),f.name)
 }
 $('examplePack').onclick=async()=>openDevice(await (await fetch('demo.fpack')).blob(),'예제 · 모자이크')
 const status=text=>{$('pwaOffline').textContent=text;$('offlineText').textContent=text}
 if('serviceWorker' in navigator){
  navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready)
   .then(()=>status('오프라인 사용 가능')).catch(()=>status('오프라인 설치 실패 · 연결을 확인하세요.'))
 }else status('오프라인 설치에는 HTTPS 또는 localhost가 필요합니다.')
 try{
  storage=await openStorage()
  const id=await read('settings','active')
  if(id){
   const info=await read('info',id)
   if(info)await openDevice(await storedFile(id),info.name,id)
  }
 }catch(e){$('welcome').textContent='기기 저장소를 열 수 없습니다. '+e.message}
}
function installBuilder(){
 $('pickMore').insertAdjacentHTML('afterend','<button id="makePack">팩 만들기</button>')
 $('pick').insertAdjacentHTML('afterend','<button id="firstMake">팩 만들기</button>')
 document.body.insertAdjacentHTML('beforeend',`<dialog id="builder">
 <div class="flex"><h2>데이터팩 만들기</h2><button id="closeBuilder" style="margin-left:auto">닫기</button></div>
 <section><h2>아이콘과 번역 포함 · Windows PC</h2>
 <ol><li>Factorio를 종료하고 <a href="localpedia-export.cmd" download>추출 스크립트</a>를 내려받아 실행합니다. Windows 경고가 뜨면 추가 정보 → 실행을 누르세요.</li>
 <li>끝나면 아래 버튼에서 <b>LocalPedia-export\\result</b> 폴더(사용자 폴더 안)를 선택합니다.</li></ol>
 <button class="gold" id="chooseFolderDump">추출 폴더 선택</button><input type="file" id="dumpFolder" webkitdirectory hidden>
 <p><small>브라우저가 파일 업로드를 확인해도 파일은 이 기기 밖으로 전송되지 않습니다.</small></p></section>
 <section><h2>덤프 JSON만 있다면</h2>
 <p>아이콘과 번역 없이 내부 ID로 표시하는 경량 팩을 만듭니다.</p>
 <button id="chooseDump">덤프 JSON 선택</button><input type="file" id="dumpFile" hidden>
 <details><summary>덤프 파일은 어디에 있나요?</summary>
 <p>게임을 닫은 뒤 Factorio 설치 폴더에서 PowerShell을 열어 다음 명령을 실행하세요.</p>
 <pre>.\\bin\\x64\\factorio.exe --dump-data</pre>
 <p>%APPDATA%\\Factorio\\script-output 폴더에 생성됩니다.</p></details></section>
 <p id="buildProgress" role="status"></p><div class="flex wrap" id="buildActions"></div></dialog>`)
 const dialog=$('builder'),status=$('buildProgress'),actions=$('buildActions')
 let worker
 $('firstMake').onclick=$('makePack').onclick=()=>{$('library').close();dialog.showModal()}
 $('chooseDump').onclick=()=>$('dumpFile').click()
 $('chooseFolderDump').onclick=()=>$('dumpFolder').click()
 const busy=on=>{$('chooseDump').disabled=$('chooseFolderDump').disabled=on}
 function end(){
  worker?.terminate();worker=null
  busy(false)
 }
 dialog.onclose=()=>{end();status.textContent='';actions.replaceChildren()}
 $('closeBuilder').onclick=()=>dialog.close()
 function start(input){
  end();actions.replaceChildren();status.textContent='파일을 확인하는 중…'
  worker=new Worker('./pack-worker.js')
  busy(true)
  worker.onerror=()=>{end();status.textContent='변환에 실패했습니다. 브라우저와 기기 메모리를 확인하세요.'}
  worker.onmessage=({data})=>{
   if(data.progress){status.textContent=data.progress;return}
   end()
   if(data.error){status.textContent=data.error;return}
   const {blob,name,count,icons}=data
   status.textContent='완료 · 제작법 '+count.toLocaleString()+'개 · 아이콘 '+icons.toLocaleString()+'개 · '+(blob.size/1048576).toFixed(2)+' MiB'
   actions.innerHTML='<button id="openBuilt">이 팩 열기</button><button id="downloadBuilt">.fpack 저장</button>'
   $('downloadBuilt').onclick=()=>downloadBlob(blob,name)
   $('openBuilt').onclick=()=>{dialog.close();openDevice(blob,name)}
  }
  worker.postMessage(input)
 }
 $('dumpFile').onchange=e=>{
  const file=e.target.files[0];e.target.value=''
  if(file)start(file)
 }
 $('dumpFolder').onchange=e=>{
  // webkitRelativePath does not survive postMessage, so send it alongside.
  const files=Array.from(e.target.files,file=>({path:file.webkitRelativePath,file}));e.target.value=''
  if(files.length)start(files)
 }
}
