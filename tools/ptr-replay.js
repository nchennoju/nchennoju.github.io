'use strict';
const [samples,fixes,peak,camera,flags]=ptrFlight;
const $=id=>document.getElementById(id),clamp=(n,l,h)=>Math.max(l,Math.min(n,h)), PI=Math.PI;
const duration=samples.at(-1)[0],camStart=camera[0][0],camEnd=camera.at(-1)[0],liftoff=3283/111;
const mut='#99aec3',gridColor='#26394e',blue='#71bfff',mint='#61e8c5',gold='#ffc16d',
 ground='#142c3d',mesh='#2c455a',guide='#50677e',trace='#415875',cord='#b8c7d9';
const inertial=samples.map(row=>[0,0,0,...row.slice(5,9)]),assisted=samples.map(row=>[0,0,0,...row.slice(9)]);
let useCamera=true;
function context(c){
 let w=c.clientWidth,h=c.clientHeight,r=Math.min(devicePixelRatio||1,2);
 if(c.width!==Math.round(w*r)||c.height!==Math.round(h*r)){c.width=Math.round(w*r);c.height=Math.round(h*r)}
 let g=c.getContext('2d');g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);return [g,w,h]
}
function path(g,pts,color,width=1,dash=[],fill=false){
 if(!pts.length)return;g.beginPath();for(let [x,y] of pts)g.lineTo(x,y);
 if(fill){g.closePath();g.fillStyle=color;g.fill()}else{g.setLineDash(dash);g.strokeStyle=color;g.lineWidth=width;g.stroke();g.setLineDash([])}
}
function dot(g,x,y,r,c){g.beginPath();g.arc(x,y,r,0,2*PI);g.fillStyle=c;g.fill()}
function text(g,s,x,y,c=mut,size=11,align='left'){g.font='600 '+size+'px Consolas, monospace';g.textAlign=align;g.fillStyle=c;g.fillText(s,x,y)}

let t=40,az=.22,tilt=.48,feet=false,zoom=false,playing=false,raf=0;
const unit=()=>feet?'ft':'m',convert=h=>feet?h/.3048:h;
const height=h=>convert(h).toLocaleString('en-US',{minimumFractionDigits:1,maximumFractionDigits:1})+' '+unit();
// Packed frames align with the recorded altitude timestamps. The original
// OpenGL viewer applied incremental Y, Z, X rotations before drawing each frame.
let orbit=0,elevation=0;
// Illustrative canopy cue. Derive every frame from the log clock so seeks are reversible.
function ease(u){u=clamp(u,0,1);return u*u*(3-2*u)}
function drawCanopy(g,w,h,anchor,elapsed,lift){
 const {sin,cos}=Math;
 const open=ease((elapsed-.24)/1.12);
 const span=Math.min(w*.33,h*.31);
 const radius=span*(.10+.90*open);
 const rise=span*(.26+.48*open);
 const sway=.11*sin(elapsed*1.75)*open;
 const cx=anchor[0]+(w/2-anchor[0])*lift+sway*span;
 const cy=anchor[1]+(h*.32-anchor[1])*lift-rise*.14*(1-lift);
 const angle=.22*Math.sin(elevation+.8);
 // Project curved fabric panels around the canopy's vertical axis.
 const panels=[],ribs=16;
 function node(i,v){
  const a=2*PI*i/ribs+orbit;
  const radial=radius*sin(v*PI/2);
  const dx=radial*cos(a),dz=radial*sin(a);
  const dy=-rise*cos(v*PI/2)+angle*dz;
  return [cx+dx*cos(sway)-dy*sin(sway),cy+dy*cos(sway)+dx*sin(sway),dz]
 }
 for(let i=0;i<ribs;i++){
  const edge=node(i,1);
  path(g,[anchor,edge],cord,.85);
  const points=[];
  for(let k=0;k<=10;k++)points.push(node(i,k/10));
  const mid=node(i+.5,1);mid[1]+=.045*radius;points.push(mid);
  for(let k=10;k>=0;k--)points.push(node(i+1,k/10));
  panels.push({points,depth:mid[2],light:mid[0]<cx,i})
 }
 for(const p of panels.sort((a,b)=>a.depth-b.depth)){
  const shade=g.createLinearGradient(cx,cy-rise,cx,cy+.28*radius);
  shade.addColorStop(0,p.i%2?'#fff6e8':'#ffb366');
  shade.addColorStop(.6,p.i%2?'#f3f7fb':'#ff6129');
  shade.addColorStop(1,p.i%2?'#90adcb':'#ab2c19');
  path(g,p.points,shade,1,[],true);
  path(g,p.points,'#2534454d',.65)
 }
}
function drawAttitude(i){
 const [g,w,h]=context($('attitude')), {sin,cos}=Math;
 const poses=useCamera?assisted:inertial;
 const next=Math.min(i+1,poses.length-1),a=poses[i],b=poses[next];
 const f=i===next?0:clamp((t-samples[i][0])/(samples[next][0]-samples[i][0]),0,1);
 const sign=a.slice(3).reduce((s,v,k)=>s+v*b[k+3],0)<0?-1:1;
 const q=a.slice(3).map((v,k)=>v*(1-f)+sign*f*b[k+3]);
 const norm=Math.hypot(...q),[x,y,z,r]=q.map(v=>v/norm);
 const elapsed=t-peak[0],lift=ease(elapsed/.78);
 const centerY=h*(.5+.19*lift);
 const size=Math.min(w,h)*(.405-.19*lift);
 function point(axial,side,depth){
  const u=side,v=axial,d=-depth;
  const X=(1-2*(y*y+z*z))*u+2*(x*y-r*z)*v+2*(x*z+r*y)*d;
  const Y=2*(x*y+r*z)*u+(1-2*(x*x+z*z))*v+2*(y*z-r*x)*d;
  const Z=2*(x*z-r*y)*u+2*(y*z+r*x)*v+(1-2*(x*x+y*y))*d;
  const zView=Z*cos(orbit)-X*sin(orbit);
  return [w/2+size*(X*cos(orbit)+Z*sin(orbit)),centerY-size*(Y*cos(elevation)-zView*sin(elevation)),Y*sin(elevation)+zView*cos(elevation)]
 }
 g.strokeStyle=gridColor;
 for(const rad of [.55,1]){g.beginPath();g.arc(w/2,centerY,size*rad,0,2*PI);g.stroke()}
 for(let j=0;j<36;j++){
  const u=j*PI/18;
  path(g,[1,1.04].map(k=>[w/2+size*k*cos(u),centerY+size*k*sin(u)]),'#44647d')
 }
 const cue=$('chuteCue');
 cue.hidden=elapsed<0;
 if(elapsed>=0){
  cue.textContent=elapsed<1.36?'Canopy opening · Illustration':'Parachute · Illustration';
  drawCanopy(g,w,h,point(.36,0,0),elapsed,lift)
 }
 const roll=0;
 let faces=[];
 const rings=[[-.88,.085],[-.73,.11],[-.55,.11],[.19,.11],[.31,.11],[.61,.11],[.8,.078],[1,0]];
 for(let i=0;i<7;i++)for(let j=0;j<24;j++){
  const v=(k,l)=>point(rings[k][0],rings[k][1]*cos(l*PI/12),rings[k][1]*sin(l*PI/12));
  let face=[v(i,j),v(i+1,j),v(i+1,j+1),v(i,j+1)];
  let l=.68+.32*cos(j*PI/12+roll-2.2);
  const rgb=[[81,104,126],[248,108,40],[234,241,250],[30,55,79],[235,242,252],[255,97,33],[255,106,37]][i];
  faces.push([face,'rgb('+rgb.map(k=>Math.round(k*l))+')'])
 }
 for(let j=0;j<4;j++){let a=j*PI/2;faces.push([[[-.83,.1],[-.9,.34],[-.74,.34],[-.42,.1]].map(([x,r])=>point(x,r*cos(a),r*sin(a))),j%2?'#fe672e':'#7e9db4'])}
 const depth=f=>f[0].reduce((s,p)=>s+p[2],0);
 for(let [pts,color] of faces.sort((a,b)=>depth(a)-depth(b))){path(g,pts,color,1,[],true);path(g,pts,color,.7)}

 // Relative display angles, with body Z along the model Y axis.
 const angles=[Math.atan2(2*(r*x-y*z),1-2*(x*x+z*z)),Math.asin(clamp(-2*(r*z+x*y),-1,1)),Math.atan2(2*(r*y-x*z),1-2*(y*y+z*z))];
 angles.forEach((a,k)=>$('angle'+k).textContent=(a*180/PI).toFixed(1)+'°')
}
let dragStart;
$('attitude').onpointerdown=e=>{dragStart=[e.clientX,e.clientY,orbit,elevation];e.target.setPointerCapture(e.pointerId)};
$('attitude').onpointermove=e=>{
 if(!e.target.hasPointerCapture(e.pointerId))return;
 orbit=dragStart[2]+(e.clientX-dragStart[0])*.012;
 elevation=clamp(dragStart[3]+(e.clientY-dragStart[1])*.012,-1.5,1.5);
 drawAttitude(sampleIndex())
};
$('resetPose').onclick=()=>{orbit=elevation=0;drawAttitude(sampleIndex())};


function sampleIndex(){
 let lo=0,hi=samples.length;
 while(lo+1<hi){let m=(lo+hi)>>1;if(samples[m][0]<=t)lo=m;else hi=m}
 return lo
}
function drawTrack(shown,pos,preview){
 let [g,w,h]=context($('track')),a=Math.cos(az),b=Math.sin(az),s=Math.sin(tilt),c=Math.cos(tilt);
 function rotate([x,y,z]){x+=925;y+=550;return [a*x+b*y,(b*x-a*y)*s-z*c]}
 const points=fixes.map(([u,x,y,z])=>[x,y,z]),corners=[[-2100,-1400,0],[300,-1400,0],[300,300,0],[-2100,300,0]];
 const extra=preview.mc?preview.mc.contours.flatMap(([ring])=>ring.map(([dx,dy])=>[preview.mc.x+dx,preview.mc.y+dy,preview.mc.z])):[];
 const all=points.concat(corners,preview.fit,extra).map(rotate),xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
 const left=Math.min(...xs),right=Math.max(...xs),up=Math.min(...ys),bottom=Math.max(...ys);
 const scale=Math.min((w-82)/(right-left),(h-82)/(bottom-up));
 function project(p){let [x,y]=rotate(p);return [w/2+(x-(left+right)/2)*scale,h/2+(y-(up+bottom)/2)*scale]}
 path(g,corners.map(project),ground,1,[],true);
 for(let x=-2000;x<=300;x+=250)path(g,[[x,-1400,0],[x,300,0]].map(project),mesh);
 for(let y=-1250;y<=300;y+=250)path(g,[[-2100,y,0],[300,y,0]].map(project),mesh);
 if(!shown)return;
 const visible=points.slice(0,shown),p=visible.at(-1),end=project(p);
 for(const v of visible)path(g,[project(v),project([v[0],v[1],0])],guide,1,[2,4]);
 for(let i=1;i<shown;i++)path(g,[project(points[i-1]),project(points[i])],blue,2,fixes[i][0]-fixes[i-1][0]>2?[4,5]:[]);
 for(let v of visible)dot(g,...project(v),2.8,blue);
 dot(g,...project(points[0]),4,mint);dot(g,...end,4,gold);
 if(pos){
  const cur=project(pos);
  path(g,[end,cur],mint,2,[3,3]);
  dot(g,...cur,7,'#55ebcd42');dot(g,...cur,4,mint)
 }
 forecast.draw(g,project,preview);
 let [x,y]=project(points[0]);text(g,'START',x,y+19,mint,10,'center');
 text(g,fixes[shown-1][0].toFixed(2)+' s',end[0],end[1]-12,gold,11,'center');
 path(g,[[24,32],[24+b*16,32-a*16]],mint,2);text(g,'N',24+b*22,35-a*22,mint,10,'center')
}
let chartCache;
function drawChart(alt,preview){
 let [g,w,h]=context($('chart')),limit=zoom?90:duration;
 const step=feet?2000:1000;
 const max=Math.max(feet?10000:3000,Math.ceil(convert(preview.z??0)/step)*step);
 let X=u=>52+u/limit*(w-76),Y=z=>h-38-(h-78)*z/max;
 for(let k=0;k<=4;k++){let y=Y(k*max/4);path(g,[[52,y],[w-24,y]],gridColor);text(g,k*max/4,44,y+4,mut,10,'right')}
 text(g,unit(),44,22,mut,11,'right');
 for(let k=0;k<=3;k++)text(g,Math.round(limit*k/3)+'s',X(limit*k/3),h-12,mut,10,'center');
 // Rasterize the unchanged log once per viewport, units and palette.
 const key=[w,h,g.canvas.width,g.canvas.height,limit,feet,max,blue,trace].join('|');
 if(chartCache?.key!==key){
  const curve=new Path2D();
  for(const [u,v] of samples){if(u>limit)break;curve.lineTo(X(u),Y(convert(v)))}
  function layer(color,width){
   const canvas=document.createElement('canvas');
   canvas.width=g.canvas.width;canvas.height=g.canvas.height;
   const ctx=canvas.getContext('2d');ctx.setTransform(g.getTransform());
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(curve);return canvas
  }
  chartCache={key,base:layer(trace,2),active:layer(blue,2.3)}
 }
 g.fillStyle='#57e4c019';g.fillRect(X(camera[0][0]),30,X(camera.at(-1)[0])-X(camera[0][0]),h-65);
 g.drawImage(chartCache.base,0,0,w,h);
 g.save();g.beginPath();g.rect(0,0,X(t),h);g.clip();
 g.drawImage(chartCache.active,0,0,w,h);g.restore();
 let x=X(t),y=Y(convert(alt));path(g,[[x,33],[x,h-32]],mint,1,[3,3]);dot(g,x,y,4,mint);
 if(preview.z!==null){
  g.save();g.beginPath();g.rect(52,32,w-76,h-66);g.clip();
  path(g,[[x,y],[X(preview.end),Y(convert(preview.z))]],'#ff91cd',2.4,[4,3]);
  dot(g,X(preview.end),Y(convert(preview.z)),3,'#ff91cd');g.restore()
 }
 let px=X(peak[0]),py=Y(convert(peak[1]));dot(g,px,py,4,gold);text(g,peak[0].toFixed(2)+' s',px,py-12,gold,11,'center')
}

// All sources are driven by the avionics clock, even when video cannot be decoded.
const video=$('video');
function before(rows,time){
 let lo=0,hi=rows.length;
 while(lo+1<hi){const m=(lo+hi)>>1;if(rows[m][0]<=time)lo=m;else hi=m}
 return lo
}
function status(id,msg,color){
 const e=$(id);
 if(e.textContent!==msg)e.textContent=msg;
 e.className=color;
}
function horizontal(shown,alt,flag){
 const prev=fixes[shown-1],next=fixes[shown],age=t-prev[0];
 if(flag!==1)return null;
 if(shown===1&&t<=liftoff)return [0,0,alt];
 if(next&&next[0]-prev[0]<=2){
  const f=age/(next[0]-prev[0]);
  return [prev[1]+f*(next[1]-prev[1]),prev[2]+f*(next[2]-prev[2]),alt]
 }
 return age<=1?[prev[1],prev[2],alt]:null;
}
let pending=false,failed=false,lastSeek=-1e5;
function syncVideo(active,j){
 const p=camera[j],next=camera[Math.min(j+1,camera.length-1)];
 const f=clamp((t-p[0])/(next[0]-p[0]||1),0,1);
 const timestamp=p[1]+f*(next[1]-p[1]);
 const off=!active||failed;
 video.hidden=off;$('slate').hidden=!off;
 $('watch').hidden=failed;
 if(off){
  video.pause();
  const future=t<camStart;
  $('reason').textContent=active?'Playback unavailable':future?'Camera starts at '+camStart.toFixed(2)+' s':'Camera recording ended';
  $('message').textContent=active?'Offline optical measurements remain available.':future?'Avionics are already recording.':'Telemetry continues to the end of the log.';
  $('videoStamp').textContent='—';
  $('cameraNote').textContent='Camera window · '+camStart.toFixed(2)+' – '+camEnd.toFixed(2)+' s';
  status('film',active?'Unavailable':future?'Not started':'Ended',active?'bad':'off');
  return
 }
 const speed=Number($('speed').value);
 const from=camera[Math.max(0,j-6)],to=camera[Math.min(j+6,camera.length-1)];
 const slope=(to[1]-from[1])/(to[0]-from[0]);
 const step=playing&&speed>4;
 if(!playing||step)video.pause();
 const drift=Math.abs(timestamp-video.currentTime);
 const now=performance.now();
 if(video.readyState>=1&&drift>(playing&&!step ? .14 : .018)&&
    (!playing||(!video.seeking&&now-lastSeek>90))){
  video.currentTime=timestamp;lastSeek=now
 }
 if(playing&&!step){
  const rate=clamp(speed*Math.round(slope*10)/10,.25,8);
  if(video.playbackRate!==rate)video.playbackRate=rate;
  if(video.paused&&!pending&&video.readyState>=2){
   pending=true;video.play().catch(e=>{if(e.name!=='AbortError')failed=true}).finally(()=>pending=false)
  }
 }
 const ready=video.readyState>=2&&!video.seeking&&drift<.22;
 status('film',ready?(step?'Sampled':'In sync'):'Syncing',ready?'good':'warn');
 $('videoStamp').textContent=timestamp.toFixed(2)+' / 43.98 s';
 $('cameraNote').textContent=step?'High speed · Sampled frames':ready?'Onboard camera · Estimated sync':'Aligning video to log time…';
}
function rotationChart(){
 const [g,w,h]=context($('rotation')),X=u=>28+(u-camStart)/(camEnd-camStart)*(w-42);
 const Y=v=>10+(h-31)*(520-v)/850;
 for(const y of [0,250,500,-250]){
  path(g,[[28,Y(y)],[w-12,Y(y)]],gridColor);text(g,y,25,Y(y)+3,mut,9,'right')
 }
 for(let x=25;x<camEnd;x+=10)text(g,x+'s',X(x),h-5,mut,10,'center');
 path(g,samples.filter(r=>r[0]>=camStart&&r[0]<=camEnd).map(r=>[X(r[0]),Y(r[3])]),blue,1.6);
 let pts=[];
 for(const r of camera){
  if(r[2]!==null)pts.push([X(r[0]),Y(r[2])]);
  else if(pts.length){path(g,pts,gold,1.5);pts=[]}
 }
 path(g,pts,gold,1.5);
 if(t>=camStart&&t<=camEnd)path(g,[[X(t),5],[X(t),h-17]],mint,1.6)
}
function render(){
 const i=sampleIndex(),row=samples[i],alt=row[1],shown=before(fixes,t)+1;
 const flag=flags[before(flags,t)][1],pos=horizontal(shown,alt,flag);
 const j=before(camera,t),active=t>=camStart&&t<=camEnd,obs=camera[j];
 const optical=active&&obs[2]!==null,weighted=optical&&obs[3]>0&&useCamera;
 if(t>90)zoom=false;
 $('zoom').textContent=zoom?'Full log':'First 90 s';
 $('unit').textContent=feet?'Show m':'Show ft';
 $('time').value=t;$('stamp').textContent=t.toFixed(2)+' s';
 $('since').textContent='T'+(t>=liftoff?'+':'−')+Math.abs(t-liftoff).toFixed(2)+' s';
 $('height').textContent=height(alt);$('peak').textContent=height(peak[1]);
 $('east').textContent=pos?height(pos[0]):'—';
 $('north').textContent=pos?height(pos[1]):'—';
 const cs=Math.round(t*100);
 $('clock').textContent=Math.floor(cs/6000)+':'+((cs%6000)/100).toFixed(2).padStart(5,'0')+' / 18:01';
 const prev=fixes[shown-1];
 $('gpsNote').textContent=!pos?'Last fix '+prev[0].toFixed(2)+' s · XY unknown':
    shown===1?'Pad reference · Last recorded XY':shown===fixes.length?'Last GPS position · Height from BMP':'Interpolated XY · Height from BMP';
 status('gps',flag<0?'No reports':!flag?'Void':!pos?'No update':shown===1?'Valid · Pad':'Valid',flag<0?'off':!flag?'bad':!pos?'warn':'good');
 for(const [id,n,u] of [['bmp',row[4],' hPa'],['gyro',row[3],' °/s Z'],['acc',row[2],' raw']]){
  status(id,Number.isFinite(n)?n.toFixed(2)+u:'Missing',Number.isFinite(n)?'good':'bad');
  $(id).title=Number.isFinite(n)?'Reporting a recorded sample':'No reading available'
 }
 status('vision',!active?'Outside clip':!optical?'Weak features':!useCamera?'Disabled':weighted?'Fused '+Math.round(obs[3]*100)+'%':'Rejected',
        !active||!useCamera?'off':weighted?'good':'warn');
 $('rateValue').textContent=optical?obs[2].toFixed(1)+' °/s':'No optical rate';
 $('attNote').textContent=weighted?'Gyro + optical rotation':'Gyro integration · Drift possible';
 syncVideo(active,j);
 const preview=forecast.update(i,shown,flag);
 // The compact player hides inactive canvases, which have no drawable area.
 if($('track').clientWidth)drawTrack(shown,pos,preview);
 if($('chart').clientWidth)drawChart(alt,preview);
 if($('attitude').clientWidth)drawAttitude(i);
 if($('rotation').clientWidth)rotationChart()
}
let anchorMs=0,anchorTime=0,rate=1;
function anchor(){anchorMs=performance.now();anchorTime=t;rate=Number($('speed').value)}
function tick(){
 if(!playing)return;
 t=Math.min(duration,anchorTime+Math.max(0,performance.now()-anchorMs)*rate/1000);
 if(t>=duration){pause();return}
 render();raf=requestAnimationFrame(tick)
}
function pause(){
 playing=false;cancelAnimationFrame(raf);video.pause();$('play').textContent='▶ Play';render()
}
function seek(u){t=clamp(u,0,duration);anchor();lastSeek=-1e5;render()}
$('play').onclick=()=>{
 if(playing)return pause();
 if(t>=duration)t=0;
 playing=true;anchor();$('play').textContent='Ⅱ Pause';tick()
};
$('time').max=duration;$('time').oninput=e=>seek(+e.target.value);
$('speed').onchange=()=>{anchor();render()};
$('restart').onclick=()=>seek(0);$('jump').onclick=()=>seek(peak[0]);
$('startCam').onclick=$('watch').onclick=()=>seek(camStart);
$('after').onclick=()=>seek(camEnd+1);$('launch').onclick=()=>seek(liftoff);
$('blend').onchange=e=>{useCamera=e.target.value==='both';render()};
$('zoom').onclick=()=>{zoom=!zoom;seek(zoom&&t>90?peak[0]:t)};
$('unit').onclick=()=>{feet=!feet;render()};
$('chart').onclick=e=>seek((e.offsetX-52)/($('chart').clientWidth-76)*(zoom?90:duration));
$('rotation').onclick=e=>seek(camStart+clamp((e.offsetX-28)/($('rotation').clientWidth-42),0,1)*(camEnd-camStart));
function view(top){tilt=top?PI/2:.48;az=top?0:.22;$('oblique').classList.toggle('active',!top);$('top').classList.toggle('active',top);render()}
$('oblique').onclick=()=>view(false);$('top').onclick=()=>view(true);
let start;
$('track').onpointerdown=e=>{start=e.clientX;$('track').setPointerCapture(e.pointerId)};
$('track').onpointermove=e=>{if(e.target.hasPointerCapture(e.pointerId)){az+=(e.clientX-start)*.01;start=e.clientX;render()}};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing)pause()});
video.addEventListener('error',()=>{failed=true;render()});
for(const event of ['loadedmetadata','loadeddata','seeked','canplay']){
 video.addEventListener(event,()=>{if(!playing)render()})
}
const forecast=makeForecast();forecast.init();
failed=!!video.error;
new ResizeObserver(render).observe($('track'));window.addEventListener('resize',render);render();
