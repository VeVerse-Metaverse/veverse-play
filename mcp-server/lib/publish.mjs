import {randomBytes} from 'node:crypto'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {fileURLToPath} from 'node:url'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {lstat,mkdir,readFile,writeFile,rename} from 'node:fs/promises'
import {SafeError,check,hash,withSnapshot} from './files.mjs'
import {ruleFlags,rulesReceipt} from './rules.mjs'

export const origin='https://play.veverse.com'
export const gameURL=id=>origin+'/g/'+id
const cli=fileURLToPath(new URL('../vendor/cli/publish.mjs',import.meta.url))
const keyHome=join(homedir(),'.veverse-play')
const gameId=/^[a-f0-9]{32}$/
const roomURL=/^https:\/\/play\.veverse\.com\/r\/[a-f0-9]{32}$/
export async function api(path,post=false,body={}){
  const r=await fetch(origin+'/api/v1/'+path,{redirect:'error',signal:AbortSignal.timeout(20000),
    ...(post?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})})
  check(r.ok,'VeVerse Play returned HTTP '+r.status+'. Review the game ID and visibility. Do not retry writes automatically.')
  return r.json()
}
const normalize=s=>s.toLowerCase().normalize('NFKC').replace(/\s+/g,' ').trim()

export async function runCLI(args,key){
  // Only the trusted CLI touches credentials. Never return CLI output streams to the model.
  const env={HOME:homedir(),USERPROFILE:homedir()}
  for(const k of ['SYSTEMROOT','SystemRoot','TEMP','TMP','TMPDIR','LANG','NODE_EXTRA_CA_CERTS'])if(process.env[k])env[k]=process.env[k]
  if(key)env.VEVERSE_PLAY_REQUEST_KEY=key
  const {stdout}=await promisify(execFile)(process.execPath,[cli,...args,'--accept-terms=2026-12-17'],{
    env,windowsHide:true,timeout:360000,maxBuffer:256*1024
  })
  return JSON.parse(stdout)
}
function receipt(data,expected){
  const id=data.game?.split('/').pop()
  check(gameId.test(id) && data.game===gameURL(id) && (!expected||expected===id),'Check your game on VeVerse Play before retrying.')
  const out={gameId:id,game:gameURL(id)}
  if(roomURL.test(data.invite))out.invite=data.invite
  for(const field of ['version','revision'])if(Number.isSafeInteger(data[field]))out[field]=data[field]
  for(const field of ['listed','changed'])if(typeof data[field]==='boolean')out[field]=data[field]
  for(const field of ['expires','gameExpires'])if(data[field]===null || Number.isFinite(Date.parse(data[field])))out[field]=data[field]===null?null:new Date(data[field]).toISOString()
  return out
}
async function optionalStat(file){
  try{return await lstat(file)}catch(e){if(e.code==='ENOENT')return null;throw e}
}
export function publisher({home=keyHome,execute=runCLI,network=api}={}){
  const receipts=join(home,'mcp-receipts')
  function receiptPath(title){return join(receipts,hash(normalize(title))+'.json')}
  async function prior(title){
    const file=receiptPath(title)
    const stat=await optionalStat(file)
    if(!stat)return null
    const message='A publish with this title is pending or uncertain. Do not publish again. Verify the previous request with the owner before proceeding.'
    check(stat.isFile()&&stat.size<1024,message)
    const data=await readFile(file,'utf8').then(s=>JSON.parse(s)).catch(()=>null)
    check(gameId.test(data?.id),message)
    return {status:'already_created',gameId:data.id,game:gameURL(data.id),next:'Read get_game_stats for current visibility and version. Use update_game, make_public or create_room on this ID. No new game created.'}
  }
  async function publish(a,snapshot,authorize){
    const previous=await prior(a.title)
    if(previous)return previous
    const games=(await network('discover')).games
    const existing=games.find(g=>normalize(g.title)===normalize(a.title))
    if(existing)return {status:'title_in_use',game:gameURL(existing.id),next:'Verify ownership. Update the existing game by ID or choose a distinct title for a different game.'}
    const pending=await authorize()
    if(pending)return pending
    return withSnapshot(snapshot,async path=>{
      await mkdir(home,{mode:0o700,recursive:true})
      check((await lstat(home)).isDirectory(),'Use a private CLI key folder without links.')
      await mkdir(receipts,{mode:0o700,recursive:true})
      check((await lstat(receipts)).isDirectory(),'Use a private receipt folder without links.')
      const file=receiptPath(a.title)
      const claim={time:new Date().toISOString(),digest:snapshot.digest}
      try{await writeFile(file,JSON.stringify(claim),{flag:'wx',mode:0o600})}
      catch(e){if(e.code==='EEXIST')return prior(a.title);throw e}
      try{
        const args=[path,a.title,a.description,...ruleFlags(a.rules)]
        if(a.visibility!=='public')args.push('--unlisted')
        const out=receipt(await execute(args,randomBytes(32).toString('hex')))
        await writeFile(file+'.done',JSON.stringify({...claim,id:out.gameId}),{flag:'wx',mode:0o600})
        await rename(file+'.done',file)
        return out
      }catch{
        throw new SafeError('Could not confirm creation. Check the owner’s CLI receipts and game page before any further action. Automatic retries are blocked.')
      }
    })
  }
  return async(action,a,snapshot,authorize)=>{
    if(action==='publish_game')return publish(a,snapshot,authorize)
    const id=a.gameId
    if(action==='create_room'){
      const pending=await authorize()
      if(pending)return pending
      return receipt(await network('games/'+id+'/rooms',true,a.solo?{solo:true}:{}),id)
    }
    const key=await optionalStat(join(home,id+'.key'))
    check(key?.isFile() && key.nlink===1 && key.size<=70,'No matching local CLI owner key. Use the original publishing browser or CLI account. Never send credentials in chat.')
    const pending=await authorize()
    if(pending)return pending
    if(action==='set_game_rules'){
      try{
        const result=rulesReceipt.parse(await execute(['rules',id,'--expect-version='+a.version,...ruleFlags(a.rules)]))
        check(result.version===a.version && result.customRules===!a.rules.reset,'Unexpected rules result.')
        return {gameId:id,game:gameURL(id),...result}
      }catch{throw new SafeError('Could not confirm the rules. Read get_game_stats and review the version and effective rules before retrying.')}
    }
    return withSnapshot(snapshot,async path=>{
      const args=action==='make_public'?['make-public',id,'--confirm-public']:
        action==='update_game'?['update',id,path]:['media',id,path,'--expect-revision='+a.revision]
      args.push('--expect-version='+a.version)
      try{return receipt(await execute(args),id)}
      catch{throw new SafeError('Could not confirm the change. Read get_game_stats and check the version, page revision, owner and files before retrying. Never create a replacement game.')}
    })
  }
}
