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
 const summary={world:game,title:'Games',count:7,sharedWorld:true,listed:true,capacity:4,minPlayers:2,maxPlayers:4,worldCapacity:4,customRules:false}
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

const duel={minPlayers:2,maxPlayers:2,privateMinPlayers:2,privateMaxPlayers:4,allowSolo:true,matchmaking:true}
test('lookWorld keeps waiting players separate from attendance and validates optional fields',async t=>{
 const {lookWorld}=await import('../sdk/worlds.js')
 const world='a'.repeat(32)
 const summary={world,title:'Duel',count:5,listed:true,sharedWorld:true,capacity:2,worldCapacity:2,customRules:true,...duel}
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 function lookup(data){
  globalThis.fetch=async()=>Response.json({...data,extra:'omit'})
  return lookWorld(world)
 }
 for(const waitingPlayers of [0,1,5]){
  const data={...summary,waitingPlayers}
  assert.deepEqual(await lookup(data),data)
 }
 for(const waitingPlayers of [-1,1.5,null,'1',Number.MAX_SAFE_INTEGER+1])
  await assert.rejects(lookup({...summary,waitingPlayers}),/Invalid public world/)
 for(const extra of [{allowSolo:'yes'},{matchmaking:1},{privateMaxPlayers:undefined},{privateMinPlayers:5},{maxPlayers:4}])
  await assert.rejects(lookup({...summary,...extra}))
})

test('only public players can ask to travel, menus never overwrite the party or force travel',async()=>{
 const {vv,send,out}=seat()
 const game='a'.repeat(32),seen=[]
 const unsubscribe=vv.onPortal(open=>seen.push(open))
 assert.deepEqual(out.shift(),{type:'portalWatch'})
 assert.equal(vv.requestPortal(),false)
 const p={me:'b',host:'a',sharedWorld:false,capacity:16,minPlayers:2,customRules:true,companions:['c']}
 send(p)
 assert.equal(vv.requestPortal(),false)
 send({...p,host:'b'})
 assert.equal(vv.requestPortal(game),false)
 const shared={...p,sharedWorld:true,allowSolo:true,matchmaking:true,capacity:2}
 send(shared)
 for(const bad of [null,123,{},game.toUpperCase(),game+'?test',game.slice(1)])assert.equal(vv.requestPortal(bad),false)
 assert.deepEqual(out,[])
 assert.equal(vv.requestPortal(),true)
 assert.equal(vv.requestPortal(game),true)
 assert.deepEqual(out,[{type:'portal',gameId:undefined},{type:'portal',gameId:game}])
 send({type:'portal',open:true})
 send({type:'portal',open:false})
 unsubscribe()
 send({type:'portal',open:true})
 assert.deepEqual(seen,[true,false])
 assert.equal(vv.party,shared)
 assert.equal(vv.party.allowSolo,true)
 assert.equal(vv.party.matchmaking,true)
 assert.deepEqual(vv.party.companions,['c'])
 vv.close()
})

test('setGameRules uses only a pinned version and the owner header, rejecting mixed and invalid changes locally',async t=>{
 const {setGameRules}=await import('../sdk/worlds.js')
 const key='b'.repeat(64),id='c'.repeat(32),writes=[]
 const original=globalThis.fetch
 t.after(()=>{globalThis.fetch=original})
 globalThis.fetch=async(url,opts)=>{
   const body=JSON.parse(opts.body)
   assert.equal(url,'https://play.veverse.com/api/v1/games/'+id+'/rules')
   assert.equal(opts.method,'POST')
   assert.equal(opts.credentials,'omit')
   assert.equal(opts.redirect,'error')
   assert.equal(opts.headers.Authorization,'Bearer '+key)
   assert.ok(!opts.body.includes(key))
   writes.push(body)
   const limits=body.reset?{minPlayers:2,maxPlayers:4}:body
   return Response.json({version:7,...limits,worldCapacity:limits.maxPlayers,customRules:!body.reset,extra:'omit'})
 }
 const set=change=>setGameRules(id,key,change)
 const valid={version:7,minPlayers:1,maxPlayers:64}
 for(const invalid of [null,{},[],{...valid,version:0},{...valid,maxPlayers:65},{...valid,minPlayers:0},
   {...valid,minPlayers:2.5},{...valid,minPlayers:3,maxPlayers:2},{...valid,reset:true},{...valid,other:1},
   {version:7,reset:false},{version:7,minPlayers:1},{version:7,maxPlayers:64},
   {version:7,reset:true,matchmaking:false},{...valid,allowSolo:1},{...valid,matchmaking:'true'},
   {...valid,matchmaking:true},{...valid,minPlayers:2,matchmaking:true},{...valid,maxPlayers:1,matchmaking:true},
   {...valid,privateMinPlayers:2},{...valid,privateMaxPlayers:2},{...valid,privateMinPlayers:0,privateMaxPlayers:2},
   {...valid,privateMinPlayers:2,privateMaxPlayers:65},{...valid,privateMinPlayers:4,privateMaxPlayers:2},
   {...valid,privateMinPlayers:1.5,privateMaxPlayers:2}])await assert.rejects(set(invalid))
 await assert.rejects(setGameRules('bad',key,valid))
 await assert.rejects(setGameRules(id,'bad',valid))
 assert.deepEqual(writes,[])
 assert.deepEqual(await set(valid),{...valid,customRules:true,worldCapacity:64})
 assert.deepEqual(await set({version:7,reset:true}),{version:7,minPlayers:2,maxPlayers:4,customRules:false,worldCapacity:4})
 const quick={version:7,...duel}
 const custom={...valid,privateMinPlayers:1,privateMaxPlayers:64,allowSolo:false,matchmaking:false}
 assert.deepEqual(await set(quick),{...quick,customRules:true,worldCapacity:2})
 assert.deepEqual(await set(custom),{...custom,customRules:true,worldCapacity:64})
 assert.deepEqual(writes,[valid,{version:7,reset:true},quick,custom])
 for(const extra of [{matchmaking:false},{allowSolo:undefined},{privateMaxPlayers:3}]){
  globalThis.fetch=async()=>Response.json({...quick,customRules:true,worldCapacity:2,...extra})
  await assert.rejects(set(quick),/Could not confirm/)
 }
 globalThis.fetch=async()=>new Response('Never echo owner data',{status:409})
 await assert.rejects(set(valid),{message:'VeVerse Play returned HTTP 409.'})
})

test('the archive publisher rejects invalid limits before a file, credential or network access',async()=>{
 const {spawnSync}=await import('node:child_process')
 const {fileURLToPath}=await import('node:url')
 const cli=fileURLToPath(new URL('../cli/publish.mjs',import.meta.url))
 for(const args of [['sample.html','Title','--players=65-65'],['sample.html','Title','--players=8-2'],
   ['sample.html','Title','--players=2-3','--matchmaking'],['sample.html','Title','--players=1-1','--matchmaking'],
   ['sample.html','Title','--players=2-2','--private-players=8-2'],['sample.html','Title','--private-players=2-4'],
   ['sample.html','Title','--players=2-2','--no-solo','--allow-solo'],['sample.html','Title','--players=2-2','--players=3-3'],
   ['rules','c'.repeat(32),'--players=2-8'],['rules','c'.repeat(32),'--players=1-4','--reset-rules']]){
   const result=spawnSync(process.execPath,[cli,...args],{encoding:'utf8'})
   assert.notEqual(result.status,0)
   assert.match(result.stderr,/Error: Use .*?(?:--(?:private-)?players|rules)/)
 }
})

test('archive CLI creates, changes and resets Quick Match rules with a mocked publisher',async t=>{
 const {spawnSync}=await import('node:child_process')
 const {fileURLToPath}=await import('node:url')
 const {join}=await import('node:path')
 const {tmpdir}=await import('node:os')
 const {mkdtempSync,mkdirSync,writeFileSync,rmSync}=await import('node:fs')
 const home=mkdtempSync(join(tmpdir(),'veverse-sdk-'))
 t.after(()=>rmSync(home,{recursive:true,force:true}))
 const id='c'.repeat(32),key='b'.repeat(64)
 mkdirSync(join(home,'.veverse-play'))
 writeFileSync(join(home,'.veverse-play',id+'.key'),key)
 const cli=fileURLToPath(new URL('../cli/publish.mjs',import.meta.url))
 const sample=fileURLToPath(new URL('../examples/orbit.html',import.meta.url))
 function mockPublisher(){
  const id='c'.repeat(32),key='b'.repeat(64),api='https://play.veverse.com/api/v1'
  globalThis.fetch=async(url,options)=>{
   if(url===api+'/uploads')return Response.json({id,token:key})
   if(url===api+'/uploads/'+id+'/0')return Response.json({stored:true})
   const body=JSON.parse(options.body)
   if(url===api+'/games')return Response.json({rules:body.rules})
   if(url!==api+'/games/'+id+'/rules'||options.headers.Authorization!=='Bearer '+key)throw Error('Unexpected request')
   const limits=body.reset?{minPlayers:2,maxPlayers:4}:body
   return Response.json({version:body.version,...limits,customRules:!body.reset,worldCapacity:limits.maxPlayers})
  }
 }
 function run(...args){
  const preload='data:text/javascript,'+encodeURIComponent('('+mockPublisher.toString()+')()')
  const env={...process.env,HOME:home,USERPROFILE:home,VEVERSE_PLAY_REQUEST_KEY:undefined}
  const result=spawnSync(process.execPath,['--import',preload,cli,...args],{env,encoding:'utf8'})
  assert.ok(!(result.stdout+result.stderr).includes(key))
  assert.equal(result.status,0,result.stderr)
  return JSON.parse(result.stdout)
 }
 const flags=['--players=2-2','--private-players=2-4','--allow-solo','--matchmaking']
 assert.deepEqual(run(sample,'Duel','--accept-terms=2026-12-17',...flags),{rules:duel})
 const change=(...flags)=>run('rules',id,'--expect-version=7',...flags)
 assert.deepEqual(change(...flags),{version:7,...duel,worldCapacity:2,customRules:true})
 assert.deepEqual(change('--players=1-4','--no-solo'),{version:7,minPlayers:1,maxPlayers:4,allowSolo:false,worldCapacity:4,customRules:true})
 assert.deepEqual(change('--reset-rules'),{version:7,minPlayers:2,maxPlayers:4,worldCapacity:4,customRules:false})
})
