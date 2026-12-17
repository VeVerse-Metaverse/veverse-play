const uploadBuild=(()=>{
 const MB=1048576
 function check(ok,message){if(!ok)throw Error(message||'Invalid ZIP. Use a standard ZIP with index.html at the root.')}
 const types={html:'text/html',js:'text/javascript',mjs:'text/javascript',css:'text/css',json:'application/json',txt:'text/plain',png:'image/png',jpeg:'image/jpeg',jpg:'image/jpeg',webp:'image/webp',avif:'image/avif',gif:'image/gif',glb:'model/gltf-binary',gltf:'model/gltf+json',bin:'application/octet-stream',ktx2:'image/ktx2',woff:'font/woff',woff2:'font/woff2',mp3:'audio/mpeg',wav:'audio/wav',ogg:'audio/ogg',m4a:'audio/mp4',mp4:'video/mp4',webm:'video/webm'}
function validateFiles(files){
 check(Array.isArray(files)&&files.length&&files.length<=256,'Supply 1-256 files')
 const paths=new Set()
 let total=0
 for(const f of files){
  const path=f?.path,n=f?.bytes
  check(typeof path==='string'&&path.length<=160&&path.split('/').every(s=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s)&&!s.endsWith('.')&&!/^(con|aux|prn|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(s)),'Invalid bundle path')
  const ext=path.split('.').pop()
  check(path.includes('.')&&Object.hasOwn(types,ext)&&(ext!=='html'||path==='index.html')&&!/(\.env|(^|\/)(credentials|secrets?|service.account|package(-lock)?|firebase-adminsdk)([.-]|$))/i.test(path),'Unsupported or private file')
  check(!paths.has(path.toLowerCase()),'Duplicate file')
  paths.add(path.toLowerCase())
  check(Number.isSafeInteger(n)&&n>0&&n<=(path==='index.html'?25:50)*MB,'File too large or empty',413)
  total+=n
 }
 check(files.some(f=>f.path==='index.html'),'Include index.html at the root')
 check(total<=250*MB,'Maximum 250 MiB expanded',413)
 return total
}

 const crcTable=Uint32Array.from({length:256},(_,n)=>{
   for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0)
   return n>>>0
 })
 const slice=async(blob,from,n)=>new DataView(await blob.slice(from,from+n).arrayBuffer())
 async function parse(blob){
  check(blob.size>=22&&blob.size<=250*MB,'ZIP must be at most 250 MiB')
  const offset=Math.max(0,blob.size-65557),tail=await slice(blob,offset,65557)
  let end=tail.byteLength-22
  while(end>=0&&(tail.getUint32(end,true)!==0x06054b50||end+22+tail.getUint16(end+20,true)!==tail.byteLength))end--
  check(end>=0&&tail.getUint32(end+4,true)===0)
  const count=tail.getUint16(end+10,true),length=tail.getUint32(end+12,true),start=tail.getUint32(end+16,true)
  check(count===tail.getUint16(end+8,true)&&count<=512&&length<=2*MB&&length+start===offset+end)
  const table=await slice(blob,start,length),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true})
  const files=[],ranges=[]
  let pos=0
  for(let i=0;i<count;i++){
    const n=k=>table.getUint16(pos+k,true),l=k=>table.getUint32(pos+k,true)
    check(l(0)===0x02014b50&&n(34)===0)
    const flags=n(8),method=n(10),crc=l(16),packed=l(20),bytes=l(24),names=n(28),at=l(42),kind=l(38)>>>28
    check(!(flags&~0x80e)&&[0,8].includes(method)&&[0,4,8].includes(kind),'Encrypted, linked or unsupported ZIP entry')
    check(names>0&&names<=160&&at+30+names<=start)
    const path=decoder.decode(new Uint8Array(table.buffer,pos+46,names))
    pos+=46+names+n(30)+n(32)
    const header=await slice(blob,at,30+names)
    check(header.getUint32(0,true)===0x04034b50&&header.getUint16(6,true)===flags&&header.getUint16(8,true)===method&&header.getUint16(26,true)===names&&decoder.decode(new Uint8Array(header.buffer,30))===path)
    const from=at+30+names+header.getUint16(28,true),to=from+packed
    check(to<=start&&ranges.every(([a,b])=>at>=b||to<=a),'Overlapping ZIP entries')
    ranges.push([at,to])
    if(path.endsWith('/')){
      check(!bytes&&path.slice(0,-1).split('/').every(s=>/^[a-zA-Z0-9_-][a-zA-Z0-9_.-]*$/.test(s)))
      continue
    }
    check(kind!==4&&packed>0&&(method!==0||packed===bytes))
    files.push({path,bytes,async read(){
      let stream=blob.slice(from,to).stream()
      if(method===8)stream=stream.pipeThrough(new DecompressionStream('deflate-raw'))
      const reader=stream.getReader(),data=new Uint8Array(bytes)
      let size=0,digest=0xffffffff
      try{
        for(;;){
          const {done,value}=await reader.read()
          if(done)break
          check(size+value.length<=bytes,'ZIP expanded beyond the declared size')
          data.set(value,size);size+=value.length
          for(let j=0;j<value.length;j++)digest=(digest>>>8)^crcTable[(digest^value[j])&255]
        }
      }finally{await reader.cancel().catch(()=>{})}
      check(size===bytes&&((digest^0xffffffff)>>>0)===crc,'Corrupt ZIP entry')
      return data
    }})
  }
  check(pos===length)
  validateFiles(files)
  return files
 }
 async function send(input,root,progress=()=>{}){
  const files=Array.isArray(input)?input:/\.zip$/i.test(input.name)?await parse(input):[{path:'index.html',bytes:input.size,read:()=>input.arrayBuffer()}]
  validateFiles(files)
  async function post(path,headers,body){
   const r=await fetch(root+path,{method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(180000)})
   const data=await r.json().catch(()=>({}))
   check(r.ok,data.error||'Upload failed ('+r.status+')')
   return data
  }
  const {id,token}=await post('',{'Content-Type':'application/json'},JSON.stringify({files:files.map(({path,bytes})=>({path,bytes}))}))
  check(/^[a-f0-9]{32}$/.test(id)&&/^[a-f0-9]{64}$/.test(token))
  for(const [i,f] of files.entries()){
    progress(i+1,files.length,f.path)
    const bytes=await f.read()
    check(bytes.byteLength===f.bytes,'File changed while publishing')
    await post('/'+id+'/'+i,{'Content-Type':'application/octet-stream',Authorization:'Bearer '+token},bytes)
  }
  return {id,token}
 }
 return Object.assign(send,{parse,validateFiles})
})()

export {uploadBuild}
