import type {Json,PlayConnection} from './veverse.js'

export interface WorldSummary {
 readonly world:string
 readonly title:string
 readonly listed:true
 readonly sharedWorld:true
 readonly count:number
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
export function createRoom(gameId:string,options?:{solo?:boolean}):Promise<RoomInvite>
export function setWorldCheckpoint(vv:PlayConnection,state:{[key:string]:Json},options?:{open?:boolean}):boolean
