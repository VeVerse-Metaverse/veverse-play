import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, mkdir, writeFile, rm, symlink} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {deploy} from './deploy.mjs'

const id='c'.repeat(32), owner='a'.repeat(64), upload={id:'b'.repeat(32),token:'d'.repeat(64)}
const origin='https://play.veverse.com',api=origin+'/api/v1',game=api+'/games/'+id
const html='<h1>Example</h1>'
const repo={full_name:'example/game',fork:false,default_branch:'main'}
const receipt={game:origin+'/g/'+id,version:4,listed:false}
const terms='2026-12-17'

test('update the reviewed game only',async t=>{
  const work=await mkdtemp(join(tmpdir(),'vv-test-'))
  const original=globalThis.fetch
  t.after(async()=>{globalThis.fetch=original; await rm(work,{recursive:true,force:true})})
  const eventPath=join(work,'event.json')
  const event=async data=>writeFile(eventPath,JSON.stringify({repository:repo,...data}))
  await event({})
  await writeFile(join(work,'game.html'),html)
  const base={
    GITHUB_EVENT_NAME:'workflow_dispatch',GITHUB_WORKSPACE:work,GITHUB_EVENT_PATH:eventPath,
    GITHUB_REPOSITORY:repo.full_name,GITHUB_REF:'refs/heads/main',GITHUB_RUN_ATTEMPT:'1',GITHUB_SHA:'test',
    VV_TERMS:terms,VV_GAME_ID:id,VV_OWNER_KEY:owner,VV_BUILD_PATH:'game.html',VV_EXPECTED_VERSION:'3'
  }
  const push={GITHUB_EVENT_NAME:'push',VV_ALLOW_PUSH:'true',GITHUB_REF_PROTECTED:'true',VV_EXPECTED_VERSION:''}
  let calls=[],sizes=[],response=receipt,status=200
  globalThis.fetch=async (url,opt)=>{
    calls.push(url)
    assert.equal(opt.redirect,'error')
    if(url!==game+'/update')assert.ok(!JSON.stringify(opt.headers??{}).includes(owner))
    if(url===game){
      assert.equal(opt.method??'GET','GET')
      return Response.json({version:3,listed:false})
    }
    assert.equal(opt.method,'POST')
    if(url===api+'/uploads')return Response.json(upload)
    if(url.startsWith(api+'/uploads/'+upload.id+'/')){
      assert.equal(opt.headers.Authorization,'Bearer '+upload.token)
      sizes.push(opt.body.byteLength)
      return Response.json({stored:true})
    }
    assert.equal(url,game+'/update')
    assert.equal(opt.headers.Authorization,'Bearer '+owner)
    assert.deepEqual(JSON.parse(opt.body),{version:3,upload,terms})
    return Response.json(response,{status})
  }
  const run=async override=>{
    calls=[];sizes=[]
    return deploy({...base,...override})
  }
  await t.test('preserves URL and unlisted visibility',async()=>{
    assert.equal(await run({}),4)
    assert.deepEqual(calls,[game,api+'/uploads',api+'/uploads/'+upload.id+'/0',game+'/update'])
    assert.deepEqual(sizes,[html.length])
  })
  await t.test('guards run before any requests',async()=>{
    for(const invalid of [
      {GITHUB_EVENT_NAME:'pull_request'},{GITHUB_EVENT_NAME:'pull_request_target'},
      {GITHUB_REF:'refs/heads/feature'}, {VV_TERMS:''},{VV_TERMS:'true'},{VV_GAME_ID:'wrong'},
      {VV_OWNER_KEY:''},{VV_BUILD_PATH:'../game.html'},{VV_EXPECTED_VERSION:''},{VV_EXPECTED_VERSION:'3.0'},
      {...push,VV_ALLOW_PUSH:'false'},{...push,GITHUB_REF_PROTECTED:'false'}
    ]){
      await assert.rejects(run(invalid))
      assert.deepEqual(calls,[])
    }
    await event({repository:{...repo,fork:true}})
    await assert.rejects(run({}),/original game/)
    assert.deepEqual(calls,[])
    await event({})
  })
  await t.test('reject links through parent directories',async()=>{
    await mkdir(join(work,'source'))
    await writeFile(join(work,'source','app.html'),html)
    await symlink(join(work,'source'),join(work,'alias'),process.platform==='win32'?'junction':'dir')
    await assert.rejects(run({VV_BUILD_PATH:'alias/app.html'}),/links/)
    assert.deepEqual(calls,[])
  })
  await t.test('declines stale version, conflict and mismatched receipt',async()=>{
    await assert.rejects(run({VV_EXPECTED_VERSION:'2'}),/version changed/)
    assert.deepEqual(calls,[game])
    status=409
    await assert.rejects(run({}),/version changed/)
    assert.equal(calls.filter(x=>x===game+'/update').length,1)
    status=200
    response={...receipt,game:origin+'/g/'+'9'.repeat(32)}
    await assert.rejects(run({}),/receipt/)
    response={...receipt,listed:true}
    await assert.rejects(run({}),/receipt/)
    response=receipt
  })
  await t.test('never transfer a file containing the owner key',async()=>{
    await writeFile(join(work,'secret.html'),owner)
    await assert.rejects(run({VV_BUILD_PATH:'secret.html'}),/Owner key/)
    assert.deepEqual(sizes,[])
  })
  await t.test('protected branch opt-in and large individual assets',async()=>{
    await event({after:'test',forced:false,deleted:false})
    await mkdir(join(work,'dist'))
    await writeFile(join(work,'dist','index.html'),html)
    const bytes=26*1024*1024
    await writeFile(join(work,'dist','model.bin'),Buffer.alloc(bytes,5))
    assert.equal(await run({...push,VV_BUILD_PATH:'dist/'}),4)
    assert.deepEqual(sizes,[html.length,bytes])
    await assert.rejects(run({...push,GITHUB_RUN_ATTEMPT:'2'}),/retry/)
    assert.deepEqual(calls,[])
    await event({after:'test',forced:true})
    await assert.rejects(run(push),/ordinary/)
    assert.deepEqual(calls,[])
  })
})
