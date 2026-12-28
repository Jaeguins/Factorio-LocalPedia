// The public client identifier is injected by pwa.py. No client secret belongs here.
const webClientId='__WEB_CLIENT_ID__'
const driveScope='https://www.googleapis.com/auth/drive.file'
const driveBase='https://www.googleapis.com/drive/v3/files'
const driveOwner='factorio-planets-v1'
const folderMime='application/vnd.google-apps.folder'
function downloadBlob(blob,name){
 const link=document.createElement('a')
 link.href=URL.createObjectURL(blob);link.download=name;link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),60000)
}
async function blobHash(blob){
 const digest=await crypto.subtle.digest('SHA-256',blob instanceof ArrayBuffer?blob:await blob.arrayBuffer())
 return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
}
class PersonalDrive {
 constructor(token){
  this.access=token.access_token
  this.expiry=Date.now()+Number(token.expires_in)*1000-30000
  this.folder=null
  this.files=[]
  this.folders=[]
 }
 async request(url,options={}){
  if(!this.access||Date.now()>=this.expiry)throw Error('로그인이 만료됐습니다. 연결을 해제한 뒤 다시 로그인하세요.')
  if(new URL(url).origin!=='https://www.googleapis.com')throw Error('잘못된 Drive 주소')
  const res=await fetch(url,{...options,credentials:'omit',redirect:'error',headers:{...options.headers,Authorization:'Bearer '+this.access}})
  if(!res.ok)throw Error('Drive 요청 실패 ('+res.status+') · 계정, 권한, 저장 공간을 확인하세요.')
  return res
 }
 async list(folder=null){
  let q="trashed = false and appProperties has { key='owner' and value='"+driveOwner+"' }"
  q+=folder?" and '"+folder.id+"' in parents":" and mimeType = '"+folderMime+"'"
  const args=new URLSearchParams({q,spaces:'drive',pageSize:'1000',orderBy:'modifiedTime desc',
   fields:'nextPageToken,files(id,name,size,modifiedTime,appProperties,ownedByMe,shared)'})
  const rows=[]
  do{
   const page=await (await this.request(driveBase+'?'+args)).json()
   for(const f of page.files||[]){
    if(!f.ownedByMe||f.shared||!/^[-\w]+$/.test(f.id)||f.appProperties?.owner!==driveOwner)continue
    if(!folder||['project','pack'].includes(f.appProperties.kind))rows.push(f)
   }
   if(!page.nextPageToken)return rows
   args.set('pageToken',page.nextPageToken)
  }while(true)
 }
 async refresh(){
  this.folders=await this.list()
  this.folder=this.folders.find(f=>f.id===this.folder?.id)||this.folders[0]||null
  this.files=this.folder?await this.list(this.folder):[]
 }
 async init(){
  const about=await (await this.request('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)')).json()
  this.email=about.user.emailAddress
  if(!this.email)throw Error('계정을 확인할 수 없습니다.')
 }
 async post(url,body,method='POST'){
  return this.request(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
 }
 async create(name){
  if(!name.trim()||name.length>100)throw Error('폴더 이름을 확인하세요.')
  this.folder=await (await this.post(driveBase,{name:name.trim(),mimeType:folderMime,appProperties:{owner:driveOwner}})).json()
  this.folders.unshift(this.folder)
  this.files=[]
 }
 async upload(kind,data,dump){
  const folder=this.folder
  if(!folder||!(await this.list()).some(f=>f.id===folder.id))throw Error('개인 폴더를 다시 선택하세요.')
  const payload=await data.arrayBuffer()
  const sha256=await blobHash(payload)
  const name='FP-'+dump.slice(0,12)+'-'+new Date().toISOString().replace(/[^0-9T]/g,'')+'-'+crypto.randomUUID().slice(0,8)+(kind==='pack'?'.fpack':'.json')
  const metadata={name,parents:[folder.id],appProperties:{owner:driveOwner,kind,sha256,dump}}
  const session=await this.post('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size,sha256Checksum',metadata)
  const dest=session.headers.get('Location')
  if(!dest)throw Error('Drive 업로드 주소를 가져오지 못했습니다.')
  const result=await (await this.request(dest,{method:'PUT',headers:{'Content-Type':'application/octet-stream'},body:payload})).json()
  if(+result.size!==data.size||result.sha256Checksum&&result.sha256Checksum!==sha256)throw Error('업로드 검증 실패')
  this.files.unshift({...metadata,id:result.id,size:result.size,modifiedTime:new Date().toISOString()})
 }
 async checked(id){
  const f=this.folder&&(await this.list(this.folder)).find(x=>x.id===id)
  if(!f)throw Error('대상 파일을 찾을 수 없습니다. 새로고침하세요.')
  return f
 }
 async download(id){
  const f=await this.checked(id)
  const limit=f.appProperties.kind==='pack'?512*1024*1024:4000000
  if(!(f.size>0&&f.size<=limit))throw Error('백업 크기 제한 초과')
  const blob=await (await this.request(driveBase+'/'+id+'?alt=media')).blob()
  if(blob.size!==+f.size||await blobHash(blob)!==f.appProperties.sha256)throw Error('파일 무결성 검증 실패')
  return blob
 }
 async trash(id){
  await this.checked(id)
  await this.post(driveBase+'/'+id,{trashed:true},'PATCH')
  this.files=this.files.filter(f=>f.id!==id)
 }
}

function installCloud(){
 $('device').insertAdjacentHTML('beforebegin','<button id="cloudBtn">Drive</button>')
 document.body.insertAdjacentHTML('beforeend',`<dialog id="cloudDialog">
 <div class="flex"><h2>Google Drive</h2><button id="cloudClose" style="margin-left:auto">닫기</button></div>
 <small>수동 동기화 · 편집 내용은 기기에만 저장됩니다. 다른 기기의 백업을 확인하려면 목록 새로고침을 누르세요.</small>
 <p id="cloudStatus" role="status"></p><div id="cloudContent"></div>
 <details><summary>개인정보와 백업 방식</summary>
 <p>연결을 누를 때 Google 로그인 모듈을 불러옵니다. 계정 주소는 연결 확인에만 사용하고 인증 토큰은 메모리에만 유지합니다. 앱이 만든 개인 폴더와 백업만 표시합니다.</p>
 <p>선택한 팩과 구역은 브라우저에서 본인 Drive로 직접 전송됩니다. 저장할 때마다 새 백업이 생깁니다. 계정을 바꿔도 기기의 로컬 자료는 남아 있습니다. 연결 해제는 현재 세션만 종료합니다.</p>
 <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">Google에서 권한 관리</a></details></dialog>`)
 const box=$('cloudDialog'),view=$('cloudContent'),status=$('cloudStatus')
 let account=null,busy=false,apiReady=false,client=webClientId
 const report=e=>{status.textContent=e.message||String(e)}
 function reset(){
  if(account)account.access=''
  account=null
  view.innerHTML=`<p>내 Drive에 데이터팩과 생산구역을 백업하고 다른 기기에서 가져옵니다.</p>
  ${client?'':'<p>공용 Google 로그인이 아직 설정되지 않았습니다. 개인 웹 OAuth ID가 있다면 이 세션에서 사용할 수 있습니다.</p><input id="webId" placeholder="웹 클라이언트 ID" aria-label="웹 클라이언트 ID"><small>비밀번호나 클라이언트 보안 비밀을 입력하지 마세요.</small>'}
  <div class="flex wrap"><button id="loadGoogle">계정 연결 준비</button><button id="chooseAccount" hidden>Google 계정 선택</button></div>
  <p>로그인 없이 사용하려면 Drive에서 파일을 내려받아 내 기기 → 팩 가져오기 또는 생산구역 → 불러오기를 사용하세요.</p>`
  $('loadGoogle').onclick=()=>{
   const id=$('webId')?.value.trim()||client
   if(!/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(id)){report('등록된 웹 클라이언트 ID가 필요합니다.');return}
   client=id
   const ready=()=>{apiReady=true;$('loadGoogle').hidden=true;$('chooseAccount').hidden=false;status.textContent=''}
   if(apiReady)return ready()
   const script=document.createElement('script')
   script.src='https://accounts.google.com/gsi/client'
   script.onload=ready;script.onerror=()=>{report('Google 로그인 모듈을 불러오지 못했습니다.');$('loadGoogle').disabled=false}
   $('loadGoogle').disabled=true
   document.head.append(script)
  }
  $('chooseAccount').onclick=()=>{
   google.accounts.oauth2.initTokenClient({client_id:client,scope:driveScope,prompt:'select_account',include_granted_scopes:false,
    error_callback:()=>report('팝업을 허용하고 다시 시도하세요.'),
    callback:token=>run(async()=>{
     if(!token.access_token||!token.scope?.split(' ').includes(driveScope))throw Error('Drive 연결을 승인하지 않았습니다.')
     const next=new PersonalDrive(token)
     await next.init()
     account=next
     return "연결 완료 · 목록 새로고침으로 기존 백업을 확인하세요."
    })}).requestAccessToken()
  }
 }
 function render(){
  if(!account)return
  const a=account
  view.innerHTML='<strong>'+esc(a.email)+'</strong><div class="flex wrap"><button id="reloadGoogle">목록 새로고침</button><button id="logoutGoogle">연결 해제</button></div>'+
   '<div class="flex wrap">'+(a.folders.length?'<select id="chooseFolder">'+a.folders.map(f=>option(f.id,f.name,a.folder?.id)).join('')+'</select>':'')+'<button id="addFolder">새 개인 폴더</button></div>'+
   (a.folder&&db?'<section><small>현재 팩 '+esc(project.dump.slice(0,12))+' · 생산구역 '+project.zones.length+'개</small><div class="flex wrap"><button data-backup="pack">팩 백업</button><button data-backup="project">구역 백업</button></div></section>':'')+
   a.files.map((f,i)=>'<section><strong>'+esc(f.name)+'</strong><small>'+esc(new Date(f.modifiedTime).toLocaleString())+' · '+Math.ceil(Number(f.size)/1024).toLocaleString()+' KiB</small><div class="flex wrap"><button data-load="'+i+'">'+(f.appProperties.kind==='pack'?'팩 열기':'구역 추가')+'</button><button data-down="'+i+'">다운로드</button><button data-trash="'+i+'">휴지통</button></div></section>').join('')
  if($('chooseFolder'))$('chooseFolder').onchange=e=>run(async()=>{const folder=a.folders.find(f=>f.id===e.target.value);const files=await a.list(folder);a.folder=folder;a.files=files})
 }
 async function run(fn){
  if(busy)return
  busy=true;view.inert=true;status.textContent='처리 중…'
  try{const text=await fn();render();status.textContent=text||''}
  catch(e){report(e)}
  finally{busy=false;view.inert=false}
 }
 $('cloudClose').onclick=()=>box.close()
 $('cloudBtn').onclick=()=>{box.showModal();if(account)render()}
 view.addEventListener('click',e=>{
  const b=e.target
  if(!account||b.tagName!=='BUTTON')return
  const a=account
  run(async()=>{
   if(b.id==='logoutGoogle'){reset();return '연결을 해제했습니다.'}
   if(b.id==='reloadGoogle'){await a.refresh();return '목록을 갱신했습니다.'}
   if(b.id==='addFolder'){
    const name=prompt('내 Drive에 만들 개인 폴더','Factorio LocalPedia')
    if(name)await a.create(name)
    return
   }
   const {load,down,trash,backup}=b.dataset
   if(backup){
    if(!confirm(a.email+' / '+a.folder.name+'에 현재 '+(backup==='pack'?'데이터팩':'전체 생산구역')+'을 백업할까요?'))return
    const hash=project.dump
    const blob=backup==='pack'?await storedFile(hash):new Blob([JSON.stringify(project)],{type:'application/json'})
    await a.upload(backup,blob,hash);return '백업 완료'
   }
   const f=a.files[load??down??trash]
   if(trash!=null){
    if(confirm(a.email+'의 '+f.name+' 파일을 Drive 휴지통으로 옮길까요?')){await a.trash(f.id)}
    return
   }
   const blob=await a.download(f.id)
   if(down!=null)return downloadBlob(blob,f.name)
   if(f.appProperties.kind==='pack'){
    box.close();await openDevice(blob,f.name);return
   }
   if(!db)throw Error('먼저 백업과 같은 팩을 열어 주세요.')
   const p=JSON.parse(await blob.text())
   if(!validProject(p))throw Error('현재 팩과 다른 구역 백업입니다.')
   if(!confirm(p.zones.length+'개 구역을 기존 목록에 추가할까요?'))return
   project.active=project.zones.length+p.active
   project.zones.push(...p.zones);box.close();switchPage(true)
  })
 })
 reset()
}
