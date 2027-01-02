'use strict'
async function openComparison(name,render){
 const loading=document.getElementById('loading')
 const token=location.hash.slice(1)
 if(!/^[\w-]{43}$/.test(token)){
   loading.textContent='Open the full private Atlas link and select iPhone.'
   return
 }
 try{
   const bytes=Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0))
   const key=await crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['decrypt'])
   const res=await fetch(name+'.bin?v='+(name==='review15'?15:14))
   if(!res.ok)throw Error()
   const data=new Uint8Array(await res.arrayBuffer())
   const packed=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData:new TextEncoder().encode(name)},key,data.subarray(12))
   const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
   render(await new Response(stream).json())
   loading.remove()
 }catch(e){
   loading.textContent='Unable to open the comparison. Check the complete private link or retry in a WebGL 2 browser.'
   console.warn('Comparison unavailable',e.name)
 }
}
