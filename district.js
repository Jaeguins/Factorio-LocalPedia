let project,storeKey,planning=false
const plan=()=>project.zones[project.active]
const numberText=x=>Number.isFinite(x)?Number(x.toPrecision(6)).toLocaleString('en-US',{maximumFractionDigits:8}):'—'
const option=(v,t,sel)=>'<option value="'+esc(v)+'" '+(v===sel?'selected':'')+'>'+esc(t)+'</option>'
const act=(a,t,cl='')=>'<button class="'+cl+'" data-act="'+esc(a)+'">'+esc(t)+'</button>'
const inputNum=(v,field,min=0,ph='')=>'<input type="number" min="'+min+'" step="any" placeholder="'+ph+'" data-field="'+esc(field)+'" value="'+esc(v)+'">'
function savePlan(){
 if(liveMode)return liveSave()
 if(pwaMode)return savePWA()
 try{localStorage.setItem(storeKey,JSON.stringify(project));$('saveState').textContent='이 브라우저에 저장됨'}
 catch{$('saveState').textContent='저장 불가 · JSON으로 내보내세요'}
}
function initPlan(meta){
 if(liveMode)return
 storeKey='fp-zones-1:'+meta.dump_sha256
 project=null
 if(pwaMode)project=restoredPlan
 else try{project=JSON.parse(localStorage.getItem(storeKey))}catch{}
 if(!project)project={schema:1,dump:meta.dump_sha256,active:0,zones:[['electronic-circuit','copper-cable','iron-plate','copper-plate'].every(n=>db.recipe[n])?example():zone('첫 생산구역')]}
 switchPage(false)
}
function switchPage(on){
 planning=on
 if(pwaMode)mobilePage(on?'plan':'book')
 $('workspace').hidden=!on
 $('detail').hidden=on
 document.querySelector('nav').hidden=on
 $('plannerTab').classList.toggle('gold',on)
 $('bookTab').classList.toggle('gold',!on)
 if(!on&&historyList[pos])show()
 if(on){renderPlan();document.querySelector('main').scrollTop=0}
}
function addRecipe(n){
 const z=plan(),line=makeLine(n)
 z.lines.push(line)
 const out=entries(db.recipe[n].results)
 const t=out.find(x=>x.name===db.recipe[n].main_product)||out[0]
 if(t&&!Object.keys(z.targets).length)z.targets[key(t.type||'item',t.name)]=1
 switchPage(true)
}
function materialName(k){return title(get(k))}
function renderPlan(){
 const z=plan(),u=z.unit,unit=u===60?'/분':'/초'
 const outputs=new Set(Object.keys(z.targets)),all=new Set(outputs)
 for(const l of z.lines){
  for(const [k,v] of coefficients(db.recipe[l.recipe],0)){
   all.add(k);if(v>0)outputs.add(k)
  }
 }
 const opts=[...outputs].map(k=>option(k,materialName(k),null)).join('')
 let answer,problems=''
 if(z.lines.length)try{
  answer=calculate(z)
 }catch(e){problems=e.message}
 const targets=Object.entries(z.targets).map(([k,t])=>'<div class="flex wrap">'+icon(get(k))+'<strong>'+esc(materialName(k))+'</strong>'+inputNum(+(t*u).toPrecision(12),'target|'+k)+' '+unit+act('drop|'+k,'×')+'</div>').join('')
 const lines=z.lines.map((l,i)=>{
  const r=db.recipe[l.recipe],ms=machines(r),count=answer?.counts[i]
  const field=f=>'line|'+i+'|'+f
  const choices=ms.map(m=>option(m.name,title(m)+' ×'+m.crafting_speed,l.machine)).join('')
  const info=field=>entries(r[field]).map(p=>esc(materialName(key(p.type||'item',p.name)))+' × '+esc(p.amount??(p.amount_min+'~'+p.amount_max))+(p.probability!=null?' ('+numberText(p.probability*100)+'%)':'')).join(' + ')||'없음'
  return '<div class="planline"><div class="flex wrap">'+icon(r)+act('see|recipe:'+l.recipe,title(r),'plain')+'<small>'+esc(l.recipe)+'</small><button data-act="remove|'+i+'" style="margin-left:auto">삭제</button></div><small>'+info('ingredients')+' → '+info('results')+'</small><div class="fields"><label>생산 설비<select data-field="'+field('machine')+'">'+choices+'</select></label><label>속도 보정 %'+inputNum(l.speed,field('speed'),-99.99)+'</label><label>생산성 %'+(r.allow_productivity?inputNum(l.productivity,field('productivity')):'<small>허용 안 됨</small>')+'</label><label>고정 대수'+inputNum(l.fixed??'',field('fixed'),0,'자동')+'</label><div>제작 횟수'+unit+'<b>'+numberText(answer?.rates[i]*u)+'</b></div><div>필요 대수 / 설치<b>'+numberText(count)+' / '+(count==null?'—':Math.ceil(count-1e-9))+'</b></div></div></div>'
 }).join('')
 const flows=[...all].map(k=>{
  const f=answer?.flows.find(x=>x.k===k)
  const mode=z.policy[k]||'auto'
  return '<tr><td>'+act('see|'+k,materialName(k),'plain')+'</td>'+['goal','output','input','supply','extra'].map(x=>'<td class="'+(f?.[x]>0&&['supply','extra'].includes(x)?'accent':'')+'">'+numberText(f?.[x]*u)+'</td>').join('')+'<td><select data-field="policy|'+esc(k)+'">'+[['auto','자동'],['import','공급 허용'],['internal','공급 금지'],['exact','완전 균형']].map(([v,t])=>option(v,t,mode)).join('')+'</select></td></tr>'
 }).join('')
 const supplyRows=(answer?.flows||[]).filter(f=>f.supply>1e-8).map(({k,supply})=>{
  const recipes=[...(links.get('out'+k)||[])].map(get).filter(r=>visible(r)&&machines(r).length&&coefficients(r,0).get(k)>0)
  recipes.sort((a,b)=>Number(b.name===get(k).name)-Number(a.name===get(k).name))
  return '<div class="flex wrap">'+icon(get(k))+'<strong>'+esc(materialName(k))+'</strong><b>'+numberText(supply*u)+unit+'</b>'+
   (recipes.length?'<select style="flex:1">'+recipes.map(r=>option(r.name,title(r)+' · '+r.name,null)).join('')+'</select>'+act('expand','＋ 구역에서 생산'):'<small>표시 가능한 생산 설비 제작법 없음</small>')+'</div>'
 }).join('')
 const summaryBox=answer?'<div class="totals"><div>필요 설비 합계<b>'+numberText(answer.counts.reduce((x,y)=>x+y,0))+' 대</b></div><div>행별 올림 설치<b>'+answer.counts.reduce((s,x)=>s+Math.ceil(x-1e-9),0)+' 대</b></div><div>외부 공급<b>'+answer.flows.filter(f=>f.supply>1e-8).length+'종</b></div><div>잉여 생산<b>'+answer.flows.filter(f=>f.extra>1e-8).length+'종</b></div></div>':''
 $('workspace').innerHTML='<div class="flex wrap"><h1>생산구역</h1>'+act('new','＋ 새 구역','gold')+act('export','JSON 저장')+(pwaMode&&navigator.share?act('share','공유'):'')+act('import','불러오기')+'<small id="saveState"></small></div>'+
 '<div class="flex wrap zonebar"><select data-field="zone">'+project.zones.map((p,i)=>option(i,p.name,project.active)).join('')+'</select><input aria-label="구역 이름" data-field="name" value="'+esc(z.name)+'">'+act('delete','구역 삭제')+'</div>'+
 panel('목표 생산량','<div class="flex wrap"><select data-field="unit">'+option(60,'분당',u)+option(1,'초당',u)+'</select><label><input type="checkbox" data-field="surplus" '+(z.surplus?'checked':'')+'> 잉여 허용</label>'+act('solve','다시 계산','gold')+'</div>'+targets+'<div class="flex wrap"><select id="newGoal"><option value="">생산물 선택</option>'+opts+'</select>'+act('target','목표 추가')+'</div>')+
 (problems?'<p class="warning">'+esc(problems)+'</p>':'')+summaryBox+
 panel('제작법 · '+z.lines.length,'<div class="flex wrap">'+act('find','＋ 제작법 찾기','gold')+'<small>백과사전의 제작법 상세에서 이 구역에 추가할 수 있습니다.</small></div>'+lines)+
 (supplyRows?panel('외부 공급 · 제작법 연결',supplyRows):'')+
 (flows?panel('물질수지 · '+unit,'<div style="overflow:auto"><table><thead><tr><th>물질</th><th>목표</th><th>생산</th><th>소비</th><th>외부 공급</th><th>잉여</th><th>정책</th></tr></thead><tbody>'+flows+'</tbody></table></div><small>자동은 구역에서 순생산하지 않는 원료만 공급합니다. 목표 물질은 수입할 수 없습니다. 완전 균형은 공급·잉여를 모두 금지합니다. 수량은 각 제작법의 반환분을 상계한 기대값입니다.</small>'):'')+
 '<small>설비는 제작 분류로만 선별합니다. 모듈·신호기·연구·설비 고유 효과는 속도와 생산성에 합산해 직접 입력하세요. 품질, 온도, 행성 조건, 부패 및 초기 투입량은 계산에서 제외됩니다.</small>'
 savePlan()
}
function validProject(p){
 const num=x=>Number.isFinite(x)&&x>=0
 const material=k=>/^(item|fluid):/.test(k)&&get(k)?.name===k.slice(k.indexOf(':')+1)
 return p.schema===1&&p.dump===project.dump&&Array.isArray(p.zones)&&Number.isInteger(p.active)&&!!p.zones[p.active]&&p.zones.every(z=>
  typeof z.name==='string'&&[1,60].includes(z.unit)&&typeof z.surplus==='boolean'&&Array.isArray(z.lines)&&
  z.lines.every(l=>typeof l.recipe==='string'&&db.recipe[l.recipe]?.name===l.recipe&&typeof l.machine==='string'&&Number.isFinite(l.speed)&&l.speed> -100&&num(l.productivity)&&(l.fixed===null||num(l.fixed)))&&
  Object.entries(z.targets).every(([k,v])=>material(k)&&num(v))&&Object.entries(z.policy).every(([k,v])=>material(k)&&['auto','exact','internal','import'].includes(v)))
}
$('planFile').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 try{
  const p=JSON.parse(await file.text())
  if(!validProject(p))throw Error('현재 팩과 일치하는 구역 파일이 아닙니다.')
  if(pwaMode&&!confirm(p.zones.length+'개 생산구역을 기존 구역 뒤에 추가할까요?'))return
  const first=project.zones.length
  project.zones.push(...p.zones);project.active=first+p.active;renderPlan()
 }catch(err){alert(err.message)}
}
$('workspace').onchange=e=>{
 const el=e.target;if(!el.dataset.field)return
 const [f,id,prop]=el.dataset.field.split('|'),z=plan()
 if(!el.checkValidity()||(el.type==='number'&&!el.value&&prop!=='fixed')){renderPlan();return}
 if(f==='zone')project.active=+el.value
 if(f==='name')z.name=el.value.trim()||z.name
 if(f==='unit')z.unit=+el.value
 if(f==='surplus')z.surplus=el.checked
 if(f==='target')z.targets[id]=+el.value/z.unit
 if(f==='policy')z.policy[id]=el.value
 if(f==='line')z.lines[id][prop]=prop==='machine'?el.value:el.value===''?null:+el.value
 renderPlan()
}
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]')
 if(!db||!el)return
 const [a,id]=el.dataset.act.split('|'),z=plan()
 if(a==='book')return switchPage(false)
 if(a==='plan')return switchPage(true)
 if(a==='expand')return addRecipe(el.previousElementSibling.value)
 if(a==='add')return addRecipe(id)
 if(a==='see'){switchPage(false);visit(id);return}
 if(a==='find'){
  switchPage(false);$('group').value='recipe';$('query').value='';starOnly=false
  $('stars').classList.remove('gold');search();if(pwaMode)mobilePage('search');$('query').focus();return
 }
 if(a==='new'){project.active=project.zones.push(zone('생산구역 '+(project.zones.length+1)))-1}
 if(a==='delete'&&confirm(z.name+' 구역을 삭제할까요?')){
  project.zones.splice(project.active,1);project.active=0
  if(!project.zones.length)project.zones.push(zone('첫 생산구역'))
 }
 if(a==='remove'){
  z.lines.splice(+id,1)
  for(const k of Object.keys(z.targets))if(!z.lines.some(l=>entries(db.recipe[l.recipe].results).some(p=>key(p.type||'item',p.name)===k)))delete z.targets[k]
 }
 if(a==='drop')delete z.targets[id]
 if(a==='target'&&$('newGoal').value)z.targets[$('newGoal').value]??=1
 if(a==='share')return sharePlan()
 if(a==='import'){$('planFile').click();return}
 if(a==='export'){
  const link=document.createElement('a')
  link.href=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}))
  link.download='FactorioPlanets-project.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);return
 }
 renderPlan()
})
