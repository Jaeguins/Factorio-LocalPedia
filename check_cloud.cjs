const assert=require('node:assert/strict')
const path=require('node:path'),fs=require('node:fs')
const {spawn}=require('node:child_process')
const {chromium,webkit}=require(require.resolve('playwright-core',{paths:[__dirname,path.join(__dirname,'build/browser-tests')]}))
async function run(engine){
 const server=spawn('python',['pwa.py','--no-browser','--port','0'],{env:{...process.env,GOOGLE_WEB_CLIENT_ID:'100-fake.apps.googleusercontent.com'}})
 server.stderr.resume()
 const url=await new Promise(ok=>server.stdout.once('data',buf=>ok(String(buf).split(' ')[0])))
 const browser=await engine.launch(engine===chromium?{channel:'chrome'}:{})
 try{
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true,hasTouch:true})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>console.error(e.message))
  page.on('dialog',d=>d.type()==='prompt'?d.accept('LocalPedia'):d.accept())
  const raw=process.env.TEST_DUMP
  const mock={item:{ore:{name:'ore',stack_size:10}},recipe:{mine:{name:'mine',results:[{type:'item',amount:1,name:'ore'}]}},'assembling-machine':{bench:{name:'bench',crafting_categories:['crafting'],crafting_speed:1}}}
  const requests=[]
  let account='one',items=[],upload
  await page.context().route('https://accounts.google.com/**',r=>r.fulfill({contentType:'text/javascript',body:`window.google={accounts:{oauth2:{initTokenClient:opts=>({requestAccessToken:()=>opts.callback({scope:opts.scope,access_token:'mock',expires_in:3600})})}}}`}))
  await page.context().route('https://www.googleapis.com/**',async r=>{
   const req=r.request(),u=new URL(req.url()),m=req.method()
   const answer=(json,headers={})=>r.fulfill({json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Expose-Headers':'Location',...headers}})
   if(m==='OPTIONS')return answer({},{'Access-Control-Allow-Methods':'GET, POST, PUT, PATCH','Access-Control-Allow-Headers':'authorization,content-type'})
   requests.push(m+' '+u.pathname)
   assert.equal(req.headers().authorization,'Bearer mock')
   if(u.pathname.endsWith('/about'))return answer({user:{emailAddress:account+'@example.invalid'}})
   if(u.pathname.startsWith('/upload/')){
    upload=req.postDataJSON()
    return answer({}, {location:'https://www.googleapis.com/mock-upload'})
   }
   if(m==='PUT'||m==='POST'){
    const bytes=req.postDataBuffer(),obj=m==='PUT'?upload:req.postDataJSON()
    const f={...obj,ownedByMe:true,shared:false,modifiedTime:new Date().toISOString(),id:String(items.length+1),size:bytes.length}
    items.push({f,bytes,account})
    return answer(f)
   }
   if(u.pathname.endsWith('/files')){
    const folder=u.searchParams.get('q').includes('mimeType')
    return answer({files:items.filter(x=>x.account===account&&!x.trashed&&!!x.f.mimeType===folder).map(x=>x.f)})
   }
   const obj=items.find(x=>x.f.id===u.pathname.split('/').pop()&&x.account===account)
   if(m==='PATCH'){assert(req.postDataJSON().trashed);obj.trashed=true;return answer({})}
   return r.fulfill({body:obj.bytes,headers:{'Access-Control-Allow-Origin':'*'}})
  })
  const click=s=>page.locator(s).first().click()
  const wait=s=>page.waitForSelector(s)
  await page.goto(url)
  await click('#firstMake')
  await page.locator('#dumpFile').setInputFiles(raw||{name:'data-raw-dump.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(mock))})
  await page.waitForSelector('#openBuilt',{timeout:60000})
  console.log(engine.name(),await page.textContent('#buildProgress'))
  if(raw){
   const promise=page.waitForEvent('download')
   await click('#downloadBuilt')
   await (await promise).saveAs('build/web-generated.fpack')
  }
  await click('#openBuilt')
  await wait('body.loaded')
  await click('#plannerTab')
  await click('#cloudBtn')
  await click('#loadGoogle')
  await click('#chooseAccount')
  await wait('#addFolder')
  assert.deepEqual(requests,['GET /drive/v3/about'])
  await click('#cloudClose')
  await click('[data-act=new]')
  await click('#cloudBtn')
  assert.equal(requests.length,1)
  await click('#reloadGoogle')
  await page.waitForFunction(()=>document.getElementById('cloudStatus').textContent.includes('갱신'))
  assert.equal(requests.length,2)
  await click('#addFolder')
  await click('[data-backup=pack]')
  await wait('[data-load]')
  await click('[data-backup=project]')
  await wait('[data-load="1"]')
  const backup=ext=>page.locator('#cloudContent section').filter({hasText:ext})
  await backup('.fpack').locator('[data-load]').click()
  await page.waitForSelector('#cloudDialog',{state:'hidden'})
  await wait('body.loaded:not([inert])')
  await click('#cloudBtn')
  await backup('.json').locator('[data-load]').click()
  await page.waitForFunction(()=>project.zones.length===4)
  await click('#cloudBtn')
  await backup('.json').locator('[data-trash]').click()
  await page.waitForSelector('[data-trash="1"]',{state:'detached'})
  assert(items[2].trashed)
  await click('#logoutGoogle')
  account='two'
  await click('#loadGoogle')
  await click('#chooseAccount')
  await wait('#addFolder')
  await click('#reloadGoogle')
  await page.waitForFunction(()=>document.getElementById('cloudStatus').textContent.includes('갱신'))
  assert.equal(await page.locator('[data-load]').count(),0)
  console.log('Drive mock: upload, verified downloads, append, trash and account change passed')
 }catch(e){console.log(await browser.contexts()[0].pages()[0].locator('body').innerText().then(t=>t.slice(-550)));throw e}
 finally{server.kill();await browser.close()}
}
;(async()=>{await run(chromium);if(!process.env.TEST_DUMP)await run(webkit)})()
