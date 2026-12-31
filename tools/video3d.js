// An original, synthetic model. Coordinates are metres in the illustration.
'use strict'
const $=id=>document.getElementById(id)
const add=(a,b)=>a.map((x,i)=>x+b[i]), mul=(a,n)=>a.map(x=>x*n)
const sub=(a,b)=>add(a,mul(b,-1)), unit=a=>mul(a,1/Math.hypot(...a))
const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x]
const mix=(a,b,t)=>add(a,mul(sub(b,a),t))
const rgb=h=>[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255)
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
let seed=736,mesh=[],points=[],grid=[],marker=[]
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
function line(list,a,b,h){list.push(...a,...rgb(h),...b,...rgb(h))}
function face(a,b,c,d,h,k){
 const color=mul(rgb(h),k)
 for(const p of [a,b,c,a,c,d])mesh.push(...p,...color)
 const across=sub(b,a),up=sub(d,a)
 const n=Math.ceil(Math.hypot(...cross(across,up))*66)
 for(let i=0;i<n;i++){
  const p=add(a,add(mul(across,random()),mul(up,random())))
  points.push(...p,...mix(color,[.22,.86,1],random()*.48))
 }
}
function box(x,y,z,w,h,d,color){
 const corners=[]
 for(let i=0;i<8;i++)corners.push([x+(i&1?w:-w)/2,y+(i&2?h:0),z+(i&4?d:-d)/2])
 for(const [a,b,c,e,k] of [[0,1,5,4,.53],[2,3,7,6,1],[0,2,6,4,.65],[1,3,7,5,.76],[0,1,3,2,.7],[4,5,7,6,.9]])
  face(corners[a],corners[b],corners[c],corners[e],color,k)
}
const stone='d4d9ce',wood='c88852',rail='243b4a'
for(let i=-22;i<=22;i++){
 line(grid,[i,-.36,-22],[i,-.36,22],'183044')
 line(grid,[-22,-.36,i],[22,-.36,i],'183044')
}
box(0,-.34,1,14,.28,12,'20414b')
box(0,-.06,1,13.9,.06,11.9,'48776b')
box(0,0,.1,11,.13,8.6,'9ca9a9')
for(let i=0;i<6;i++)box(0,0,4.45+i*.46,2,.14,.39,'c1c9c3')
for(let i=0;i<30;i++)box(0,.13,-3.86+i*.26,9.9,.045,.254,i%3?'c89e77':'bc9168')
// Open roof, two bedrooms and a furnished living area.
box(0,.17,-4,10.2,2.75,.18,stone)
for(const x of [-5,5])box(x,.17,0,.2,2.75,8,stone)
for(const x of [-2.6,2.6]){
 box(x,.17,-1.15,4.9,2.75,.16,stone)
 box(x*.49,.17,-1.15,1.02,2.19,.2,wood)
 box(x*.49+.32,1.21,-1.03,.07,.08,.08,rail)
 box(x,.17,-2.72,2.2,.45,1.9,'657f91')
 box(x,.62,-2.72,2.16,.12,1.86,'d5e5ed')
 box(x,.74,-2.42,2.18,.1,1.22,x<0?'698799':'3b9287')
 for(const dx of [-.5,.5])box(x+dx,.74,-3.36,.86,.15,.42,'fff2d9')
}
box(0,.17,-2.58,.15,2.75,2.84,stone)
box(0,.17,-.98,.76,1.95,.36,'81583c')
for(const s of [-1,1]){
 // Low front sills, window mullions and timber entrance cladding.
 const x=s*3.3
 box(x,.17,3.9,3.55,.48,.18,stone)
 for(const dx of [-1.66,-.55,.55,1.66])box(x+dx,.65,3.9,.07,2.03,.09,rail)
 box(x,2.65,3.9,3.5,.23,.22,stone)
 box(x,.61,3.9,3.55,.08,.28,rail)
 for(let i=0;i<8;i++)box(s*(.72+i*.105),.17,3.9,.084,2.7,.24,wood)
 box(s*1.1,.17,3.77,.86,2.7,.09,rail)
 box(s*4.9,.17,3.9,.22,2.72,.26,stone)
}
box(0,2.62,3.95,3.08,.26,.76,rail)
box(0,2.86,3.95,3.12,.06,.78,stone)
box(-2.55,.18,1.54,3.24,.035,2.9,'789fac')
box(-3.85,.22,1.46,.96,.44,2.66,'277a80')
box(-4.25,.6,1.46,.24,.55,2.7,'28636d')
for(let i=0;i<3;i++)box(-3.75,.66,.61+i*.85,.8,.16,.8,'4db0a4')
for(const z of [.11,2.81])box(-3.84,.35,z,1,.59,.16,'307c7a')
box(-2.42,.21,1.4,.84,.38,1.52,'6b4535')
box(-2.42,.58,1.4,.96,.07,1.64,wood)
box(-2.45,.66,1.2,.32,.06,.45,'ddae58')
box(2.58,.2,1.42,1.92,.79,1.04,wood)
for(const x of [2.1,3.06])for(const z of [.54,2.3]){
 box(x,.17,z,.64,.48,.58,'375069')
 box(x,.64,z+(z>1?.25:-.25),.64,.54,.1,'476c84')
}
for(const x of [-3.4,3.5]){
 box(x,1.16,-1.04,1.46,1,.07,rail)
 box(x,1.22,-.99,1.34,.88,.05,'f8d99c')
 box(x-.22,1.31,-.94,.62,.63,.06,'d47858')
 box(x+.37,1.36,-.94,.4,.44,.06,'357575')
}
function tree(x,z,h){
 box(x,0,z,.2,h,.22,'815d48')
 for(let i=0;i<10;i++)box(x+random()-.5,h-.5+random(),z+random()-.5,.7+random()*.35,.7+random()*.42,.92,['418c73','70aa77','5ba075'][i%3])
}
for(const [x,z,h] of [[6,-3,2],[-6.1,-2,2.6],[-6,4.6,1.7],[5.95,5,1.32]])tree(x,z,h)
for(const s of [-1,1])for(let i=0;i<9;i++)box(s*(2+i*.38),.02,4.65,.36,.28+random()*.38,.56,i%2?'4c936a':'7db57c')
// Keep the ceiling in eye-level views and remove it for the cutaway.
const cut=mesh.length, sampleCut=points.length
box(0,2.92,0,10.3,.2,8.2,'f1eee4')
const ceiling=mesh.splice(cut)
points.length=sampleCut
// Time, camera X/Z and look target X/Z.
const route=[[0,-5.3,6.2,-2,3.4],[24,-3,5.6,-1.5,3],[44,-1.25,5.8,0,3],[53,-.4,5.35,0,1.4],[63,0,4.15,0,.2],[78,0,2.55,-2,1.4],[97,-1,1.1,-4.2,1.4],[112,-.8,.05,-3,-1.1],[125,.25,.15,2.8,1.25],[150,1,2.8,3,.7]]
function pose(t){
 const i=route.findIndex(q=>q[0]>=t)
 const a=route[Math.max(0,i-1)],b=route[i]
 const [,x,z,u,v]=mix(a,b,(t-a[0])/(b[0]-a[0]||1))
 return [[x,1.58,z],[u,1.18,v]]
}
function markerAt(t,eye,front){
 marker=[]
 const right=unit(cross(front,[0,1,0]))
 const end=add(eye,mul(front,1.35))
 const corners=[[-1,-1],[-1,1],[1,1],[1,-1]].map(([x,y])=>add(add(end,mul(right,.78*x)),[0,.46*y,0]))
 corners.forEach((p,i)=>{line(marker,eye,p,'ffca62');line(marker,p,corners[(i+1)%4],'ffca62')})
 for(let j=0;j<150;j++){
  const a=pose(j)[0],b=pose(j+1)[0]
  if(j>t&&j%3===0)continue
  for(const offset of [-.018,0,.018])line(marker,add(a,[offset,0,0]),add(b,[offset,0,0]),j<t?'55ffdc':'75acbb')
 }
 line(marker,eye,[eye[0],.2,eye[2]],'ffca62')
 marker.push(...eye,...rgb('ffcb63'))
}

// Each panel has its own camera and depth buffer.
function renderer(canvas,overview){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:false,preserveDrawingBuffer:true})
 if(!gl)throw Error('Enable WebGL to explore the model.')
 const program=gl.createProgram()
 function compile(type,src){
  const s=gl.createShader(type)
  gl.shaderSource(s,src)
  gl.compileShader(s)
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s))
  gl.attachShader(program,s)
 }
 compile(gl.VERTEX_SHADER,`
 attribute vec3 position,color;
 uniform vec3 eye,right,up,front;
 uniform float aspect,zoom,size;
 varying vec3 shade;
 void main(){
   vec3 p=position-eye;
   float z=dot(p,front);
   gl_Position=vec4(dot(p,right)*zoom/aspect,dot(p,up)*zoom,1.001*z-.08,z);
   gl_PointSize=size;
   shade=color;
 }`)
 compile(gl.FRAGMENT_SHADER,`
 precision mediump float;
 varying vec3 shade;
 void main(){gl_FragColor=vec4(shade,1.);}`)
 gl.linkProgram(program)
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program))
 gl.useProgram(program)
 gl.enable(gl.DEPTH_TEST)
 const loc=n=>gl.getUniformLocation(program,n)
 const attrs=['position','color'].map(n=>gl.getAttribLocation(program,n))
 const cache=new Map()
 function draw(data,type,size=1,from=0,count=data.length/6){
  if(!cache.has(data)){
   const buf=gl.createBuffer()
   gl.bindBuffer(gl.ARRAY_BUFFER,buf)
   gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
   cache.set(data,buf)
  }else gl.bindBuffer(gl.ARRAY_BUFFER,cache.get(data))
  attrs.forEach((a,i)=>{gl.enableVertexAttribArray(a);gl.vertexAttribPointer(a,3,gl.FLOAT,false,24,i*12)})
  gl.uniform1f(loc('size'),size)
  gl.drawArrays(type,from,count)
 }
 return (eye,front,fov,mode)=>{
  const ratio=Math.min(devicePixelRatio,2)
  const w=Math.round(canvas.clientWidth*ratio),h=Math.round(canvas.clientHeight*ratio)
  if(!w||!h)return
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  gl.viewport(0,0,w,h)
  const right=unit(cross(front,[0,1,0]))
  for(const [key,v] of Object.entries({eye,right,up:cross(right,front),front}))gl.uniform3fv(loc(key),v)
  gl.uniform1f(loc('aspect'),w/h)
  gl.uniform1f(loc('zoom'),1/Math.tan(fov/2))
  const orbit=overview&&mode!==2
  if(orbit)gl.clearColor(.035,.077,.125,1)
  else gl.clearColor(.62,.8,.89,1)
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
  if(orbit)draw(grid,gl.LINES)
  if(mode===1)draw(points,gl.POINTS,2*ratio)
  else draw(mesh,gl.TRIANGLES)
  if(!orbit)draw(ceiling,gl.TRIANGLES)
  if(orbit){
   gl.disable(gl.DEPTH_TEST)
   draw(marker,gl.LINES,1,0,marker.length/6-1)
   draw(marker,gl.POINTS,11*ratio,marker.length/6-1,1)
   gl.deleteBuffer(cache.get(marker))
   cache.delete(marker)
   gl.enable(gl.DEPTH_TEST)
  }
 }
}
let mode=0,yaw,pitch,range,walkYaw,walkPitch,walkZoom,shift
function reset(){
 yaw=.5; pitch=.58; range=20;walkYaw=0;walkPitch=0;walkZoom=1;shift=[0,0,0]
}
reset()
let world,wide,detail
try{
 world=renderer($('world'),true)
 wide=renderer($('go'),false)
 detail=renderer($('phone'),false)
}catch(error){
 $('hint').textContent=error.message
 throw error
}
const timeline=$('timeline'),play=$('play')
let time=+timeline.value,playing=false,speed=4
function render(){
 const [eye,look]=pose(time),front=unit(sub(look,eye))
 const side=unit(cross(front,[0,1,0]))
 wide(eye,front,1.08,0)
 detail(add(eye,mul(side,.09)),front,.72,0)
 if(mode>=2){
  const a=Math.atan2(front[0],-front[2])+walkYaw,b=walkPitch+Math.asin(front[1])
  world(add(eye,shift),[Math.sin(a)*Math.cos(b),Math.sin(b),-Math.cos(a)*Math.cos(b)],(mode===3?1.08:1.12)*walkZoom,2)
 }else{
  markerAt(time,eye,front)
  const v=[Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)]
  world(add([0,.72,1],mul(v,range*Math.max(.86,1.08*canvas.clientHeight/canvas.clientWidth))),mul(v,-1),.84,mode)
 }
 const seconds=Math.floor(time)
 $('time').textContent=[Math.floor(seconds/60),seconds%60].map(x=>String(x).padStart(2,'0')).join(':')
 $('cursor').style.left=time/1.5+'%'
 timeline.value=time
 const chapter=time<58?0:time<90?1:2
 $('location').textContent=['Exterior','Doorway','Interior'][chapter]
 document.querySelectorAll('.chapters button').forEach((b,i)=>b.classList.toggle('active',i===chapter))
 const active=[0,45,90].flatMap((start,i)=>time>=start&&time<=start+60?[i+1]:[])
 $('joinText').textContent=active.length===2?'Sections '+active.join(' + ')+' share 15 seconds. Common GoPro poses tie their maps together.':'Section '+active[0]+' of 3 · Both cameras follow the same route. Each section covers 60 seconds.'
}
const canvas=$('world'),stick=$('stick'),keys=new Set(),touches=new Map()
let last=0,stickId=null,strafe=0,forward=0,frame=0
function schedule(){
 if(!frame){last=performance.now();frame=requestAnimationFrame(tick)}
}
function controls(){
 play.textContent=playing?'Ⅱ Pause':time>=150?'↻ Replay':'▶ Play'
 $('videoMode').textContent=mode===3&&playing?'Ⅱ Camera replay':'▶ Camera replay'
 $('tourMode').textContent=mode===4&&playing?'Ⅱ 3D tour':'▶ 3D tour'
 ;['videoMode','tourMode','freeMode'].forEach((id,i)=>$(id).setAttribute('aria-pressed',mode===[3,4,2][i]))
 document.querySelectorAll('#modes button').forEach((el,j)=>el.setAttribute('aria-pressed',mode===j))
 $('viewTitle').textContent=['Map','Point cloud','Explore','Camera replay','3D tour'][mode]
 $('hint').textContent=mode===2?'Drag to look · WASD or stick to move':mode===3?'Simulated GoPro · Drag to explore':mode===4?'Drag to look around':'Drag to orbit · Pinch or scroll to zoom'
 document.querySelector('.key').hidden=mode>=2
 for(const id of ['stick','rise','fall'])$(id).hidden=mode!==2
}
function pause(){playing=false;controls()}
function seek(t){
 time=clamp(t,0,150);shift=[0,0,0]
 if(time===150)pause()
 render()
}
function start(){
 if(time>=150)time=0
 playing=true;controls();schedule()
}
function view(next,auto=false){
 if(next===mode&&auto&&playing){pause();return}
 clearMotion()
 if(next!==2||mode<2||mode===3)reset()
 mode=next
 if(auto)start()
 else if(mode===2)pause()
 controls();render()
}
function explore(){
 if(mode===2)return
 mode=2;pause()
}
function tick(now){
 frame=0
 const dt=Math.min(.12,(now-last)/1000)
 last=now
 if(playing)seek(time+dt*speed)
 if(mode===2&&(keys.size||forward||strafe)){
  const f=forward+keys.has('KeyW')-keys.has('KeyS'),r=strafe+keys.has('KeyD')-keys.has('KeyA')
  const u=Number(keys.has('ArrowUp'))-keys.has('ArrowDown')
  const [a,b]=pose(time),d=sub(b,a),theta=Math.atan2(d[0],-d[2])+walkYaw
  const distance=dt*2.15/Math.max(1,Math.hypot(f,r,u))
  shift=add(shift,mul([Math.sin(theta)*f+Math.cos(theta)*r,u,-Math.cos(theta)*f+Math.sin(theta)*r],distance))
  shift[1]=clamp(shift[1],-1.45,6)
  render()
 }
 if(playing||keys.size||forward||strafe)frame=requestAnimationFrame(tick)
}
play.onclick=()=>{
 if(playing)return pause()
 if(mode===2){mode=4;reset()}
 start()
}
timeline.oninput=()=>{seek(+timeline.value);pause()}
$('speed').onclick=()=>{speed=speed===8?1:speed*2;$('speed').textContent=speed+'×'}
document.querySelectorAll('.chapters button').forEach(b=>b.onclick=()=>{reset();seek(+b.dataset.time);pause()})
document.querySelectorAll('#modes button').forEach((b,i)=>b.onclick=()=>view(i))
$('videoMode').onclick=()=>view(3,true)
$('tourMode').onclick=()=>view(4,true)
$('freeMode').onclick=()=>view(2)
function zoom(f){range=clamp(range*f,8,42);walkZoom=clamp(walkZoom*f,.38,1.5);render()}
$('plus').onclick=()=>zoom(.86)
$('minus').onclick=()=>zoom(1.16)
$('reset').onclick=()=>{reset();render()}
canvas.onwheel=e=>{e.preventDefault();zoom(Math.exp(e.deltaY*.001))}
function center(){forward=strafe=0;stickId=null;stick.firstElementChild.style.transform=''}
function clearMotion(){center();keys.clear();touches.clear()}
function steer(e){
 if(stickId!==e.pointerId)return
 const box=stick.getBoundingClientRect(),radius=box.width*.34
 const x=(e.clientX-box.left-box.width/2)/radius,y=(e.clientY-box.top-box.height/2)/radius
 const length=Math.max(1,Math.hypot(x,y))
 strafe=x/length;forward=-y/length
 stick.firstElementChild.style.transform='translate('+strafe*radius+'px,'+(-forward*radius)+'px)'
 schedule()
}
stick.onpointerdown=e=>{
 if(stickId!==null)return
 stickId=e.pointerId;stick.setPointerCapture(stickId);steer(e)
}
stick.onpointermove=steer
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(stickId===e.pointerId)center()}
const gap=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)}
canvas.onpointerdown=e=>{
 canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY})
}
canvas.onpointermove=e=>{
 const point=touches.get(e.pointerId);if(!point)return
 const old=touches.size===2?gap():0
 const dx=(e.clientX-point.x)*.006,dy=(e.clientY-point.y)*.006
 point.x=e.clientX;point.y=e.clientY
 if(touches.size>1){if(old>4&&gap()>4)zoom(old/gap());return}
 if(mode===3)explore()
 if(mode>=2){walkYaw+=dx;walkPitch=clamp(walkPitch-dy,-1,1)}
 else{yaw-=dx;pitch=clamp(pitch+dy,.1,1.52)}
 render()
}
canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>touches.delete(e.pointerId)
for(const [id,code] of [['rise','ArrowUp'],['fall','ArrowDown']]){
 const button=$(id)
 button.onpointerdown=e=>{button.setPointerCapture(e.pointerId);keys.add(code);schedule()}
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=()=>keys.delete(code)
}
window.addEventListener('keydown',e=>{
 if(mode<2||e.ctrlKey||e.altKey||e.metaKey||e.target===timeline)return
 if(!['KeyW','KeyD','KeyS','KeyA','ArrowUp','ArrowDown'].includes(e.code))return
 e.preventDefault();explore();keys.add(e.code);schedule()
})
window.addEventListener('keyup',e=>keys.delete(e.code))
window.addEventListener('blur',clearMotion)
document.addEventListener('visibilitychange',()=>{if(document.hidden){clearMotion();pause()}})
window.addEventListener('resize',render)
controls();render()
