export interface Look { readonly id?:string; readonly primaryColor?:string; readonly accentColor?:string; readonly trail?:string }
export type Json = null | boolean | string | number | Json[] | {[key:string]:Json}
export interface Player {
  /** A released seat has no active player state. */
  readonly free?:boolean
  readonly look?:Look
  readonly id:string
  readonly name:string
  readonly color:string
  readonly online:boolean
  readonly state:Json
}
export interface Party {
  readonly me:string
  readonly host:string
  /** On Play this is the game ID, even in a private room. */
  readonly world:string
  readonly visit:string
  readonly players:readonly Player[]
}
export interface Connection<T extends Party=Party> {
  readonly party:T
  onParty(fn:(party:T)=>void):()=>void
  setState(value:Json):void
  requestPortal():boolean
  close():void
}
export interface PlayParty extends Party {
  readonly version:number
  readonly practice:boolean
  /** Listed game with public matchmaking. */
  readonly sharedWorld:boolean
  /** Dedicated one-player room. */
  readonly solo:boolean
  /** Occupancy threshold and seat limit in this session. */
  readonly minPlayers:number
  readonly capacity:number
  readonly customRules:boolean
  /** Solo and practice policy for this visit. Older hosts may omit it. */
  readonly allowSolo?:boolean
  /** True only in a public Quick Match session. */
  readonly matchmaking?:boolean
  /** Other seat IDs in this player's current group. */
  readonly companions:readonly string[]
  readonly shared:Json
  readonly moves:readonly {by:string,value:Json}[]
  readonly players:readonly (Player & {readonly away:boolean})[]
}
export interface PlayConnection extends Connection<PlayParty> {
  readonly ready:Promise<PlayConnection>
  /** Requests the public travel picker. True confirms delivery to the host UI only. */
  requestPortal(gameId?:string):boolean
  /** Pause local controls while open. Returns an unsubscribe function. */
  onPortal(fn:(open:boolean)=>void):()=>void
  move(value:Json):void
  setShared(value:Json):boolean
  emit(name:string,value?:Json):void
  onEvent(fn:(event:{by:string,name:string,visit:string,value:Json})=>void):()=>void
  readonly inventory:{equipped():Promise<Look>; onChange(fn:(look:Look)=>void):()=>void}
  readonly store:{open(item?:string):void}
  readonly storage:{
    get(key:string):Promise<Json>
    set(key:string,value:Json):Promise<null>
    remove(key:string):Promise<null>
  }
}
declare global { interface Window { readonly VeVerse?:PlayConnection } }
export function connect(options?:{hostOrigin?:string,timeout?:number}):Promise<Connection | PlayConnection | null>
