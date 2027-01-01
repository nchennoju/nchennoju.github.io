'use strict';
// All plan geometry comes from the unlocked scene in memory.
function floorPlan(shell,atlas,path,seek,items=[],jump=seek){
 const surface=document.querySelector('#plan'),ctx=surface.getContext('2d')
 const {axes,low,high}=shell.bounds
 const dot=(p,a)=>p[0]*a[0]+p[1]*a[1]+p[2]*a[2]
 const project=p=>[dot(p,axes[0])-low[0],high[1]-dot(p,axes[1])]
 const width=high[0]-low[0],height=high[1]-low[1]
 const route=path.map(row=>project(row.slice(1,4)))
 const pins=items.filter(item=>item.center).map(item=>({item,point:project(item.center)}))
 const menu=document.querySelector('#openings'),dialog=document.querySelector('#evidence')
 function review(item){
   const [x,y,w,h]=item.box
   dialog.querySelector('img').src='data:image/jpeg;base64,'+item.jpeg
   Object.assign(dialog.querySelector('i').style,{left:x*100+'%',top:y*100+'%',width:w*100+'%',height:h*100+'%'})
   dialog.querySelector('p').textContent=item.id+' / Possible '+item.kind+' · '+item.views+(item.views===1?' view':' views')+' · '+Math.floor(item.time/60)+':'+String(Math.floor(item.time%60)).padStart(2,'0')
   document.querySelector('#jump').onclick=()=>{dialog.close();jump(item.index)}
   document.querySelector('#dismiss').onclick=()=>dialog.close()
   dialog.showModal()
 }
 menu.hidden=!items.length
 items.forEach(item=>menu.add(new Option(item.id+' / '+item.kind+(item.center?'':' (photo only)'),item.id)))
 menu.onchange=()=>{
   const item=items.find(item=>item.id===menu.value)
   menu.selectedIndex=0
   if(item)review(item)
 }
 const walls=[]
 for(let k=72;k<shell.v.length;k+=12){
   const a=shell.v.slice(k,k+3),b=shell.v.slice(k+3,k+6)
   if(dot(a,axes[2])<low[2]+.4*(high[2]-low[2]))walls.push([project(a),project(b)])
 }
 let zoom=1,angle=0,dx=0,dy=0,matrix,eye,yaw
 const overlay=document.querySelector('#mapOverlay')
 overlay.onchange=()=>{
   document.querySelector('#tools small').textContent=overlay.checked?
     'Drag to pan / Pinch and rotate / Tap route to seek':'Drag to pan / Pinch and rotate'
   redraw()
 }
 const pointers=new Map()
 const redraw=()=>{
   if(!eye||surface.parentElement.hidden)return
   document.querySelector('#mapFit').textContent=zoom.toFixed(1)+'× · Fit'
   const w=surface.clientWidth,h=surface.clientHeight,dpr=Math.min(devicePixelRatio,2)
   surface.width=w*dpr;surface.height=h*dpr
   ctx.scale(dpr,dpr)
   ctx.translate(w/2+dx,h/2+dy);ctx.rotate(angle)
   const unit=.91*Math.min(w/width,h/height)*zoom
   ctx.scale(unit,unit);ctx.translate(-width/2,-height/2)
   matrix=ctx.getTransform()
   ctx.drawImage(atlas,0,0,width,height)
   function line(vertices,color,size){
     ctx.beginPath();for(const p of vertices)ctx.lineTo(...p)
     ctx.strokeStyle=color;ctx.lineWidth=size/unit;ctx.stroke()
   }
   ctx.lineCap='round'
   if(!overlay.checked)return
   for(const wall of walls){
     line(wall,'#071523bb',Math.max(3,unit*.007)+2)
     line(wall,'#94f5d8',Math.max(2,unit*.006))
   }
   line(route,'#071523',4);line(route,'#ffbf68',1.9)
   for(const {point,item} of pins){
     ctx.save();ctx.translate(...point);ctx.rotate(-angle);ctx.scale(1/unit,1/unit)
     ctx.beginPath();ctx.arc(0,0,12,0,Math.PI*2)
     ctx.fillStyle=({door:'#ffc981',window:'#97dfff',vent:'#d4afff','light switch':'#87ffe1'})[item.kind]||'#fff';ctx.fill()
     ctx.lineWidth=2;ctx.strokeStyle='#081725';ctx.stroke()
     ctx.fillStyle='#081725';ctx.textAlign='center';ctx.textBaseline='middle'
     ctx.font='bold 11px system-ui';ctx.fillText(item.id,0,0)
     ctx.restore()
   }
   const [x,y]=project(eye),f=[Math.sin(yaw),-Math.cos(yaw),0]
   ctx.translate(x,y);ctx.rotate(Math.atan2(-dot(f,axes[1]),dot(f,axes[0])))
   ctx.scale(1/unit,1/unit)
   ctx.beginPath();ctx.moveTo(0,0);ctx.arc(0,0,45,-.58,.58);ctx.fillStyle='#ffffff38';ctx.fill()
   ctx.beginPath();ctx.arc(0,0,7,0,2*Math.PI);ctx.fillStyle='#fff';ctx.fill()
   ctx.strokeStyle='#117c75';ctx.lineWidth=3;ctx.stroke()

 }
 function change(factor,turn,old,next=old){
   const w=surface.clientWidth/2,h=surface.clientHeight/2
   old??=[w,h];next??=old
   const z=Math.max(.5,Math.min(10,zoom*factor)),c=Math.cos(turn)*z/zoom,s=Math.sin(turn)*z/zoom
   const x=w+dx-old[0],y=h+dy-old[1]
   dx=next[0]-w+c*x-s*y;dy=next[1]-h+s*x+c*y
   zoom=z;angle+=turn;redraw()
 }
 const xy=e=>{const b=surface.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top]}
 const gesture=()=>{
   const [a,b=a]=pointers.values(),x=b[0]-a[0],y=b[1]-a[1]
   return [[(a[0]+b[0])/2,(a[1]+b[1])/2],Math.max(1,Math.hypot(x,y)),Math.atan2(y,x)]
 }
 let tap
 surface.onpointerdown=e=>{
   if(pointers.size>=2)return
   surface.setPointerCapture(e.pointerId);pointers.set(e.pointerId,xy(e));tap=pointers.size===1?xy(e):null
 }
 surface.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return
   const [before,d,a]=gesture(),p=xy(e)
   if(tap&&Math.hypot(p[0]-tap[0],p[1]-tap[1])>5)tap=null
   pointers.set(e.pointerId,p)
   const [after,r,b]=gesture()
   change(r/d,b-a,before,after)
 }
 surface.onpointerup=e=>{
   if(overlay.checked&&tap&&matrix&&pointers.has(e.pointerId)){
     const dpr=Math.min(devicePixelRatio,2)
     let hit=null,best=18
     for(const {item,point:[x,y]} of pins){
       const p=matrix.transformPoint({x,y}),d=Math.hypot(p.x/dpr-tap[0],p.y/dpr-tap[1])
       if(d<best){hit=item;best=d}
     }
     if(hit){tap=null;pointers.delete(e.pointerId);review(hit);return}
     let nearest=22,index=-1
     route.forEach(([x,y],i)=>{
       const v=matrix.transformPoint({x,y}),dist=Math.hypot(v.x/dpr-tap[0],v.y/dpr-tap[1])
       if(dist<nearest){nearest=dist;index=i}
     })
     if(index>=0)seek(index)
   }
   tap=null;pointers.delete(e.pointerId)
 }
 surface.onpointercancel=surface.onlostpointercapture=e=>{tap=null;pointers.delete(e.pointerId)}
 surface.onwheel=e=>{e.preventDefault();change(Math.exp(-e.deltaY*.0015),0,xy(e))}
 for(const [id,f,a] of [['mapIn',1.3,0],['mapOut',1/1.3,0],['ccw',1,-1],['cw',1,1]]){
   document.getElementById(id).onclick=()=>change(f,a*Math.PI/4)
 }
 document.querySelector('#mapFit').onclick=()=>{dx=dy=angle=0;zoom=1;redraw()}
 window.addEventListener('resize',redraw)
 return (position,direction)=>{eye=position;yaw=direction;redraw()}
}
// Close a candidate opening only when the path never crosses it and
// measured surface samples span the opening in both height and width.
function supportedWalls(shell,points,scale,path){
 const {axes,low,high}=shell.bounds,up=axes[2],height=high[2]-low[2]
 const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
 const sub=(a,b)=>a.map((v,i)=>v-b[i])
 const panels=[]
 for(let i=72;i<shell.v.length;i+=12){
   const a=shell.v.slice(i,i+3),b=shell.v.slice(i+3,i+6)
   const length=Math.hypot(...sub(b,a))
   if(length<1e-5)continue
   const t=sub(b,a).map(v=>v/length)
   const n=[up[1]*t[2]-up[2]*t[1],up[2]*t[0]-up[0]*t[2],up[0]*t[1]-up[1]*t[0]]
   panels.push({a,b,t,n,length,i,gate:dot(a,up)>low[2]+height*.4})
 }
 let count=0
 for(const {a,b,t,n,length,gate} of panels){
   if(!gate)continue
   let last,crossed=false
   for(const pose of path){
     const p=sub(pose.slice(1,4),a),side=dot(p,n),along=dot(p,t)
     if(last&&last.side*side<=0){
       const u=last.side/(last.side-side||1),x=last.along+u*(along-last.along)
       if(x>=-.03*height&&x<=length+.03*height){crossed=true;break}
     }
     last={side,along}
   }
   if(crossed)continue
   const bins=new Uint32Array(20),offset=dot(a,n),start=dot(a,t)
   for(let i=0;i<points.length;i+=3){
     const x=points[i]*scale,y=points[i+1]*scale,z=points[i+2]*scale
     if(Math.abs(x*n[0]+y*n[1]+z*n[2]-offset)>.03*height)continue
     const u=(x*t[0]+y*t[1]+z*t[2]-start)/length
     const v=((x*up[0]+y*up[1]+z*up[2]-low[2])/height-.10)/.68
     if(u>=0&&u<1&&v>=0&&v<1)bins[Math.floor(v*5)*4+Math.floor(u*4)]++
   }
   if(bins.filter(x=>x>=4).length<12)continue
   const candidates=panels.filter(p=>!p.gate&&dot(p.t,t)>.99&&Math.abs(dot(p.a,n)-offset)<.005)
   const dist=p=>Math.min(Math.hypot(...sub(p.b,a)),Math.hypot(...sub(p.a,b)))
   const source=candidates.sort((p,q)=>dist(p)-dist(q))[0]
   if(!source)continue
   const bottom=p=>p.map((v,j)=>v-up[j]*(dot(p,up)-low[2]))
   shell.v.push(...bottom(a),...bottom(b),...b,...a)
   shell.c.push(...shell.c.slice(source.i,source.i+12))
   const u=source.i/3*2
   shell.texture.uv.push(...shell.texture.uv.slice(u,u+8))
   count++
 }
 return count
}
