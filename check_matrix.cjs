const fs=require('fs')
const assert=require('assert')
eval(fs.readFileSync('package/dist/solver.global.js','utf8')+'\n'+fs.readFileSync('matrix.js','utf8')+'\nrun(matrixPlan,coefficients)')
function run(solve,coef){
 const row=(net,fixed=null)=>({net:new Map(Object.entries(net)),seconds:1,fixed})
 const test=(a,b)=>assert(Math.abs(a-b)<1e-6,[a,b])
 const cycle=[row({ore:-1,a:2,b:-1}),row({a:-1,b:1})]
 test(solve(cycle,{a:5}).rates[0],5)
 const split=[row({oil:-10,x:5,y:3})]
 test(solve(split,{x:10}).flows.find(f=>f.k==='y').extra,6)
 assert.throws(()=>solve(split,{x:10},{},false))
 assert.throws(()=>solve(split,{x:10},{oil:'internal'}))
 test(solve([row({x:2},5)],{x:6}).rates[0],5)
 test(solve([row({x:2,ore:-1}),row({x:1,ore:-1})],{x:6}).rates[0],3)
 test(coef({results:[{name:'a',amount:10,probability:0.5,ignored_by_productivity:6}]},50).get('item:a'),6)
 console.log('matrix tests passed')
}
