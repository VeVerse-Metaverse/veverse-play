#!/usr/bin/env node
import {readFile,writeFile} from 'node:fs/promises'
import {readBuild,validateBuild} from '@veverse-play/sdk/build'
import {preview} from '@veverse-play/sdk/preview'
import {fileURLToPath} from 'node:url'

const usage = [
 'VeVerse Play · Build with AI. Play together.',
 'Run with npx @veverse-play/cli or install the veverse-play command.',
 '',
 '  init [game.html] [--template relay|orbit]',
 '  template [relay|orbit] [game.html]',
 '  validate FILE_OR_DIRECTORY',
 '  preview [game.html] [--port 4173]',
 '  publish FILE_OR_DIRECTORY "Title" ["Description"] [--unlisted|--public] [--media=page.json] [player options]',
 '  rules GAME_ID --expect-version=N (player options | --reset-rules)',
 '  update GAME_ID FILE_OR_DIRECTORY [--media=page.json]',
 '  media GAME_ID page.json',
 '  make-public GAME_ID',
 '  rollback GAME_ID',
 '  unlist GAME_ID [--confirm-unlist]',
 '',
 'Player options for publish and rules',
 '  --players=MIN-MAX [--private-players=MIN-MAX] [--allow-solo|--no-solo] [--matchmaking]',
 '  Use 1 to 64 players. Quick Match requires a fixed public size of at least two.',
 '  The rules command replaces all player settings. Use --reset-rules to restore defaults.',
 '',
 'Local preview supports self-contained HTML. Publish and validate accept folders and ZIPs too.',
 'New games are public by default. Choose --unlisted to test. Reuse GAME_ID for edits.',
 'Pin an edit with --expect-version=N and a media revision with --expect-revision=N.',
 'Read https://play.veverse.com/terms before authorizing a release.',
 'For automation see https://play.veverse.com/guide.'
].join('\n')

const [, ,command,...args]=process.argv
const edits=['update','media','rules','make-public','list','rollback','unlist']

function option(name,fallback){
 const i=args.findIndex(a=>a===name||a.startsWith(name+'='))
 if(i<0)return fallback
 const [flag,value]=args.splice(i,args[i]===name?2:1)
 const result=flag===name?value:flag.slice(name.length+1)
 if(!result||result.startsWith('-'))throw Error('Missing value for '+name)
 return result
}

async function starter(name){
 if(!['orbit','relay'].includes(name))throw Error('Choose orbit or relay.')
 return readFile(new URL(import.meta.resolve('@veverse-play/sdk/examples/'+name+'.html')),'utf8')
}

async function init(){
 const template=command==='template'?args.shift()??'relay':option('--template','relay')
 const file=args.shift()??'game.html'
 if(args.length||file.startsWith('-')||!/\.html?$/i.test(file))throw Error('Choose an HTML output file. See --help.')
 const source=await starter(template)
 try{await writeFile(file,source,{flag:'wx'})}
 catch(err){if(err.code==='EEXIST')throw Error('The output file already exists. Choose a new file.');throw err}
 console.log('Created '+file+' from '+template+'. Preview it using npx @veverse-play/cli preview '+JSON.stringify(file))
}

async function localPreview(){
 const port=option('--port',process.env.PORT||'4173')
 if(!/^\d+$/.test(port)||+port>65535)throw Error('Use a port between 0 and 65535.')
 if(args.length>1||args.length&&(!/\.html?$/i.test(args[0])||args[0].startsWith('-')))throw Error('Preview a self-contained HTML file.')
 const html=args.length?new TextDecoder('utf-8',{fatal:true}).decode(await (await readBuild(args[0]))[0].read()):await starter('relay')
 if(!html.trim())throw Error('Empty HTML file.')
 preview(html,{port:+port}).on('error',err=>{
  console.error(err.code==='EADDRINUSE'?'Port in use. Choose another with --port.':err.message)
  process.exitCode=1
 })
}

async function publish(){
 if(command==='publish'){
  const file=args[0]
  if(!file||file.startsWith('-')||edits.includes(file))throw Error('Use publish FILE "Title" or prefix your build directory with ./')
  const explicit=args.indexOf('--public')
  if(explicit!==-1){
   if(args.includes('--unlisted'))throw Error('Choose --unlisted or --public.')
   args.splice(explicit,1)
  }else if(!args.includes('--unlisted')&&args.some(x=>x.startsWith('--accept-terms='))){
   throw Error('For an authorized automated publish specify --unlisted or --public explicitly.')
  }
 }else{
  if(command==='unlist'){
   if(!/^[a-f0-9]{32}$/.test(args[0])||args.length>2||args[1]&&args[1]!=='--confirm-unlist')throw Error('Use unlist GAME_ID [--confirm-unlist].')
   if(!args[1]){
    if(!process.stdin.isTTY)throw Error('After explicit owner approval, supply --confirm-unlist.')
    const {createInterface}=await import('node:readline/promises')
    const io=createInterface({input:process.stdin,output:process.stderr})
    try{if(await io.question('Unlist '+args[0]+' and begin its seven-day expiry? Type UNLIST to continue. ')!=='UNLIST')throw Error('Cancelled')}
    finally{io.close()}
   }
   args.length=1
  }
  args.unshift(command)
 }
 process.argv=[process.execPath,fileURLToPath(import.meta.resolve('@veverse-play/sdk/publish')),...args]
 await import('@veverse-play/sdk/publish')
}

try{
 if(!command||['help','--help','-h'].includes(command)||args.includes('--help'))console.log(usage)
 else if(command==='--version'||command==='-v')console.log(JSON.parse(await readFile(new URL('./package.json',import.meta.url),'utf8')).version)
 else if(command==='init'||command==='template')await init()
 else if(command==='preview')await localPreview()
 else if(command==='validate'){
  if(args.length!==1||args[0].startsWith('-'))throw Error('Use validate FILE_OR_DIRECTORY.')
  console.log(JSON.stringify({valid:true,...await validateBuild(args[0])}))
 }else if(command==='publish'||edits.includes(command))await publish()
 else throw Error('Unknown command. Use --help.')
}catch(err){
 console.error('VeVerse Play · '+err.message)
 process.exitCode=1
}
