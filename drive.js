function installDrive(setup=false){
 installExport()
 $('movePack').insertAdjacentHTML('afterend','<button id="driveBtn">Drive</button>')
 document.body.insertAdjacentHTML('beforeend',`<dialog id="driveBox">
 <div class="flex"><h2>Google Drive</h2><button id="driveClose" style="margin-left:auto">닫기</button></div>
 <small>수동 동기화 · 편집 내용은 기기에만 저장됩니다. 다른 기기의 백업을 확인하려면 목록 새로고침을 누르세요.</small>
 <p id="driveMsg" role="status"></p>
 <div class="flex wrap"><button id="driveLogin">Google 계정 연결</button><input id="clientConfig" hidden type="file" accept=".json">
 <button id="driveLocal">동기화 폴더 선택</button><button id="driveRefresh">목록 새로고침</button></div>
 <div id="driveInfo"></div>
 <details><summary>연결 방법</summary>
 <p>계정 연결은 Google Cloud에서 Drive API를 활성화하고 발급받은 데스크톱 앱 OAuth JSON이 필요합니다. 파일을 선택하고 새 탭에서 로그인한 뒤 새로고침하세요. 인증 정보는 로컬 서버 메모리에만 유지됩니다.</p>
 <p>Drive 데스크톱 앱을 사용 중이면 Chrome에서 동기화 폴더를 직접 선택하세요. 선택한 폴더에 백업 파일을 저장하며 삭제 시 FP-Trash로 옮깁니다.</p>
 <p>데이터팩은 내려받은 후 앱의 data 폴더에 넣으세요. 생산구역은 같은 팩에서만 추가할 수 있습니다.</p></details>
 </dialog>`)
 const box=$('driveBox'),info=$('driveInfo'),msg=$('driveMsg')
 let local=null,state={},busy=false
 async function api(op,params={}){
  const res=await fetch('/drive',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,folder:state.folder,...params})})
  if(res.ok&&op==='download')return res.blob()
  const value=await res.json()
  if(!res.ok)throw Error(value.error||'Drive 요청 실패')
  return value
 }
 async function run(fn){
  if(busy)return
  busy=true;msg.textContent='처리 중…'
  try{msg.textContent=await fn()||'완료'}
  catch(e){msg.textContent=e.name==='AbortError'?'취소했습니다.':e.message}
  finally{busy=false}
 }
 async function localList(){
  const files=[]
  for await(const h of local.values()){
   if(h.kind!=='file'||!/^FP-[a-f0-9]{12}-[0-9T-]+-[a-f0-9]+\.(json|fpack)$/.test(h.name))continue
   const file=await h.getFile()
   files.push({name:h.name,size:file.size,handle:h,appProperties:{kind:h.name.endsWith('.json')?'project':'pack'}})
  }
  return {files:files.sort((a,b)=>b.name.localeCompare(a.name)),folder:local.name}
 }
 async function refresh(value){
  state=value??(local?await localList():await api('status'))
  let html=''
  if(local)html='<p>로컬 폴더 · '+esc(local.name)+'</p>'
  else if(state.email)html='<p>'+esc(state.email)+'</p><div class="flex wrap"><select id="cloudFolder"><option value="">전용 폴더 선택</option>'+
    state.folders.map(f=>option(f.id,f.name,state.folder)).join('')+'</select><button id="newCloud">폴더 만들기</button></div>'
  if(local||state.email)html+='<button id="driveDisconnect">연결 해제</button>'
  if(setup){
   state.files=(state.files||[]).filter(f=>f.appProperties.kind==='pack')
  }
  if(state.folder){
   if(!setup)html+='<section style="margin-top:14px"><h2>현재 작업 백업</h2><small>원본 덤프 '+esc(project.dump.slice(0,12))+' · 생산구역 '+project.zones.length+'개 · v'+revision+'</small><div class="flex wrap"><button id="saveCloudPack">데이터팩 저장</button><button id="saveCloudZones">전체 생산구역 저장</button></div></section>'
   html+=state.files.map((f,i)=>'<section><strong>'+esc(f.name)+'</strong><br><small>'+Math.ceil(Number(f.size)/1024).toLocaleString()+' KiB</small><div class="flex wrap"><button data-download="'+i+'">다운로드</button>'+(f.appProperties.kind==='project'?'<button data-restore="'+i+'">구역 추가</button>':'')+'<button data-trash="'+i+'">휴지통</button></div></section>').join('')||'<p>아직 백업이 없습니다.</p>'
  }
  info.innerHTML=html
  if(setup){
   if($('newCloud'))$('newCloud').hidden=true
   info.querySelectorAll('[data-trash]').forEach(b=>b.remove())
   info.querySelectorAll('[data-download]').forEach(b=>b.textContent='이 팩으로 시작')
  }
  if($('cloudFolder'))$('cloudFolder').onchange=e=>run(async()=>{if(e.target.value)await refresh(await api('select',{folder:e.target.value}))})
  return state.folder?'파일 '+state.files.length+'개':state.email?'전용 폴더를 선택하거나 새로 만드세요.':'계정을 연결하거나 목록 새로고침 또는 동기화 폴더 선택을 누르세요.'
 }
 async function write(dir,name,blob){
  const handle=await dir.getFileHandle(name,{create:true})
  const stream=await handle.createWritable()
  await stream.write(blob);await stream.close()
  if((await handle.getFile()).size!==blob.size)throw Error('파일 저장 확인 실패')
 }
 function ready(){
  if(paused||saving||JSON.stringify(project)!==synced)throw Error('생산구역 저장 상태를 먼저 확인하세요.')
 }
 async function backup(kind){
  ready()
  const dest=local?local.name:state.email+' / '+state.folders.find(f=>f.id===state.folder).name
  if(!confirm(dest+'에 '+(kind==='pack'?'현재 데이터팩':'전체 생산구역')+'을 새 파일로 저장할까요?'))return '취소했습니다.'
  if(local){
   const name='FP-'+project.dump.slice(0,12)+'-'+new Date().toISOString().replace(/[^0-9T]/g,'')+'-'+crypto.randomUUID().slice(0,8)+(kind==='pack'?'.fpack':'.json')
   let blob
   if(kind==='pack'){
    const response=await fetch('/pack')
    if(!response.ok)throw Error('팩 읽기 실패')
    blob=await response.blob()
   }else blob=new Blob([synced],{type:'application/json'})
   await write(local,name,blob);await refresh()
  }else await refresh(await api('upload',{kind,revision}))
  return '새 백업을 저장했습니다.'
 }
 $('driveBtn').onclick=()=>{box.showModal();run(()=>refresh(state))}
 $('driveClose').onclick=()=>box.close()
 $('driveRefresh').onclick=()=>run(()=>refresh())
 $('driveLocal').onclick=()=>run(async()=>{
  if(!window.showDirectoryPicker)throw Error('Chrome 또는 Edge에서 열어주세요.')
  local=await showDirectoryPicker({mode:'readwrite'})
  return refresh()
 })
 $('driveLogin').onclick=()=>{if(!busy)$('clientConfig').click()}
 $('clientConfig').onchange=e=>run(async()=>{
  const f=e.target.files[0];e.target.value=''
  if(!f)return
  const client=JSON.parse(await f.text()).installed
  if(!client)throw Error('데스크톱 앱 OAuth JSON을 선택하세요.')
  const result=await api('login',{client:{client_id:client.client_id,client_secret:client.client_secret}})
  local=null;state={};info.innerHTML=''
  const link=document.createElement('a')
  link.href=result.url;link.target='_blank';link.rel='noopener noreferrer'
  link.textContent='Google 로그인 열기 ↗'
  link.style.cssText='display:block;color:white;margin:18px 0;text-decoration:underline'
  info.append(link)
  return '아래 링크에서 로그인 후 이 창의 새로고침을 누르세요.'
 })
 info.onclick=e=>{if(e.target.tagName!=='BUTTON')return;return run(async()=>{
  const el=e.target
  if(el.id==='newCloud'){
   const name=prompt('내 드라이브에 만들 전용 폴더 이름','FactorioPlanets')
   if(name)return refresh(await api('create',{name}))
  }
  if(el.id==='driveDisconnect'){
   local=null;await api('disconnect');return refresh({})
  }
  if(el.id==='saveCloudPack')return backup('pack')
  if(el.id==='saveCloudZones')return backup('project')
  const {download,restore,trash}=el.dataset
  const i=download??restore??trash
  if(i==null)return msg.textContent==='처리 중…'?'작업을 선택하세요.':''
  const f=state.files[i]
  if(trash!=null){
   if(!confirm(f.name+' 파일을 휴지통으로 옮길까요?'))return '취소했습니다.'
   if(local){
    const dir=await local.getDirectoryHandle('FP-Trash',{create:true})
    await write(dir,crypto.randomUUID()+'-'+f.name,await f.handle.getFile())
    await local.removeEntry(f.name);await refresh()
   }else await refresh(await api('trash',{id:f.id}))
   return '휴지통으로 옮겼습니다.'
  }
  const blob=local?await f.handle.getFile():await api('download',{id:f.id})
  if(setup)return installFirstPack(blob)
  if(restore!=null){
   ready()
   if(blob.size>=4000000)throw Error('구역 파일 크기 제한 초과')
   const p=JSON.parse(await blob.text())
   if(!validProject(p))throw Error('백업 형식 또는 원본 데이터팩이 다릅니다.')
   if(!confirm('기존 구역을 유지하고 '+p.zones.length+'개 구역을 추가할까요?'))return '취소했습니다.'
   const next={...project,active:project.zones.length+p.active,zones:[...project.zones,...p.zones]}
   if(new Blob([JSON.stringify(next)]).size>3900000)throw Error('프로젝트 크기 제한 초과')
   const response=await fetch('/state',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({revision,project:next})})
   const result=await response.json()
   if(!response.ok)throw Error(result.error)
   await pollLive();box.close();switchPage(true)
   return '생산구역을 추가했습니다.'
  }
  const link=document.createElement('a')
  link.href=URL.createObjectURL(blob);link.download=f.name;link.click()
  setTimeout(()=>URL.revokeObjectURL(link.href),10000)
  return '다운로드를 시작했습니다.'
 })
}
}
async function installFirstPack(blob){
 const response=await fetch('/install',{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:blob})
 const value=await response.json()
 if(!response.ok)throw Error(value.error)
 location.reload()
 return '설치 완료'
}

function firstLaunch(){
 document.querySelector('.layout').remove()
 document.querySelector('header').innerHTML='<div class="brand">FACTORIO LOCALPEDIA</div>'
 document.body.insertAdjacentHTML('beforeend',`<main style="max-width:680px;margin:10vh auto"><h1>첫 데이터팩 불러오기</h1>
 <p>Drive에서 백업한 팩을 가져오거나 이 PC의 .fpack 파일을 선택하세요.</p>
 <p class="muted">신뢰하는 팩만 사용하세요. 선택한 팩은 data/installed.fpack에 저장됩니다.</p>
 <div class="flex wrap"><button id="movePack">파일 선택</button><input hidden id="packInput" type="file" accept=".fpack"></div>
 <p id="firstMsg" role="status"></p></main>`)
 installDrive(true)
 $('movePack').onclick=()=>$('packInput').click()
 $('packInput').onchange=async e=>{
  const file=e.target.files[0];e.target.value=''
  if(!file)return
  $('firstMsg').textContent='데이터팩 확인 중…'
  try{await installFirstPack(file)}catch(err){$('firstMsg').textContent=err.message}
 }
}
function installExport(){
 $('movePack').insertAdjacentHTML('afterend','<button id="extractPC">설치본에서 팩 만들기</button>')
 document.body.insertAdjacentHTML('beforeend',`<dialog id="exportDialog"><div class="flex"><h2>설치본에서 팩 만들기</h2><button id="endExport" style="margin-left:auto">닫기</button></div>
 <p>Windows에 설치된 Factorio와 현재 모드 설정을 임시 폴더에서 실행합니다. 게임을 먼저 닫고 신뢰하는 모드만 사용하세요.</p>
 <small>모드 전체를 복사할 여유 공간이 필요합니다. 작업 중에는 서버 창을 유지하세요. 완성된 팩은 로컬 data 폴더에 저장됩니다.</small>
 <p id="extractState" role="status"></p><div class="flex wrap"><button class="gold" id="beginExport">추출 시작</button><a style="color:white" href="/export/file" id="getExport" hidden>파일 저장</a><button id="useExport" hidden>새 팩 열기</button></div></dialog>`)
 const box=$('exportDialog'),start=$('beginExport'),msg=$('extractState')
 let timer
 async function refresh(begin=false){
  clearTimeout(timer)
  start.disabled=true
  try{
   const res=await fetch(begin?'/export':'/export/status',begin?{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}:{})
   const v=await res.json()
   if(!res.ok)throw Error(v.error||'추출을 시작할 수 없습니다.')
   $('getExport').hidden=v.phase!=='done'
   $('useExport').hidden=v.phase!=='done'||!v.initial
   msg.textContent=v.phase==='done'?'검증 완료 · '+v.name+(v.initial?'':' · 기존 구역과 팩을 유지했습니다. 다운로드한 팩은 PWA에서 열 수 있습니다.'):v.message||''
   start.disabled=v.phase==='running'
   if(start.disabled&&box.open)timer=setTimeout(()=>refresh(),1500)
  }catch(e){msg.textContent=e.message;start.disabled=false}
 }
 $('useExport').onclick=()=>location.reload()
 $('endExport').onclick=()=>box.close()
 $('extractPC').onclick=()=>{box.showModal();refresh()}
 start.onclick=()=>refresh(true)
}
