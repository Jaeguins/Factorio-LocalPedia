/* Local worker: convert Factorio dumps to the portable v1 format.
   Input is either data-raw-dump.json alone, or the files of an export folder
   (that dump, icon sprites by type, and *-locale.json under ko/ and en/). */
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
const spriteDirs={item:'item',fluid:'fluid',recipe:'recipe',technology:'technology',quality:'quality',
 planet:'space-location','space-location':'space-location',machine:'entity',beacon:'entity',
 'mining-drill':'entity',resource:'entity','asteroid-collector':'entity','surface-property':'surface-property'}
function sortExport(files){
 let dump=null
 const icons=new Map(),locales=[]
 for(const {path,file} of files){
  const parts=path.split('/'),name=parts.pop(),dir=parts.pop()||''
  if(name==='data-raw-dump.json')dump=file
  else if(name.endsWith('.png'))icons.set(dir+'/'+name.slice(0,-4),file)
  else if(name.endsWith('-locale.json'))locales.push({type:name.slice(0,-12),lang:['ko','en'].includes(dir)?dir:null,file})
 }
 if(!dump)throw Error('선택한 폴더에 data-raw-dump.json이 없습니다.')
 return {dump,icons,locales}
}
async function addNames(db,locales){
 for(const {type,lang,file} of locales){
  const names=JSON.parse(await file.text()).names||{}
  // A plain script-output folder holds one language in the game's setting.
  const key=lang||(Object.values(names).some(v=>/[가-힣]/.test(v))?'ko':'en')
  for(const [group,rows] of Object.entries(db)){
   if(spriteDirs[group]!==type)continue
   for(const [name,row] of Object.entries(rows))if(Object.hasOwn(names,name))row[key]=names[name]
  }
 }
}
async function shrink(file){
 const image=await createImageBitmap(file)
 const scale=Math.min(1,64/Math.max(image.width,image.height))
 const width=Math.max(1,Math.round(image.width*scale)),height=Math.max(1,Math.round(image.height*scale))
 const canvas=new OffscreenCanvas(64,64),draw=canvas.getContext('2d')
 draw.imageSmoothingQuality='high'
 draw.drawImage(image,(64-width)/2,(64-height)/2,width,height)
 image.close()
 return new Uint8Array(await (await canvas.convertToBlob({type:'image/png'})).arrayBuffer())
}
async function addIcons(db,sprites,entries){
 const jobs=[]
 for(const [group,rows] of Object.entries(db))for(const [name,row] of Object.entries(rows)){
  const file=sprites.get(spriteDirs[group]+'/'+name)
  if(file)jobs.push({row,file})
 }
 if(jobs.length&&typeof OffscreenCanvas==='undefined')throw Error('아이콘 변환을 지원하는 최신 브라우저로 업데이트하세요.')
 const done=new Map()
 for(let i=0;i<jobs.length;i+=16){
  if(i%320===0)postMessage({progress:'아이콘 변환 중… '+i.toLocaleString()+' / '+jobs.length.toLocaleString()})
  await Promise.all(jobs.slice(i,i+16).map(async({row,file})=>{
   if(!done.has(file))done.set(file,shrink(file).then(async png=>{
    const key=await hex(png)
    entries['icons/'+key+'.png']=png
    return key
   }))
   row.icon=await done.get(file)
  }))
 }
}
async function hex(data){
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('')
}
// Uint8Array values are stored as is (icons must be), everything else is deflated JSON.
async function packZip(entries){
 const parts=[],directory=[]
 let offset=0,dirSize=0
 for(const [path,obj] of Object.entries(entries)){
  const stored=obj instanceof Uint8Array
  const name=encoder.encode(path),raw=stored?obj:encoder.encode(JSON.stringify(obj))
  if(raw.length>128*1024**2)throw Error('카탈로그가 128 MiB를 초과합니다.')
  const data=stored?new Blob([raw]):await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'))).blob()
  const head=new DataView(new ArrayBuffer(30))
  head.setUint32(0,0x04034b50,true)
  head.setUint16(4,20,true)
  head.setUint16(8,stored?0:8,true)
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
self.onmessage=async({data:input})=>{
 try{
  const folder=Array.isArray(input)?sortExport(input):null
  const file=folder?folder.dump:input
  if(!file.size||file.size>512*1024**2)throw Error('512 MiB 이하의 덤프를 선택하세요.')
  postMessage({progress:'원본 덤프 확인 중…'})
  let bytes=await file.arrayBuffer()
  const dump_sha256=await hex(bytes)
  postMessage({progress:'제작법과 설비 추출 중…'})
  const db=projectDump(JSON.parse(new TextDecoder().decode(bytes)))
  bytes=null
  const entries={}
  if(folder){
   postMessage({progress:'번역명 읽는 중…'})
   await addNames(db,folder.locales)
   await addIcons(db,folder.icons,entries)
  }
  const counts=Object.fromEntries(Object.entries(db).map(([g,v])=>[g,Object.keys(v).length]))
  const without_icon=Object.fromEntries(Object.entries(db).map(([g,v])=>[g,Object.values(v).filter(r=>!r.icon).length]))
  const icons=Object.keys(entries).length
  const meta={schema:1,dump_sha256,counts,icons,icon_size:64,without_icon,asset_sources:{},raw_only:!icons}
  postMessage({progress:'데이터팩 압축 중…'})
  const blob=await packZip({'manifest.json':meta,'catalog.json':db,...entries})
  postMessage({blob,name:'LocalPedia-'+dump_sha256.slice(0,12)+'.fpack',count:counts.recipe,icons})
 }catch(e){postMessage({error:e instanceof SyntaxError?'올바른 JSON 덤프가 아닙니다.':e.message})}
}
