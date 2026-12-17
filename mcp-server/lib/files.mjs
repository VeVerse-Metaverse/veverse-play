import {createHash} from 'node:crypto'
import {lstat, open, realpath, readdir, mkdtemp, writeFile, mkdir, rm} from 'node:fs/promises'
import {tmpdir,homedir} from 'node:os'
import {join,dirname,relative,isAbsolute,parse,resolve,sep} from 'node:path'
import {uploadBuild} from '../vendor/cli/bundle.mjs'

export class SafeError extends Error {}
export function check(ok,msg) { if (!ok) throw new SafeError(msg) }
export const hash = data => createHash('sha256').update(data).digest('hex')
const MB=1024*1024
const secret=/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:ownerKey|password|access_token|api[_-]?key|secret)["']?\s*[:=]\s*["'][^"']{6,}|(?:sk-|ghp_|github_pat_|npm_)[\w-]{20,}|(?:^|[^a-f0-9])[a-f0-9]{64}(?:$|[^a-f0-9])|play\.veverse\.com\/r\/[a-f0-9]{32})/i
export function scan(data){
  check(!secret.test(data),'Possible secret or private room invitation. Review the files and remove it.')
}
function pathParts(name) {
  const parts=name.split('/')
  check(name.length<=240 && parts.length<=24 && parts.every(p=>/^[A-Za-z0-9_-][A-Za-z0-9 _.-]*$/.test(p) && !/[. ]$/.test(p)
    && !/^(node_modules|aux|nul|con|prn|com[1-9]|lpt[1-9])(\.|$)/i.test(p)),
    'Use a project-relative file or clean build folder. No parent, hidden or absolute paths.')
  return parts
}
async function resolveFile(root,name) {
  if(!root || !isAbsolute(root))throw new SafeError('Configure --project with the absolute path of a dedicated game folder.')
  const base=await realpath(root)
  check(base!==parse(base).root && base!==homedir(),'Use a dedicated game folder, not your home or drive root.')
  let file=base,stat
  for (const part of pathParts(name)){
    file=join(file,part)
    stat=await lstat(file)
    check(!stat.isSymbolicLink(),'Links are not supported.')
  }
  const actual=await realpath(file)
  check(relative(base,actual)===relative(base,file) && actual===file,'Use regular paths in the project folder only.')
  return {file,stat,base}
}
async function bytes(root,name,limit){
  const {file,stat}=await resolveFile(root,name)
  check(stat.isFile() && stat.nlink===1 && stat.size>0 && stat.size<=limit,'Check file size. Only nonempty, regular, unlinked files are supported.')
  const handle=await open(file,'r')
  try {
    const current=await handle.stat()
    check(stat.dev===current.dev && stat.ino===current.ino && stat.size===current.size && current.nlink===1,'File changed. Retry validation.')
    const data=await handle.readFile()
    check(data.length===stat.size,'File changed during validation.')
    return data
  }finally{await handle.close()}
}
function snapshot(entries){
  const digest=createHash('sha256')
  const files=[]
  let size=0
  for(const [path,data] of entries){
    digest.update(JSON.stringify([path,data.length,hash(data)]))
    files.push(path)
    size+=data.length
  }
  return {entries,files,size,digest:digest.digest('hex')}
}
export async function build(root,path){
  const {stat}=await resolveFile(root,path)
  const files=[]
  if(stat.isDirectory()){
    let dirs=0
    async function visit(name){
      const dir=name?path+'/'+name:path
      const {file}=await resolveFile(root,dir)
      check(++dirs<=512,'Use a smaller distribution folder.')
      for(const entry of (await readdir(file)).sort()){
        const child=name?name+'/'+entry:entry, rel=path+'/'+child
        const {stat:s}=await resolveFile(root,rel)
        if(s.isDirectory())await visit(child)
        else {
          check(files.length<256 && s.isFile() && s.nlink===1,'Use at most 256 regular files without links.')
          files.push({path:child,bytes:s.size,read:()=>bytes(root,rel,50*MB)})
        }
      }
    }
    await visit('')
  }else if(/\.zip$/i.test(path)){
    const zip=await bytes(root,path,250*MB)
    try{ files.push(...await uploadBuild.parse(new Blob([zip]))) }
    catch{throw new SafeError('Invalid ZIP. Use a clean build with index.html at its root.')}
  }else {
    check(/\.html?$/i.test(path),'Use HTML, ZIP or a clean build directory.')
    files.push({path:'index.html',bytes:stat.size,read:()=>bytes(root,path,25*MB)})
  }
  try{uploadBuild.validateFiles(files)}
  catch(e){throw new SafeError(e.message)}
  const entries=new Map()
  for(const f of files){
    pathParts(f.path)
    scan(f.path)
    const data=Buffer.from(await f.read())
    check(data.length===f.bytes,'File changed during validation.')
    if(/\.(?:html|m?js|css|json|txt|gltf)$/.test(f.path))scan(data.toString('utf8'))
    entries.set(f.path,data)
  }
  const s=snapshot(entries)
  const html=new TextDecoder('utf-8',{fatal:true}).decode(entries.get('index.html'))
  const warnings=[]
  if(!/\bVeVerse\b/.test(html) && !files.some(f=>/\.m?js$/.test(f.path)))warnings.push('No VeVerse bridge reference detected. Check multiplayer behavior.')
  if(/\b(?:src|href)\s*=\s*["'](?:https?:)?\/\//i.test(html))warnings.push('The sandbox blocks remote resources. Bundle dependencies locally.')
  return {...s,html,warnings}
}
export async function media(root,path){
  check(/\.json$/i.test(path),'Choose a page JSON manifest.')
  const raw=await bytes(root,path,16384)
  scan(raw.toString('utf8'))
  const page=JSON.parse(raw)
  check(page && typeof page==='object' && !Array.isArray(page) && Object.keys(page).every(k=>['cover','screenshots','trailer','description','genre','tags','controls','about','creator','creatorBio','note','clear'].includes(k)),'Unsupported media manifest field.')
  const entries=new Map([['page.json',raw]])
  const base=path.slice(0,path.lastIndexOf('/')+1)
  async function add(name,video=false){
    check(typeof name==='string' && (video?/\.(mp4|webm)$/i:/\.(jpeg|jpg|png|webp)$/i).test(name),'Use JPEG, PNG, WebP, MP4 or WebM media relative to the manifest.')
    pathParts(name)
    const file=await bytes(root,base+name,video?24*MB:2*MB)
    const head=file.subarray(0,96).toString('latin1')
    const known=video
      ? (head.slice(4,8)==='ftyp'||head.startsWith('\x1aE\xdf\xa3')&&head.includes('webm'))
      : (head.startsWith('\xff\xd8\xff')||head.startsWith('\x89PNG\r\n\x1a\n')||head.startsWith('RIFF')&&head.slice(8,12)==='WEBP')
    check(known,'Check the media file format before publishing.')
    entries.set(name,file)
  }
  if(page.cover!==undefined)await add(page.cover)
  if(page.trailer!==undefined)await add(page.trailer,true)
  if(page.screenshots!==undefined){
    check(Array.isArray(page.screenshots) && page.screenshots.length<=5,'Use at most five screenshots.')
    for(const name of page.screenshots)await add(name)
  }
  const result=snapshot(entries)
  check(result.size<36*MB-4096,'Keep the multipart gallery request under 36 MiB.')
  return {...result,page}
}
// The CLI sees only the exact bytes that were reviewed. Never follow a second, changed project tree.
export async function withSnapshot(s,fn){
  if(!s)return fn()
  const dir=await mkdtemp(join(tmpdir(),'veverse-build-'))
  try{
    for(const [name,data] of s.entries){
      const dest=resolve(dir,name)
      check(relative(dir,dest)===pathParts(name).join(sep),'Invalid staged path.')
      await mkdir(dirname(dest),{recursive:true,mode:0o700})
      await writeFile(dest,data,{flag:'wx',mode:0o600})
    }
    return await fn(s.page ? join(dir,'page.json') : dir)
  }finally{await rm(dir,{recursive:true,force:true})}
}
