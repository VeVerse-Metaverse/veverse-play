import {z} from 'zod'

const seats=z.number().int().min(1).max(64)
const limits={
  minPlayers:seats,maxPlayers:seats,
  privateMinPlayers:seats.optional(),privateMaxPlayers:seats.optional(),
  allowSolo:z.boolean().optional().describe('Allow solo rooms and practice alone. Defaults to minPlayers === 1 for custom rules.'),
  matchmaking:z.boolean().optional().describe('Quick Match requires a fixed public size of at least two. Defaults to false.')
}
export const playerRules=z.strictObject(limits)
  .refine(r=>r.minPlayers<=r.maxPlayers,'Minimum players must not exceed maximum players.')
  .refine(r=>r.privateMinPlayers===undefined && r.privateMaxPlayers===undefined || r.privateMinPlayers<=r.privateMaxPlayers,
    'Supply both private limits in ascending order or omit both to inherit the public range.')
  .refine(r=>!r.matchmaking || r.minPlayers>=2 && r.minPlayers===r.maxPlayers,
    'Quick Match requires equal public limits of at least two.')

// Discovery can omit newer fields. Return only the public rule fields, including explicit false values.
const effective=z.object({...limits,worldCapacity:seats,customRules:z.boolean()})
export const catalogRules=effective.partial()
export const rulesReceipt=effective.extend({version:z.number().int().positive()})

export function ruleFlags(rules){
  if(!rules)return []
  if(rules.reset)return ['--reset-rules']
  const flags=['--players='+rules.minPlayers+'-'+rules.maxPlayers]
  if(rules.privateMinPlayers!==undefined)flags.push('--private-players='+rules.privateMinPlayers+'-'+rules.privateMaxPlayers)
  if(rules.allowSolo!==undefined)flags.push(rules.allowSolo?'--allow-solo':'--no-solo')
  if(rules.matchmaking)flags.push('--matchmaking')
  return flags
}
