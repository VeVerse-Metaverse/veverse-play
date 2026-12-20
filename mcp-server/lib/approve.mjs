import {createServer} from 'node:http'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'
import {check,hash} from './files.mjs'

const terms='I agree to https://play.veverse.com/terms (2026-12-17), including the release, liability limits and indemnity, and I have publishing rights.'
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const nonce=()=>randomBytes(24).toString('hex')

export class Approvals {
  close(){
    if(this.pending){
      clearTimeout(this.pending.timer)
      this.pending.http.close()
      this.pending.http.closeAllConnections()
      this.pending=null
    }
  }
  async ask(server,action,args,snapshot){
    const publish=action!=='create_room'
    const id=hash(JSON.stringify({action,args,digest:snapshot?.digest}))
    const note={
      publish_game:args.visibility==='public'?'Create a new public listing. Anyone can inspect its code and media.':'Create an unlisted game for up to seven days. Anyone with the link can read its code.',
      update_game:'Replace the current game build on the existing link. Public games expose the code.',
      set_game_rules:args.rules?.reset?'Restore the default rules for new sessions. Occupied sessions keep their rules.':'Replace all player rules for new sessions. Occupied sessions keep their rules.',
      make_public:'List this game publicly. Everyone can inspect its source and media. The game stops expiring.',
      upload_game_media:'Edit the existing gallery. Submitted media or credits will be visible to visitors.',
      create_room:args.solo?'Create a one-person room. Keep the link private. The game starts on entry.':'Create a private room link. Anyone who receives the link may join.'
    }[action]
    const summary=[note,JSON.stringify(args)]
    if(args.rules && !args.rules.reset){
      const r=args.rules
      summary.push('Public players '+r.minPlayers+'–'+r.maxPlayers+', private players '+(r.privateMinPlayers??r.minPlayers)+'–'+(r.privateMaxPlayers??r.maxPlayers)+
        ', solo '+((r.allowSolo??r.minPlayers===1)?'enabled':'disabled')+', Quick Match '+(r.matchmaking?'enabled':'disabled')+'.')
    }
    if(snapshot){
      summary.push('Files from your configured project ('+snapshot.size+' bytes): '+snapshot.files.join(', '),'Build digest: '+snapshot.digest)
      if(snapshot.page)summary.push('Page: '+JSON.stringify(snapshot.page))
    }
    const message=summary.join('\n')
    const caps=server.getClientCapabilities()?.elicitation
    if(caps && ('form' in caps || !('url' in caps))){
      const result=await server.elicitInput({
        mode:'form',message:'VeVerse Play\n'+message,
        requestedSchema:{type:'object',required:['approved'],properties:{
          approved:{type:'boolean',title:publish?terms:'I approve this room creation.'}
        }}
      })
      check(result.action==='accept' && result.content?.approved===true,'Cancelled. No changes were sent.')
      return null
    }
    // Clients without elicitation can complete the confirmation locally, then repeat the same arguments.
    if(this.pending?.id===id){
      if(!this.pending.confirmed)return this.pending.result
      this.close()
      return null
    }
    this.close()
    const path='/review/'+nonce(),secret=nonce()
    const state={id,confirmed:false}
    const http=state.http=createServer(async(req,res)=>{
      const host='127.0.0.1:'+http.address().port
      res.setHeader('Cache-Control','no-store')
      res.setHeader('Referrer-Policy','no-referrer')
      res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
      res.setHeader('Content-Type','text/html; charset=utf-8')
      const fail=()=>{res.writeHead(403);res.end('Request declined.')}
      if(req.headers.host!==host || req.url!==path || state.confirmed)return fail()
      const head='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>VeVerse Play · Review</title><style>body{margin:5% auto;max-width:660px;padding:20px;background:#0b0c11;color:white;font:17px/1.6 system-ui}h1,a{color:#bfff45}pre{white-space:pre-wrap;overflow-wrap:anywhere;background:#181b25;padding:18px;border-radius:15px;font:inherit}button{display:block;margin:22px 0;padding:12px 20px;border:none;border-radius:8px;font:inherit;font-weight:bold;background:#bfff45}</style><h1>VeVerse Play</h1>'
      if(req.method==='GET')return res.end(head+'<h2>Review this request</h2><pre>'+esc(message)+'</pre><form method="post"><input type="hidden" name="csrf" value="'+secret+'"><label><input type="checkbox" name="agree" value="yes" required> '+(publish?terms.replace('https://play.veverse.com/terms','<a target="_blank" rel="noopener" href="https://play.veverse.com/terms">the Terms of Use</a>'):'I approve this room creation.')+'</label><button>Approve once</button></form>Close this window to decline. Approval expires after five minutes.')
      if(req.method!=='POST'||req.headers.origin!=='http://'+host||req.headers['content-type']?.split(';')[0]!=='application/x-www-form-urlencoded')return fail()
      let body=''
      try{for await(const chunk of req){body+=chunk;if(body.length>256)return fail()}}catch{return fail()}
      const form=new URLSearchParams(body)
      if(form.get('csrf')!==secret || form.get('agree')!=='yes' || state!==this.pending)return fail()
      state.confirmed=true
      res.end(head+'<p>Approved once. Return to your assistant and repeat the same request before the review expires.</p>')
    })
    http.listen(0,'127.0.0.1')
    await once(http,'listening')
    state.timer=setTimeout(()=>this.close(),300000).unref()
    state.result={status:'approval_required',reviewUrl:'http://127.0.0.1:'+http.address().port+path,
      instructions:'Show this local link only to the user. Never open or approve it for them. No changes sent. Repeat this exact tool call after the person approves in the browser, within five minutes.'}
    this.pending=state
    return state.result
  }
}
