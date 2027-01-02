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
   async function read(part,format='binary'){
     const version=part==='review15'?15:part==='fusion'?14:16
     const res=await fetch(part+'.bin?v='+version)
     if(!res.ok)throw Error('Scan file missing')
     const data=new Uint8Array(await res.arrayBuffer())
     const packed=await crypto.subtle.decrypt({name:'AES-GCM',iv:data.subarray(0,12),additionalData:new TextEncoder().encode(part)},key,data.subarray(12))
     if(format==='jpeg')return new Blob([packed],{type:'image/jpeg'})
     const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))
     const decoded=new Response(stream)
     return format==='json'?decoded.json():decoded.arrayBuffer()
   }
   await render(await read(name,'json'),read,loading)
   loading.remove()
 }catch(e){
   loading.textContent='Unable to open the comparison. Check the complete private link or retry in a WebGL 2 browser.'
   if(name==='mesh16'){
     const back=document.createElement('a')
     back.href='review.html'+location.hash
     back.style.color='white';back.textContent=' Return to report'
     loading.append(back)
   }
   console.warn('Comparison unavailable',e.name)
 }
}
