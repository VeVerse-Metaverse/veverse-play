// VeVerse Play 0.3 — publisher helper for trusted pages, never load in a game iframe.
export const MAX_IMAGE=2*1024*1024, MAX_VIDEO=24*1024*1024
export function formForPage(page,{cover,screenshots=[],trailer}={}){
 if(!Array.isArray(screenshots)||screenshots.length>5)throw Error('Choose at most five screenshots.')
 if(!page||page.terms!=='2026-12-17'||!Number.isSafeInteger(page.version)||!Number.isSafeInteger(page.revision))throw Error('Supply the accepted terms version, current game version and page revision.')
 const body=new FormData()
 body.append('page',JSON.stringify(page))
 function add(name,file,video=false){
  if(!(file instanceof Blob)||!file.size||file.size>(video?MAX_VIDEO:MAX_IMAGE))throw Error(video?'Choose a trailer up to 24 MiB.':'Choose images up to 2 MiB each.')
  body.append(name,file,name)
 }
 if(cover)add('cover',cover)
 for(const shot of screenshots)add('screenshot',shot)
 if(trailer)add('trailer',trailer,true)
 return body
}
export async function updateGamePage(id,ownerKey,page,files){
 if(!/^[a-f0-9]{32}$/.test(id)||!/^[a-f0-9]{64}$/.test(ownerKey))throw Error('Check the game ID and private owner key.')
 const res=await fetch('https://play.veverse.com/api/v1/games/'+id+'/media',{method:'POST',headers:{Authorization:'Bearer '+ownerKey},body:formForPage(page,files),redirect:'error',signal:AbortSignal.timeout(180000)})
 const data=await res.json()
 if(!res.ok)throw Error(data.error||'Page update failed.')
 return data
}
