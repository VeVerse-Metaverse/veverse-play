// npm test from cli-package. Test the exact npm tarballs without reaching a registry or a game API.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,mkdtempSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs'
import {join,dirname,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'

const cli=dirname(fileURLToPath(import.meta.url))
const sdk=existsSync(join(cli,'../preview.mjs'))?resolve(cli,'..'):resolve(cli,'../sdk')
const name='@veverse-play/cli'
const id='a'.repeat(32),key='b'.repeat(64),retry='c'.repeat(32)
const terms='--accept-terms=2026-12-17'
const mock=String.raw`
import assert from 'node:assert/strict'
const root='https://play.veverse.com/api/v1',id='a'.repeat(32),key='b'.repeat(64)
globalThis.fetch=async(url,opt={})=>{
 if(url===root+'/games/'+id&&!opt.method)return Response.json({version:2,revision:3,listed:false,title:'QA'})
 if(process.env.MODE==='stale')throw Error('Stale review reached upload')
 assert.equal(opt.method,'POST')
 if(url===root+'/uploads')return Response.json({id,token:key})
 if(url===root+'/uploads/'+id+'/0')return Response.json({stored:true})
 const data=JSON.parse(opt.body)
 if(url===root+'/games'){
  assert.equal(opt.headers['Idempotency-Key'],'c'.repeat(32))
  assert.equal(data.listed,false)
  return Response.json({ownerKey:key,game:'https://play.veverse.com/g/'+id,version:1,listed:false})
 }
 assert.equal(opt.headers.Authorization,'Bearer '+key)
 assert.equal(data.version,2)
 if(url===root+'/games/'+id+'/list')return Response.json({listed:true,version:2,changed:true})
 if(url===root+'/games/'+id+'/update')return Response.json({version:3})
 throw Error('Unexpected request')
}
`
test('fresh offline install, local tools, guarded writes and mocked publication',()=>{
 const cwd=mkdtempSync(join(tmpdir(),'veverse-cli-'))
 try{
  assert.ok(process.env.npm_execpath,'Run npm test in cli-package')
  function run(args,ok=true,mode=''){
   const {status,stderr,stdout}=spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:45000,stdio:['ignore','pipe','pipe'],
     env:{...process.env,HOME:cwd,USERPROFILE:cwd,VEVERSE_PLAY_REQUEST_KEY:retry,MODE:mode}})
   assert.ok(!(stdout+stderr).includes(key)&&!(stdout+stderr).includes(retry))
   if(ok)assert.equal(status,0,stderr)
   else assert.notEqual(status,0)
   return ok?stdout:stderr
  }
  const npm=(...a)=>run([process.env.npm_execpath,'--offline','--ignore-scripts','--no-audit','--no-fund',...a])
  const tarballs=[sdk,cli].map(dir=>{
   const [{files,filename}]=JSON.parse(npm('pack',dir,'--json'))
   const manifest=JSON.parse(readFileSync(join(dir,'package.json')))
   assert.deepEqual(files.map(f=>f.path).sort(),[...manifest.files,'package.json'].sort())
   return join(cwd,filename)
  })
  writeFileSync(join(cwd,'package.json'),'{"private":true}')
  npm('install','--no-save',...tarballs)
  assert.match(npm('exec','--','veverse-play','--help'),/Build with AI/)
  writeFileSync(join(cwd,'mock.mjs'),mock)
  const cmd=(args,...rest)=>run(['--import','./mock.mjs',join(cwd,'node_modules',name,'cli.mjs'),...args],...rest)
  assert.match(cmd(['--version']),/^0\.4\.0/)
  cmd(['init','game.html','--template','orbit'])
  assert.match(cmd(['init','game.html'],false),/already exists/)
  cmd(['template','relay','other.html'])
  assert.notEqual(readFileSync(join(cwd,'game.html'),'utf8'),readFileSync(join(cwd,'other.html'),'utf8'))
  assert.equal(JSON.parse(cmd(['validate','game.html'])).files,1)
  mkdirSync(join(cwd,'dist'))
  writeFileSync(join(cwd,'dist','index.html'),'   ')
  assert.match(cmd(['validate','dist'],false),/Empty/)
  writeFileSync(join(cwd,'dist','index.html'),'<h1>Hello</h1>')
  writeFileSync(join(cwd,'dist','.env'),'excluded')
  assert.match(cmd(['validate','dist'],false),/clean distribution/)
  assert.match(cmd(['publish','game.html','Title','--unlisted'],false),/explicit agreement/)
  assert.match(cmd(['publish','game.html','Title',terms],false),/--public/)
  assert.match(cmd(['publish','game.html','Title','--public','--unlisted',terms],false),/Choose/)
  assert.equal(JSON.parse(cmd(['publish','game.html','Title','--unlisted',terms])).listed,false)
  assert.ok(readFileSync(join(cwd,'.veverse-play',id+'.key'),'utf8')===key)
  assert.match(cmd(['update',id,'game.html','--expect-version=1',terms],false,'stale'),/version changed/)
  assert.equal(JSON.parse(cmd(['update',id,'game.html','--expect-version=2',terms])).version,3)
  writeFileSync(join(cwd,'page.json'),'{"about":"Test"}')
  assert.match(cmd(['media',id,'page.json','--expect-version=2','--expect-revision=1',terms],false,'stale'),/revision changed/)
  assert.match(cmd(['make-public',id,terms],false),/--confirm-public/)
  assert.match(cmd(['make-public',id,terms,'--confirm-public','--expect-version=1'],false,'stale'),/version changed/)
  assert.equal(JSON.parse(cmd(['make-public',id,terms,'--confirm-public','--expect-version=2'])).listed,true)
  assert.match(cmd(['unlist',id],false),/--confirm-unlist/)
 }finally{
  rmSync(cwd,{recursive:true,force:true})
 }
})
