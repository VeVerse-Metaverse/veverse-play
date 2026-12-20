// Use REST helpers outside the sandbox. Joining a world
// is a browser action. No helper accepts player credentials or claims a seat.
const host='https://play.veverse.com'
function check(id){
 if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))throw new TypeError('Invalid game ID.')
 return id
}
export function worldURL(gameId){
 return host+'/w/'+check(gameId)
}
async function post(gameId,endpoint,body,ownerKey){
 const headers={'Content-Type':'application/json'}
 if(ownerKey!==undefined)headers.Authorization='Bearer '+ownerKey
 const res=await fetch(host+'/api/v1/games/'+check(gameId)+'/'+endpoint,{
  method:'POST',mode:'cors',credentials:'omit',redirect:'error',cache:'no-store',
  headers,body:JSON.stringify(body),signal:AbortSignal.timeout(15000)
 })
 if(!res.ok)throw Error('VeVerse Play returned HTTP '+res.status+'.')
 return res.json()
}
const seats=n=>Number.isInteger(n)&&n>=1&&n<=64
function limits(data){
 const {minPlayers,maxPlayers,privateMinPlayers,privateMaxPlayers}=data
 if(!seats(minPlayers)||!seats(maxPlayers)||minPlayers>maxPlayers)
  throw new RangeError('Expected integers 1 <= minPlayers <= maxPlayers <= 64.')
 const result={minPlayers,maxPlayers}
 if(Object.hasOwn(data,'privateMinPlayers')||Object.hasOwn(data,'privateMaxPlayers')){
  if(!seats(privateMinPlayers)||!seats(privateMaxPlayers)||privateMinPlayers>privateMaxPlayers)
   throw new RangeError('Expected integers 1 <= privateMinPlayers <= privateMaxPlayers <= 64.')
  Object.assign(result,{privateMinPlayers,privateMaxPlayers})
 }
 for(const key of ['allowSolo','matchmaking']){
  if(!Object.hasOwn(data,key))continue
  if(typeof data[key]!=='boolean')throw new TypeError('Expected a boolean '+key+'.')
  result[key]=data[key]
 }
 if(result.matchmaking&&(minPlayers<2||minPlayers!==maxPlayers))
  throw new RangeError('Quick Match requires a fixed public size of at least two.')
 return result
}
function fields(data){
 const {worldCapacity,customRules}=data
 if(!seats(worldCapacity)||typeof customRules!=='boolean')throw Error('Invalid game rules response.')
 return {...limits(data),worldCapacity,customRules}
}
export async function lookWorld(gameId){
 const data=await post(gameId,'world',{op:'look'})
 const {world,title,listed,sharedWorld,count,capacity,waitingPlayers}=data
 if(world!==gameId||listed!==true||sharedWorld!==true||typeof title!=='string'||!Number.isSafeInteger(count)||count<0||!seats(capacity)||
    waitingPlayers!==undefined&&(!Number.isSafeInteger(waitingPlayers)||waitingPlayers<0))
  throw Error('Invalid public world response.')
 const summary={world,title,listed,sharedWorld,count,capacity,...fields(data)}
 if(waitingPlayers!==undefined)summary.waitingPlayers=waitingPlayers
 return summary
}
// Trusted publisher only. The key never appears in a URL or game payload.
export async function setGameRules(gameId,ownerKey,change){
 check(gameId)
 if(typeof ownerKey!=='string'||!/^[a-f0-9]{64}$/.test(ownerKey))throw new TypeError('Invalid owner key.')
 if(!change||typeof change!=='object'||Array.isArray(change)||!Number.isSafeInteger(change.version)||change.version<1)
  throw new TypeError('Pin a positive game version.')
 const {version}=change,reset=change.reset===true
 const required=reset?['version','reset']:['version','minPlayers','maxPlayers']
 const allowed=reset?required:[...required,'privateMinPlayers','privateMaxPlayers','allowSolo','matchmaking']
 if(Object.keys(change).some(k=>!allowed.includes(k))||required.some(k=>!Object.hasOwn(change,k)))
  throw new TypeError('Supply both player limits or reset:true.')
 const body=reset?{version,reset:true}:{version,...limits(change)}
 const result=await post(gameId,'rules',body,ownerKey)
 if(result?.version!==version||result.customRules!==!reset||
    !reset&&Object.keys(body).some(k=>result[k]!==body[k]))
  throw Error('Could not confirm game rules. Check the current game record.')
 return {version,...fields(result)}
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
