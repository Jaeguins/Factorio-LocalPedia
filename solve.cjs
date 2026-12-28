const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path')
const {db,zone:request}=JSON.parse(fs.readFileSync(0,'utf8'))
const ctx=vm.createContext({db,request,entries:Object.values,title:r=>r.ko||r.name,
 categories:r=>r.categories||[r.category||'crafting']})
for(const f of ['package/dist/solver.global.js','matrix.js','plan_core.js']){
 vm.runInContext(fs.readFileSync(path.join(__dirname,f),'utf8'),ctx)
}
try{
 vm.runInContext(`
 for(const l of request.lines){
   if(!l.machine)l.machine=makeLine(l.recipe).machine
 }
 const answer=calculate(request)
 `,ctx,{timeout:15000})
 console.log(vm.runInContext('JSON.stringify({zone:request,answer})',ctx))
}catch(e){console.log(JSON.stringify({error:e.message}))}
