// Browser ESM. Play injects window.VeVerse before your scripts.
export function connect({hostOrigin,timeout=5000}={}){
  if(window.VeVerse?.ready)return window.VeVerse.ready
  if(window.parent===window)return Promise.resolve(null)
  if(!hostOrigin)throw Error('Supply an explicit trusted Connect host origin')
  const url=new URL(hostOrigin)
  if(!['http:','https:'].includes(url.protocol)||url.origin!==hostOrigin||hostOrigin===location.origin)
    throw Error('Use an exact, separate host origin')
  return new Promise((resolve,reject)=>{
    const {port1:port,port2}=new MessageChannel()
    let latest,closed=false
    const subscriptions=new Set()
    function close(){closed=true;subscriptions.clear();port.close()}
    const timer=setTimeout(()=>{
      close()
      reject(Error('Connect timeout. Check the exact origin, including the port.'))
    },timeout)
    const client={
      get party(){return latest},
      onParty(fn){
        if(closed)throw Error('Disconnected')
        subscriptions.add(fn)
        fn(latest)
        return ()=>subscriptions.delete(fn)
      },
      setState(value){
        if(closed)throw Error('Disconnected')
        const json=JSON.stringify(value)
        if(json===undefined||new TextEncoder().encode(json).length>512)
          throw RangeError('Expected up to 512 bytes of JSON')
        port.postMessage({type:'state',value:JSON.parse(json)})
      },
      requestPortal(){
        if(closed||latest.me!==latest.host)return false
        port.postMessage({type:'portal'})
        return true
      },
      close
    }
    port.onmessage=({data})=>{
      if(data?.type!=='party'||!data.party||closed)return
      const first=!latest
      latest=data.party
      if(first){clearTimeout(timer);resolve(client)}
      else for(const fn of subscriptions)fn(latest)
    }
    window.parent.postMessage({type:'veverse.connect',version:1},hostOrigin,[port2])
  })
}
