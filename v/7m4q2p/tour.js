'use strict';
const $=s=>document.querySelector(s),canvas=$('#view'),bar=$('progress');
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,stencil:true});
const shader=(type,src)=>{
 const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 return s;
};
async function openTour(){
 const token=location.hash.substring(1);
 if(!/^[\w-]{43}$/.test(token))throw Error('Open the full shared link, including the part after #.');
 if(!gl||!gl.getContextAttributes().stencil)throw Error('This walkthrough needs WebGL 2 with stencil support.');
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(token.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt']);
 async function load(name,img=false){
  const response=await fetch(name+'.bin'+(name==='clean'?'?v=4':name==='features'?'?v=10':name==='studio'?'?v=11':''));
  if(!response.ok)throw Error('Scan unavailable. Please retry in a moment.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode(name)},key,bytes.subarray(12));
  if(name==='film')return new Blob([raw],{type:'video/mp4'});
  if(name==='studio')return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  bar.value++;
  $('#status').textContent='Loading scene · '+Math.round(bar.value/bar.max*100)+'%';
  if(img)return new Blob([raw],{type:name.endsWith('jpg')?'image/jpeg':'image/png'});
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 let fixtures=[];
 try{fixtures=JSON.parse(new TextDecoder().decode(await load('features')))}
 catch{console.warn('Opening estimates unavailable');bar.max=15}
 const meta=JSON.parse(new TextDecoder().decode(await load('meta')));
 const prog=gl.createProgram();
 gl.attachShader(prog,shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0)in vec3 xyz;
 layout(location=1)in vec3 rgb;
 layout(location=2)in vec2 coord;
 uniform float scale;
 uniform bool shellPass,overhead;
 uniform float hallBias;
 uniform mat3 planAxes;
 uniform vec3 planLow,planSize;
 uniform float footprint;
 uniform vec3 eye;
 uniform vec4 angle;
 uniform vec2 lens;
 out vec3 pos,color;
 out vec2 uv;
 void main(){
   pos=xyz*scale;color=rgb;uv=coord;
   if(overhead){
     vec3 q=(planAxes*pos-planLow)/planSize;
     // Orthographic depth clips the ceiling and keeps the highest remaining surface.
     gl_Position=vec4(q.xy*2.-1.,1.-2.*(q.z+.04)/.91,1.);
     gl_PointSize=footprint;
     return;
   }
   vec3 v=pos-eye;
   float side=dot(v.xy,angle.xy),ahead=dot(v.xy,vec2(angle.y,-angle.x));
   float depth=angle.z*ahead-angle.w*v.z;
   // Give measured surfaces close to the plane priority over fitted walls.
   float bias=shellPass && depth>0. ? .0016*min(.22,.012/(depth+.012)) : 0.;

   gl_Position=vec4(vec2(side,-angle.z*v.z-angle.w*ahead)*lens,depth*1.0002-.0016+bias-hallBias,depth);
 }`));
 gl.attachShader(prog,shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 in vec3 pos,color;
 in vec2 uv;
 uniform vec3 eye;
 uniform sampler2D atlas,photos,depths;
 uniform vec2 grid;
 uniform vec4 optics,cameras[4];
 uniform mat3 rotations[4];
 uniform highp int layer;
 uniform bool clean,overhead;
 uniform sampler2D roomAtlas;
 // Project only photographs from the hall side onto this scan's framed wall.
 // The ordinary room atlas merges samples from both sides of thin partitions.
 uniform bool bareWall;
 vec3 hallPaint(){
   vec3 sum=vec3(0.);
   float total=0.;
   for(int i=0;i<4;i++){
     vec3 cam=rotations[i]*(pos-cameras[i].xyz);
     if(cam.z<=0.)continue;
     vec2 q=cam.xy/cam.z*optics.xy+optics.zw;
     float edge=max(abs(q.x-.5),abs(q.y-.5));
     if(edge>=.49)continue;
     vec2 st=(vec2(mod(cameras[i].w,grid.x),floor(cameras[i].w/grid.x))+q)/grid;
     float weight=(1.-smoothstep(.39,.49,edge))*(i==0?1.:i==1?5.:i==2?6.:3.);
     sum+=weight*textureLod(photos,st,0.).rgb;
     total+=weight;
   }
   // Extend paint from a bare section of this same wall where no view overlaps.
   vec2 tile=vec2(mod(cameras[3].w,grid.x),floor(cameras[3].w/grid.x));
   vec3 paint=textureLod(photos,(tile+(bareWall?vec2(.64,.44):vec2(.19,.53)))/grid,0.).rgb;
   return mix(paint,sum/max(.0001,total),smoothstep(.0,.5,total));
 }
 out vec4 result;
 void main(){
  if(layer==5){result=vec4(color,1.);return;}
  if(layer==4){

    result=vec4(hallPaint(),1.);return;
  }
  vec3 base=layer==3?texture(roomAtlas,uv).rgb*vec3(.915,1.105,1.443):color;
  if(layer==0 && uv.x>=0.)base=texture(atlas,uv).rgb;
  if(overhead){result=vec4(base,1.);return;}
  if(layer!=2){
   vec3 sum=vec3(0.),ray=normalize(pos-eye);
   float total=0.,best=0.;
   for(int i=0;i<4;i++){
    vec3 d=pos-cameras[i].xyz,cam=rotations[i]*d;
    if(cam.z<=0.)continue;
    vec2 q=cam.xy/cam.z*optics.xy+optics.zw;
    float edge=max(abs(q.x-.5),abs(q.y-.5));
    if(edge>=.49)continue;
    vec2 st=(vec2(mod(cameras[i].w,grid.x),floor(cameras[i].w/grid.x))+q)/grid;
    float z=textureLod(depths,st,0.).r*2.55;
    if(z<=0.&&!clean)continue;
    float dist=length(eye-cameras[i].xyz),eps=.012+.035*z;
    float conf=(1.-smoothstep(.40,.49,edge))*smoothstep(.80,.995,dot(ray,normalize(d)))*
      (1.-smoothstep(.05,.36,dist))*(1.-smoothstep(eps,2.*eps,abs(z-cam.z)));
    if(clean && layer!=3){
      float angleMatch=smoothstep(.91,.998,dot(ray,normalize(d)));
      float nearView=1.-smoothstep(.015,.18,dist);
      conf=max(conf,angleMatch*nearView*(1.-smoothstep(.415,.49,edge)));
    }
    // A photograph of the next room cannot be projected onto this wall.
    if(layer==3 && (z<=0. || abs(z-cam.z)>.012+.05*cam.z))continue;
    float weight=pow(conf,4.)/(.0004+dist*dist);
    sum+=textureLod(photos,st,0.).rgb*weight;
    total+=weight;best=max(best,conf);
   }
   float trust=smoothstep(.09,.88,best);
   if(total>.00001)base=mix(base,sum/total,trust);

  }
  result=vec4(base,1.);
 }`));
 gl.linkProgram(prog);
 if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
 gl.useProgram(prog);
 const loc=n=>gl.getUniformLocation(prog,n);
 gl.uniform2fv(loc('grid'),meta.grid);gl.uniform4fv(loc('optics'),meta.lens);
 let shell;
 try{shell=JSON.parse(new TextDecoder().decode(await load('clean')))}
 catch{ $('#clean').disabled=true;$('#clean').closest('label').hidden=true; }

 const groups=['main','fill','walls'];
 if(!shell?.texture){shell=null;$('#cleanBox').hidden=true}
 if(shell)groups.push('clean');
 if(shell)meta.clean=[shell.v.reduce((s,v)=>Math.max(s,Math.abs(v)),1),shell.v.length/2];
 let mapVertices,renderMap;
 const objects=[];
 async function geometry(){
  for(const name of groups){
   const vao=gl.createVertexArray();objects.push(vao);
   const names=[name+'v',name+'c',name+'f'];
   if(name==='main')names.push('uv');
   if(name==='clean'){
     supportedWalls(shell,mapVertices,meta.main[0]/32767,meta.path);
     meta.clean[1]=shell.v.length/2;
   }
   const blocks=name==='clean' ? [
     Int16Array.from(shell.v,x=>Math.round(x*32767/meta.clean[0])),
     Uint8Array.from(shell.c),
     Uint32Array.from({length:meta.clean[1]},(_,j)=>Math.floor(j/6)*4+[0,1,2,0,2,3][j%6]),
     Int16Array.from(shell.texture.uv,x=>Math.round(x*32767))
   ] : await Promise.all(names.map(n=>load(n)));
   if(name==='main'&&shell)mapVertices=new Int16Array(blocks[0]);
   gl.bindVertexArray(vao);
   blocks.forEach((data,i)=>{
    const target=i===2?gl.ELEMENT_ARRAY_BUFFER:gl.ARRAY_BUFFER;
    gl.bindBuffer(target,gl.createBuffer());gl.bufferData(target,data,gl.STATIC_DRAW);
    if(i===2)return;
    const index=i===3?2:i;
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index,i===3?2:3,i===1?gl.UNSIGNED_BYTE:gl.SHORT,true,0,0);
   });
  }
 }
 async function texture(n,name,unit){
  const blob=unit===6?new Blob([Uint8Array.from(atob(shell.texture.jpeg),x=>x.charCodeAt(0))],{type:'image/jpeg'}):await load(name,true);
  const im=await createImageBitmap(blob,{colorSpaceConversion:'none'});
  gl.activeTexture(gl.TEXTURE0+unit);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  gl.uniform1i(loc(n),unit);im.close();
 }
 await Promise.all([geometry(),shell&&texture('roomAtlas','',6),texture('atlas','atlas.jpg',0),texture('photos','rgb.jpg',1),texture('depths','depth.png',2)]);
 if(gl.getError()!==0)throw Error('Insufficient graphics memory. Close other tabs and reload.');
 gl.enable(gl.DEPTH_TEST);gl.enable(gl.STENCIL_TEST);
 gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
 gl.clearColor(.043,.075,.11,1);
 const path=$('#path'),stick=$('#stick'),held=new Set(),fingers=new Map();
 let eye,yaw,pitch,zoom=1,side=0,forward=0,dirty=true,stickId=null;
 function magnify(f){
   zoom=clamp(zoom*f,.55,4);$('output').textContent=zoom.toFixed(1)+'×';dirty=true;
 }
 function go(i){
  const [t,x,y,z,a,b,c]=meta.path[i];eye=[x,y,z];yaw=Math.atan2(a,-b);pitch=-Math.asin(clamp(c,-1,1));
  path.value=i;$('time').textContent=Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');dirty=true;
 }
 const video=$('video'),movie=$('#movie'),tour=$('#tour'),exit=$('#exit');
 let mode='',running=false,clock=0,anchor=0,film=null,loading=false,request=0;
 const end=meta.path.at(-1)[0];
 function sync(t){
  clock=clamp(t,0,end);
  let lo=0,hi=meta.path.length-1;
  while(hi-lo>1){
   const mid=(lo+hi)>>1;
   if(meta.path[mid][0]<=clock)lo=mid;else hi=mid;
  }
  const a=meta.path[lo],b=meta.path[hi],u=(clock-a[0])/(b[0]-a[0]||1);
  const [,x,y,z,h,j,k]=a.map((v,i)=>v+(b[i]-v)*u);
  go(u<.5?lo:hi);
  eye=[x,y,z];yaw=Math.atan2(h,-j);pitch=-Math.asin(clamp(k,-1,1));
 }
 // Render once using the already unlocked mesh and texture atlas.
 function overheadImage(){
   const {axes,low,high}=shell.bounds;
   const extent=high.map((v,i)=>v-low[i]);
   const ratio= Math.min(2048,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))/Math.max(...extent.slice(0,2));
   const image=document.createElement('canvas');
   canvas.width=image.width=Math.round(extent[0]*ratio);
   canvas.height=image.height=Math.round(extent[1]*ratio);
   gl.viewport(0,0,image.width,image.height);
   gl.disable(gl.STENCIL_TEST);
   gl.clearColor(10/255,22/255,33/255,1);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   gl.uniform1i(loc('overhead'),1);
   gl.uniformMatrix3fv(loc('planAxes'),false,[0,1,2].flatMap(j=>axes.map(row=>row[j])));
   gl.uniform3fv(loc('planLow'),low);
   gl.uniform3fv(loc('planSize'),extent);
   // Exclude the synthetic enclosure. Small footprints bridge isolated scan samples.
   for(const i of [0,1]){
     const [scale,count]=meta[groups[i]];
     gl.bindVertexArray(objects[i]);
     gl.uniform1i(loc('layer'),i);
     gl.uniform1f(loc('scale'),scale);
     gl.uniform1f(loc('footprint'),4);
     gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0);
     if(i===0)gl.drawArrays(gl.POINTS,0,mapVertices.length/3);
   }
   image.getContext('2d').drawImage(canvas,0,0);
   gl.uniform1i(loc('overhead'),0);
   gl.enable(gl.STENCIL_TEST);
   return image;
 }
 const mapButton=$('#mapTab'),planBox=$('#planBox');
 mapButton.hidden=!shell;
 function showPlan(open){
  if(open){explore();pause()}
  planBox.hidden=!open;
  $('main').classList.toggle('mapping',open);
  mapButton.classList.toggle('active',open);
  mapButton.setAttribute('aria-pressed',String(open));
  mapButton.textContent=open?'Back to 3D':'Floor map';
  if(open&&!renderMap){
   renderMap=floorPlan(shell,overheadImage(),meta.path,i=>{
    path.value=i;path.oninput();
   },fixtures,i=>{showPlan(false);go(i);clock=meta.path[i][0]});
   mapVertices=null;
  }
  dirty=true;
 }
 mapButton.onclick=()=>showPlan(planBox.hidden);
 function controls(){
  const watching=mode==='movie';
  video.hidden=!watching||!video.src;
  $('main').classList.toggle('video',watching);
  movie.classList.toggle('active',watching);
  tour.classList.toggle('active',mode==='tour');
  movie.textContent=watching&&loading?'Loading…':watching&&running?'Ⅱ Pause video':'▶ Play video';
  tour.textContent=mode==='tour'&&running?'Ⅱ Pause tour':'▶ 3D tour';
  exit.hidden=!mode;
 }
 function stop(){
  request++;running=false;loading=false;video.pause();controls();
 }
 function explore(){
  if(!mode)return;
  stop();mode='';controls();dirty=true;
 }
 async function play(next){
  if(!planBox.hidden)showPlan(false);
  const toggle=next===mode&&(running||loading);
  stop();if(toggle)return;
  if(clock>=end-.02)clock=0;
  mode=next;pause();sync(clock);
  if(mode==='tour'){
   running=true;anchor=performance.now()-clock*1000;controls();return;
  }
  const id=request;
  try{
   if(!video.src){
    loading=true;controls();
    film??=load('film').then(blob=>URL.createObjectURL(blob)).catch(e=>{film=null;throw e});
    const src=await film;
    if(id!==request)return;
    video.src=src;
   }
   video.currentTime=clock;
   video.muted=true;
   loading=false;running=true;controls();
   await video.play();
  }catch(e){
   if(id!==request)return;
   stop();movie.textContent='▶ Retry video';
  }
 }
 movie.onclick=video.onclick=()=>play('movie');
 tour.onclick=()=>play('tour');exit.onclick=explore;
 video.onended=()=>{sync(end);stop()};
 video.onpause=()=>{if(mode==='movie'&&running&&video.paused&&!video.ended)stop()};
 path.max=meta.path.length-1;
 path.oninput=()=>{
  sync(meta.path[Number(path.value)][0]);
  if(mode==='movie'&&video.src)video.currentTime=clock;
  anchor=performance.now()-clock*1000;
 };
 path.onchange=()=>path.blur();
 const reset=()=>{go(Number(new URLSearchParams(location.search).get("frame"))||1118);clock=meta.path[+path.value][0];zoom=1;magnify(1);if(!planBox.hidden)$('#mapFit').click()};
 $('#home').onclick=()=>{explore();reset()};reset();
 // Scan-specific trim limits on the two sides of the corridor. Build
 // separate, continuous quads so a false lintel cannot reveal the rug.
 const dot=(p,q)=>p.reduce((sum,x,i)=>sum+x*q[i],0);
// Build immutable backing panels from the original design, never from a planning edit.
function backingPanels(gl,design,transform=p=>p){
 const {items,origin,scale,axes}=design,vertices=[]
 for(const wall of items.filter(o=>o.kind==='wall'&&o.source!=='Inferred return')){
   const angle=wall.turn*Math.PI/180
   const rgb=wall.color.match(/[a-f0-9]{2}/ig).map(h=>parseInt(h,16)/255)
   function vertex(u,y){
     const local=[wall.x+u*Math.cos(angle),u*Math.sin(angle)-wall.z,y+wall.y]
     const point=[0,1,2].map(j=>axes.reduce((sum,row,i)=>sum+row[j]*(origin[i]+local[i]/scale),0))
     const light=.78+.15*y/wall.h
     vertices.push(...transform(point),...rgb.map(c=>c*light))
   }
   function rect(l,r,b,t){
     if(r<=l||t<=b)return
     vertex(l,b);vertex(r,b);vertex(r,t);vertex(l,b);vertex(r,t);vertex(l,t)
   }
   let left=-wall.w/2
   for(const o of items.filter(o=>o.parent===wall.id).sort((a,b)=>a.along-b.along)){
     const l=o.along-o.w/2,r=o.along+o.w/2
     rect(left,l,0,wall.h);rect(l,r,0,o.y);rect(l,r,o.y+o.h,wall.h)
     left=r
   }
   rect(left,wall.w/2,0,wall.h)
 }
 const vao=gl.createVertexArray()
 gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW)
 for(const i of [0,1]){
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,3,gl.FLOAT,false,24,i*12)
 }
 gl.bindVertexArray(null)
 return ()=>{gl.bindVertexArray(vao);gl.drawArrays(gl.TRIANGLES,0,vertices.length/6)}
}
 // Recover a rigid similarity from two long independent baselines, then
 // verify every camera center before allowing synthetic depth into Clean.
 function register(data){
   const src=data.cams.map(rows=>[0,1,2].map(j=>-rows.reduce((s,r)=>s+r[j]*r[3],0)))
   const dst=meta.path.map(p=>p.slice(1,4))
   const sub=(p,q)=>p.map((x,i)=>x-q[i]),len=v=>Math.hypot(...v)
   const unit=v=>v.map(x=>x/len(v))
   const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a]
   const far=score=>src.reduce((best,p,i)=>score(p)>score(src[best])?i:best,0)
   const a=far(p=>len(sub(p,src[0]))),line=sub(src[a],src[0])
   const b=far(p=>len(cross(line,sub(p,src[0]))))
   function basis(points){
     const u=unit(sub(points[a],points[0])),w=unit(cross(u,sub(points[b],points[0])))
     return [u,cross(w,u),w]
   }
   const from=basis(src),to=basis(dst),factor=len(sub(dst[a],dst[0]))/len(line)
   const transform=p=>dst[0].map((x,j)=>x+factor*from.reduce((s,v,k)=>s+dot(v,sub(p,src[0]))*to[k][j],0))
   if(src.length!==dst.length||!src.every((p,i)=>len(sub(transform(p),dst[i]))<.0001))return null
   return backingPanels(gl,data.design,transform)
 }
 let studioData,backing
 async function model(){
   if(!studioData)studioData=JSON.parse(new TextDecoder().decode(await load('studio')))
   return studioData
 }
 if(shell)try{backing=register(await model())}catch{console.warn('Synthetic wall backing unavailable')}

 function partition(first,last,from,to,side,frames){
   const ids=frames.map(frame=>meta.views.findIndex(v=>v.index===frame));
   if(!shell||ids.includes(-1)||shell.v.length<(last+1)*12)return null;
   const {axes,low,high}=shell.bounds;
   const n=axes[0].map(x=>side*x),up=axes[2];
   const a=shell.v.slice(first*12,first*12+3),b=shell.v.slice(last*12+3,last*12+6);
   const corner=(t,z)=>a.map((x,i)=>x+t*(b[i]-x)+(z-dot(a,up))*up[i]);
   const vertices=[corner(from,low[2]),corner(to,low[2]),corner(from,high[2]),corner(to,high[2])];
   const vao=gl.createVertexArray();
   gl.bindVertexArray(vao);
   gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices.flat()),gl.STATIC_DRAW);
   gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
   gl.bindVertexArray(null);
   return {vao,n,offset:dot(a,n),ids,side};
 }
 const partitions=[
   partition(8,8,.313,1,1,[469,304,370,486]),
   partition(16,17,.004,.64,-1,[644,599,733,616])
 ].filter(Boolean);
 function hallPanel({vao,n,offset,ids,side}){
   const distance=dot(eye,n)-offset;
   if(distance<=.0008)return;
   const cameras=[],rotations=[];
   for(const id of ids){
     const v=meta.views[id];cameras.push(...v.center,id);
     for(let j=0;j<3;j++)for(let k=0;k<3;k++)rotations.push(v.rotation[k][j]);
   }
   gl.uniform4fv(loc('cameras[0]'),cameras);
   gl.uniformMatrix3fv(loc('rotations[0]'),false,rotations);
   gl.uniform1f(loc('scale'),1);
   gl.uniform1i(loc('bareWall'),side<0);
   // Hide protruding fragments only inside the panel. Apply a plane-normal
   // offset in clip space to keep the seal consistent at grazing angles.
   const inset=Math.min(.034,.65*distance);
   gl.uniform1f(loc('hallBias'),.0016*inset/(distance-inset));
   gl.uniform1i(loc('layer'),4);
   gl.uniform1i(loc('shellPass'),false);
   gl.bindVertexArray(vao);
   gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
   gl.uniform1f(loc('hallBias'),0);
 }
 function draw(){
   const ratio=Math.min(devicePixelRatio,1.6,1280/Math.max(innerWidth,innerHeight));
   const w=Math.round(innerWidth*ratio),h=Math.round(innerHeight*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
   gl.viewport(0,0,w,h);gl.stencilMask(255);
   const isClean=!!shell&&$('#clean').checked;
   if(isClean)gl.clearColor(1,0,1,1);else gl.clearColor(.043,.075,.11,1);
   gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
   const co=Math.cos(yaw),si=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
   gl.uniform3fv(loc('eye'),eye);gl.uniform4f(loc('angle'),co,si,cp,sp);
   const k=zoom*1.37638*Math.min(1,Math.sqrt(w/h));
   gl.uniform2f(loc('lens'),k*h/w,k);
   const aim=[cp*si,-cp*co,-sp];
   const ranked=meta.views.map((v,i)=>[v.center.reduce((r,x,j)=>r+(x-eye[j])**2-.025*v.rotation[2][j]*aim[j],0),i]).sort((a,b)=>a[0]-b[0]);
   const eyes=[],rots=[];
   for(const [,i] of ranked.slice(0,4)){
    const v=meta.views[i];eyes.push(...v.center,i);
    for(let j=0;j<3;j++)for(let m=0;m<3;m++)rots.push(v.rotation[m][j]);
   }
   gl.uniform4fv(loc('cameras[0]'),eyes);gl.uniformMatrix3fv(loc('rotations[0]'),false,rots);
   gl.uniform1i(loc('clean'),isClean);
   groups.forEach((name,i)=>{
    if((isClean&&i===2)||(!isClean&&i===3))return;
    // Stencil coverage alone cannot distinguish a wall from geometry behind it.
    gl.uniform1i(loc('shellPass'),i===3);
    gl.bindVertexArray(objects[i]);
    gl.stencilMask(1<<i);gl.stencilFunc(i===3||i===0?gl.ALWAYS:gl.EQUAL,1<<i,(1<<i)-1);
    gl.uniform1i(loc('layer'),i);gl.uniform1f(loc('scale'),meta[name][0]);
    gl.drawElements(gl.TRIANGLES,meta[name][1],gl.UNSIGNED_INT,0);
   });
   if(isClean&&backing){
     gl.stencilFunc(gl.ALWAYS,0,255);gl.stencilMask(0);
     gl.uniform1i(loc('layer'),5);gl.uniform1f(loc('scale'),1);
     gl.uniform1i(loc('shellPass'),true);
     // Set behind existing fitted surfaces at nearly equal depth.
     gl.enable(gl.POLYGON_OFFSET_FILL);gl.polygonOffset(1,2);backing();gl.disable(gl.POLYGON_OFFSET_FILL);
   }
   if(isClean)partitions.forEach(hallPanel);
 }

 function constrain(){
  if(!shell||!$('#clean').checked)return;
  const {axes,low,high}=shell.bounds;
  for(let i=0;i<3;i++){
   const d=axes[i].reduce((s,v,j)=>s+v*eye[j],0);
   const delta=clamp(d,low[i]+.003,high[i]-.003)-d;
   eye=eye.map((x,j)=>x+delta*axes[i][j]);
  }
 }
 $('#clean').onchange=()=>{
  constrain();dirty=true;
  try{localStorage.setItem('atlas.clean',String($('#clean').checked))}catch{}
 };
 try{$('#clean').checked=localStorage.getItem('atlas.clean')!=='false'}catch{}
 function joystick(e){
  const r=stick.getBoundingClientRect(),radius=r.width*.34;
  const x=(e.clientX-r.left-r.width/2)/radius,y=(e.clientY-r.top-r.height/2)/radius;
  const len=Math.max(1,Math.hypot(x,y));side=x/len;forward=-y/len;
  stick.firstElementChild.style.transform='translate('+side*radius+'px,'+(-forward*radius)+'px)';
 }
 function center(){side=forward=0;stickId=null;stick.firstElementChild.style.transform=''}
 stick.onpointerdown=e=>{
  explore();
  if(stickId!==null)return;
  stickId=e.pointerId;stick.setPointerCapture(stickId);joystick(e);
 };
 stick.onpointermove=e=>{if(e.pointerId===stickId)joystick(e)};
 stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(e.pointerId===stickId)center()};
 const distance=()=>{const [a,b]=fingers.values();return Math.hypot(a.x-b.x,a.y-b.y)};
 canvas.onpointerdown=e=>{
  explore();
  canvas.setPointerCapture(e.pointerId);fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 };
 canvas.onpointermove=e=>{
  const p=fingers.get(e.pointerId);if(!p)return;
  const prev=fingers.size===2?distance():0;
  if(fingers.size===1){
   yaw+=(e.clientX-p.x)*.004/zoom;
   pitch=clamp(pitch-(e.clientY-p.y)*.004/zoom,-1.54,1.54);dirty=true;
  }
  p.x=e.clientX;p.y=e.clientY;
  if(prev>5&&distance()>5)magnify(distance()/prev);
 };
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>fingers.delete(e.pointerId);
 canvas.onwheel=e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))};
 canvas.oncontextmenu=e=>e.preventDefault();
 $('#plus').onclick=()=>magnify(1.24);$('#minus').onclick=()=>magnify(1/1.24);
 for(const id of ['up','down']){
   const button=$('#'+id);
   button.onpointerdown=e=>{explore();button.setPointerCapture(e.pointerId);held.add(id)};
   button.onpointercancel=button.onpointerup=button.onlostpointercapture=()=>held.delete(id);
 }
 function pause(){center();fingers.clear();held.clear()}
 window.onblur=pause;document.onvisibilitychange=()=>{pause();if(document.hidden)stop()};
 $('#info').onclick=()=>{stop();pause();$('#help').hidden=false};
 $('#resume').onclick=()=>$('#help').hidden=true;
 const studioButton=$('#openStudio'),frame=$('#studioFrame');
 let reopen=null;
 const closeStudio=t=>{
   frame.hidden=true;$('main').inert=false;pause();sync(t);dirty=true;studioButton.focus();
 };
 studioButton.onclick=async()=>{
   stop();explore();pause();
   if(reopen){
     frame.hidden=false;$('main').inert=true;reopen(+path.value);frame.contentWindow.focus();return;
   }
   studioButton.disabled=true;studioButton.textContent='Loading...';
   try{
     const payload=await model();
     if(payload.seconds.length!==meta.path.length)throw Error('Route mismatch');
     await new Promise((resolve,reject)=>{
       const timeout=setTimeout(()=>reject(Error('Studio timed out')),20000);
       frame.onload=()=>{clearTimeout(timeout);resolve()};
       frame.src='studio.html?v=12';
     });
     stop();explore();pause();frame.hidden=false;$('main').inert=true;
     reopen=frame.contentWindow.launchStudio(payload,+path.value,closeStudio);
     frame.contentWindow.focus();studioButton.textContent='Studio';
   }catch{
     frame.hidden=true;$('main').inert=false;studioButton.textContent='Retry Studio';
   }finally{studioButton.disabled=false}
 };
 window.onkeydown=e=>{
  if(!frame.hidden)return;
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='Escape'){
   if(!$('#help').hidden)$('#help').hidden=true;
   else if(!planBox.hidden)showPlan(false);
   return;
  }
  if(!planBox.hidden)return;
  if(!$('#help').hidden)return;
  if(e.code==='Space'&&e.target.tagName!=='BUTTON'){e.preventDefault();if(!e.repeat)play(mode||'movie');return}
  if(['ArrowUp','ArrowDown','KeyW','KeyS','KeyA','KeyD','KeyQ','KeyE','ShiftLeft'].includes(e.code)){
   explore();e.preventDefault();held.add(e.code);
  }
  if(e.code==='Equal')magnify(1.1);
  if(e.code==='Minus')magnify(1/1.1);
  if(e.code==='KeyR')$('#home').click();
 };
 window.onkeyup=e=>held.delete(e.code);window.onresize=()=>dirty=true;
 let then=0;
 const keyDown=(...names)=>Number(names.some(n=>held.has(n)));
 function tick(now){
  const dt=Math.min(.08,(now-then)/1000);then=now;
  if(!frame.hidden){requestAnimationFrame(tick);return}
  if(running){
   sync(mode==='movie'?video.currentTime:(now-anchor)/1000);
   if(mode==='tour'&&clock>=end)stop();
  }
  const f=forward+keyDown('KeyW')-keyDown('KeyS'),r=side+keyDown('KeyD')-keyDown('KeyA');
  const u=keyDown('up','ArrowUp','KeyE')-keyDown('down','ArrowDown','KeyQ');
  if(f||r||u){
   const speed=dt*(held.has('ShiftLeft')?.29:.105)/Math.max(1,Math.hypot(f,r,u));
   eye[0]+=speed*(f*Math.sin(yaw)+r*Math.cos(yaw));
   eye[1]+=speed*(r*Math.sin(yaw)-f*Math.cos(yaw));eye[2]-=speed*u;dirty=true;
  }
  if(dirty&&video.hidden){constrain();if(planBox.hidden)draw();else renderMap(eye,yaw);dirty=false}
  requestAnimationFrame(tick);
 }
 $('section').hidden=true;$('main').hidden=false;tick(performance.now());
}
function fail(err){
 $('section').hidden=false;bar.hidden=true;
 $('#status').textContent=err.name==='OperationError'?'Unable to unlock. Check the full link.':err.message;
}
canvas.addEventListener('webglcontextlost',()=>fail(Error('Graphics interrupted. Reload the page to resume.')));
openTour().catch(fail);
