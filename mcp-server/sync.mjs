import {copyFile, mkdir, readFile} from 'node:fs/promises'
const parent = new URL('../', import.meta.url)
const manifest = await readFile(new URL('package.json',parent),'utf8').then(JSON.parse).catch(()=>null)
const source = manifest?.name==='@veverse-play/sdk' ? parent : new URL('sdk/', parent)
const vendored = new URL('./vendor/', import.meta.url)
const version = JSON.parse(await readFile(new URL('package.json',source),'utf8')).version
if (version !== '0.7.0') throw Error('Check the SDK release before updating the MCP package.')
const paths = [
  'LICENSE','examples/relay.html','examples/orbit.html','preview/index.html','preview/seats.js','preview.mjs',
  'sdk/bridge.js','sdk/media.js','sdk/visibility.js','sdk/worlds.js','cli/publish.mjs','cli/build.mjs','cli/bundle.mjs'
]
for (const path of paths) {
  const dest = new URL(path,vendored)
  await mkdir(new URL('.',dest),{recursive:true})
  await copyFile(new URL(path,source),dest)
}
console.log('Synced',paths.length,'files from VeVerse Play SDK',version)
