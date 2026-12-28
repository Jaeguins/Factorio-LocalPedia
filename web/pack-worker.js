/* Local worker: convert Factorio data-raw-dump.json to the portable v1 format.
   Raw dumps contain asset paths, not graphics. For graphics use the PC exporter. */
const encoder=new TextEncoder()
const fields=new Set('__CATALOG_FIELDS__'.split(' '))
const groups=new Set(['recipe','fluid','technology','planet','quality','resource','beacon','mining-drill','surface-property','space-location','asteroid-collector'])
function projectDump(raw){
 const db=Object.create(null)
 for(const [type,values] of Object.entries(raw)){
  for(const [name,p] of Object.entries(values||{})){
   if(!p||typeof p!=='object')continue
   let group=type
   if(!groups.has(type)){
    if('stack_size' in p&&type!=='entity-ghost')group='item'
    else if(['assembling-machine','furnace','rocket-silo'].includes(type))group='machine'
    else continue
   }
   const record=Object.fromEntries(Object.entries(p).filter(([k])=>fields.has(k)))
   if(type==='technology')record.effects=Object.values(p.effects||{}).filter(x=>x.type==='unlock-recipe')
   record.name=name
   ;(db[group]??=Object.create(null))[name]=record
  }
 }
 if(!Object.keys(db.item||{}).length||!Object.keys(db.recipe||{}).length||!db.machine)
  throw Error('아이템·제작법·설비가 있는 data-raw-dump.json을 선택하세요.')
 db.technology??={}
 db.fluid??={}
 for(const r of Object.values(db.recipe)){
  for(const field of ['ingredients','results'])for(const part of Object.values(r[field]||{})){
   if(!db[part.type||'item']?.[part.name])throw Error('참조가 누락된 제작법 · '+r.name)
  }
 }
 return db
}
const table=Uint32Array.from({length:256},(_,i)=>{
 for(let j=0;j<8;j++)i=(i&1)?(i>>>1)^0xedb88320:i>>>1
 return i
})
function crc32(data){
 let crc=-1
 for(const n of data)crc=(crc>>>8)^table[(crc^n)&255]
 return (crc^-1)>>>0
}
async function packZip(entries){
 const parts=[],directory=[]
 let offset=0,dirSize=0
 for(const [path,obj] of Object.entries(entries)){
  const name=encoder.encode(path),raw=encoder.encode(JSON.stringify(obj))
  if(raw.length>128*1024**2)throw Error('카탈로그가 128 MiB를 초과합니다.')
  const data=await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).blob()
  const head=new DataView(new ArrayBuffer(30))
  head.setUint32(0,0x04034b50,true)
  head.setUint16(4,20,true)
  head.setUint16(8,8,true)
  head.setUint16(12,33,true)
  head.setUint32(14,crc32(raw),true)
  head.setUint32(18,data.size,true)
  head.setUint32(22,raw.length,true)
  head.setUint16(26,name.length,true)
  const dir=new DataView(new ArrayBuffer(46))
  dir.setUint32(0,0x02014b50,true)
  dir.setUint16(4,20,true)
  new Uint8Array(dir.buffer,6,26).set(new Uint8Array(head.buffer,4))
  dir.setUint32(42,offset,true)
  parts.push(head,name,data)
  directory.push(dir,name)
  offset+=30+name.length+data.size
  dirSize+=46+name.length
 }
 const end=new DataView(new ArrayBuffer(22))
 end.setUint32(0,0x06054b50,true)
 for(const i of [8,10])end.setUint16(i,directory.length/2,true)
 end.setUint32(12,dirSize,true)
 end.setUint32(16,offset,true)
 return new Blob([...parts,...directory,end],{type:'application/octet-stream'})
}
self.onmessage=async({data:file})=>{
 try{
  if(!file.size||file.size>512*1024**2)throw Error('512 MiB 이하의 덤프를 선택하세요.')
  postMessage({progress:'원본 덤프 확인 중…'})
  let bytes=await file.arrayBuffer()
  const digest=await crypto.subtle.digest('SHA-256',bytes)
  const dump_sha256=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('')
  postMessage({progress:'제작법과 설비 추출 중…'})
  const db=projectDump(JSON.parse(new TextDecoder().decode(bytes)))
  bytes=null
  const counts=Object.fromEntries(Object.entries(db).map(([g,v])=>[g,Object.keys(v).length]))
  const meta={schema:1,dump_sha256,counts,icons:0,icon_size:64,without_icon:counts,asset_sources:{},raw_only:true}
  postMessage({progress:'데이터팩 압축 중…'})
  const blob=await packZip({'manifest.json':meta,'catalog.json':db})
  postMessage({blob,name:'LocalPedia-'+dump_sha256.slice(0,12)+'.fpack',count:counts.recipe})
 }catch(e){postMessage({error:e instanceof SyntaxError?'올바른 JSON 덤프가 아닙니다.':e.message})}
}
