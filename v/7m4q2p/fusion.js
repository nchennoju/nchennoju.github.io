'use strict'
openComparison('mesh16',async(data,read,loading)=>{
 const mobile=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0||innerWidth<=850
 const options=new URLSearchParams(location.search)
 let lite=options.has('lite')
 // A killed WebKit process cannot report an exception. Retry unfinished
 // mobile loads with vertex colors only, without storing the private URL.
 try{
   if(mobile){
     const last=Number(sessionStorage.getItem('atlas.mesh.start'))
     lite ||= last>0&&Date.now()-last<90000
     sessionStorage.setItem('atlas.mesh.start',String(Date.now()))
   }
 }catch{}
 const step=label=>{loading.textContent=label+'…'}
 step('Opening geometry')
 document.getElementById('back').href='review.html?v=16'+location.hash
 const $=id=>document.getElementById(id), canvas=document.querySelector('canvas');
const gl=canvas.getContext('webgl2',{antialias:!mobile,alpha:false,stencil:true});
if(!gl){$('warning').textContent='WebGL 2 is unavailable. Open mesh.ply in a 3D viewer.';throw Error('WebGL 2 required')}
$('stats').textContent=(data.photo?.triangles??data.stats.triangles).toLocaleString()+' triangles  ·  '+(data.stats.units==='m'?'Meters':'Relative scale');
if(data.terrain){
 $('stats').textContent=data.flat?'Flat map · no heights':'2.5D terrain · estimated heights';
 $('route').checked=false;
}
if(data.hall){
 $('stats').textContent='Estimated hallway · projected photos';
 $('route').checked=false;$('tools').hidden=true;
}
const program=gl.createProgram();
function shader(kind,src){
 const s=gl.createShader(kind);gl.shaderSource(s,'#version 300 es\n'+src);gl.compileShader(s);
 if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
 gl.attachShader(program,s)}
shader(gl.VERTEX_SHADER,`
 layout(location=0) in vec3 pos;layout(location=1) in vec3 rgb;
 uniform vec4 angles;uniform vec4 lens;uniform vec2 pan;uniform vec4 eye;
 layout(location=2) in vec2 uv0;
 layout(location=3) in vec2 uv1;
 layout(location=4) in vec2 uv2;
 out vec2 a0;out vec2 a1;out vec2 a2;
 out vec3 color;out vec3 viewPos;
 uniform bool blendViews;
 uniform vec3 cameras[64];
 uniform ivec2 tiles;
 out float blendWeight;out vec3 worldPos;
 float alignment(vec2 uv,vec3 toward){
   ivec2 tile=ivec2(uv*vec2(tiles));
   int id=clamp(tile.y*tiles.x+tile.x,0,63);
   return dot(normalize(cameras[id]-pos),toward);
 }
 void main(){
 float x=angles.x*pos.x+angles.y*pos.z,z=angles.x*pos.z-angles.y*pos.x;
 vec3 q=vec3(x,angles.z*pos.y-angles.w*z,angles.w*pos.y+angles.z*z);
 float w=1.+lens.z*q.z;
 gl_Position=vec4(vec2(q.x,-q.y)*lens.xy+pan*w,q.z*.16,w);
 if(eye.w>0.){
   vec3 offset=pos-eye.xyz;
   float side=dot(offset.xy,angles.xy);
   float ahead=dot(offset.xy,vec2(angles.y,-angles.x));
   q=vec3(side,angles.z*offset.z+angles.w*ahead,angles.z*ahead-angles.w*offset.z);
   float nearZ=eye.w,farZ=20.+nearZ;
   gl_Position=vec4(vec2(q.x,-q.y)*lens.xy,((farZ+nearZ)*q.z-2.*farZ*nearZ)/(farZ-nearZ),q.z);
 }
 worldPos=pos;blendWeight=0.;
 if(blendViews&&uv1.x>=0.&&uv0.x>=0.){
   vec3 back=vec3(angles.y*angles.z,-angles.w,-angles.x*angles.z);
   vec3 toward=eye.w>0.?normalize(eye.xyz-pos):normalize(back-lens.z*pos);
   float difference=alignment(uv1,toward)-alignment(uv0,toward);
   blendWeight=smoothstep(-.045,.095,difference);
 }
 a0=uv0;a1=uv1;a2=uv2;gl_PointSize=lens.w;color=rgb;viewPos=q;
 }`);
shader(gl.FRAGMENT_SHADER,`
 precision highp float;in vec3 color;in vec3 viewPos;out vec4 frag;
 uniform int mode;uniform bool clay;
 in vec2 a0;in vec2 a1;in vec2 a2;
 uniform sampler2D image0,image1,image2;
 uniform bool photoskin,hall,atlas;
 in float blendWeight;
 uniform vec2 tone;
 in vec3 worldPos;
 uniform float scanCut;
 uniform bool showFill,hybrid;uniform sampler2D backdrop;
 uniform bool showSources;
 uniform int sourceIds[64];
 uniform ivec2 sourceGrid;
 uniform bool detailed, cleanWalk, panelPass;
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
       if(distance(sampleRGB,vec3(.035,.059,.098))<.012)continue;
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
 uniform sampler2D patchesRGB,patchesDepth;
 uniform vec4 optics;
 uniform vec2 patchGrid;
 uniform vec4 sourceEye[4];
 uniform mat3 sourceRotation[4];
 uniform vec3 visitor;
 uniform sampler2D nativePhoto;
 uniform mat3 nativeRotation;
 uniform vec4 nativeLens,nativePlane;
 uniform vec3 nativeEye;
 uniform float nativeLimit;
 vec3 nativeDetail(vec3 base){
   if(nativeLimit<=0.)return base;
   vec3 ray=worldPos-nativeEye;
   vec3 cam=nativeRotation*ray;
   if(cam.z<=0.)return base;
   vec2 p=cam.xy/cam.z*nativeLens.xy+nativeLens.zw;
   float edge=max(abs(p.x-.5),abs(p.y-.5));
   if(edge>=.5)return base;
   float delta=abs(dot(nativePlane.xyz,worldPos)-nativePlane.w);
   float w=(1.-smoothstep(.40,.5,edge))*(1.-smoothstep(.5*nativeLimit,nativeLimit,delta));
   w*=1.-smoothstep(.035,.16,distance(visitor,nativeEye));
   vec4 patchRGB=texture(nativePhoto,p);
   return mix(base,patchRGB.rgb,w*patchRGB.a);
 }

 vec3 projectDetail(vec3 base){
   vec3 ray=normalize(worldPos-visitor);
   vec3 sum=vec3(0.);
   float total=0.,best=0.;
   for(int i=0;i<4;i++){
     vec3 delta=worldPos-sourceEye[i].xyz;
     vec3 cam=sourceRotation[i]*delta;
     vec2 local=cam.xy/max(.0001,cam.z)*optics.xy+optics.zw;
     vec2 tile=vec2(mod(sourceEye[i].w,patchGrid.x),floor(sourceEye[i].w/patchGrid.x));
     vec2 uv=(tile+clamp(local,.006,.994))/patchGrid;
     float z=texture(patchesDepth,uv).r*2.55;
     vec3 detailColor=texture(patchesRGB,uv).rgb;
     float border=max(abs(local.x-.5),abs(local.y-.5));
     float angle=dot(ray,normalize(delta));
     float distanceToPhoto=length(visitor-sourceEye[i].xyz);
     float confidence=(1.-smoothstep(.40,.49,border))*smoothstep(.80,.995,angle)
        *(1.-smoothstep(.05,.36,distanceToPhoto));
     float eps=.012+.035*z;
     confidence*=1.-smoothstep(eps,eps*2.,abs(z-cam.z));
     if(cleanWalk)confidence=max(confidence,smoothstep(.91,.998,angle)*
          (1.-smoothstep(.015,.18,distanceToPhoto))*(1.-smoothstep(.415,.49,border)));
     if(cam.z<=0.||(!cleanWalk&&z<=0.)||sourceEye[i].w<0.)confidence=0.;
     float weight=pow(confidence,4.)/(.0004+distanceToPhoto*distanceToPhoto);
     sum+=detailColor*weight;
     total+=weight;
     best=max(best,confidence);
   }
   return mix(base,sum/max(total,.00001),smoothstep(.08,.84,best));
 }
 vec3 correctColor(vec3 rgb){
   vec3 balanced=rgb*mix(vec3(1.),vec3(.855,1.09,1.59),tone.x);
   return pow(clamp(balanced,0.,1.),vec3(1.-.38*tone.y));
 }
 vec3 overlayPhoto(vec3 base,vec2 uv,sampler2D photo){
   float edge=max(abs(uv.x-.5),abs(uv.y-.5));
   return mix(base,texture(photo,uv).rgb,1.-smoothstep(.465,.49,edge));
 }
 void main(){
 if(mode==2){frag=vec4(.23,1.,.80,1.);return;}
 if(worldPos.z<scanCut)discard;
 if(showFill){frag=vec4(1.,.54,.1,1.);return;}
 if(mode==4){
   vec3 patchColor=panelPass?texture(roomAtlas,a0).rgb:color;
   vec3 projected=correctColor(cleanWalk&&detailed?projectDetail(patchColor):patchColor);
   if(panelPass)projected=continueEdges(projected,detailed?.6:0.);
   frag=vec4(projected,1.);return;
 }
 if(mode==3){frag=vec4(color,1.);return;}
 if(showSources){
   ivec2 tile=ivec2(a0*vec2(sourceGrid));
   int id=clamp(tile.y*sourceGrid.x+tile.x,0,63);
   vec3 shade=a0.x<0.?vec3(.27,.3,.35):(sourceIds[id]==1?vec3(1.,.60,.19):vec3(.21,.92,.76));
   frag=vec4(shade*(.55+.45*dot(color,vec3(.299,.587,.114))),1.);return;
 }
 if(mode==1){frag=vec4(atlas?correctColor(color):color,1.);return;}
 vec3 n=normalize(cross(dFdx(viewPos),dFdy(viewPos)));
 if(n.z>0.)n=-n;
 float diffuse=max(0.,dot(n,normalize(vec3(-.4,-.55,-.9))));
 vec3 result=clay?vec3(.65,.77,.87)*(.28+.72*diffuse):color*(.79+.31*diffuse);
 if(atlas&&!clay){
   vec3 base=photoskin && a0.x>=0. ? texture(image0,a0).rgb : color;
   vec2 du=dFdx(a1),dv=dFdy(a1);
   if(photoskin&&a1.x>=0.&&blendWeight>0.){
     vec3 other=textureGrad(image0,a1,du,dv).rgb;
     // Fall back to a single observation when the projections disagree.
     float discrepancy=max(max(abs(base.r-other.r),abs(base.g-other.g)),abs(base.b-other.b));
     base=mix(base,other,blendWeight*(1.-smoothstep(.07,.20,discrepancy)));
   }
   if(detailed&&photoskin)base=nativeDetail(projectDetail(base));
   result=correctColor(base);
 }else if(photoskin&&!clay){
   result=overlayPhoto(result,a2,image2);
   result=overlayPhoto(result,a1,image1);
   result=hall?texture(image0,a0).rgb:overlayPhoto(result,a0,image0);
 }
 if(hybrid&&!clay){
   vec3 bg=texelFetch(backdrop,ivec2(gl_FragCoord.xy),0).rgb;
   if(distance(bg,vec3(.035,.059,.098))>.025){
     result=mix(result,bg,a0.x<0.? .72:.075);
   }
 }
 frag=vec4(result,1.);
 }`);
gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.useProgram(program);
function buffer(target,arr){const buf=gl.createBuffer();gl.bindBuffer(target,buf);gl.bufferData(target,arr,gl.STATIC_DRAW)}
function vao(vertices,colors,faces){
 const obj=gl.createVertexArray();gl.bindVertexArray(obj);buffer(gl.ARRAY_BUFFER,new Float32Array(vertices));
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0);
 if(colors){buffer(gl.ARRAY_BUFFER,new Uint8Array(colors));gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.UNSIGNED_BYTE,true,0,0)}
 if(faces)buffer(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(faces));return obj}
// Each encrypted part is consumed before downloading the next.
data.v=new Float32Array(await read('mesh16v'))
step('Reading surface colors')
data.c=new Uint8Array(await read('mesh16c'))
step('Building triangles')
const mesh=gl.createVertexArray()
gl.bindVertexArray(mesh)
buffer(gl.ARRAY_BUFFER,data.v)
gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0)
buffer(gl.ARRAY_BUFFER,data.c)
gl.enableVertexAttribArray(1);gl.vertexAttribPointer(1,3,gl.UNSIGNED_BYTE,true,0,0)
async function uploadIndices(){
 const bytes=await read('mesh16f')
 buffer(gl.ELEMENT_ARRAY_BUFFER,bytes)
 return bytes.byteLength/4
}
const faceCount=await uploadIndices(),line=vao(data.path)
if(faceCount!==data.stats.triangles*3||data.v.length!==data.c.length||data.v.length!==data.stats.vertices*3)throw Error('Invalid mesh')

const loc=n=>gl.getUniformLocation(program,n);
let texturesReady=false,detailReady=false,detailIndex=0;
const bank=data.photo?.detail;
const nativeViews=data.nativeViews||[];
if(data.floorMap){
 const button=document.createElement('button'),panel=document.createElement('dialog');
 button.id='floorPlan';button.textContent='Floor map';
 button.style.cssText='position:fixed;left:214px;top:82px;z-index:6';
 panel.style.cssText='width:min(94vw,1080px);background:#0c1724;color:white;border:1px solid #406274;border-radius:14px';
 const close=document.createElement('button'),img=new Image();
 close.textContent='Close';close.onclick=()=>panel.close();
 img.style.cssText='display:block;width:100%;cursor:crosshair';
 img.alt='Floor plan with recorded camera route';
 img.src='data:image/png;base64,'+data.floorMap.png;
 panel.append(close,'  Select a position along the gold route to visit the nearest recorded view.',img);
 document.body.append(button,panel);
 button.onclick=()=>panel.showModal();
 img.onclick=e=>{
  const rect=img.getBoundingClientRect();
  const x=(e.clientX-rect.left)*img.naturalWidth/rect.width;
  const y=(e.clientY-rect.top)*img.naturalHeight/rect.height;
  let distance=Infinity,index=0;
  data.floorMap.pixels.forEach(([u,v],i)=>{
   const d=(x-u)**2+(y-v)**2;
   if(d<distance){index=i;distance=d}
  });
  const [a,b,c]=data.floorMap.front[index];
  panel.close();if(!walking())enterWalk(false);
  Object.assign(player,{x:data.path[3*index],y:data.path[3*index+1],z:data.path[3*index+2],
    heading:Math.atan2(a,-b),look:-Math.asin(Math.max(-1,Math.min(1,c))),fly:true});
  redraw();
 };
}
for(const view of nativeViews){
 const img=new Image();
 img.onload=()=>{
  gl.activeTexture(gl.TEXTURE0+8);
  view.texture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,view.texture);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.generateMipmap(gl.TEXTURE_2D);gl.activeTexture(gl.TEXTURE0);redraw();
 };
 img.src='data:image/webp;base64,'+view.webp;
}
if(nativeViews.length){
 const picker=document.createElement('select');
 picker.id='nativeSelect';
 picker.style.cssText='position:fixed;top:82px;left:28px;z-index:6;background:#12273a;color:white;padding:10px;border-radius:10px';
 picker.add(new Option('Jump to fused detail',''));
 nativeViews.forEach((v,i)=>picker.add(new Option(v.title,String(i))));
 picker.onchange=()=>{
  if(picker.value==='')return;
  const v=nativeViews[Number(picker.value)], [a,b,c]=v.rotation[2];
  if(!walking())enterWalk(false);
  Object.assign(player,{x:v.eye[0],y:v.eye[1],z:v.eye[2],heading:Math.atan2(a,-b),look:-Math.asin(Math.max(-1,Math.min(1,c))),fly:true});
  picker.value='';picker.blur();redraw();
 };
 document.body.append(picker);
}
function nativeView(eye,aim){
 gl.uniform1f(loc('nativeLimit'),0);
 let best=null,low=.04;
 for(const view of nativeViews){
  if(!view.texture)continue;
  const score=view.eye.reduce((sum,x,i)=>sum+(x-eye[i])**2-.02*aim[i]*view.rotation[2][i],.02);
  if(score<low){best=view;low=score}
 }
 if(!best)return;
 gl.activeTexture(gl.TEXTURE0+8);gl.bindTexture(gl.TEXTURE_2D,best.texture);
 gl.uniform1i(loc('nativePhoto'),8);gl.activeTexture(gl.TEXTURE0);
 gl.uniform1f(loc('nativeLimit'),best.limit);
 gl.uniform4fv(loc('nativePlane'),best.plane);gl.uniform4fv(loc('nativeLens'),best.lens);
 gl.uniform3fv(loc('nativeEye'),best.eye);
 gl.uniformMatrix3fv(loc('nativeRotation'),false,[0,1,2].flatMap(i=>best.rotation.map(row=>row[i])));
}
let scanLayer='fill';
let fusionMode='all', evidenceMode=0;
if(data.evidence){
 const picker=document.createElement('select'), caption=document.createElement('div');
 picker.id='surfaceMode';picker.setAttribute('aria-label','Surface evidence');
 picker.style.cssText='width:100%;background:#12273a;color:#ebf1fc;border:1px solid #45617a;border-radius:8px;padding:9px;margin:6px 0';
 ['RGB surface','Depth confidence','Spatial resolution','View coverage'].forEach((s,i)=>picker.add(new Option(s,i)));
 caption.style.cssText='color:#c5d4dd;font-size:12px;line-height:1.45;max-width:245px;margin:4px 0';
 const lohi=data.evidence.summary.pitch_p10_p90.map(x=>x.toPrecision(3));
 const hints=['','Depth agreement with a penalty for few observations.','Fine ≤ '+lohi[0]+' · coarse ≥ '+lohi[1]+' map units per depth pixel.','Supporting views from zero to six or more.'];
 gl.bindVertexArray(mesh);
 const colorBuffer=gl.getVertexAttrib(1,gl.VERTEX_ATTRIB_ARRAY_BUFFER_BINDING);
 picker.onchange=()=>{
  evidenceMode=Number(picker.value);
  let colors=new Uint8Array(data.c);
  if(evidenceMode){
   const bytes=atob(data.evidence.values[evidenceMode-1]);
   for(let i=0;i<bytes.length;i++){
    const b=bytes.charCodeAt(i),t=(b-1)/254;
    colors[3*i]=b?240-195*t:64;colors[3*i+1]=b?72+150*t:76;colors[3*i+2]=b?64+120*t:91;
   }
  }
  gl.bindBuffer(gl.ARRAY_BUFFER,colorBuffer);gl.bufferData(gl.ARRAY_BUFFER,colors,gl.STATIC_DRAW);
  caption.textContent=evidenceMode?hints[evidenceMode]+' Red = low · teal = high · gray = unmeasured.':'';
  redraw();
 };
 $('tools').prepend(picker,caption);
}
if(data.consensus){
 const picker=document.createElement('select');
 picker.id='fusionMode';picker.setAttribute('aria-label','Compare reconstruction layers');
 picker.style.cssText='background:#152b40;color:white;padding:9px;border:1px solid #4e7381;border-radius:8px;max-width:100%;width:100%;margin-bottom:10px';
 for(const [name,key] of [['Merged surface','all'],['Original surface','base'],['Highlight additions','mark']])
   picker.add(new Option(name,key));
 if(data.consensus.removed)picker.add(new Option('Highlight removed faces','removed'));
 data.consensus.layers.forEach((r,i)=>picker.add(new Option(r.folder+' (+'+r.added+')',String(i))));
 picker.onchange=()=>{fusionMode=picker.value;redraw()};
 $('tools').prepend(picker);
 $('coverage').parentElement.hidden=true;
 $('status').textContent=data.consensus.added.toLocaleString()+' triangles added · '+(data.consensus.removed||0).toLocaleString()+' removed. Choose a source to highlight its contribution.';
}

if(data.scan){
 $('tools').hidden=true;
 const controls=document.createElement('div');
 controls.id='layers';controls.style.cssText='position:fixed;top:85px;left:3vw;z-index:3;display:flex;gap:8px;flex-wrap:wrap';
 controls.innerHTML=(data.scan.go?'<select id="scanLayer" aria-label="Scan layers" style="background:#142237;color:white;padding:8px;border:1px solid #395473;border-radius:9px"><option value="fill">GoPro + gap fills</option><option value="all">Extended patches (exploratory)</option><option value="deep">All GLB in gaps (exploratory)</option><option value="go">GoPro only</option><option value="phone">Aligned GLB</option><option value="mark">Highlight fills</option></select>':'')+
 '<label><input type="checkbox" id="cutRoof" checked> Cut ceiling in orbit</label>';
 document.body.appendChild(controls);
 $('cutRoof').onchange=redraw;
 if(data.scan.go)$('scanLayer').onchange=e=>{scanLayer=e.target.value;redraw()};
 else $('route').parentElement.hidden=true;
}
function chooseDetail(p){
 const active=!!p&&detailReady&&$('detailOn').checked&&mode==='walk';
 gl.uniform1i(loc('detailed'),active);
 if(!active)return;
 const eye=[p.x,p.y,p.z],cos=Math.cos(p.look);
 const aim=[cos*Math.sin(p.heading),-cos*Math.cos(p.heading),-Math.sin(p.look)];
 nativeView(eye,aim);
 const ranked=bank.views.map((camera,i)=>{
  const dist=camera.center.reduce((s,v,j)=>s+(v-eye[j])**2,0);
  const dot=camera.rotation[2].reduce((s,v,j)=>s+v*aim[j],0);
  return [dist+.025*(1-dot),i];
 }).sort((a,b)=>a[0]-b[0]);
 const eyes=[],rotations=[];
 for(let n=0;n<4;n++){
  const i=ranked[n]?.[1]??-1,c=bank.views[Math.max(0,i)];
  eyes.push(...c.center,i);
  for(let j=0;j<3;j++)for(let k=0;k<3;k++)rotations.push(c.rotation[k][j]);
 }
 gl.uniform3fv(loc('visitor'),eye);
 gl.uniform4fv(loc('sourceEye[0]'),eyes);
 gl.uniformMatrix3fv(loc('sourceRotation[0]'),false,rotations);
}
if(bank){
 $('detailBox').hidden=$('detailHelp').hidden=false;
 $('detailOn').onchange=redraw;
 gl.uniform4fv(loc('optics'),bank.lens);
 gl.uniform2fv(loc('patchGrid'),bank.grid);
 Promise.all(['rgb','depth'].map(async(key,i)=>{
  const img=new Image();
  img.src='data:image/'+(i?'png':'jpeg')+';base64,'+bank[key];
  await img.decode();
  if(Math.max(img.width,img.height)>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Texture limit');
  gl.activeTexture(gl.TEXTURE0+3+i);
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i?gl.NEAREST:gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,i?gl.NEAREST:gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
  gl.uniform1i(loc(i?'patchesDepth':'patchesRGB'),3+i);
 })).then(()=>{detailReady=true;redraw()}).catch(()=>{
  $('detailOn').checked=false;$('detailOn').disabled=true;
  $('status').textContent='Walk detail unavailable. Using the base atlas.';
 });
}
if(data.photo){
 if(data.photo.cameraSources){
  $('sourcesBox').hidden=false;
  $('showSources').onchange=redraw;
  gl.uniform1iv(loc('sourceIds[0]'),new Int32Array(data.photo.cameraSources));
  gl.uniform2iv(loc('sourceGrid'),data.photo.tiles);
 }
 $('photoToggle').hidden=false;
 // Room surfaces can occlude each other in a single photo projection.
 if(data.photo.atlas){
  $('route').checked=false;
  $('balanceBox').hidden=$('liftBox').hidden=false;
  $('balance').value=data.photo.balance??90;
  $('lift').value=data.photo.lift??50;
  $('balance').oninput=$('lift').oninput=redraw;
  $('photoToggle').lastChild.textContent=' Photo texture';
 }else if(data.stats.multiview)$('photoskin').checked=false;
 $('photoskin').onchange=redraw;
 if(data.terrain)$('tools').hidden=true;
 else if(data.photo.atlas&&!data.consensus)$('status').textContent='Surface textures · Set both sliders to zero for baked colors.';
 else if(!data.consensus)$('status').textContent='Photo projection · filtered preview. PLY keeps the original geometry.';
 gl.bindVertexArray(mesh);
 if(data.photo.alternate){
  const bytes=Uint8Array.from(atob(data.photo.alternate),ch=>ch.charCodeAt(0));
  buffer(gl.ARRAY_BUFFER,new Float32Array(bytes.buffer));
  gl.enableVertexAttribArray(3);gl.vertexAttribPointer(3,2,gl.FLOAT,false,0,0);
  gl.uniform3fv(loc('cameras[0]'),new Float32Array(data.photo.views));
  gl.uniform2iv(loc('tiles'),data.photo.tiles);
  $('viewToggle').hidden=false;
  $('viewBlend').onchange=redraw;
 }
 async function loadSkins(){
   step('Mapping photographs')
   buffer(gl.ARRAY_BUFFER,await read('mesh16uv'))
   gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0)
   const size=mobile||gl.getParameter(gl.MAX_TEXTURE_SIZE)<4096?2048:4096
   for(let i=0;i<2;i++){
     step(i?'Loading iPhone texture':'Loading GoPro texture')
     const image=await createImageBitmap(await read('skin16'+size+i,'jpeg'),{colorSpaceConversion:'none'})
     try{
       gl.activeTexture(gl.TEXTURE0+i)
       gl.bindTexture(gl.TEXTURE_2D,gl.createTexture())
       gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
       gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
       gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
       gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image)
       if(gl.getError()!==gl.NO_ERROR)throw Error('Texture unavailable')
       gl.uniform1i(loc('image'+i),i)
     }finally{image.close()}
   }
   texturesReady=true
 }
 if(!lite)try{await loadSkins()}catch{lite=true}
 if(lite){
   $('photoskin').checked=false;$('photoToggle').hidden=true
   const note=document.createElement('span')
   note.textContent='Lite · vertex colors'
   note.style.cssText='color:#93ead1;background:#091624;padding:8px;border-radius:8px'
   $('layers').append(note)
 }
 if(gl.isContextLost()||gl.getError()!==gl.NO_ERROR)throw Error('Graphics unavailable')
 step('Preparing view')
}
const cleanToggle=document.createElement('input');
let cleanMesh=null,roomReady=false;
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
if(data.cleanRoom){
 const indices=new Uint32Array(data.cleanRoom.v.length/2);
 for(let i=0,j=0;i<indices.length;i+=6,j+=4)indices.set([j,j+1,j+2,j,j+2,j+3],i);
 cleanMesh=vao(data.cleanRoom.v,data.cleanRoom.c,indices);
 if(data.cleanRoom.texture){
  buffer(gl.ARRAY_BUFFER,new Float32Array(data.cleanRoom.texture.uv));
  gl.enableVertexAttribArray(2);gl.vertexAttribPointer(2,2,gl.FLOAT,false,0,0);
  const img=new Image();
  img.onload=()=>{
   gl.activeTexture(gl.TEXTURE0+6);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
   gl.activeTexture(gl.TEXTURE0);roomReady=true;redraw();
  };
  img.src='data:image/jpeg;base64,'+data.cleanRoom.texture.jpeg;
 }
 const label=document.createElement('label');
 cleanToggle.type='checkbox';cleanToggle.id='cleanWalk';
 label.append(cleanToggle,' Clean reconstruction');
 label.title='Estimated surfaces for walking only. Disable to compare.';
 label.style.cssText='position:fixed;left:32px;top:138px;z-index:5;background:#101b2ce6;padding:10px;border-radius:10px;cursor:pointer';
 label.hidden=true;document.body.append(label);
 cleanToggle.onchange=redraw;
}
function cleanActive(){
 return cleanMesh&&cleanToggle.checked&&walking()&&!evidenceMode&&fusionMode==='all'&&
  !$('showSources').checked&&!$('clay').checked;
}
let wallMesh=null;
const wallMode=document.createElement('select');
if(data.walls){
 const indices=new Uint32Array(data.walls.v.length/2);
 for(let i=0,j=0;i<indices.length;i+=6,j+=4)indices.set([j,j+1,j+2,j,j+2,j+3],i);
 wallMesh=vao(data.walls.v,data.walls.c,indices);
 wallMode.id='wallMode';wallMode.setAttribute('aria-label','Inferred wall backing');
 wallMode.style.cssText='width:100%;background:#12273a;color:white;padding:9px;border-radius:8px;margin:6px 0';
 ['Wall backing on (B)','Highlight inferred walls','Wall backing off'].forEach(s=>wallMode.add(new Option(s)));
 const help=document.createElement('span');
 $('keys').insertBefore(help,$('walking'));
 wallMode.onchange=()=>{help.textContent=' / B '+wallMode.value.replace(' (B)','');redraw()};
 help.textContent=' / B Wall backing on';
 $('tools').prepend(wallMode);
 window.addEventListener('keydown',e=>{
  if(e.code==='KeyB'&&!e.repeat&&!e.ctrlKey&&!e.metaKey){wallMode.selectedIndex=(wallMode.selectedIndex+1)%3;wallMode.onchange()}
 });
}
// Reserve every measured sample, even if the inferred plane is closer.
const gaps=data.gapFill;
const gapMesh=gaps?vao(gaps.v,gaps.c,gaps.f):null;
const gapMode=document.createElement('select');
if(gaps){
 gapMode.id='gapMode';gapMode.setAttribute('aria-label','LingBot gap layer');
 gapMode.style.cssText='width:100%;background:#12273a;color:white;padding:9px;border-radius:8px;margin:6px 0';
 ['Original + LingBot gaps','Highlight LingBot gaps','Original only'].forEach(s=>gapMode.add(new Option(s)));
 $('tools').prepend(gapMode);
 const text=document.createElement('span');$('keys').insertBefore(text,$('walking'));
 function updateGap(){text.textContent=' / L '+gapMode.value}
 gapMode.onchange=()=>{updateGap();redraw()};
 updateGap();
 window.addEventListener('keydown',e=>{
  if(e.code==='KeyL'&&!e.repeat&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
   gapMode.selectedIndex=(gapMode.selectedIndex+1)%3;gapMode.onchange();
  }
 });
}
function markMeasured(){
 if(!wallMesh&&!gapMesh)return;
 gl.enable(gl.STENCIL_TEST);
 gl.stencilFunc(gl.ALWAYS,1,255);
 gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
}
function drawWalls(){
 gl.disable(gl.STENCIL_TEST);
 if(gapMesh&&gapMode.selectedIndex!==2&&!evidenceMode&&fusionMode==='all'&&mode!=='points'&&
    !$('showSources').checked&&!$('clay').checked&&gl.getContextAttributes().stencil){
  gl.enable(gl.STENCIL_TEST);
  // Only samples missed by the original mesh are writable. Bit 2
  // reserves filled samples against the later inferred wall layer.
  gl.stencilMask(2);gl.stencilFunc(gl.EQUAL,2,1);
  gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
  gl.bindVertexArray(gapMesh);
  gl.uniform2f(loc('tone'),Number($('balance').value)/100,Number($('lift').value)/100);
  gl.uniform1i(loc('mode'),4);
  gl.uniform1i(loc('showFill'),gapMode.selectedIndex===1);
  gl.drawElements(gl.TRIANGLES,gaps.f.length,gl.UNSIGNED_INT,0);
  gl.uniform1i(loc('showFill'),false);
  gl.stencilMask(255);gl.disable(gl.STENCIL_TEST);
 }
 if(!wallMesh||(!cleanActive()&&wallMode.selectedIndex===2)||evidenceMode||fusionMode!=='all'||mode==='points'||
    $('showSources').checked||$('clay').checked)return;
 if(!gl.getContextAttributes().stencil)return;
 gl.enable(gl.STENCIL_TEST);
 gl.stencilFunc(gl.EQUAL,0,255);
 gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP);
 if(cleanActive()&&roomReady&&!splatPass){
  captureEdges();gl.uniform1i(loc('roomAtlas'),6);gl.uniform1i(loc('panelPass'),true);
 }
 gl.bindVertexArray(cleanActive()?cleanMesh:wallMesh);
 gl.uniform2f(loc('tone'),Number($('balance').value)/100,Number($('lift').value)/100);
 gl.uniform1i(loc('mode'),4);
 gl.uniform1i(loc('showFill'),!cleanActive()&&wallMode.selectedIndex===1);
 gl.drawElements(gl.TRIANGLES,(cleanActive()?data.cleanRoom:data.walls).v.length/2,gl.UNSIGNED_INT,0);
 gl.uniform1i(loc('panelPass'),false);
 gl.disable(gl.STENCIL_TEST);
 gl.uniform1i(loc('showFill'),false);
}
let splatPass=false;
function drawOccluders(){
 splatPass=true;
 gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
 gl.bindVertexArray(mesh);gl.uniform1i(loc('mode'),3);
 markMeasured();
 gl.colorMask(false,false,false,false);
 gl.drawElements(gl.TRIANGLES,data.stats.triangles*3,gl.UNSIGNED_INT,0);
 gl.colorMask(true,true,true,true);
 drawWalls();
}
let drawGaussians=null;
let yaw,pitch,zoom,dx,dy,mode='orbit',last,queued=false;
function redraw(){if(!queued){queued=true;requestAnimationFrame(draw)}}
function reset(){if(walking()){spawn();redraw();return}yaw=mode==='top'?0:.22;pitch=mode==='top'?0:-.85;zoom=mode==='top'?1:1.1;dx=dy=0;redraw()}
function draw(){
 queued=false;const W=innerWidth,H=innerHeight,d=Math.min(devicePixelRatio,mobile?(lite?1:1.35):2);
 if(canvas.width!==Math.round(W*d)||canvas.height!==Math.round(H*d)){canvas.width=Math.round(W*d);canvas.height=Math.round(H*d)}
 gl.viewport(0,0,canvas.width,canvas.height);gl.clearColor(.035,.059,.098,1);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT|gl.STENCIL_BUFFER_BIT);
 gl.uniform4f(loc('angles'),Math.cos(yaw),Math.sin(yaw),Math.cos(pitch),Math.sin(pitch));
 const k=Math.min(W*.85,H*1.13)*zoom;
 gl.uniform4f(loc('lens'),k/W,k/H,mode==='top'?0:.23,3*d);gl.uniform2f(loc('pan'),dx*2/W,-dy*2/H);
 if(walking()){
  const p=player,k=1/Math.tan(Math.PI*.20);
  gl.uniform4f(loc('eye'),p.x,p.y,p.z,Math.max(.0001,p.eye*.015));
  gl.uniform4f(loc('angles'),Math.cos(p.heading),Math.sin(p.heading),Math.cos(p.look),Math.sin(p.look));
  gl.uniform4f(loc('lens'),k*H/W,k,0,3*d);hud();
 }else gl.uniform4f(loc('eye'),0,0,0,0);
 gl.uniform1i(loc('hybrid'),false);
 splatPass=false;
 if(drawGaussians?.(W,H,k)){
  for(const id of ['walk','orbit','points','top'])$(id).classList.toggle('active',mode===id);
  return;
 }
 gl.uniform1i(loc('blendViews'),!!data.photo?.alternate&&$('viewBlend').checked);
 if(cleanMesh)cleanToggle.parentNode.hidden=!walking()||!!evidenceMode||fusionMode!=='all';
 gl.uniform1i(loc('cleanWalk'),!!cleanActive());
 chooseDetail(walking()?player:null);
 gl.uniform1i(loc('hall'),!!data.hall);
 gl.uniform1i(loc('atlas'),!!data.photo?.atlas);
 gl.uniform2f(loc('tone'),Number($('balance').value)/100,Number($('lift').value)/100);
 gl.uniform1i(loc('showSources'),$('showSources').checked);
 gl.uniform1i(loc('photoskin'),texturesReady&&$('photoskin').checked);
 gl.uniform1i(loc('clay'),$('clay').checked);gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(mesh);
 gl.uniform1f(loc('scanCut'),data.scan&&!walking()&&$('cutRoof').checked?data.scan.cut:-1e6);
 if(!splatPass)markMeasured();
 gl.uniform1i(loc('mode'),evidenceMode?3:mode==='points'?1:0);
 if(data.consensus){
  let index=data.consensus.count;
  const style=mode==='points'?gl.POINTS:gl.TRIANGLES;
  gl.drawElements(style,index,gl.UNSIGNED_INT,0);
  data.consensus.layers.forEach((part,i)=>{
   gl.uniform1i(loc('showFill'),fusionMode==='mark'||fusionMode===String(i));
   if(fusionMode!=='base'&&fusionMode!=='removed')gl.drawElements(style,part.added*3,gl.UNSIGNED_INT,index*4);
   index+=part.added*3;
  });
  if(data.consensus.removed&&(fusionMode==='base'||fusionMode==='removed')){
   gl.uniform1i(loc('showFill'),fusionMode==='removed');
   gl.drawElements(style,data.consensus.removed*3,gl.UNSIGNED_INT,index*4);
  }
  gl.uniform1i(loc('showFill'),false);
 }else if(data.scan?.go){
  const {go,goVertices,fill,extended}=data.scan;
  const gated=scanLayer!=='phone'&&scanLayer!=='go';
  if(gated){
    gl.enable(gl.STENCIL_TEST);gl.stencilMask(255);
    gl.stencilFunc(gl.ALWAYS,1,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.REPLACE);
  }
  if(scanLayer!=='phone'){
   if(mode==='points')gl.drawArrays(gl.POINTS,0,goVertices);
   else gl.drawElements(gl.TRIANGLES,go,gl.UNSIGNED_INT,0);
  }
  if(gated){gl.stencilFunc(gl.EQUAL,0,255);gl.stencilOp(gl.KEEP,gl.KEEP,gl.KEEP)}
  if(scanLayer!=='go'&&(!gated||gl.getContextAttributes().stencil)){
   gl.uniform1i(loc('image0'),1);
   gl.uniform1i(loc('showFill'),scanLayer==='mark');
   const n=(scanLayer==='phone'||scanLayer==='deep')?faceCount-go:scanLayer==='all'?extended:fill;
   gl.drawElements(mode==='points'?gl.POINTS:gl.TRIANGLES,n,gl.UNSIGNED_INT,go*4);
   gl.uniform1i(loc('showFill'),false);gl.uniform1i(loc('image0'),0);
  }
  gl.disable(gl.STENCIL_TEST);
 }else if(mode==='points')gl.drawArrays(gl.POINTS,0,data.v.length/3);else gl.drawElements(gl.TRIANGLES,faceCount,gl.UNSIGNED_INT,0);
 gl.uniform1i(loc('detailed'),false);
 gl.uniform1i(loc('showFill'),$('compare').value==='new');
 if($('compare').value!=='base')for(const part of patches){
 gl.bindVertexArray(part.obj);
 if(mode==='points')gl.drawArrays(gl.POINTS,0,part.vertices);else gl.drawElements(gl.TRIANGLES,part.n,gl.UNSIGNED_INT,0)}
 gl.uniform1i(loc('showFill'),false);
 if(!walking())drawMarkers();
 if(!splatPass){
  if(cleanActive())chooseDetail(player);
  drawWalls();
  gl.uniform1i(loc('detailed'),false);
 }
 if(!walking()&&$('route').checked){gl.disable(gl.DEPTH_TEST);gl.uniform1i(loc('mode'),2);gl.bindVertexArray(line);
 gl.drawArrays(gl.LINE_STRIP,0,data.path.length/3);gl.drawArrays(gl.POINTS,0,data.path.length/3)}
 for(const id of ['walk','orbit','points','top'])$(id).classList.toggle('active',mode===id)
}
const patches=[],markers=$('markers'),live=!!data.live;
let areas=data.areas||[],pins=[],busy=false,fetching=false;
function show(text){$('status').textContent=text}
function project(p){
 const a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(pitch),e=Math.sin(pitch);
 const [x,y,z]=p,t=a*z-b*x,w=1+(mode==='top'?0:.23)*(e*y+c*t);
 const k=Math.min(innerWidth*.85,innerHeight*1.13)*zoom/(2*w);
 return [innerWidth/2+dx+k*(a*x+b*z),innerHeight/2+dy+k*(c*y-e*t)]
}
function drawMarkers(){
 markers.replaceChildren();
 if(!$('coverage').checked)return;
 const dots=document.createDocumentFragment();
 const placed=[];
 function mark(pos,kind,text,title,action){
  const [x,y]=project(pos);
  if(x<0||x>innerWidth||y<92||y>innerHeight-60)return;
   if(kind!=='pin'&&placed.some(([a,b])=>Math.hypot(a-x,b-y)<Math.max(28,66/Math.sqrt(zoom))))return;
  placed.push([x,y]);
  const b=document.createElement('button');b.className='spot '+kind;b.textContent=text;b.title=title;
  if(live&&target&&pos.slice(0,3).every((v,i)=>v===target[i]))b.classList.add('chosen');
  b.style.left=x+'px';b.style.top=y+'px';b.onclick=action;dots.appendChild(b)
 }
 for(const pin of pins)mark(pin.xyz,'pin','✎',pin.text,()=>{
  if(confirm(pin.text+'\n\nResolve and remove this note?'))note({remove:pin.id})
 });
 for(const a of areas){
  const hint=a[3]==='gap'?'Likely gap · capture from a nearby side angle with overlap.':'Thin coverage · move closer and include textured landmarks.';
  mark(a,a[3],a[3]==='gap'?'!':'+',hint,()=>{show(hint);if(live)selectTarget(a.slice(0,3))})
 }
 markers.appendChild(dots)
}
$('compare').onchange=$('coverage').onchange=redraw;
async function request(path,body){
 const r=await fetch(path,body?{method:'POST',headers:{'X-Atlas':'local'},body}:{}),res=await r.json();
 if(!r.ok)throw Error(res.error||'Workspace unavailable');return res
}
async function sync(){
 if(fetching||!live)return;
 fetching=true;
 try{
 const state=await request('state');
 while(patches.length<state.count){
  const part=await request(String(patches.length));
  patches.push({positions:part.v,obj:vao(part.v,part.c,part.f),n:part.f.length,vertices:part.v.length/3})
 }
 areas=state.areas;pins=state.pins;batchStatus(state.batch);
 $('counts').textContent=areas.filter(a=>a[3]==='gap').length+' gaps  ·  '+areas.filter(a=>a[3]==='thin').length+' thin cells  ·  '+state.count+(state.count===1?' addition':' additions');
 $('stats').textContent=(data.stats.triangles+patches.reduce((n,p)=>n+p.n/3,0)).toLocaleString()+' triangles · '+(data.stats.units==='m'?'Meters':'Relative scale');
 if(!last)redraw()
 }catch(err){show('Session unavailable. Reopen Live updates.')}
 finally{fetching=false}
}
async function note(record){try{await request('note',JSON.stringify(record));await sync()}catch(e){show(e.message)}}
function addNote(xyz,hint){
 const text=prompt(hint+'\nAdd a local note for this location (optional)');
 if(text&&text.trim())note({xyz,text})
}
canvas.ondblclick=e=>{
 if(!live||walking())return;
 let best=25,pos;
 for(const points of [data.v,...patches.map(p=>p.positions)])for(let i=0;i<points.length;i+=3){
  const p=points.slice(i,i+3),[x,y]=project(p),d=Math.hypot(x-e.clientX,y-e.clientY);
  if(d<best){pos=p;best=d}
 }
 if(pos){$('coverage').checked=true;addNote(pos,'Mark for review')}else show('Double-click on the measured surface.')
};
let streaming=false,session=0,target=null,importing=false;
async function selectTarget(xyz){
 if(importing)return;
 target=xyz;redraw();
 $('hintPhoto').hidden=true;
 $('clearTarget').hidden=$('pinTarget').hidden=!xyz;
 $('guideText').textContent=xyz?'Finding a reference view…':'Add a clip anywhere on this map.';
 if(!xyz)return;
 try{
  const result=await request('guide',JSON.stringify(xyz));
  if(target!==xyz)return;
  $('hintPhoto').src='data:image/jpeg;base64,'+result.image;
  $('hintPhoto').hidden=false;
  $('guideText').textContent='Approximate spot · check the surroundings before filming.';
 }catch(e){if(target===xyz)$('guideText').textContent=e.message}
}
$('pinTarget').onclick=()=>addNote(target,'Save a capture note');
$('clearTarget').onclick=()=>selectTarget(null);
function batchStatus(batch){
 if(!batch?.message)return;
 if(importing||batch.active){
  $('photos').disabled=$('camera').disabled=!!batch.active;
 }
 importing=!!batch.active;
 $('cancelBatch').hidden=!importing;
 $('videos').disabled=$('clearTarget').disabled=importing;
 $('meter').hidden=!importing;
 if(batch.progress==null)$('meter').removeAttribute('value');else $('meter').value=batch.progress;
 $('batch').textContent=batch.message+(batch.done==null?'':' · '+batch.accepted+(batch.accepted===1?' addition / ':' additions / ')+batch.done+' sampled');
}
$('videos').onclick=async()=>{
 if(busy||$('photos').disabled)return show('Wait for this image or clip to finish.');
 stop();
 try{batchStatus(await request('videos',JSON.stringify(target)))}
 catch(e){show(e.message)}
};
$('cancelBatch').onclick=async()=>{await request('cancel','stop');show('Stopping after this frame…')};
async function submit(frame,label){
 if(busy)return;
 busy=true;show(label+' · locating camera…');
 try{
 const c=document.createElement('canvas'),w=frame.videoWidth||frame.width,h=frame.videoHeight||frame.height;
 if(!w||!h)throw Error('No frame');
 c.width=Math.min(1920,w);c.height=Math.round(h*c.width/w);
 c.getContext('2d').drawImage(frame,0,0,c.width,c.height);
 const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',.96));
 const pose=await request('frame',blob);
 show(label+' · '+pose.inliers+' matches · '+pose.added.toLocaleString()+' new samples');
 await sync()
 }catch(e){show(label+' · '+e.message)}
 finally{busy=false}
}
const video=$('capture');
function stop(){
 streaming=false;session++;
 if(video.srcObject)video.srcObject.getTracks().forEach(t=>t.stop());
 video.srcObject=null;video.hidden=true;$('camera').textContent='Live camera'
}
$('camera').onclick=async()=>{
 if(streaming){stop();return}
 try{
 video.srcObject=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:1920},height:{ideal:1080}},audio:false});
 video.hidden=false;await video.play();streaming=true;$('camera').textContent='Stop camera';
 const current=++session;while(streaming&&current===session){await submit(video,'Camera');await new Promise(r=>setTimeout(r,2000))}
 }catch(e){stop();show(e.message)}
};
window.addEventListener('pagehide',stop);
$('photos').onchange=async e=>{
 stop();const files=Array.from(e.target.files);e.target.value='';
 if(busy){show('Wait for the current image to finish, then reselect.');return}
 $('photos').disabled=$('camera').disabled=true;
 try{
 for(const file of files){
 if(file.type.startsWith('video/')){
 const clip=document.createElement('video'),url=URL.createObjectURL(file);
 try{
 clip.muted=true;clip.src=url;
 await new Promise((ok,no)=>{clip.onloadedmetadata=ok;clip.onerror=()=>no(Error('Unsupported video'))});
 for(let t=Math.min(.5,clip.duration/2);t<clip.duration;t+=2){
 await new Promise((ok,no)=>{clip.onseeked=ok;clip.onerror=()=>no(Error('Cannot seek video'));clip.currentTime=t});
 await submit(clip,'Video '+t+' s')
 }
 }finally{URL.revokeObjectURL(url)}
 }else{
 const im=await createImageBitmap(file);await submit(im,'Photo');im.close()
 }
 }
 }catch(err){show(err.message)}
 finally{$('photos').disabled=$('camera').disabled=false}
};
$('end').onclick=async()=>{
 if(importing||busy||$('photos').disabled){show('Finish the current import before closing.');return}
 stop();await request('close','end');clearInterval(poller);$('updates').hidden=true;show('Session ended. All accepted additions saved.')
};
let poller;
if(live){$('updates').hidden=false;$('coverage').checked=true;sync();poller=setInterval(sync,3000)}
if(live)show('Double-click a surface to pin a note. Add views with the same lens and zoom.');
// Atlas plan coordinates are right, down the map, and into the surface.
function makeGround(vertices) {
 const size=192, span=2.6, cell=span/size;
 const cells=new Map();
 const index=(x,y)=>Math.floor((x/span+.5)*size)+size*Math.floor((y/span+.5)*size);
 for(let i=0;i<vertices.length;i+=3){
  const x=vertices[i],y=vertices[i+1];
  if(Math.max(Math.abs(x),Math.abs(y))>=span/2)continue;
  const id=index(x,y);
  if(!cells.has(id))cells.set(id,[]);
  cells.get(id).push(vertices[i+2]);
 }
 const levels=new Map();
 for(const [id,values] of cells){
  values.sort((a,b)=>a-b);
  levels.set(id,values[Math.floor(values.length/2)]);
 }
 function sample(x,y){
  if(Math.max(Math.abs(x),Math.abs(y))>=span/2)return null;
  const id=index(x,y),values=[];
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
   if(i*i+j*j>10||id%size+i<0||id%size+i>=size)continue;
   const z=levels.get(id+i+j*size);
   if(z!==undefined)values.push(z);
  }
  if(!values.length)return null;
  values.sort((a,b)=>a-b);
  return values[Math.floor(values.length/2)];
 }
 let start=[0,0,0],best=Infinity;
 for(const [id,z] of levels){
  const x=(id%size+.5)*cell-span/2,y=(Math.floor(id/size)+.5)*cell-span/2;
  const score=x*x+(y-.1)**2;
  if(score<best){best=score;start=[x,y,z]}
 }
 start[2]=sample(start[0],start[1])??start[2];
 return {sample,start,span};
}

function advance(player,keys,seconds,ground){
 const held=k=>Number(keys.has(k));
 const forward=held('KeyW')-held('KeyS'),side=held('KeyD')-held('KeyA');
 const rise=player.fly?held('KeyE')-held('KeyQ'):0;
 const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
 const length=Math.hypot(forward,side,rise);
 player.blocked=false;
 if(!length)return;
 const distance=player.speed*seconds*(sprint?2.6:1)/length;
 const a=Math.cos(player.heading),b=Math.sin(player.heading);
 const steps=Math.max(1,Math.ceil(distance*length/.006));
 for(let i=0;i<steps;i++){
  const x=player.x+(b*forward+a*side)*distance/steps;
  const y=player.y+(b*side-a*forward)*distance/steps;
  const height=ground.sample(x,y);
  if(!player.fly&&(height===null||Math.abs(height-player.floor)>player.eye*.65)){
   player.blocked=true;break;
  }
  player.x=x;player.y=y;
  if(player.fly)player.z-=rise*distance/steps;
  else player.floor=height;
 }
}

const keys=new Set(),mapCanvas=$('radar'),ctx=mapCanvas.getContext('2d');
const base=document.createElement('canvas');
base.width=base.height=320;
let ground,player,frame=0,clock=0,drag=null;
const walking=()=>mode==='walk';
const captured=()=>document.pointerLockElement===canvas;
function spawn(){
 if(!ground){
  if(!data.scan)ground=data.hall?{span:2.6,start:[0,.94,data.hall.floor],
   sample:(x,y)=>Math.abs(x)<data.hall.half-.04&&Math.abs(y)<.98?data.hall.floor:null}:makeGround(data.v);
  if(data.scan)ground={span:2.6,start:data.scan.start,sample:(x,y)=>Math.max(Math.abs(x),Math.abs(y))<1.2?data.scan.start[2]:null};
  if(data.scan?.house){
   const {mask,width,span}=data.scan.house;
   const walls=atob(mask);
   ground.sample=(x,y)=>{
    const i=Math.floor((x/span+.5)*width),j=Math.floor((y/span+.5)*width);
    if(Math.max(Math.abs(x),Math.abs(y))>1.2)return null;
    if(i>=0&&j>=0&&i<width&&j<width&&walls.charCodeAt(j*width+i))return null;
    return 0;
   };
  }
  const preview=base.getContext('2d');
  if(data.hall){
   const half=320*data.hall.half/ground.span;
   preview.fillStyle='#406274';preview.fillRect(160-half,37,2*half,246);
  }
  for(let i=0;i<data.v.length;i+=mobile?24:6){
   preview.fillStyle='rgb('+data.c.slice(i,i+3).join(',')+')';
   preview.fillRect(160+320*data.v[i]/ground.span,160+320*data.v[i+1]/ground.span,3,3);
  }
 }
 const [x,y,floor]=ground.start;
 const metric=data.stats.units==='m'&&data.radius>0;
 const eye=data.scan?data.scan.eye:data.hall?data.hall.eye:metric?1.65/data.radius:.105;
 player={x,y,z:floor-eye,eye,floor,heading:data.scan.heading,look:-.10,fly:false,
         speed:metric?1.6/data.radius:.16,blocked:false};
 if(data.splatStart){
  const [x,y,z,a,b,c]=data.splatStart;
  Object.assign(player,{x,y,z,heading:Math.atan2(a,-b),look:-Math.asin(Math.max(-1,Math.min(1,c))),fly:true});
 }
 if(data.scan?.house)player.speed=eye;
 if(data.hall){player.look=-.14;player.speed=.29}
 if(typeof bank!=='undefined'&&bank)capturedView(0);
 if(data.terrain){
  player.y=ground.span*.145;player.z=-.47;player.look=-.78;player.fly=true;
 }
}
function capturedView(index){
 if(!bank)return;
 detailIndex=(index+bank.views.length)%bank.views.length;
 const c=bank.views[detailIndex],d=c.rotation[2];
 Object.assign(player,{x:c.center[0],y:c.center[1],z:c.center[2],floor:c.center[2]+player.eye,
   heading:Math.atan2(d[0],-d[1]),look:-Math.asin(Math.max(-1,Math.min(1,d[2]))),fly:true});
 redraw();
}
function hud(){
 ctx.clearRect(0,0,320,320);ctx.drawImage(base,0,0);
 ctx.save();ctx.translate(160+320*player.x/ground.span,160+320*player.y/ground.span);
 ctx.rotate(player.heading);ctx.beginPath();ctx.moveTo(0,-17);ctx.lineTo(11,12);
 ctx.lineTo(0,7);ctx.lineTo(-11,12);ctx.closePath();
 ctx.fillStyle='#64ffdc';ctx.strokeStyle='#082633';ctx.lineWidth=4;ctx.stroke();ctx.fill();ctx.restore();
 $('walking').textContent=player.blocked?(player.fly?'Fly over the surface before landing':'Edge or steep step · F to fly'):
   (player.fly?'Fly · Q down / E up':'Walk')+'  ·  '+(captured()?'Esc to release mouse':'Click scene to look · or drag');
}
function pauseWalk(){
 keys.clear();drag=null;clock=0;cancelAnimationFrame(frame);frame=0;
 if(captured())document.exitPointerLock();
}
function tick(now){
 frame=0;if(!walking())return;
 const dt=clock?Math.max(0,Math.min(.05,(now-clock)/1000)):0;clock=now;
 advance(player,keys,dt,ground);
 const delta=player.floor-player.eye-player.z;
 if(!player.fly)player.z+=delta*(1-Math.exp(-14*dt));
 redraw();
 if(keys.size||(!player.fly&&Math.abs(delta)>.00005))frame=requestAnimationFrame(tick);
 else clock=0;
}
function wake(){
 if(!frame){clock=performance.now();frame=requestAnimationFrame(tick)}
}
function face(x,y){
 player.heading+=x*.0025;
 player.look=Math.min(1.50,Math.max(-1.50,player.look-y*.0025));redraw();
}
function enterWalk(lock){
 if(!walking()){last=null;mode='walk';spawn()}
 document.body.classList.add('walking');
 canvas.focus({preventScroll:true});redraw();
 if(lock&&!matchMedia("(pointer:coarse)").matches&&canvas.requestPointerLock&&!captured()){
  try{canvas.requestPointerLock()?.catch(()=>redraw())}catch{redraw()}
 }
}
$('walk').onclick=()=>enterWalk(true);
canvas.addEventListener('click',e=>{
 if(walking()&&!captured()&&!dragged)enterWalk(true);
});
let dragged=false;
document.addEventListener('mousemove',e=>{
 if(walking()&&captured())face(e.movementX,e.movementY);
});
document.addEventListener('pointerlockchange',()=>{
 keys.clear();drag=null;
 if(captured()&&!walking())document.exitPointerLock();
 redraw();
});
document.addEventListener('pointerlockerror',()=>redraw());
window.addEventListener('blur',pauseWalk);
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseWalk()});
window.addEventListener('message',e=>{if(e.source===parent&&e.data==='atlas-pause')pauseWalk()});
window.addEventListener('keydown',e=>{
 if(!walking()||e.ctrlKey||e.altKey||e.metaKey)return;
 if(e.code==='Escape'){pauseWalk();redraw();return}
 if(e.code==='KeyR'&&!e.repeat){spawn();redraw();return}
 if(typeof bank!=='undefined'&&bank&&!e.repeat){
  if(e.code==='KeyV'){$('detailOn').checked=!$('detailOn').checked;redraw();return}
  if(e.code==='BracketLeft'||e.code==='BracketRight'){
   capturedView(detailIndex+(e.code==='BracketRight'?1:-1));return
  }
 }
 if(e.code==='KeyF'&&!e.repeat){
  const z=ground.sample(player.x,player.y);
  if(player.fly&&z===null){player.blocked=true;redraw();return}
  player.fly=!player.fly;
  if(!player.fly)player.floor=z;
  wake();return;
 }
 if(['KeyW','KeyA','KeyS','KeyD','KeyQ','KeyE','ShiftLeft','ShiftRight'].includes(e.code)){
  e.preventDefault();keys.add(e.code);wake();
 }
});
window.addEventListener('keyup',e=>keys.delete(e.code));
mapCanvas.onclick=e=>{
 const r=mapCanvas.getBoundingClientRect();
 const x=((e.clientX-r.left)/r.width-.5)*ground.span;
 const y=((e.clientY-r.top)/r.height-.5)*ground.span;
 const z=ground.sample(x,y);
 if(z===null){player.blocked=true;redraw();return}
 Object.assign(player,{x,y,floor:z,z:z-player.eye,blocked:false});
 canvas.focus();redraw();
};

for(const id of ['orbit','points','top'])$(id).onclick=()=>{
 pauseWalk();document.body.classList.remove('walking');mode=id;reset()
};
canvas.onpointerdown=e=>{
 if(walking()){
  dragged=false;if(!captured()){drag=e;canvas.setPointerCapture(e.pointerId)}
  return
 }
 canvas.setPointerCapture(e.pointerId);last=e};
canvas.onpointermove=e=>{
 if(walking()){
  if(drag&&!captured()&&e.pointerId===drag.pointerId){
   dragged=true;face(e.clientX-drag.clientX,e.clientY-drag.clientY);drag=e;
  }
  return;
 }
 if(!last||last.pointerId!==e.pointerId)return;const x=e.clientX-last.clientX,y=e.clientY-last.clientY;
 if(e.shiftKey||mode==='top'){dx+=x;dy+=y}else{yaw+=x*.008;pitch+=y*.008}last=e;redraw()};
canvas.onlostpointercapture=()=>{last=null;drag=null};
canvas.onwheel=e=>{e.preventDefault();if(walking())return;zoom=Math.min(50,Math.max(.08,zoom*Math.exp(-e.deltaY*.001)));redraw()};
$('reset').onclick=reset;$('route').onchange=$('clay').onchange=window.onresize=redraw;reset();
/*GAUSSIANS*/
if(new URLSearchParams(location.search).has('walk')||data.terrain||data.hall)enterWalk(false);

 await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
 if(gl.isContextLost())throw Error('Graphics unavailable')
 try{sessionStorage.removeItem('atlas.mesh.start')}catch{}
 canvas.addEventListener('webglcontextlost',e=>{
   e.preventDefault()
   if(!lite){options.set('lite','1');location.replace('fusion.html?'+options+location.hash)}
   else $('warning').textContent='Graphics unavailable. Return to the report and try again.'
 })
 const stick=$('stick')
 let pointer=null
 function steer(e){
   if(pointer!==e.pointerId)return
   const r=stick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
   const f=34/Math.max(34,Math.hypot(x,y))
   stick.firstChild.style.transform='translate('+x*f+'px,'+y*f+'px)'
   for(const [key,value] of [['KeyW',-y],['KeyS',y],['KeyA',-x],['KeyD',x]]){
     if(value*f>9)keys.add(key);else keys.delete(key)
   }
   wake()
 }
 stick.onpointerdown=e=>{pointer=e.pointerId;stick.setPointerCapture(pointer);steer(e)}
 stick.onpointermove=steer
 stick.onlostpointercapture=()=>{keys.clear();pointer=null;stick.firstChild.style.transform=''}
})
