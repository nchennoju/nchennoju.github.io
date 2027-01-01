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
  const response=await fetch(name+'.bin'+(name==='clean'?'?v=4':''));
  if(!response.ok)throw Error('Scan unavailable. Please retry in a moment.');
  const bytes=new Uint8Array(await response.arrayBuffer());
  const raw=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),additionalData:new TextEncoder().encode(name)},key,bytes.subarray(12));
  if(name==='film')return new Blob([raw],{type:'video/mp4'});
  bar.value++;
  $('#status').textContent='Loading scene · '+Math.round(bar.value/bar.max*100)+'%';
  if(img)return new Blob([raw],{type:name.endsWith('jpg')?'image/jpeg':'image/png'});
  return new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 const meta=JSON.parse(new TextDecoder().decode(await load('meta')));
 const prog=gl.createProgram();
 gl.attachShader(prog,shader(gl.VERTEX_SHADER,`#version 300 es
 layout(location=0)in vec3 xyz;
 layout(location=1)in vec3 rgb;
 layout(location=2)in vec2 coord;
 uniform float scale;
 uniform vec3 eye;
 uniform vec4 angle;
 uniform vec2 lens;
 out vec3 pos,color;
 out vec2 uv;
 void main(){
   pos=xyz*scale;color=rgb;uv=coord;
   vec3 v=pos-eye;
   float side=dot(v.xy,angle.xy),ahead=dot(v.xy,vec2(angle.y,-angle.x));
   float depth=angle.z*ahead-angle.w*v.z;
   gl_Position=vec4(vec2(side,-angle.z*v.z-angle.w*ahead)*lens,depth*1.0002-.0016,depth);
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
 uniform int layer;
 uniform bool clean;
 uniform sampler2D roomAtlas, sceneRGB;
 vec3 continueEdges(vec3 base,float photo){
   ivec2 size=textureSize(sceneRGB,0);
   ivec2 pixel=ivec2(gl_FragCoord.xy);
   vec3 sum=vec3(0.);
   float total=0.,nearest=200.;
   for(int j=0;j<8;j++){
     vec2 dir=vec2(cos(float(j)*.785398),sin(float(j)*.785398));
     for(int k=0;k<8;k++){
       float r=float(1<<k);
       ivec2 p=pixel+ivec2(round(dir*r));
       if(any(lessThan(p,ivec2(0)))||any(greaterThanEqual(p,size)))break;
       vec3 sampleRGB=texelFetch(sceneRGB,p,0).rgb;
       if(sampleRGB.r>.997&&sampleRGB.g<.003&&sampleRGB.b>.997)continue;
       float w=1./(1.+r*r);
       w/=1.+2.*length(sampleRGB-base);
       sum+=w*sampleRGB;
       total+=w;nearest=min(nearest,r);
       break;
     }
   }
   if(total<=0.)return base;
   float blend=mix(.95,.68,smoothstep(1.,135.,nearest))*(1.-photo);
   return mix(base,sum/total,blend);
 }
 out vec4 result;
 void main(){
  vec3 base=layer==3?texture(roomAtlas,uv).rgb*vec3(.915,1.105,1.443):color;
  if(layer==0 && uv.x>=0.)base=texture(atlas,uv).rgb;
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
    if(clean){
      float angleMatch=smoothstep(.91,.998,dot(ray,normalize(d)));
      float nearView=1.-smoothstep(.015,.18,dist);
      conf=max(conf,angleMatch*nearView*(1.-smoothstep(.415,.49,edge)));
    }
    if(layer==3){
      float coverage=1.-smoothstep(.47,.49,edge);
      float close=1.-smoothstep(.022,.13,dist);
      conf=max(conf,close*coverage*smoothstep(.85,.993,dot(ray,normalize(d))));
    }
    float weight=pow(conf,4.)/(.0004+dist*dist);
    sum+=textureLod(photos,st,0.).rgb*weight;
    total+=weight;best=max(best,conf);
   }
   float trust=smoothstep(.09,.88,best);
   if(total>.00001)base=mix(base,sum/total,trust);
   if(layer==3)base=continueEdges(base,trust);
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
 const objects=[];
 const edgeTexture=gl.createTexture();
function captureEdges(){
 gl.activeTexture(gl.TEXTURE0+7);
 gl.bindTexture(gl.TEXTURE_2D,edgeTexture);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
 gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGBA,0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,0);
 gl.uniform1i(loc('sceneRGB'),7);
 gl.activeTexture(gl.TEXTURE0);
}
 async function geometry(){
  for(const name of groups){
   const vao=gl.createVertexArray();objects.push(vao);
   const names=[name+'v',name+'c',name+'f'];
   if(name==='main')names.push('uv');
   const blocks=name==='clean' ? [
     Int16Array.from(shell.v,x=>Math.round(x*32767/meta.clean[0])),
     Uint8Array.from(shell.c),
     Uint32Array.from({length:meta.clean[1]},(_,j)=>Math.floor(j/6)*4+[0,1,2,0,2,3][j%6]),
     Int16Array.from(shell.texture.uv,x=>Math.round(x*32767))
   ] : await Promise.all(names.map(n=>load(n)));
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
 const reset=()=>{go(Number(new URLSearchParams(location.search).get("frame"))||1118);zoom=1;magnify(1)};
 $('#home').onclick=()=>{explore();clock=0;reset()};reset();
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
    if(i===3)captureEdges();
    gl.bindVertexArray(objects[i]);
    gl.stencilMask(1<<i);gl.stencilFunc(i?gl.EQUAL:gl.ALWAYS,1<<i,(1<<i)-1);
    gl.uniform1i(loc('layer'),i);gl.uniform1f(loc('scale'),meta[name][0]);
    gl.drawElements(gl.TRIANGLES,meta[name][1],gl.UNSIGNED_INT,0);
   });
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
 window.onkeydown=e=>{
  if(e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='Escape')$('#help').hidden=true;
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
  if(dirty&&video.hidden){constrain();draw();dirty=false}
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
