const prefix='localpedia-'+self.registration.scope+'-'
const cacheID=prefix+'__VERSION__'
const shell=__FILES__.map(f=>new URL(f,self.registration.scope).href)
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const cache=await caches.open(cacheID)
 await cache.addAll(shell.map(url=>new Request(url,{cache:'reload'})))
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const name of await caches.keys())if(name.startsWith(prefix)&&name!==cacheID)await caches.delete(name)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 const url=new URL(e.request.url)
 if(e.request.method!=='GET'||url.origin!==location.origin)return
 if(e.request.mode==='navigate'&&[self.registration.scope,new URL('index.html',self.registration.scope).href].includes(url.origin+url.pathname)){
  e.respondWith(caches.open(cacheID).then(c=>c.match(shell[0])))
 }else if(shell.includes(url.href)){
  e.respondWith(caches.open(cacheID).then(c=>c.match(url.href)))
 }
})
