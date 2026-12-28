const path=require('node:path')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const readline=require('node:readline')
const {chromium,webkit}=require(require.resolve('playwright-core',{paths:[__dirname,path.join(__dirname,'build/browser-tests')]}))
async function run(engine,phone){
 const server=spawn(process.env.PYTHON||'python',['pwa.py','--no-browser','--port','0'],{cwd:__dirname})
 server.stderr.resume()
 let browser,page
 try{
  const line=await new Promise((ok,fail)=>{
   readline.createInterface({input:server.stdout}).once('line',ok)
   server.once('error',fail)
   server.once('exit',()=>fail(Error('PWA server failed')))
  })
  const url=line.split(' ')[0].replace('localhost','127.0.0.1')
  browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
  const context=await browser.newContext({viewport:phone?{width:390,height:844}:{width:1366,height:768},hasTouch:phone,isMobile:phone})
  page=await context.newPage()
  page.setDefaultTimeout(10000)
  const errors=[]
  page.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  const click=sel=>page.locator(sel).first().click()
  const ui=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
  await page.goto(url)
  await page.waitForFunction(()=>navigator.serviceWorker.controller!=null)
  await click('#examplePack')
  await page.waitForSelector('body.loaded')
  await click('#plannerTab')
  await click('[data-act=find]')
  await click('[data-key="recipe:mosaic"]')
  await click('[data-act="add|mosaic"]')
  await click('[data-act=expand]')
  await page.waitForFunction(()=>document.querySelector('#saveState')?.textContent==='기기에 저장됨')
  assert.equal(await page.evaluate(()=>calculate(plan()).flows.find(f=>f.k==='item:clay').supply),6)
  await ui()
  console.log(engine.name(),phone?'mobile':'desktop','demo and solver OK')
  const real=path.join(__dirname,'data/installed.fpack')
  if(fs.existsSync(real)){
   await page.locator('#file').setInputFiles(real)
   await page.waitForFunction(()=>db.recipe['iron-plate']!=null,null,{timeout:30000})
   if(phone)await click('#mobileSearch')
   await page.fill('#query','철판')
   await click('[data-key="item:iron-plate"]')
   await page.locator('.hero img').evaluate(img=>img.decode())
   await ui()
   await click('#plannerTab')
   await click('[data-act=new]')
   await page.fill('[data-field=name]','Offline test')
   await page.locator('[data-field=name]').blur()
   await page.waitForFunction(()=>document.querySelector('#saveState')?.textContent==='기기에 저장됨')
   console.log('Real pack, icon and plan OK')
  }
  const wanted=await page.evaluate(()=>project.zones[project.active].name)
  await page.waitForFunction(()=>document.querySelector('#offlineText').textContent.includes('사용 가능'))
  server.kill()
  await new Promise(r=>setTimeout(r,300))
  await page.reload({waitUntil:'domcontentloaded'})
  await page.waitForSelector('body.loaded',{timeout:30000})
  await click('#plannerTab')
  assert.equal(await page.inputValue('[data-field=name]'),wanted)
  assert.deepEqual(errors,[])
  console.log('Offline reload OK',wanted)
 }catch(e){
  if(page)console.error(await page.evaluate(()=>({message:document.querySelector('#deviceMessage')?.textContent,ui:document.body.innerText.slice(0,300)})))
  throw e
 }finally{server.kill();await browser?.close()}
}
;(async()=>{
 for(const [engine,mobile] of [[chromium,true],[webkit,true],[chromium,false]]){
  if(process.env.ENGINE&&engine.name()!==process.env.ENGINE)continue
  try{await run(engine,mobile)}catch(e){console.error(e);process.exitCode=1}
 }
})()
