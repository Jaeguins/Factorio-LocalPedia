function machines(r){
 return entries(db.machine).filter(m=>m.crafting_speed>0&&categories(r).some(c=>m.crafting_categories?.includes(c)))
}
function makeLine(n){
 const ms=machines(db.recipe[n])
 const m=['assembling-machine-2','electric-furnace','chemical-plant','oil-refinery'].map(id=>ms.find(m=>m.name===id)).find(Boolean)||ms[0]
 return {recipe:n,machine:m?.name||'',speed:0,productivity:0,fixed:null}
}
function zone(name){
 return {name,lines:[],targets:{},policy:{},unit:60,surplus:true}
}
function example(){
 const z=zone('전자 회로 · 예제')
 z.lines=['electronic-circuit','copper-cable','iron-plate','copper-plate'].map(makeLine)
 z.targets['item:electronic-circuit']=60/60
 return z
}
function lineData(line){
 const r=db.recipe[line.recipe],m=db.machine[line.machine]
 if(!m||!machines(r).includes(m))throw Error(title(r)+' · 분류에 맞는 설비가 없습니다.')
 if(line.speed<=-100||line.productivity<0||(!r.allow_productivity&&line.productivity))throw Error('보정값을 확인하세요.')
 return {net:coefficients(r,line.productivity),seconds:(r.energy_required??0.5)/m.crafting_speed/(1+line.speed/100),fixed:line.fixed}
}
function calculate(z){
  let answer
  if(!Object.values(z.targets).some(x=>x>0)&&!z.lines.some(l=>l.fixed>0))throw Error('목표 수량 또는 고정 대수를 입력하세요.')
  const rows=z.lines.map(lineData)
  answer=matrixPlan(rows,z.targets,z.policy,z.surplus)
  answer.counts=answer.rates.map((v,i)=>v*rows[i].seconds)
  return answer
}
