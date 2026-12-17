export type GamePage={version:number,revision:number,terms:'2026-12-17',description?:string,genre?:string,tags?:string[],controls?:string,about?:string,creator?:string,creatorBio?:string,note?:string,clear?:('cover'|'screenshots'|'trailer')[]}
export type MediaFiles={cover?:Blob,screenshots?:Blob[],trailer?:Blob}
export declare const MAX_IMAGE:number, MAX_VIDEO:number
export declare function formForPage(page:GamePage,files?:MediaFiles):FormData
export declare function updateGamePage(id:string,ownerKey:string,page:GamePage,files?:MediaFiles):Promise<{game:string,version:number,revision:number,listed:boolean}>
