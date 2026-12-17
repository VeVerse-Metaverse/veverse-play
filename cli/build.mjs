import {uploadBuild} from './bundle.mjs'
import {lstat,readFile,readdir} from 'node:fs/promises'
import {join} from 'node:path'

// Local-only. Use the exact upload path and size rules before touching the network.
export async function readBuild(file){
 const files=[]
 async function visit(path,name){
   const stat=await lstat(path)
   if(stat.isSymbolicLink())throw Error('Remove links from your build.')
   if(stat.isDirectory()){
    if(name.split('/').length>24)throw Error('Too many directories')
    for(const entry of await readdir(path)){
     if(entry.startsWith('.')||entry==='node_modules')throw Error('Publish only a clean distribution directory.')
     await visit(join(path,entry),name?name+'/'+entry:entry)
    }
   }else{
    if(!stat.isFile()||files.length>=256)throw Error('Expected at most 256 regular files')
    files.push({path:name,bytes:stat.size,read:()=>readFile(path)})
   }
 }
 const stat=await lstat(file)
 let input
 if(stat.isDirectory()){
   await visit(file,'')
   input=files
 }else{
   if(!stat.isFile()||!/\.(zip|html?|txt)$/i.test(file)||stat.size>250*1048576)throw Error('Use HTML, a ZIP or a distribution directory.')
   if(/\.zip$/i.test(file)){
    const {openAsBlob}=await import('node:fs')
    input=await uploadBuild.parse(await openAsBlob(file))
   }else input=[{path:'index.html',bytes:stat.size,read:()=>readFile(file)}]
 }
 uploadBuild.validateFiles(input)
 return input
}

export async function validateBuild(file){
 const files=await readBuild(file)
 let bytes=0
 for(const part of files){
  const data=await part.read()
  if(data.byteLength!==part.bytes)throw Error('File changed during validation')
  if(part.path==='index.html'){
   const html=new TextDecoder('utf-8',{fatal:true}).decode(data)
   if(!html.trim())throw Error('Empty index.html')
  }
  bytes+=data.byteLength
 }
 return {files:files.length,bytes}
}
