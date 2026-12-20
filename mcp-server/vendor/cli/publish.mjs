#!/usr/bin/env node
import {uploadBuild} from './bundle.mjs'
import {readBuild} from './build.mjs'
import {readFile,mkdir,writeFile,lstat} from 'node:fs/promises'
import {homedir} from 'node:os'
import {join} from 'node:path'
const acceptFlag='--accept-terms=2026-12-17'
const accepted=process.argv.slice(2).includes(acceptFlag)
const mediaFlag=process.argv.slice(2).find(a=>a.startsWith('--media='))
function expected(label,min){
 const prefix='--expect-'+label+'='
 const values=process.argv.slice(2).filter(a=>a.startsWith(prefix))
 if(!values.length)return
 const raw=values[0].slice(prefix.length)
 if(values.length!==1||!/^\d+$/.test(raw)||!Number.isSafeInteger(+raw)||+raw<min)throw Error('Specify one valid '+prefix+'N')
 return +raw
}
const versionPin=expected('version',1),revisionPin=expected('revision',0)
function verify(version,revision){
 if(versionPin!==undefined&&version!==versionPin)throw Error('Game version changed. Review the current build.')
 if(revisionPin!==undefined&&revision!==revisionPin)throw Error('Page revision changed. Review the current page.')
}
const publicFlag='--confirm-public'
const limitsFlags=process.argv.slice(2).filter(a=>/^--(private-)?players=/.test(a)||['--allow-solo','--no-solo','--matchmaking','--reset-rules'].includes(a))
const args=process.argv.slice(2).filter(a=>!limitsFlags.includes(a)&&!/^--expect-(version|revision)=/.test(a)&&a!==acceptFlag&&a!==mediaFlag&&a!==publicFlag)
const folder=join(homedir(),'.veverse-play')
const url='https://play.veverse.com/api/v1/games'
const usage = 'node cli/publish.mjs FILE_OR_DIRECTORY "My Game" ["Description"] [--unlisted]\nnode cli/publish.mjs update GAME_ID FILE_OR_DIRECTORY\nnode cli/publish.mjs rollback GAME_ID\nnode cli/publish.mjs make-public GAME_ID [--confirm-public --accept-terms=2026-12-17]\nnode cli/publish.mjs unlist GAME_ID\nnode cli/publish.mjs media GAME_ID page.json\nAdd --media=page.json to create or update. New games are public unless --unlisted is supplied.\nPin updates, rollbacks, listing or media with --expect-version=N. Pin media with --expect-revision=N.'
const rulesHelp='node cli/publish.mjs rules GAME_ID --expect-version=N (--players=MIN-MAX | --reset-rules)\nOn creation or rules, use --players=MIN-MAX (1–64) with optional --private-players=MIN-MAX, --allow-solo or --no-solo, and --matchmaking.\nQuick Match requires a fixed public size of at least two. Example: --players=2-2 --private-players=2-4 --allow-solo --matchmaking'
if(!args.length||args.includes('--help')){
 console.log(usage+'\n'+rulesHelp)
 process.exit(0)
}
if(args.some(a=>a.startsWith('-')&&a!=='--unlisted'))throw Error(usage)
const listed=!args.includes('--unlisted')
const [first,second,third]=args.filter(x=>x!=='--unlisted')
import {makePublic} from '../sdk/visibility.js'
import {setGameRules} from '../sdk/worlds.js'
function parseRules(flags){
 if(!flags.length)return
 if(['update','rollback','media','unlist','make-public','list'].includes(first))throw Error('Use player rules only on creation or rules GAME_ID.')
 if(first==='rules'&&flags.length===1&&flags[0]==='--reset-rules')return {reset:true}
 const names=flags.map(f=>f.split('=')[0])
 if(new Set(names).size!==flags.length||names.includes('--reset-rules')||names.includes('--allow-solo')&&names.includes('--no-solo'))
  throw Error('Use each rules option once. Choose only one solo mode. Reset separately.')
 function pair(flag){
  const raw=flags.find(a=>a.startsWith(flag+'='))
  const m=raw&&/^([1-9]\d?)-([1-9]\d?)$/.exec(raw.slice(flag.length+1))
  if(!m||+m[1]>+m[2]||+m[2]>64)throw Error('Use '+flag+'=MIN-MAX with 1 <= MIN <= MAX <= 64.')
  return [+m[1],+m[2]]
 }
 const [minPlayers,maxPlayers]=pair('--players'),rules={minPlayers,maxPlayers}
 if(names.includes('--private-players'))[rules.privateMinPlayers,rules.privateMaxPlayers]=pair('--private-players')
 if(names.includes('--allow-solo')||names.includes('--no-solo'))rules.allowSolo=names.includes('--allow-solo')
 if(names.includes('--matchmaking')){
  if(minPlayers<2||minPlayers!==maxPlayers)throw Error('Use --players=N-N with N >= 2 for Quick Match.')
  rules.matchmaking=true
 }
 return rules
}
const rules=parseRules(limitsFlags)
if(first==='rules'){
 if(!rules||versionPin===undefined||args.length!==2||revisionPin!==undefined||mediaFlag||!listed||process.argv.includes(publicFlag)||!/^[a-f0-9]{32}$/.test(second))
  throw Error('Use rules GAME_ID --expect-version=N with --players=MIN-MAX or --reset-rules.')
 const key=(await readFile(join(folder,second+'.key'),'utf8').catch(()=>{throw Error('Owner key unavailable.')})).trim()
 console.log(JSON.stringify(await setGameRules(second,key,{version:versionPin,...rules}),null,2))
 process.exit(0)
}
const listingCommand=first==='make-public'||first==='list'
if(versionPin!==undefined&&!listingCommand&&!['update','rollback','media'].includes(first))throw Error('Version guard unavailable for this command.')
if(revisionPin!==undefined&&first!=='media'&&!(first==='update'&&mediaFlag))throw Error('Revision guard requires a media update.')
if(listingCommand){
 if(args.length!==2||!listed||mediaFlag||!/^[a-f0-9]{32}$/.test(second))throw Error('Use make-public GAME_ID. Supply the game ID, never an invite ID.')
 const meta=await fetch(url+'/'+second,{redirect:'error'})
 if(!meta.ok)throw Error('Game not found or expired. Check the game page ID.')
 const {version,title,listed:already}=await meta.json()
 verify(version)
 if(!already&&(!accepted||!process.argv.includes(publicFlag))){
  const info='Make '+JSON.stringify(title)+' v'+version+' public? Anyone can find it and inspect its code and media. The game link will stop expiring. Room invites keep their current expiration. Review https://play.veverse.com/terms including release, liability limits and indemnity.'
  if(!process.stdin.isTTY)throw Error(info+' After the owner explicitly agrees to public listing and the terms, use --confirm-public --accept-terms=2026-12-17.')
  const {createInterface}=await import('node:readline/promises')
  const io=createInterface({input:process.stdin,output:process.stderr})
  try{if(await io.question(info+' Type PUBLIC to confirm your rights, acceptance and public listing. ')!=='PUBLIC')throw Error('Cancelled')}
  finally{io.close()}
 }
 if(already){
  console.log(JSON.stringify({game:'https://play.veverse.com/g/'+second,version,listed:true,gameExpires:null,changed:false},null,2))
 }else{
  const owner=await readFile(join(folder,second+'.key'),'utf8').catch(()=>{throw Error('Owner key unavailable. Use the publishing browser or the original CLI account.')})
  console.log(JSON.stringify(await makePublic(second,owner.trim(),{version,terms:'2026-12-17',confirm:true}),null,2))
 }
 process.exit(0)
}
if(process.argv.slice(2).includes(publicFlag))throw Error('--confirm-public is only for make-public GAME_ID.')

const edit=['update','rollback','unlist'].includes(first)
if(first&&second&&first!=='unlist'&&!accepted){
 const action=edit||first==='media'?first+' '+second:'publish '+JSON.stringify(second)+(listed?' publicly':' as unlisted')
 const notice='You are about to '+action+'. Read https://play.veverse.com/terms (2026-12-17), including the release, liability limits and indemnity. Confirm you have the rights to publish. Only a human may authorize acceptance.'
 if(!process.stdin.isTTY)throw Error(notice+' After explicit agreement, pass '+acceptFlag)
 const {createInterface}=await import('node:readline/promises')
 const io=createInterface({input:process.stdin,output:process.stderr})
 try{if(await io.question(notice+' Type AGREE to accept and proceed. ')!=='AGREE')throw Error('Cancelled')}finally{io.close()}
}
const headers={'Content-Type':'application/json'}
const options={method:'POST',headers,redirect:'error'}
let path=url,body,pageRevision
import {formForPage,updateGamePage} from '../sdk/media.js'

// The manifest names files relative to itself. Never walk a directory or upload the manifest.
async function readMedia(file){
 const {dirname,relative,isAbsolute,resolve,extname}=await import('node:path')
 const {realpath}=await import('node:fs/promises')
 const {openAsBlob}=await import('node:fs')
 const fail=message=>{throw Error(message)}
 if(!file||extname(file)!=='.json')fail('Use a media manifest ending in .json')
 const stat=await lstat(file)
 if(!stat.isFile()||stat.size>16384)fail('Use a small regular JSON file')
 const base=await realpath(dirname(resolve(file)))
 const raw=JSON.parse(await readFile(file,'utf8'))
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('Expected a page object')
 const {cover,screenshots=[],trailer,...info}=raw
 const fields=['description','genre','tags','controls','about','creator','creatorBio','note','clear']
 if(Object.keys(info).some(k=>!fields.includes(k)))fail('Unknown field. Do not include credentials or URLs.')
 async function asset(value,movie=false){
  if(value===undefined)return
  if(typeof value!=='string'||!value||isAbsolute(value)||value.includes('\\')||value.includes(':')||value.split('/').some(p=>!p||p.startsWith('.')))fail('Use relative media paths with forward slashes, without hidden files or parent segments')
  if(!(movie?/\.(mp4|webm)$/i:/\.(jpe?g|png|webp)$/i).test(value))fail('Choose JPEG, PNG, WebP, MP4 or WebM')
  const candidate=resolve(base,value),actual=await realpath(candidate)
  const rel=relative(base,actual)
  if(!rel||rel.startsWith('..')||isAbsolute(rel)||actual!==candidate||!(await lstat(candidate)).isFile())fail('Media must be regular files in the manifest folder')
  return openAsBlob(actual)
 }
 if(!Array.isArray(screenshots)||screenshots.length>5)fail('Use at most five screenshots')
 const files={cover:await asset(cover),screenshots:await Promise.all(screenshots.map(v=>asset(v))),trailer:await asset(trailer,true)}
 formForPage({...info,version:1,revision:0,terms:'2026-12-17'},files)
 return {info,files}
}
async function sendPage(gameId,owner,media,version,revision){
 const {info,files}=media
 return updateGamePage(gameId,owner,{...info,version,revision,terms:'2026-12-17'},files)
}
if(first==='media'){
 if(args.length!==3||!listed||!/^[a-f0-9]{32}$/.test(second)||mediaFlag)throw Error('Use media GAME_ID page.json')
 const media=await readMedia(third)
 const key=(await readFile(join(folder,second+'.key'),'utf8')).trim()
 const meta=await fetch(url+'/'+second,{redirect:'error'})
 if(!meta.ok)throw Error('Cannot read game version')
 const {version,revision}=await meta.json()
 verify(version,revision)
 console.log(JSON.stringify(await sendPage(second,key,media,version,revision),null,2))
 process.exit(0)
}
if(mediaFlag&&['unlist','rollback'].includes(first))throw Error('Media is supported on create and update only')
const inlineMedia=mediaFlag?await readMedia(mediaFlag.slice('--media='.length)):null


async function build(file){
 return uploadBuild(await readBuild(file),'https://play.veverse.com/api/v1/uploads',(i,n,p)=>console.error(i+'/'+n+' '+p))
}
if(edit){
 if(args.length!==(first==='update'?3:2))throw Error(usage)
 if(!/^[a-f0-9]{32}$/.test(second)||!listed||first==='update'&&!third)throw Error('Use update GAME_ID FILE, rollback GAME_ID or unlist GAME_ID')
 const secret=(await readFile(join(folder,second+'.key'),'utf8')).trim()
 if(!/^[a-f0-9]{64}$/.test(secret))throw Error('Invalid owner key')
 const meta=await fetch(url+'/'+second,{redirect:'error'})
 if(!meta.ok)throw Error('Cannot read game version')
 const {version,revision}=await meta.json()
 verify(version,revision);pageRevision=revision
 headers.Authorization='Bearer '+secret
 path+='/'+second+'/'+first
 body={version,upload:first==='update'?await build(third):undefined}
}else{
 if(args.filter(a=>a!=='--unlisted').length>3||!first||!second)throw Error('Use node publish.mjs FILE_OR_DIRECTORY "My Game" ["Description"] [--unlisted]. Public by default.')
 const requestKey=process.env.VEVERSE_PLAY_REQUEST_KEY
 if(requestKey!==undefined){
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(requestKey))throw Error('Invalid VEVERSE_PLAY_REQUEST_KEY. Use 32–128 random letters, digits, - or _.')
  headers['Idempotency-Key']=requestKey
 }
 await mkdir(folder,{recursive:true,mode:0o700})
 body={title:second,upload:await build(first),description:third,listed,rules}
}
if(first!=='unlist')body.terms='2026-12-17'
const response=await fetch(path,{...options,body:JSON.stringify(body)})
const {ownerKey,...result}=await response.json()
if(!response.ok)throw Error(result.error||response.statusText)
if(ownerKey){
 const id=new URL(result.game).pathname.split('/').pop()
 if(!/^[a-f0-9]{32}$/.test(id))throw Error('Invalid game URL')
 const file=join(folder,id+'.key')
 await writeFile(file,ownerKey,{mode:0o600,flag:'wx'})
 console.error('Private owner key saved locally. Keep the key private.')
}
if(inlineMedia){
 const id=result.game.split('/').pop()
 try{
  const outcome=await sendPage(id,ownerKey||headers.Authorization.slice(7),inlineMedia,result.version,pageRevision??0)
  result.revision=outcome.revision
 }catch(e){
  console.error('Game saved. Media failed. Do not publish the game again. Retry media '+id+' with the manifest. '+e.message)
  process.exitCode=1
 }
}
console.log(JSON.stringify(result,null,2))
