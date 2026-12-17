#!/usr/bin/env node
import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js'
import {tools} from './lib/tools.mjs'
const args=process.argv.slice(2)
if(args.length && (args[0]!=='--project'||args.length!==2)){
  console.error('Usage: veverse-play-mcp [--project ABSOLUTE_GAME_FOLDER]')
  process.exit(args[0]==='--help'?0:1)
}
const {app,cleanup}=tools({project:args[1]||process.env.VEVERSE_PLAY_PROJECT})
const transport=new StdioServerTransport()
app.server.onclose=cleanup
for(const event of ['SIGINT','SIGTERM'])process.once(event,()=>{cleanup();process.exit(0)})
process.stdin.once('end',cleanup)
await app.connect(transport)
