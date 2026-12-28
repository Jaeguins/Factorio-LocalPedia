/* Rates are per second. Material keys include the prototype group. */
function coefficients(recipe, productivity){
 const net=new Map()
 for(const [field,sign] of [['ingredients',-1],['results',1]]){
  for(const p of Object.values(recipe[field]||{})){
   const id=(p.type||'item')+':'+p.name
   const amount=p.amount??((p.amount_min+p.amount_max)/2)
   const bonus=sign>0?Math.max(0,amount-(p.ignored_by_productivity??0))*productivity/100:0
   if(!Number.isFinite(amount+bonus))throw Error('지원하지 않는 수량 형식 · '+recipe.name)
   net.set(id,(net.get(id)||0)+sign*(amount+bonus)*(p.probability??1))
  }
 }
 return net
}

function matrixPlan(rows,targets,policy={},surplus=true){
 const materials=new Set(Object.keys(targets)),made=new Set()
 for(const row of rows)for(const [k,v] of row.net){
  materials.add(k)
  if(v>0)made.add(k)
 }
 const keys=[...materials],constraints={},variables={}
 const imports=[],spills=[]
 keys.forEach((k,i)=>{
  const c='m'+i,need=targets[k]??0
  constraints[c]={equal:need}
  const mode=policy[k]||'auto'
  if(!need && (mode==='import'||(mode==='auto'&&!made.has(k)))){
   variables['u'+i]={[c]:1,cost:1}
   imports.push('u'+i)
  }
  if(surplus&&mode!=='exact'){
   variables['s'+i]={[c]:-1,cost:0}
   spills.push('s'+i)
  }
 })
 rows.forEach(({net,seconds,fixed},j)=>{
  const col={cost:0}
  keys.forEach((k,i)=>{if(net.get(k))col['m'+i]=net.get(k)})
  if(fixed!==null){
   constraints['f'+j]={equal:fixed/seconds}
   col['f'+j]=1
  }
  variables['x'+j]=col
 })
 // Minimize imports, then excess, then machine equivalents.
 let result
 for(const [index,objective] of [imports,spills,rows.map((_,j)=>'x'+j)].entries()){
  if(!objective.length)continue
  for(const v of Object.values(variables))v.cost=0
  objective.forEach((id,j)=>variables[id].cost=index===2?rows[j].seconds:1)
  result=solver.Solve({optimize:'cost',opType:'min',constraints,variables},1e-9)
  if(!result.feasible||result.bounded===false)throw Error('계산 가능한 조합이 없습니다. 목표 생산물, 외부 공급, 잉여 허용 및 고정 대수를 확인하세요.')
  if(index<2){
   constraints['lock'+index]={equal:result.result}
   for(const id of objective)variables[id]['lock'+index]=1
  }
 }
 const rates=rows.map((_,j)=>result['x'+j]||0)
 const flows=keys.map((k,i)=>{
  let input=0,output=0
  rows.forEach(({net},j)=>{
   const v=(net.get(k)||0)*rates[j]
   if(v>0)output+=v
   else input-=v
  })
  const supply=result['u'+i]||0,extra=result['s'+i]||0,goal=targets[k]||0
  if(Math.abs(output-input+supply-extra-goal)>1e-6*Math.max(1,output,input,goal))throw Error('물질수지 검증 실패 · '+k)
  return {k,input,output,supply,extra,goal}
 })
 return {rates,flows}
}
