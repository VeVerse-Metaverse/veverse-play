// Trusted publisher only. Never include the owner key in a game or shared link.
export async function makePublic(gameId,ownerKey,approval){
 if(typeof gameId!=='string'||!/^[a-f0-9]{32}$/.test(gameId))throw Error('Invalid game ID.')
 if(typeof ownerKey!=='string'||!/^[a-f0-9]{64}$/.test(ownerKey))throw Error('Invalid owner key.')
 if(approval?.confirm!==true||!Number.isSafeInteger(approval.version)||approval.version<1||approval.terms!=='2026-12-17')throw Error('Confirm public visibility, the current build version and terms before listing.')
 const {confirm,terms,version}=approval
 const response=await fetch('https://play.veverse.com/api/v1/games/'+gameId+'/list',{
  method:'POST',redirect:'error',headers:{Authorization:'Bearer '+ownerKey,'Content-Type':'application/json'},
  body:JSON.stringify({version,confirm,terms}),signal:AbortSignal.timeout(20000)
 })
 const result=await response.json()
 if(!response.ok||!result.listed)throw Error(result.error||'Could not confirm listing. Check the game record.')
 return result
}
