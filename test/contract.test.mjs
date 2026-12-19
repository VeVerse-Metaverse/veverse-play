import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {uploadBuild} from '../cli/bundle.mjs'
import {connect} from '../sdk/veverse.js'

const file=(path,bytes=1)=>({path,bytes})
const MB=1024*1024
test('accepts exact HTML and expanded ceilings',()=>{
  const files=[file('index.html',25*MB),...Array.from({length:4},(_,i)=>file('models/'+i+'.glb',50*MB)),file('audio.ogg',25*MB)]
  assert.equal(uploadBuild.validateFiles(files),250*MB)
  assert.throws(()=>uploadBuild.validateFiles([...files,file('extra.js')]))
  assert.throws(()=>uploadBuild.validateFiles([file('index.html',25*MB+1)]))
})
test('rejects private, duplicate and unsafe paths',()=>{
  for(const path of ['../x.js','/x.js','a/.env','CON.js','secrets.json','app.html','foo.zip','package.json','audio/../x.js','index.html']){
    assert.throws(()=>uploadBuild.validateFiles([file('index.html'),file(path)]))
  }
  assert.throws(()=>uploadBuild.validateFiles([file('index.html'),file('X.js'),file('x.js')]))
  assert.throws(()=>uploadBuild.validateFiles([file('game.js')]))
})
test('Connect detects standalone and injected Play',async()=>{
  const original=globalThis.window
  try{
    const frame=globalThis.window={}
    frame.parent=frame
    assert.equal(await connect(),null)
    frame.parent={}
    assert.throws(()=>connect())
    frame.VeVerse={ready:Promise.resolve('play')}
    assert.equal(await connect(),'play')
  }finally{
    if(original===undefined)delete globalThis.window
    else globalThis.window=original
  }
})
const source=readFileSync(new URL('../sdk/bridge.js',import.meta.url),'utf8')
function seat(){
  const out=[],frame={}
  let port
  class Channel{
    port1={postMessage:v=>out.push(v),close:()=>{this.closed=true}}
    port2={deliver:data=>this.port1.onmessage({data})}
  }
  const parent={postMessage:(type,target,ports)=>{
    assert.equal(type,'veverse.play.v1')
    assert.equal(ports.length,1)
    port=ports[0]
  }}
  Function('window','parent','MessageChannel',source)(frame,parent,Channel)
  return {vv:frame.VeVerse,out,send:port.deliver}
}
test('host handoff, snapshots and turn index',async()=>{
  const {vv,out,send}=seat()
  assert.equal(vv.setShared({}),false)
  const p={me:'b',host:'a',moves:[{by:'a',value:1}]}
  send(p)
  assert.equal(await vv.ready,vv)
  let count=0
  const stop=vv.onParty(()=>count++)
  assert.equal(vv.requestPortal(),false)
  vv.move(2)
  assert.deepEqual(out.shift(),{type:'move',index:1,value:2})
  send({...p,host:'b'})
  assert.equal(vv.setShared(42),true)
  assert.deepEqual(out.shift(),{type:'shared',value:42})
  stop()
  send(p)
  assert.equal(count,2)
  vv.close()
})
test('events and out-of-order saves never overwrite the party',async()=>{
  const {vv,out,send}=seat()
  const party={me:'a',host:'a',moves:[]}
  send(party)
  let hits=0
  const off=vv.onEvent(()=>hits++)
  send({type:'event',name:'boost'})
  off()
  send({type:'event',name:'boost'})
  assert.equal(hits,1)
  const one=vv.storage.get('best'),two=vv.storage.set('bad',123)
  send({type:'save',id:out[1].id,error:'No space'})
  send({type:'save',id:out[0].id,value:7})
  await assert.rejects(two,/No space/)
  assert.equal(await one,7)
  assert.equal(vv.party,party)
  vv.close()
})

test('cosmetic updates expose only the selected look, store never spends',async()=>{
  const {vv,out,send}=seat()
  const p={me:'a',host:'a',players:[{id:'a',look:{}}]}
  send(p)
  assert.deepEqual(await vv.inventory.equipped(),{})
  const seen=[]
  const stop=vv.inventory.onChange(v=>seen.push(v.id))
  const look={id:'solar-flare',primaryColor:'#ffa012',accentColor:'#123456',trail:'#ffffff'}
  send({...p,players:[{id:'a',look}]})
  send({...p,players:[{id:'a',look}]})
  assert.deepEqual(await vv.inventory.equipped(),look)
  assert.ok(Object.isFrozen(await vv.inventory.equipped()))
  vv.store.open('solar-flare')
  assert.deepEqual(out,[{type:'store',item:'solar-flare'}])
  assert.deepEqual(Object.keys(vv.store),['open'])
  assert.deepEqual(Object.keys(vv.inventory),['equipped','onChange'])
  assert.equal(vv.balance,undefined)
  send(p)
  stop()
  assert.deepEqual(seen,[undefined,'solar-flare',undefined])
  vv.close()
})

test('public listing requires owner approval and a pinned version, sends no game build',async()=>{
  const {makePublic}=await import('../sdk/visibility.js')
  const orig=globalThis.fetch, key='b'.repeat(64), id='a'.repeat(32)
  let calls=0
  globalThis.fetch=async (path,options)=>{
    calls++
    assert.equal(path,'https://play.veverse.com/api/v1/games/'+id+'/list')
    assert.equal(options.headers.Authorization,'Bearer '+key)
    assert.equal(options.method,'POST')
    assert.equal(options.redirect,'error')
    assert.deepEqual(JSON.parse(options.body),{version:7,terms:'2026-12-17',confirm:true})
    return Response.json({listed:true,version:7,gameExpires:null,changed:true})
  }
  try{
    const a={version:7,terms:'2026-12-17'}
    await assert.rejects(makePublic(id,key,a))
    await assert.rejects(makePublic(id,key,{...a,confirm:true,version:0}))
    assert.equal(calls,0)
    assert.equal((await makePublic(id,key,{...a,confirm:true})).version,7)
    assert.equal(calls,1)
  }finally{globalThis.fetch=orig}
})

test('validate the starter without a network or build service',async()=>{
 const {validateBuild}=await import('../cli/build.mjs')
 const {fileURLToPath}=await import('node:url')
 const example=new URL('../examples/relay.html',import.meta.url)
 const result=await validateBuild(fileURLToPath(example))
 assert.deepEqual(result,{files:1,bytes:readFileSync(example).byteLength})
 await assert.rejects(validateBuild(fileURLToPath(new URL('../examples/',import.meta.url))),/Unsupported|index.html/)
})

test('preview serves the chosen HTML on an allocated loopback port',async()=>{
 const {preview}=await import('../preview.mjs')
 const {once}=await import('node:events')
 const server=preview('Hello',{port:0,quiet:true})
 try{
  await once(server,'listening')
  const {address,port}=server.address()
  assert.equal(address,'127.0.0.1')
  const response=await fetch('http://127.0.0.1:'+port+'/game.json')
  assert.equal((await response.json()).game,'Hello')
 }finally{server.close()}
})

test('shared worlds retain the game ID, release seats and gate live joins on the latest host snapshot',async()=>{
 const {setWorldCheckpoint}=await import('../sdk/worlds.js')
 const {vv,send,out}=seat()
 const p={me:'a',host:'a',world:'a'.repeat(32),sharedWorld:true,solo:false,moves:[],players:[{id:'a'},{id:'old',free:true,state:null}]}
 send(p)
 await vv.ready
 assert.equal(vv.party.sharedWorld,true)
 assert.equal(vv.party.players[1].free,true)
 assert.equal(vv.party.world,p.world)
 assert.equal(setWorldCheckpoint(vv,{lap:8},{open:true}),true)
 assert.deepEqual(out.shift(),{type:'shared',value:{lap:8,open:true}})
 assert.equal(setWorldCheckpoint(vv,{lap:9,open:true}),true)
 assert.equal(out.shift().value.open,false)
 assert.throws(()=>setWorldCheckpoint(vv,{track:'🌸'.repeat(650)}),RangeError)
 for(const diff of [{solo:true},{sharedWorld:false},{host:'b'},{moves:[{by:'a',value:1}]}]){
   send({...p,...diff})
   assert.equal(setWorldCheckpoint(vv,{},{open:true}),false)
 }
 assert.equal(out.length,0)
 vv.close()
})

test('trusted helpers read public counts and make only the requested rooms',async t=>{
 const {worldURL,lookWorld,createRoom}=await import('../sdk/worlds.js')
 const game='1'.repeat(32),root='https://play.veverse.com'
 const summary={world:game,title:'Games',count:7,sharedWorld:true,listed:true}
 const invite=root+'/r/'+'2'.repeat(32)
 const requests=[]
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 globalThis.fetch=async(url,opts)=>{
   assert.equal(opts.redirect,'error')
   assert.equal(opts.credentials,'omit')
   assert.equal(opts.method,'POST')
   assert.equal(opts.headers['Content-Type'],'application/json')
   assert.ok(url.startsWith(root+'/api/v1/games/'+game+'/'))
   requests.push([url.split('/').pop(),JSON.parse(opts.body)])
   return Response.json(url.endsWith('/world')?{...summary,extra:'unused'}:{invite,title:'Games'})
 }
 assert.equal(worldURL(game),root+'/w/'+game)
 assert.throws(()=>worldURL(game+'?key=123'),TypeError)
 await assert.rejects(lookWorld('bad-id'),TypeError)
 await assert.rejects(createRoom(game,{solo:'yes'}),TypeError)
 await assert.rejects(createRoom(game,{op:'join'}),TypeError)
 assert.equal(requests.length,0)
 assert.deepEqual(await lookWorld(game),summary)
 assert.equal((await createRoom(game)).invite,invite)
 assert.equal((await createRoom(game,{solo:true})).invite,invite)
 assert.deepEqual(requests,[['world',{op:'look'}],['rooms',{}],['rooms',{solo:true}]])
})
