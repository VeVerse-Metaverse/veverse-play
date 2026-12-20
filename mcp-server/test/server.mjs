import test from 'node:test'
import assert from 'node:assert/strict'
import {Client} from '@modelcontextprotocol/sdk/client/index.js'
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js'
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js'
import {ElicitRequestSchema} from '@modelcontextprotocol/sdk/types.js'
import {mkdtemp,mkdir,writeFile,readFile,rm,link,readdir} from 'node:fs/promises'
import {join,resolve} from 'node:path'
import {tools} from '../lib/tools.mjs'
import {gameURL,publisher} from '../lib/publish.mjs'
import {Approvals} from '../lib/approve.mjs'
import manifest from '../package.json' with {type:'json'}

const identity={name:'veverse-local-test',version:'0.1'}
const gameId='a'.repeat(32),game=gameURL(gameId),invite='https://play.veverse.com/r/'+'b'.repeat(32)
const ownerKey='c'.repeat(64)
const quick={minPlayers:2,maxPlayers:2,privateMinPlayers:2,privateMaxPlayers:4,allowSolo:true,matchmaking:true}
const call=(c,name,args={})=>c.callTool({name,arguments:args})
async function fixture(t){
  const project=await mkdtemp(resolve('.test-'))
  t.after(()=>rm(project,{recursive:true,force:true}))
  const home=join(project,'keys')
  await mkdir(home)
  await mkdir(join(project,'dist'))
  await writeFile(join(home,gameId+'.key'),ownerKey)
  await writeFile(join(project,'dist','index.html'),'<script>window.VeVerse</script>')
  await writeFile(join(project,'shot.jpg'),Buffer.from([0xff,0xd8,0xff,...Buffer.alloc(32),0xff,0xd9]))
  await writeFile(join(project,'page.json'),JSON.stringify({cover:'shot.jpg'}))
  await writeFile(join(project,'escape.json'),JSON.stringify({cover:'../other.jpg'}))
  await writeFile(join(project,'unsafe.html'),'<script>var ownerKey="'+ownerKey+'"</script>')
  await link(join(project,'unsafe.html'),join(project,'linked.html'))
  return {project,home}
}
test('stdio initialization, tool schemas, template, validation, two-seat preview and shutdown',async t=>{
  const project=resolve('vendor')
  const server=process.env.TEST_MCP_PATH||resolve('index.mjs')
  const client=new Client(identity)
  const transport=new StdioClientTransport({command:process.execPath,args:[server,'--project',project]})
  await client.connect(transport)
  t.after(()=>client.close())
  const {tools}=await client.listTools()
  assert.equal(client.getServerVersion().version,manifest.version)
  assert.equal(tools.length,14)
  assert.equal(tools.find(t=>t.name==='look_world').annotations.readOnlyHint,true)
  assert.equal(tools.find(t=>t.name==='set_game_rules').annotations.readOnlyHint,false)
  for(const tool of tools){
    assert.equal(tool.inputSchema.type,'object')
    assert.equal(tool.inputSchema.additionalProperties,false)
    assert.ok(!JSON.stringify(tool.inputSchema).includes('ownerKey'))
  }
  const template=(await call(client,'get_game_template',{template:'orbit'})).structuredContent
  assert.match(template.html,/VeVerse/)
  const path='examples/relay.html'
  assert.equal((await call(client,'validate_game',{path})).structuredContent.valid,true)
  const {url}= (await call(client,'preview_game',{path})).structuredContent
  assert.match(url,/^http:\/\/127\.0\.0\.1:\d+\/$/)
  const preview=await (await fetch(url)).text()
  assert.match(preview,/selected>2/)
  assert.match(preview,/Shared world/)
  const {game,bridge}=await (await fetch(url+'game.json')).json()
  assert.match(game,/VeVerse/)
  assert.match(bridge,/requestPortal/)
  assert.equal((await fetch(url+'.env')).status,404)
  assert.equal((await call(client,'stop_preview')).structuredContent.stopped,true)
  await assert.rejects(fetch(url))
})
test('look_world reads public attendance anonymously and never requests a seat',async t=>{
  const data={world:gameId,title:'Orbit',listed:true,sharedWorld:true,count:5,waitingPlayers:2,capacity:2,worldCapacity:2,customRules:true,...quick}
  const requests=[]
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    requests.push({url,...options})
    return Response.json({...data,ownerKey,invite,players:[{token:ownerKey}]})
  })
  const {app,cleanup}=tools()
  const c=new Client(identity)
  const [a,b]=InMemoryTransport.createLinkedPair()
  await app.connect(a)
  await c.connect(b)
  t.after(async()=>{cleanup();await c.close()})
  const look=()=>call(c,'look_world',{gameId})
  const r=await look()
  assert.deepEqual(r.structuredContent,{...data,worldUrl:'https://play.veverse.com/w/'+gameId})
  assert(!JSON.stringify(r).includes(ownerKey))
  assert.equal(requests.length,1)
  const request=requests[0]
  assert.equal(request.url,'https://play.veverse.com/api/v1/games/'+gameId+'/world')
  assert.equal(request.method,'POST')
  assert.deepEqual(JSON.parse(request.body),{op:'look'})
  assert.equal(request.credentials,'omit')
  assert.equal(request.redirect,'error')
  assert.deepEqual(request.headers,{'Content-Type':'application/json'})
  data.waitingPlayers=0
  assert.equal((await look()).structuredContent.waitingPlayers,0)
  delete data.waitingPlayers
  assert(!('waitingPlayers' in (await look()).structuredContent))
  data.listed=false
  assert((await look()).isError)
  const before=requests.length
  assert((await call(c,'look_world',{gameId,op:'join'})).isError)
  assert((await call(c,'look_world',{gameId:'invalid'})).isError)
  assert.equal(requests.length,before)
})
test('MCP form approval, pinned versions, private credentials, immutable files, repeat publishing and network tools',async t=>{
  const {project,home}=await fixture(t)
  let accepted=false
  const calls=[],rooms=[]
  const data={id:gameId,listed:true,title:'Orbit',version:5,stats:{active:3},revision:6,ownerKey,sharedPlayers:3,waitingPlayers:1,...quick}
  async function network(path,post,body){
    if(path==='discover')return {games:[data]}
    if(path==='discover/'+gameId)return {game:data}
    if(path==='jam')return {rounds:[],open:0,prizes:[5000],ownerKey}
    assert.equal(path,'games/'+gameId+'/rooms');assert.equal(post,true)
    rooms.push(body)
    return {game,invite,ownerKey}
  }
  async function execute(args,key){
    calls.push(args)
    if(key){
      assert.equal(key.length,64)
      assert.equal(await readFile(join(args[0],'index.html'),'utf8'),'<script>window.VeVerse</script>')
    }
    return {game,version:5,revision:6,invite,ownerKey}
  }
  const write=publisher({home,execute,network})
  const {app,cleanup}=tools({project,network,write})
  const c=new Client(identity,{capabilities:{elicitation:{form:{}}}})
  c.setRequestHandler(ElicitRequestSchema,async req=>{
    if(accepted&&req.params.message.includes('New Game'))await writeFile(join(project,'dist','index.html'),'Changed')
    return accepted?{action:'accept',content:{approved:true}}:{action:'decline'}
  })
  const [a,b]=InMemoryTransport.createLinkedPair()
  await app.connect(a)
  await c.connect(b)
  t.after(async()=>{cleanup();await c.close()})
  async function result(name,args={}){
    const r=await call(c,name,args)
    assert(!JSON.stringify(r).includes(ownerKey))
    assert(!r.isError,JSON.stringify(r))
    return r.structuredContent
  }
  const catalog=await result('discover_games',{query:'orbit'})
  assert.equal(catalog.total,1)
  assert.equal(catalog.games[0].sharedPlayers,3)
  assert.equal(catalog.games[0].waitingPlayers,1)
  assert.equal(catalog.games[0].matchmaking,true)
  const stats=await result('get_game_stats',{gameId})
  assert.equal(stats.revision,6)
  assert.equal(stats.waitingPlayers,1)
  data.listed=false
  const hidden=await result('get_game_stats',{gameId})
  assert.equal(hidden.stats,null)
  for(const field of ['worldUrl','sharedPlayers','waitingPlayers'])assert(!(field in hidden))
  data.listed=true
  assert.equal((await result('get_weekly_jam')).open,0)
  for(const path of ['../x.html','./.key','.secret','dist/../x.html','C:/x.html','linked.html','unsafe.html'])assert((await call(c,'validate_game',{path})).isError)
  const create={title:'New Game',path:'dist',visibility:'unlisted'}
  assert((await call(c,'publish_game',create)).isError)
  assert((await call(c,'create_room',{gameId})).isError)
  assert.equal(rooms.length,0)
  assert.equal(calls.length,0)
  accepted=true
  assert.equal((await result('publish_game',{...create,title:'Orbit'})).status,'title_in_use')
  assert.equal((await result('publish_game',create)).game,game)
  assert.equal(calls[0].at(-1),'--unlisted')
  assert.equal((await result('publish_game',{...create,title:'NEW   GAME'})).status,'already_created')
  assert.equal(calls.length,1)
  const version=5
  await result('update_game',{path:'dist',gameId,version})
  await result('make_public',{gameId,version})
  assert((await call(c,'upload_game_media',{gameId,version,path:'escape.json',revision:6})).isError)
  await result('upload_game_media',{gameId,version,path:'page.json',revision:6})
  assert.deepEqual(calls.slice(1).map(args=>args[0]),['update','make-public','media'])
  assert(calls.slice(1).every(args=>args.includes('--expect-version=5')))
  assert(calls[3].includes('--expect-revision=6'))
  assert.equal((await result('create_room',{gameId})).invite,invite)
  assert.equal((await result('create_room',{gameId,solo:true})).invite,invite)
  assert.deepEqual(rooms,[{},{solo:true}])
  const dir=join(home,'mcp-receipts')
  for(const file of await readdir(dir)){
    const receipt=await readFile(join(dir,file),'utf8')
    assert(!receipt.includes(ownerKey) && !receipt.includes(invite))
  }
})
test('player rules require valid limits, the local owner key for edits, approval and a pinned build',async t=>{
  const {project,home}=await fixture(t)
  let approved=false
  const calls=[],reviews=[]
  const network=async()=>({games:[]})
  async function execute(args){
    calls.push(args)
    if(args[0]!=='rules')return {game,invite,ownerKey}
    if(args.includes('--expect-version=4'))throw Error('Stale version '+ownerKey)
    return {version:5,minPlayers:2,maxPlayers:4,worldCapacity:4,customRules:!args.includes('--reset-rules'),allowSolo:false,ownerKey}
  }
  const {app,cleanup}=tools({project,network,write:publisher({home,network,execute})})
  const c=new Client(identity,{capabilities:{elicitation:{form:{}}}})
  c.setRequestHandler(ElicitRequestSchema,async req=>{
    reviews.push(req.params.message)
    return approved?{action:'accept',content:{approved:true}}:{action:'decline'}
  })
  const [a,b]=InMemoryTransport.createLinkedPair()
  await app.connect(a)
  await c.connect(b)
  t.after(async()=>{cleanup();await c.close()})
  const update=(rules,overrides)=>call(c,'set_game_rules',{gameId,version:5,rules,...overrides})
  const create=rules=>call(c,'publish_game',{title:'Doubles',path:'dist',visibility:'unlisted',rules})
  for(const rules of [{...quick,maxPlayers:65},{...quick,minPlayers:0},{...quick,maxPlayers:1},{...quick,minPlayers:1.5},
      {...quick,privateMaxPlayers:1},{minPlayers:2,maxPlayers:4,privateMinPlayers:2},{...quick,maxPlayers:4},
      {...quick,minPlayers:1,maxPlayers:1},{...quick,ownerKey},{...quick,reset:true},{reset:false}]){
    assert((await update(rules)).isError)
    assert((await create(rules)).isError)
  }
  assert((await create({reset:true})).isError)
  assert((await update(quick,{version:0})).isError)
  assert((await update(quick,{gameId:'d'.repeat(32)})).isError)
  assert.equal(reviews.length,0)
  assert((await update(quick)).isError)
  assert((await create(quick)).isError)
  assert.equal(calls.length,0)
  assert.equal(reviews.length,2)
  assert(reviews.every(message=>message.includes('"matchmaking":true') && !message.includes(ownerKey)))
  approved=true
  assert.equal((await create(quick)).structuredContent.game,game)
  assert.deepEqual(calls[0].slice(3),['--players=2-2','--private-players=2-4','--allow-solo','--matchmaking','--unlisted'])
  const change=await update({minPlayers:2,maxPlayers:4,allowSolo:false})
  assert.equal(change.structuredContent.allowSolo,false)
  assert.equal(change.structuredContent.gameId,gameId)
  assert(!JSON.stringify(change).includes(ownerKey))
  assert.deepEqual(calls[1],['rules',gameId,'--expect-version=5','--players=2-4','--no-solo'])
  assert.equal((await update({reset:true})).structuredContent.customRules,false)
  assert.deepEqual(calls[2],['rules',gameId,'--expect-version=5','--reset-rules'])
  const stale=await update(quick,{version:4})
  assert(stale.isError)
  assert(!JSON.stringify(stale).includes(ownerKey))
  assert.equal(calls.length,4)
})
test('loopback fallback validates origin, binds to exact digest, requires a check and consumes approval once',async t=>{
  const reviews=new Approvals()
  t.after(()=>reviews.close())
  const server={getClientCapabilities:()=>({})}
  const review=digest=>reviews.ask(server,'publish_game',{title:'A <b>test</b>',visibility:'public'},{digest,size:20,files:['index.html']})
  const approve=async url=>{
    const page=await (await fetch(url)).text()
    assert(!page.includes('<b>test</b>'))
    const csrf=page.match(/name="csrf" value="(\w+)"/)[1]
    const send=(origin,agree)=>fetch(url,{method:'POST',headers:{origin},body:new URLSearchParams({csrf,agree})})
    const origin=new URL(url).origin
    assert.equal((await send('https://example.com','yes')).status,403)
    assert.equal((await send(origin,'no')).status,403)
    assert.equal((await send(origin,'yes')).status,200)
  }
  await approve((await review('a')).reviewUrl)
  const b=await review('b')
  assert.equal(b.status,'approval_required')
  await approve(b.reviewUrl)
  assert.equal(await review('b'),null)
  assert.equal((await review('b')).status,'approval_required')
})
test('create attempt with unknown outcome blocks future writes for the title',async t=>{
  const {home}=await fixture(t)
  let tries=0
  const write=publisher({home,network:async()=>({games:[]}),execute:async()=>{tries++;throw Error('Simulated service interruption')}})
  const run=()=>write('publish_game',{title:'New Game',visibility:'public'},{digest:'test',entries:new Map()},async()=>null)
  await assert.rejects(run,/Automatic retries are blocked/)
  await assert.rejects(run,/uncertain/)
  assert.equal(tries,1)
})
