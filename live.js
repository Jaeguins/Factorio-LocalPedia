const liveMode=false
let revision=-1, synced='',saving=false,paused=false,checking=false
function syncStatus(text){
 $('liveStatus').textContent=text
 if($('saveState'))$('saveState').textContent=text
}
async function liveInit(meta){
 $('file').parentElement.hidden=true
 $('status').insertAdjacentHTML('beforebegin','<small id="liveStatus" role="status"></small>')
 const state=await (await fetch('/state')).json()
 if(state.project.dump!==meta.dump_sha256)throw Error('팩 변경 감지 · 서버 재시작 필요')
 project=state.project
 revision=state.revision
 synced=JSON.stringify(project)
 installMigration()
 installDrive()
 setInterval(pollLive,650)
}
async function liveSave(){
 if(paused||saving)return
 if(JSON.stringify(project)===synced){syncStatus('연동 중 · v'+revision);return}
 saving=true
 try{
  while(JSON.stringify(project)!==synced){
   const body=JSON.stringify(project)
   syncStatus('저장 중…')
   const response=await fetch('/state',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({revision,project})})
   const state=await response.json()
   if(!response.ok){
    paused=true
    $('workspace').insertAdjacentHTML('beforebegin','<div class="warning" id="conflict"></div>')
    $('conflict').textContent=state.error+' · 현재 편집본을 JSON으로 저장한 뒤 새로고침하세요.'
    syncStatus('저장 중단')
    return
   }
   revision=state.revision
   synced=body
  }
  syncStatus('연동 중 · v'+revision)
 }catch{syncStatus('연결 끊김 · 저장 재시도 중')}
 finally{saving=false}
}
async function pollLive(){
 if(paused||checking||saving)return
 if(JSON.stringify(project)!==synced){liveSave();return}
 const editing=()=>document.activeElement?.matches('#workspace input, #workspace select')
 if(editing())return
 checking=true
 try{
  const before=revision
  const state=await (await fetch('/state?'+before)).json()
  if(saving||revision!==before||editing()||JSON.stringify(project)!==synced)return
  if(state.project){
   if(state.project.dump!==project.dump)throw Error('pack')
   revision=state.revision
   project=state.project
   synced=JSON.stringify(project)
   if(planning)renderPlan()
   else show()
  }
  syncStatus('연동 중 · v'+revision)
 }catch{syncStatus('연결 확인 중…')}
 finally{checking=false}
}
function installMigration(){
 $('bookTab').insertAdjacentHTML('beforebegin','<button id="movePack">팩 이전</button>')
 document.body.insertAdjacentHTML('beforeend','<dialog id="transfer"><div class="flex"><h2>생산구역 이전</h2><button style="margin-left:auto" id="closeMove">닫기</button></div><p id="dest"></p><div class="flex wrap"><select id="sourcePack"></select><button id="preview">비교</button></div><div id="report"></div></dialog>')
 const box=$('transfer'),report=$('report')
 let token=''
 $('closeMove').onclick=()=>box.close()
 $('movePack').onclick=async()=>{
  box.showModal()
  report.textContent='목록 조회 중…'
  try{
   const {active,files}=await (await fetch('/packs')).json()
   $('dest').textContent='아래 팩의 구역을 현재 팩 '+active+'에 복사합니다. 원본과 기존 구역은 유지됩니다.'
   $('sourcePack').innerHTML=files.map(n=>option(n,n,null)).join('')
   $('preview').disabled=!files.length
   report.textContent=files.length?'':'data 폴더에 이전 팩을 넣은 후 다시 여세요.'
  }catch(e){report.textContent=e.message}
 }
 $('sourcePack').onchange=()=>{report.textContent=''}
 async function compare(apply){
  if(paused||saving||JSON.stringify(project)!==synced){report.textContent='저장이 끝난 후 다시 비교하세요.';return}
  const req={source:$('sourcePack').value}
  if(apply){
   req.token=token
   req.selected=[...report.querySelectorAll('input:checked')].map(el=>Number(el.value))
   if(!req.selected.length)return
  }
  report.textContent='구역별 계산 확인 중…'
  $('sourcePack').disabled=$('preview').disabled=true
  try{
   const r=await (await fetch('/migration',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(req)})).json()
   if(r.error)throw Error(r.error)
   if(apply){box.close();await pollLive();switchPage(true);return}
   token=r.token
   const c=r.recipes
   report.innerHTML='<p>제작법 추가 '+(c.added||0)+' · 삭제 '+(c.removed||0)+' · 데이터 변경 '+(c.data||0)+' · 표시 변경 '+(c.display||0)+'</p>'+
    r.zones.map(z=>'<section><label><input type="checkbox" value="'+z.index+'" '+(z.error?'disabled':'')+'> '+esc(z.name)+'</label>'+
     (z.error?'<p>'+esc(z.error)+' '+esc(z.missing.join(', '))+'</p>':z.after?'<p>행별 필요 대수 · '+z.before.map(numberText).join(', ')+' → '+z.after.map(numberText).join(', ')+'</p>':'<p>빈 구역</p>')+
     z.changes.map(x=>'<small>'+esc(x.name)+' · '+esc(x.fields?.join(', ')||x.change)+'</small><br>').join('')+'</section>').join('')+
    '<button id="copyZones" class="gold">선택한 구역 복사</button>'
   $('copyZones').onclick=()=>compare(true)
  }catch(e){report.textContent=e.message}
  finally{$('sourcePack').disabled=$('preview').disabled=false}
 }
 $('preview').onclick=()=>compare(false)
}
