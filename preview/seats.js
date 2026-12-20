const {game,bridge}=await (await fetch('/game.json')).json()
const main=document.querySelector('main')
const select=document.querySelector('select')
const status=document.querySelector('output')
const world=document.querySelector('#world')
const join=document.querySelector('#join')
const hint=document.querySelector('#hint')
const travel=document.querySelector('#travel')
let requester
travel.onclose=()=>{
  requester?.postMessage({type:'portal',open:false})
  requester=null
}
const colors=['#67ecda','#ffa36c','#c49bff','#ff79ad']
const pilot=i=>({id:'p'+i,name:'Pilot '+(i+1),color:colors[i],state:null,online:true,away:false,free:false})
const canJoin=()=>party.sharedWorld&&party.players.length<4&&party.shared?.open===true&&!party.moves.length
const saves=new Map()
let seats=[],party,ports=[]
const previewLook={id:'solar-flare',primaryColor:'#ffac30',accentColor:'#ff5637',trail:'#fffac2'}
function broadcast(){
  join.hidden=hint.hidden=!party.sharedWorld
  join.disabled=!canJoin()
  hint.textContent=party.players.length===4?'All four seats are occupied.':party.moves.length?
    'Turn history locks this round.':canJoin()?'Live joining is open.':
    'To test a late join, have the host write an open checkpoint.'
  for(const [i,port] of ports.entries()){
    port?.postMessage({...party,me:party.players[i].id})
  }
  status.textContent=ports.filter(Boolean).length+' of '+seats.length+' connected'
}
function restart(){
  for(const port of ports)port?.close()
  ports=[]
  const players=colors.slice(0,+select.value).map((_,i)=>pilot(i))
  const solo=players.length===1&&!world.checked
  party={world:'preview',version:1,visit:crypto.randomUUID().replaceAll('-',''),players,
    host:players[0].id,practice:solo,solo,sharedWorld:world.checked,shared:null,moves:[],phase:'playing',
    capacity:solo?1:4,minPlayers:solo?1:2,customRules:false,allowSolo:true,matchmaking:false,companions:[]}
  seats=players.map(frame)
  main.replaceChildren(...seats)
  broadcast()
}
function frame(p){
    const f=document.createElement('iframe')
    f.sandbox='allow-scripts'
    f.title=p.name
    f.referrerPolicy='no-referrer'
    const policy="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; connect-src 'none'; base-uri 'none'; form-action 'none'"
    f.srcdoc='<!doctype html><meta charset=utf-8><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>'+bridge+'</script>'+game.replace(/^\s*<!doctype html>/i,'')
    return f
}
join.onclick=()=>{
  if(!canJoin())return
  const next=pilot(party.players.length)
  party.players.push(next)
  const app=frame(next)
  seats.push(app)
  main.append(app)
  broadcast()
}
const bytes=v=>new TextEncoder().encode(JSON.stringify(v)).byteLength
function save(d,port){
  const reply={type:'save',id:d.id,value:null}
  if(!/^[a-zA-Z0-9_.-]{1,48}$/.test(d.key))reply.error='Invalid key'
  else if(d.op==='get')reply.value=saves.get(d.key)??null
  else if(d.op==='remove')saves.delete(d.key)
  else if(d.op==='set'){
    const next=new Map(saves).set(d.key,d.value)
    if(bytes(Object.fromEntries(next))>16384)reply.error='Save limit reached'
    else saves.set(d.key,d.value)
  }
  port.postMessage(reply)
}
window.addEventListener('message',e=>{
  if(e.origin!=='null'||e.data!=='veverse.play.v1'||e.ports.length!==1)return
  const i=seats.findIndex(f=>f.contentWindow===e.source)
  if(i<0||ports[i])return
  const port=ports[i]=e.ports[0],player=party.players[i]
  let watch=false
  port.onmessage=({data:d})=>{
    if(ports[i]!==port||!d)return
    try{
      if(d.type==='store'){
        player.look=player.look?.id?{}:previewLook
        broadcast()
        status.textContent='Local preview only · toggled Solar Flare for '+player.name
        return
      }
      if(d.type==='save')return save(d,port)
      if(d.type==='portalWatch'){watch=true;return}
      if(d.type==='portal'){
        if(!party.sharedWorld||travel.open||d.gameId!==undefined&&
          (typeof d.gameId!=='string'||!/^[a-f0-9]{32}$/.test(d.gameId)))return
        requester=watch?port:null
        document.querySelector('#traveler').textContent=player.name+' opened the picker'+(d.gameId?' for '+d.gameId:'')+'.'
        travel.showModal()
        if(watch)port.postMessage({type:'portal',open:true})
        return
      }
      const value=JSON.parse(JSON.stringify(d.value))
      const size=bytes(value)
      if(d.type==='state'&&size<=512)player.state=value
      else if(d.type==='shared'&&i===0&&size<=2048)party.shared=value
      else if(d.type==='move'&&size<=128&&party.moves.length<160&&party.moves.length===d.index&&d.index%seats.length===i)
        party.moves.push({by:player.id,value})
      else if(d.type==='event'&&size<=512&&/^[a-zA-Z0-9_.-]{1,32}$/.test(d.name)){
        for(const p of ports)p?.postMessage({type:'event',name:d.name,value,by:player.id,visit:party.visit})
        return
      }else return
      broadcast()
    }catch{status.textContent='Game sent an invalid message.'}
  }
  broadcast()
})
world.onchange=select.onchange=document.querySelector('#restart').onclick=restart
restart()
