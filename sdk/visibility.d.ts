export type ListingApproval = {version:number, terms:'2026-12-17', confirm:true}
export type ListingResult = {game:string, version:number, listed:true, changed:boolean, gameExpires:null}
export declare function makePublic(gameId:string, ownerKey:string, approval:ListingApproval):Promise<ListingResult>
