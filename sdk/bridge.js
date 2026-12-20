// Host bootstrap. Inject once before game code.
(function bridge(){
 const {port1,port2}=new MessageChannel()
 let last=null,look=Object.freeze({})
 const observers=new Set()
 const subs=new Set(),events=new Set(),requests=new Map(),portals=new Set()
 let seq=0
 function save(op,key,value){
  return new Promise((resolve,reject)=>{
   const id=++seq
   port1.postMessage({type:'save',op,key,value,id})
   requests.set(id,{resolve,reject})
  })
 }
 const ready=new Promise(resolve=>{
  port1.onmessage=({data})=>{
   if(data.type==='save'){
    const r=requests.get(data.id);requests.delete(data.id)
    if(data.error)r?.reject(Error(data.error));else r?.resolve(data.value)
    return
   }
   if(data.type==='event'){for(const fn of events)fn(data);return}
   if(data.type==='portal'){for(const fn of portals)fn(data.open===true);return}
   const item=data.players?.find(p=>p.id===data.me)?.look||{}
   const changed=item.id!==look.id
   if(changed)look=Object.freeze({...item})
   last=data;resolve(window.VeVerse)
   if(changed)for(const fn of observers)fn(look)
   for(const f of subs)f(data)
  }
 })
 window.VeVerse=Object.freeze({
   ready,get party(){return last},
   onParty(fn){subs.add(fn);if(last)fn(last);return ()=>subs.delete(fn)},
   setState(value){port1.postMessage({type:'state',value})},
   setShared(value){if(!last||last.host!==last.me)return false;port1.postMessage({type:'shared',value});return true},
   emit(name,value=null){port1.postMessage({type:'event',name,value})},
   onEvent(fn){events.add(fn);return ()=>events.delete(fn)},
   inventory:Object.freeze({
    async equipped(){await ready;return look},
    onChange(fn){observers.add(fn);if(last)fn(look);return ()=>observers.delete(fn)}
   }),
   store:Object.freeze({open(item){port1.postMessage({type:'store',item})}}),
   storage:Object.freeze({get:key=>save('get',key),set:(key,value)=>save('set',key,value),remove:key=>save('remove',key)}),
   move(value){port1.postMessage({type:'move',index:last.moves.length,value})},
   requestPortal(gameId){
    if(!last?.sharedWorld||gameId!==undefined&&(typeof gameId!=='string'||!/^[a-f0-9]{32}$/.test(gameId)))return false
    port1.postMessage({type:'portal',gameId});return true
   },
   onPortal(fn){portals.add(fn);port1.postMessage({type:'portalWatch'});return ()=>portals.delete(fn)},
   close(){portals.clear();events.clear();subs.clear();observers.clear();port1.close()}
 })
 parent.postMessage('veverse.play.v1','*',[port2])
})()
