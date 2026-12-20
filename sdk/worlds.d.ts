import type {Json,PlayConnection} from './veverse.js'

/** Supply both private limits or inherit the public limits for custom rules. */
type PrivateLimits = {readonly privateMinPlayers:number,readonly privateMaxPlayers:number} |
 {readonly privateMinPlayers?:never,readonly privateMaxPlayers?:never}
export type PlayerLimits = PrivateLimits & {
 readonly minPlayers:number
 readonly maxPlayers:number
 /** Enables dedicated solo and starting practice alone. Defaults to minPlayers === 1 for custom rules. */
 readonly allowSolo?:boolean
 /** Opt into Quick Match with a fixed public size of at least two. */
 readonly matchmaking?:boolean
}
export type GameRules = PlayerLimits & {
 readonly worldCapacity:number
 readonly customRules:boolean
}
export type GameRulesChange = {version:number} & (
 (PlayerLimits & {reset?:never}) |
 ({reset:true} & {[K in keyof PlayerLimits]?:never})
)
export type WorldSummary = GameRules & {
 readonly world:string
 readonly title:string
 readonly listed:true
 readonly sharedWorld:true
 readonly count:number
 /** Visible players waiting for a public match. Older responses omit this field. */
 readonly waitingPlayers?:number
 readonly capacity:number
}
export interface RoomInvite {
 readonly title:string
 readonly game:string
 readonly invite:string
 readonly createRoom:string
 readonly expires:string
}
export function worldURL(gameId:string):string
export function lookWorld(gameId:string):Promise<WorldSummary>
/** Trusted publisher only. Changes apply to new sessions. */
export function setGameRules(gameId:string,ownerKey:string,change:GameRulesChange):Promise<GameRules & {readonly version:number}>
export function createRoom(gameId:string,options?:{solo?:boolean}):Promise<RoomInvite>
export function setWorldCheckpoint(vv:PlayConnection,state:{[key:string]:Json},options?:{open?:boolean}):boolean
