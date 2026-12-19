// Use links and read-only population lookups outside the sandbox. Joining a world
// is a browser action. No helper accepts player credentials or claims a seat.
const host='https://play.veverse.com'
function check(id){
 if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw new TypeError('Invalid game ID.')
 return id
}
export function worldURL(gameId){
 return host+'/w/'+check(gameId)
}
async function post(gameId,endpoint,body){
 const res=await fetch(host+'/api/v1/games/'+check(gameId)+'/'+endpoint,{
  method:'POST',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',
  headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)
 })
 if(!res.ok)throw Error('VeVerse Play returned HTTP '+res.status+'.')
 return res.json()
}
export async function lookWorld(gameId){
 const {world,title,listed,sharedWorld,count}=await post(gameId,'world',{op:'look'})
 if(world!==gameId||listed!==true||sharedWorld!==true||typeof title!=='string'||!Number.isSafeInteger(count)||count<0)
  throw Error('Invalid public world response.')
 return {world,title,listed,sharedWorld,count}
}
export async function createRoom(gameId,options={}){
 if(!options||typeof options!=='object'||Array.isArray(options)||Object.keys(options).some(k=>k!=='solo')||
    (options.solo!==undefined&&typeof options.solo!=='boolean'))throw new TypeError('Expected an optional boolean solo setting.')
 const {title,game,createRoom,invite,expires}=await post(gameId,'rooms',options.solo?{solo:true}:{})
 if(typeof invite!=='string'||!/^https:\/\/play\.veverse\.com\/r\/[a-f0-9]{32}$/.test(invite))
  throw Error('Room creation could not be confirmed. Check the game before retrying.')
 return {title,game,createRoom,invite,expires}
}
// Inside a game, call only with a complete serializable snapshot of the round.
// An omitted or false open flag closes the checkpoint to new live players.
export function setWorldCheckpoint(vv,state,{open=false}={}){
 const p=vv?.party
 if(!p||p.sharedWorld!==true||p.solo||!p.me||p.me!==p.host||!Array.isArray(p.moves)||p.moves.length)return false
 if(!state||typeof state!=='object'||Array.isArray(state)||typeof open!=='boolean')throw new TypeError('Expected a checkpoint object and a boolean open flag.')
 const json=JSON.stringify({...state,open})
 if(!json||new TextEncoder().encode(json).length>2048)throw new RangeError('A checkpoint may contain up to 2048 bytes of JSON.')
 const snapshot=JSON.parse(json)
 if(snapshot?.open!==open)throw new TypeError('Checkpoint must serialize as an object with the requested open flag.')
 return vv.setShared(snapshot)
}
