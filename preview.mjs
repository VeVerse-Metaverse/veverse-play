import http from 'node:http'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'

const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
export function preview(game,{port=Number(process.env.PORT||4173),quiet=false}={}){
  if(!Number.isInteger(port)||port<0||port>65535)throw Error('Choose a valid local port.')
  const html=read('preview/index.html')
  const scripts=read('preview/seats.js')
  const bridge=read('sdk/bridge.js')
  const routes=new Map([
    ['/', ['text/html',html]],
    ['/seats.js',['text/javascript',scripts]],
    ['/game.json',['application/json',JSON.stringify({game,bridge})]]
  ])
  const server=http.createServer((req,res)=>{
    const port=server.address().port
    const item=routes.get(req.url)
    if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)||!item||req.method!=='GET'){
      res.writeHead(404);res.end();return
    }
    res.writeHead(200,{
      'Content-Type':item[0]+'; charset=utf-8',
      'Cache-Control':'no-store','X-Content-Type-Options':'nosniff',
      'Cross-Origin-Resource-Policy':'same-origin',
      'Content-Security-Policy':"default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src data: blob:; font-src data:; frame-src about:; frame-ancestors 'none'; connect-src 'self'; base-uri 'none'; form-action 'none'"
    })
    res.end(item[1])
  })
  return server.listen(port,'127.0.0.1',()=>{
    if(!quiet)console.log('Open http://127.0.0.1:'+server.address().port+' · Ctrl+C to stop')
  })
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  preview(process.argv[2]?readFileSync(process.argv[2],'utf8'):read('examples/relay.html'))
}
