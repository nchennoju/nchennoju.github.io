'use strict'
window.launchStudio=function(D,index,back){
 const $=s=>document.querySelector(s),canvas=$('canvas'),play=$('#play'),bar=$('#time'),keys=new Set()
 const times=D.seconds,move=[0,0,0],end=times.at(-1)
 let studio,playing=false,dirty=true,yaw=0,pitch=0,prev=0
 const storageCache=new Map()
 const localStorage={getItem:key=>storageCache.get(key),setItem:(key,v)=>storageCache.set(key,v)}
 bar.min=times[0];bar.max=end;bar.value=times[index]
 function stop(){playing=false;play.textContent='Play'}
 function reset(){yaw=pitch=0;move.fill(0);dirty=true}
 function exit(){stop();keys.clear();back(+bar.value)}
 function seek(){stop();reset();if(!studio.mode)exit()}
 bar.oninput=seek
 play.onclick=()=>{
   if(playing)return stop()
   if(+bar.value>=end-.01)bar.value=bar.min
   reset();playing=true;play.textContent='Pause'
 }
 onkeydown=e=>{
   if(e.key==='Escape'){exit();return}
   if(!e.target.matches('input,select,textarea')&&['w','a','s','d'].includes(e.key.toLowerCase())){
     keys.add(e.key.toLowerCase());stop()
   }
 }
 onkeyup=e=>keys.delete(e.key.toLowerCase())
 onblur=()=>keys.clear()
 const rotate=(a,b,angle)=>{
   const c=Math.cos(angle),s=Math.sin(angle)
   return [a.map((x,j)=>c*x-s*b[j]),a.map((x,j)=>s*x+c*b[j])]
 }

studio=(()=>{
 const T=THREE,base=D.design,main=$('main'),work=$('#workspace'),tabs=$('#studioTabs'),pane=$('#editor')
 document.body.classList.add('styled')
 main.before(tabs,work);work.prepend(main)
 const scanLabels=document.createElement('div')
 scanLabels.id='scanLabels'
 $('footer').after(scanLabels)
 for(const node of document.querySelectorAll('body>label,body>#check,body>p'))scanLabels.append(node)
 const surface=document.createElement('canvas'),hud=document.createElement('span')
 surface.id='studioCanvas';hud.id='hud';main.append(surface,hud);surface.hidden=hud.hidden=true
 const clone=v=>JSON.parse(JSON.stringify(v)),storage='video3d-plan-1-'+base.scan
 const seed={scan:base.scan,version:1,height:base.height,items:base.items}
 let plan=clone(seed),pending=null,selected='floor-1',view='orbit',renderer,scene,cam,roots=[],highlight
 let history=[],future=[],mode=0,theta=-.48,tilt=1.12,zoom=1,focus=new T.Vector3(),drag=null
 const active=()=>mode===1?seed:pending||plan
 const choice=(id=selected,list=active().items)=>list.find(o=>o.id===id)
 const fresh=(tag,txt)=>{let el=document.createElement(tag);el.textContent=txt;return el}
 const notify=s=>$('#notice').textContent=s
 const palette={sage:'#97ad91',white:'#f4f1e7',ivory:'#eddfc6',black:'#27282c',charcoal:'#444b52',navy:'#263e56',blue:'#7296b5',green:'#548973',red:'#b05c4b',gray:'#9a9a98',grey:'#9a9a98',beige:'#d0bda2',cream:'#eee4cf',oak:'#cfa46e',walnut:'#795438'}
 const surfaces=['wood','stone','tile','paint','ceramic','metal','glass','fabric']
 const matCache=new Map(),textures=new Map()
 function material(color,finish='paint'){
   const key=color+finish
   if(matCache.has(key))return matCache.get(key)
   let map=null
   if(['wood','tile','fabric','stone'].includes(finish)){
     if(!textures.has(finish)){
       const cv=document.createElement('canvas');cv.width=cv.height=512
       const c=cv.getContext('2d');let seed=47
       const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
       c.fillStyle='#fff';c.fillRect(0,0,512,512)
       if(finish==='wood'){
         for(let i=0;i<16;i++){
           c.fillStyle='rgba(60,35,20,'+rand()*.14+')';c.fillRect(0,i*32,512,32)
           c.fillStyle='#28180f60';c.fillRect(0,i*32,512,1);c.fillRect(rand()*512,i*32,1,32)
         }
         for(let i=0;i<5000;i++){
           c.strokeStyle='rgba(45,20,10,'+rand()*.085+')'
           let x=rand()*590-80,y=rand()*512
           c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+44,y+rand()*4-2,x+rand()*170,y);c.stroke()
         }
       }else{
         for(let i=0;i<80000;i++){
           c.fillStyle='rgba(0,0,0,'+rand()*.13+')';c.fillRect(rand()*512,rand()*512,2,1)
         }
         if(finish==='tile')for(let i=0;i<4;i++){c.fillStyle='#3336';c.fillRect(0,i*128,512,2);c.fillRect(i*128,0,2,512)}
       }
       map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping
       map.repeat.set(finish==='wood'?1:3,finish==='wood'?1:5);map.anisotropy=4;textures.set(finish,map)
     }
     map=textures.get(finish)
   }
   const m=new T.MeshStandardMaterial({color,map,bumpMap:map,bumpScale:finish==='fabric'?.001:.003,envMapIntensity:.52,roughness:finish==='metal'?.29:.76,metalness:finish==='metal'?.48:0})
   if(finish==='glass'){m.emissive.set('#718996');m.roughness=.19}
   matCache.set(key,m);return m
 }
 const cube=new T.BoxGeometry(),orb=new T.SphereGeometry(.5,20,14),cylinder=new T.CylinderGeometry(.5,.42,1,28)
 const wood=material('#936d4d','wood'),trim=material('#f6efe2'),dark=material('#39373a','metal'),brass=material('#b38c59','metal')
 // A small procedural lighting environment provides broad reflections without external HDR files.
 let sky
 function environment(){
   if(sky)return sky
   const cv=document.createElement('canvas');cv.width=512;cv.height=256
   const ctx=cv.getContext('2d'),g=ctx.createLinearGradient(0,0,0,256)
   for(const [at,color] of [[0,'#fff8ea'],[.48,'#adb5ba'],[.56,'#887768'],[1,'#493a34']])g.addColorStop(at,color)
   ctx.fillStyle=g;ctx.fillRect(0,0,512,256);ctx.fillStyle='#fff'
   for(const x of [30,56,292,318])ctx.fillRect(x,72,24,68)
   sky=new T.CanvasTexture(cv);sky.mapping=T.EquirectangularReflectionMapping;sky.colorSpace=T.SRGBColorSpace
   return sky
 }
 const soft=new T.BoxGeometry(1,1,1,8,8,8)
 const pos=soft.attributes.position,norm=soft.attributes.normal
 for(let i=0;i<pos.count;i++){
   const v=new T.Vector3().fromBufferAttribute(pos,i),core=v.clone().clampScalar(-.385,.385)
   const n=v.sub(core).normalize()
   pos.setXYZ(i,...core.addScaledVector(n,.115).toArray());norm.setXYZ(i,...n.toArray())
 }
 const bevel=new T.BoxGeometry(1,1,1,4,4,4)
 for(let i=0;i<bevel.attributes.position.count;i++){
   const v=new T.Vector3().fromBufferAttribute(bevel.attributes.position,i)
   const edge=v.clone().clampScalar(-.49,.49),n=v.sub(edge).normalize()
   bevel.attributes.position.setXYZ(i,...edge.addScaledVector(n,.01).toArray())
   bevel.attributes.normal.setXYZ(i,...n.toArray())
 }
 // Simulate diffuse occlusion where the wall meets the floor and ceiling.
 function wallFinish(color){
   const key='wall'+color
   if(!matCache.has(key)){
     const cv=document.createElement('canvas');cv.width=32;cv.height=256
     const c=cv.getContext('2d'),g=c.createLinearGradient(0,0,0,256)
     for(const [at,tone] of [[0,'#b9b3ac'],[.08,'#edeae6'],[.32,'#fff'],[.85,'#f4eee7'],[1,'#b0a699']])g.addColorStop(at,tone)
     c.fillStyle=g;c.fillRect(0,0,32,256)
     const m=material(color).clone();m.map=new T.CanvasTexture(cv);m.map.colorSpace=T.SRGBColorSpace
     matCache.set(key,m)
   }
   return matCache.get(key)
 }
 // Only use the original tile for the corresponding measured finish.
 // Paint edits can change its tint. Material replacements use their own maps.
 const tiles=new Map()
 function sampled(o,original){
   const sample=base.swatches?.[o.id],source=base.items.find(b=>b.id===o.id)
   if(!sample||!source||source.material!==o.material||source.kind!==o.kind)return original
   const key=JSON.stringify([o.id,o.color])
   if(matCache.has(key))return matCache.get(key)
   if(!tiles.has(o.id)){
     const tex=new T.TextureLoader().load('data:image/jpeg;base64,'+sample.jpeg,()=>{dirty=true})
     tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=4
     tiles.set(o.id,tex)
   }
   const m=original.clone(),tex=tiles.get(o.id)
   const horizontal=['floor','rug','ceiling','desk','table'].includes(o.kind)
   tex.repeat.set(Math.max(1,source.w/.45),Math.max(1,(horizontal?source.d:source.h)/.45))
   m.bumpMap=tex;m.bumpScale=o.material==='paint'?.00045:.0016
   if(o.kind!=='wall'){m.map=tex;m.color.multiplyScalar(1.15)}
   else{
     // Multiply the measured grain into the existing vertical shading.
     m.onBeforeCompile=shader=>{
       shader.uniforms.grain={value:tex}
       shader.fragmentShader='uniform sampler2D grain;\n'+shader.fragmentShader.replace('#include <map_fragment>',
         '#include <map_fragment>\n diffuseColor.rgb*=mix(1.,texture2D(grain,vBumpMapUv).r*1.15,.55);')
     }
   }
   matCache.set(key,m);return m
 }
 // Reusable furniture meshes in normalized local coordinates.
 const spindle=new T.LatheGeometry([[.47,0],[.5,.03],[.42,.12],[.32,.16],[.32,.56],[.23,.61],[.23,.94],[.46,1]].map(p=>new T.Vector2(...p)),24)
 const wheel=new T.TorusGeometry(.34,.16,8,18)
 const backrest=soft.clone()
 const backPos=backrest.attributes.position
 for(let i=0;i<backPos.count;i++){
   const x=backPos.getX(i),y=backPos.getY(i)
   backPos.setXYZ(i,x*(1-.26*y*y),y,backPos.getZ(i)+2*x*x+.38*Math.cos(5*y)-y*.75)
 }
 backrest.computeVertexNormals()
 const arm=new T.TubeGeometry(new T.CatmullRomCurve3([
   new T.Vector3(0,0,-.25),new T.Vector3(0,.76,-.24),new T.Vector3(0,1,0),new T.Vector3(0,1,.24)
 ]),12,.045,8,false)
 const keyboard=(()=>{
   const cv=document.createElement('canvas');cv.width=512;cv.height=192
   const c=cv.getContext('2d')
   c.fillStyle='#1f2326';c.fillRect(0,0,512,192)
   for(let j=0;j<6;j++)for(let i=0;i<16;i++){
     if(j===5&&i>3&&i<10)continue
     const width=j===5&&i===3?218:26
     c.fillStyle='#55595d';c.fillRect(4+i*32,4+j*32,width,26)
     c.fillStyle='#34383c';c.fillRect(4+i*32,6+j*32,width,24)
     c.fillStyle='#bbb';c.fillRect(9+i*32,10+j*32,5,3)
   }
   const map=new T.CanvasTexture(cv);map.colorSpace=T.SRGBColorSpace
   return new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.002,roughness:.6})
 })()

 function make(o,items){
   const g=new T.Group(),m=sampled(o,material(o.color,o.material)),{w,h,d,kind:k}=o
   g.userData.id=o.id
   g.position.set(o.x,o.y,o.z);g.rotation.y=o.turn*Math.PI/180
   if(o.parent){
     const p=choice(o.parent,items)
     g.rotation.y=p.turn*Math.PI/180
     g.position.set(p.x+o.along*Math.cos(g.rotation.y),p.y+o.y,p.z-o.along*Math.sin(g.rotation.y))
   }
   const part=(a,b,c,x,y,z,mat=m,geometry=cube)=>{
     if(geometry===cube&&['bed','sofa','chair'].includes(k)&&mat===m)geometry=soft
     if(geometry===cube&&['cabinet','desk','table','fridge','screen','shelf','counter'].includes(k))geometry=bevel
     const v=new T.Mesh(geometry,mat)
     v.scale.set(a,b,c);v.position.set(x,y,z);v.castShadow=k!=='ceiling';v.receiveShadow=true;g.add(v);return v
   }
   function legs(y){
     for(let s of [-1,1])for(let t of [-1,1])part(.047,y,.047,s*w*.4,y/2,t*d*.38,wood)
   }
   if(k==='wall'){
     const holes=items.filter(v=>v.parent===o.id).sort((a,b)=>a.along-b.along)
     function panel(l,r,lo,hi){
       if(r-l<.0001||hi-lo<.0001)return
       const panelMesh=part(r-l,hi-lo,d,(l+r)/2,(hi+lo)/2,0,o.material==="paint"?sampled(o,wallFinish(o.color)):m)
       if(lo>0)panelMesh.userData.header=true
       if(lo===0)part(r-l,.083,d+.026,(l+r)/2,.0415,0,trim)
     }
     let l=-w/2
     for(let v of holes){
       const a=v.along-v.w/2,b=v.along+v.w/2
       panel(l,a,0,h);panel(a,b,0,v.y);panel(a,b,v.y+v.h,h);l=b
     }
     panel(l,w/2,0,h)
   }else if(o.parent){
     const thick=choice(o.parent,items).d+.035
     if(k!=='opening')part(w,h,d,0,h/2,0)
     if(k==='window'){
       const rail=material('#ddd7c9','metal')
       for(let i=0;i<8;i++){
         const slat=part(w,.012,thick+.054,0,h-(i+.5)*h*.045,0,rail)
         slat.rotation.x=.12
       }
       part(w+.08,.06,thick+.065,0,h,0,trim)
     }
     for(let s of [-1,1]){
       part(.06,h,.02+thick,s*w/2,h/2,0,trim)
       if(k==='window'){
         part(w,.042,thick,0,h/2,0,trim);part(.035,h,thick,0,h/2,0,trim)
         part(w+.13,.055,thick+.13,0,0,0,trim)
       }
       if(k==='door'){
         for(let y of [.23,.71])part(w*.72,h*.35,.018,0,y*h,s*d/2,trim)
         part(.075,.075,.08,.36*w,.46*h,s*(d/2+.055),brass,orb)
       }
     }
     part(w+.06,.065,thick,0,h,0,trim).userData.header=true
     if(k!=='opening')part(w,.016,thick+.02,0,h+.01,0,material(k==='window'?'#40b3d1':'#a35b29')).userData.symbol=true
   }else if(k==='chair'){
     const radius=Math.min(w,d)*.43
     part(.095,.35*h,.095,0,.065*h,0,dark,spindle)
     for(let i=0;i<5;i++){
       const a=i*Math.PI*.4,s=Math.sin(a),c=Math.cos(a)
       part(.035,h*.04,radius,s*radius*.5,h*.105,c*radius*.5,dark,soft).rotation.y=a
       part(.065,.065,.065,s*radius,.034,c*radius,dark,wheel).rotation.y=a+Math.PI/2
     }
     part(.91*w,.12*h,.83*d,0,h*.44,.035*d)
     part(.85*w,.5*h,.1*d,0,h*.74,-.375*d,m,backrest)
     for(const side of [-1,1]){
       part(.31,h*.21,d,side*w*.44,h*.44,0,dark,arm)
       part(w*.12,.035,d*.51,side*w*.44,h*.65,0,dark,soft)
     }
   }else if(k==='desk'){
     part(w,.04,d,0,h-.02,0)
     part(w*.87,.06,.05,0,h-.085,-.24*d,dark)
     for(const side of [-1,1]){
       part(.065,h-.065,.075,side*w*.4,(h-.04)/2,-.06*d,dark)
       part(.075,.04,.84*d,side*w*.4,.022,0,dark,soft)
       part(.09,.035,.73*d,side*w*.4,h-.058,0,dark)
     }
     if(w>.85&&d>.42){
       part(.42,.019,.14,-.03,h+.011,.25*d,keyboard)
       part(.071,.036,.106,.265,h+.018,.24*d,dark,orb)
     }   }else if(k==='sofa'||k==='bed'){
     const bed=k==='bed',sofa=k==='sofa',seat=bed?.75:.47
     legs(h*.32);part(w,h*.19,d,0,h*(seat-.09),0)
     part(w,h*(1-seat),d*.13,0,h*(seat+(1-seat)/2),-d*.43)
     if(sofa)for(let s of [-1,1])part(.13,h*.4,d,s*(w-.13)/2,h*.46,0)
     if(sofa||bed)for(let s of [-1,1]){
       part(.43*w,.18*h,.29*d,s*.23*w,h*(seat+.09),-d*.22,trim,orb)
     }
   }else if(k==='table'){
     legs(h-.07);part(w,.07,d,0,h-.035,0)
     for(const side of [-1,1]){
       part(w*.82,.065,.025,0,h-.103,side*d*.38,wood)
       part(.025,.065,d*.75,side*w*.4,h-.103,0,wood)
     }
   }else if(['cabinet','counter','fridge','shelf'].includes(k)){
     part(w,h,d*.95,0,h/2,-d*.025)
     part(w+.02,.04,d+.03,0,h,0,k==='counter'?trim:m)
     if(k==='shelf'){
       part(w*.93,h*.94,.01,0,h/2,.48*d,wood)
       for(let i=0;i<4;i++){
         part(w,.028,d*.27,0,h*i/4+.04,d*.55)
         for(let j=0;j<5;j++)part(.08*w,h*(.1+j*.015),d*.23,(-.37+.09*j)*w,h*i/4+.06+h*(.05+j*.0075),d*.56,[trim,brass,dark][(i+j)%3])
       }
     }else for(let s of [-1,1]){
       part(w*.48,h*.93,.025,s*w*.246,h/2,d*.48)
       if(k==='cabinet'){
         for(const t of [-1,1]){
           part(w*.042,h*.93,.012,s*w*.246+t*w*.22,h/2,d*.48+.015)
           part(w*.40,.056,.012,s*w*.246,h/2+t*(h*.465-.028),d*.48+.015)
         }
       }
       part(.018,.13,.032,s*.048,h*.59,d*.48+.025,brass)
     }
   }else if(k==='art'||k==='screen'||k==='mirror'){
     part(w,h,d,0,h/2,0,k==='art'?wood:dark)
     if(k==='screen'){
       part(.05,.18,.04,0,-.004,-.02,dark)
       part(.26,.018,.16,0,-.08,0,dark,soft)
       part(.13,.13,.045,0,.24*h,-.57*d,dark,soft)
       part(.006,.004,.004,.39*w,.022,.52*d,trim,orb)
     }
     for(let s of [-1,1]){
       part(w*.91,h*.92,.01,0,h/2,s*d*.51,k==='art'?trim:k==='screen'?material('#181e26','metal'):m)
       if(k==='art')part(w*.68,h*.66,.012,0,h/2,s*(d*.51+.01))
     }
   }else if(k==='plant'){
     part(w*.68,h*.34,d*.68,0,h*.17,0,trim,cylinder)
     for(let i=0;i<10;i++){const a=i*2.4;part(.15*w,h*.61,.3*d,w*.26*Math.sin(a),h*.64,d*.26*Math.cos(a),material('#456c46'),orb).rotation.z=Math.cos(a)*.65}
   }else if(k==='lamp'||k==='fan'){
     part(.045,h,.045,0,h/2,0,dark)
     part(Math.min(.41,w),h*.57,d*.65,0,h*.29,0,trim,cylinder)
     if(k==='fan')for(let i=0;i<3;i++)part(w,.025,.11,0,h*.55,0,wood).rotation.y=i*Math.PI/3
   }else if(k==='sink'||k==='toilet'){
     part(w*.6,h*.84,d*.65,0,h*.42,0)
     part(w,.25*h,d,0,h*.875,0,m,orb)
   }else if(k==='rug'){
     part(w,h,d,0,h/2,0)
     for(let s of [-1,1]){
       part(w-.05,.002,.018,0,h,s*(d/2-.055),wood)
       part(.018,.002,d-.09,s*(w/2-.055),h,0,wood)
     }
   }else part(w,h,d,0,h/2,0)
   if(o.y===0&&!o.parent&&k!=='wall'&&k!=='rug'){
     const shade=new T.Mesh(contact.plane,contact.mat)
     shade.scale.set(w*1.65,d*1.65,1);shade.rotation.x=-Math.PI/2;shade.position.y=.004;g.add(shade)
     shade.raycast=()=>{}
   }
   return g
 }
 const contact=(()=>{
   const cv=document.createElement('canvas');cv.width=cv.height=96
   const c=cv.getContext('2d'),fade=c.createRadialGradient(48,48,4,48,48,48)
   fade.addColorStop(0,'#2e1c13ac');fade.addColorStop(.63,'#291d1536');fade.addColorStop(1,'#1e191200')
   c.fillStyle=fade;c.fillRect(0,0,96,96)
   return {plane:new T.PlaneGeometry(),mat:new T.MeshBasicMaterial({map:new T.CanvasTexture(cv),transparent:true,depthWrite:false})}
 })()
 function build(){
   if(!renderer){
     renderer=new T.WebGLRenderer({canvas:surface,antialias:true})
     renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=.94
     renderer.setPixelRatio(Math.min(1.6,devicePixelRatio))
     renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap;renderer.shadowMap.autoUpdate=false
   }
   if(scene)scene.traverse(n=>{if(n.shadow)n.shadow.dispose()})
   if(highlight)highlight.dispose()
   scene=new T.Scene();scene.environment=environment();scene.background=new T.Color('#263747')
   const items=active().items, floor=items[0]
   scene.add(new T.HemisphereLight(0xfff6e9,0xe1cbb7,.86))
   const light=new T.DirectionalLight(0xffefd6,2.06)
   light.position.set(6,12,4);light.castShadow=true
   const span=Math.max(floor.w,floor.d)*.7
   Object.assign(light.shadow.camera,{left:-span,right:span,top:span,bottom:-span,near:.1,far:65})
   light.shadow.mapSize.set(2048,2048);light.shadow.normalBias=.012;light.shadow.bias=-.00024
   scene.add(light)
   for(const window of items.filter(o=>o.kind==='window').slice(0,3)){
     const wall=choice(window.parent,items),a=wall.turn*Math.PI/180
     const daylight=new T.PointLight(0xdcefff,3.8,5,2)
     daylight.position.set(wall.x+window.along*Math.cos(a),window.y+window.h*.5,wall.z-window.along*Math.sin(a))
     scene.add(daylight)
   }
   roots=items.map(o=>make(o,items));scene.add(...roots)
   const target=roots.find(g=>g.userData.id===selected)
   highlight=target?new T.BoxHelper(target,0x00ffe0):null
   if(highlight)scene.add(highlight)
   renderer.shadowMap.needsUpdate=true;dirty=true
 }
 function project(v,point=false){
   const mul=base.scale*active().height/base.height
   const c=base.axes.map((row,i)=>row.reduce((sum,n,j)=>sum+n*v[j],0)-(point?base.origin[i]:0))
   return new T.Vector3(c[0],c[2],-c[1]).multiplyScalar(point?mul:1)
 }
 // Free movement stays level in design coordinates, independent of capture roll.
 const pad=fresh('div',''),offset=new T.Vector3(),touches=new Map(),held=new Set()
 pad.id='walkPad';pad.hidden=true;main.append(pad)
 pad.innerHTML='<div id="walkStick" aria-label="Move"><div></div></div><div id="lift"><button data-dir="e" aria-label="Rise">↑</button><button data-dir="+" aria-label="Zoom in">+</button><button data-dir="q" aria-label="Lower">↓</button><button data-dir="-" aria-label="Zoom out">−</button><span>1.0×</span></div>'
 const stick=pad.firstChild
 let stickId=null,strafe=0,advance=0,heading=0,elevation=0,lens=1
 const walking=()=>mode&&view==='walk'
 function release(){
   held.clear();touches.clear();stickId=null;strafe=advance=0;stick.firstChild.style.transform=''
 }
 function magnify(factor){
   lens=T.MathUtils.clamp(lens*factor,.55,4);pad.querySelector('span').textContent=lens.toFixed(1)+'×';dirty=true
 }
 function home(){release();offset.set(0,0,0);heading=elevation=0;magnify(1/lens)}
 function steer(e){
   if(stickId!==e.pointerId)return
   const b=stick.getBoundingClientRect(),r=b.width*.34
   const x=(e.clientX-b.left-b.width/2)/r,y=(e.clientY-b.top-b.height/2)/r,n=Math.max(1,Math.hypot(x,y))
   strafe=x/n;advance=-y/n;dirty=true
   stick.firstChild.style.transform='translate('+strafe*r+'px,'+(-advance*r)+'px)'
 }
 stick.onpointerdown=e=>{
   if(stickId!==null)return
   stop();stickId=e.pointerId;stick.setPointerCapture(stickId);steer(e)
 }
 stick.onpointermove=steer
 stick.onlostpointercapture=e=>{
   if(stickId===e.pointerId){stickId=null;strafe=advance=0;stick.firstChild.style.transform=''}
 }
 for(const b of pad.querySelectorAll('button')){
   const key=b.dataset.dir
   if('+-'.includes(key))b.onclick=()=>magnify(key==='+'?1.18:1/1.18)
   else{
     b.onpointerdown=e=>{stop();b.setPointerCapture(e.pointerId);held.add(key);dirty=true}
     b.onlostpointercapture=()=>held.delete(key)
   }
 }
 window.addEventListener('blur',release)
 window.addEventListener('keydown',e=>{
   if(!walking()||e.target.matches('input:not([type=range]),select,textarea'))return
   const k=e.key.toLowerCase()
   if(!['w','a','s','d','arrowup','arrowdown','e','q','shift','+','=','-'].includes(k))return
   e.preventDefault();e.stopImmediatePropagation()
   if(['+','=','-'].includes(k))return magnify(k==='-'?1/1.18:1.18)
   stop();held.add(k);dirty=true
 },true)
 window.addEventListener('keyup',e=>held.delete(e.key.toLowerCase()))
 const pinch=()=>{const [a,b]=touches.values();return Math.hypot(a.x-b.x,a.y-b.y)}
 function look(e){
   const p=touches.get(e.pointerId)
   if(!p)return
   const before=touches.size===2?pinch():0
   if(touches.size===1){
     heading+=(e.clientX-p.x)*.004/lens
     elevation=T.MathUtils.clamp(elevation-(e.clientY-p.y)*.004/lens,-2.9,2.9)
   }
   p.x=e.clientX;p.y=e.clientY
   if(before>5&&pinch()>5)magnify(pinch()/before)
   dirty=true
 }
 surface.onlostpointercapture=e=>touches.delete(e.pointerId)
 function walkCamera(z,dt,f){
   const dir=project(z).normalize(),angle=Math.atan2(dir.x,-dir.z)+heading
   const pitch=T.MathUtils.clamp(Math.asin(dir.y)+elevation,-1.54,1.54)
   const forward=advance+held.has('w')-held.has('s'),side=strafe+held.has('d')-held.has('a')
   const up=Number(held.has('arrowup')||held.has('e'))-Number(held.has('arrowdown')||held.has('q'))
   const step=Math.min(dt,.08)*(held.has('shift')?2.4:.85)/Math.max(1,Math.hypot(forward,side,up))
   const c=Math.cos(angle),s=Math.sin(angle)
   offset.x+=step*(forward*s+side*c);offset.z+=step*(side*s-forward*c);offset.y+=step*up
   const start=cam.position.clone()
   cam.position.add(offset).clamp(new T.Vector3(-f.w/2+.09,.09,-f.d/2+.09),new T.Vector3(f.w/2-.09,active().height-.09,f.d/2-.09))
   if(!playing)offset.copy(cam.position).sub(start)
   cam.rotation.set(pitch,-angle,0,'YXZ')
   cam.zoom=lens;cam.updateProjectionMatrix()
 }
 function draw(x,y,z,i,dt){
   const w=surface.clientWidth,h=surface.clientHeight
   if(!w||!h)return
   renderer.setSize(w,h,false)
   const items=active().items,f=items[0],ratio=w/h
   if(drag?.end)renderer.shadowMap.needsUpdate=true
   roots.forEach((g,j)=>{
     g.visible=view==='walk'||items[j].kind!=='ceiling'
     for(const child of g.children){
       if(child.userData.header)child.visible=view!=='plan'
       if(child.userData.symbol)child.visible=view==='plan'
     }
   })
   scene.children[1].castShadow=view!=='plan'
   if(highlight)highlight.visible=view!=='walk'&&mode===2&&selected!=='floor-1'&&selected!=='ceiling-1'&&!pending
   const span=Math.max(f.w/ratio,f.d)
   if(view==='walk'){
     const center=[0,1,2].map(j=>-x[j]*x[3]-y[j]*y[3]-z[j]*z[3])
     cam=new T.PerspectiveCamera(2*Math.atan(h/(2*D.k[1][1]*Math.max(w/D.size[0],h/D.size[1])))*180/Math.PI,ratio,.015,150)
     cam.position.copy(project(center,true))
     walkCamera(z,dt,f)
   }else{
     const half=(view==='plan'?span*.55:(Math.hypot(f.w,f.d)*.52+active().height*.23)*Math.max(1,1/ratio))/zoom
     cam=new T.OrthographicCamera(-half*ratio,half*ratio,half,-half,.01,240)
     if(view==='plan'){cam.position.copy(focus).add(new T.Vector3(0,80,0));cam.up.set(0,0,-1)}
     else cam.position.copy(focus).add(new T.Vector3(Math.sin(theta)*Math.cos(tilt),Math.sin(tilt),Math.cos(theta)*Math.cos(tilt)).multiplyScalar(65))
     cam.lookAt(focus)
   }
   renderer.render(scene,cam)

   $('#status').textContent=(mode===1?'Synthetic / inferred':'Planning / separate copy')+' · '+items.length+' elements'
   hud.textContent=(pending?'ASTRA PREVIEW   /   ':'')+(view==='walk'?'Drag to look · Move with stick or WASD · Q/E height':view==='plan'?'Top view · Drag to move or pan':'Drag to orbit · Scroll to zoom')+'  /  '+f.w.toFixed(2)+' × '+f.d.toFixed(2)+' m · Estimated'
   $('output').value=(+bar.value).toFixed(1)+'s'
 }
 function resetView(){zoom=1;theta=-.48;tilt=1.12;focus.set(0,0,0);dirty=true}
 function setView(v){
   release();view=v;pad.hidden=!walking();main.classList.toggle('walking',!!walking())
   if(v!=='walk')stop()
   for(const b of document.querySelectorAll('[data-view]'))b.classList.toggle('active',b.dataset.view===v)
   if(renderer)renderer.shadowMap.needsUpdate=true
   dirty=true
 }
 function setMode(n){
   stop();keys.clear();pending=null;mode=n;home();pad.hidden=true;main.classList.remove("walking");dirty=true
   surface.hidden=hud.hidden=$('#views').hidden=!n
   canvas.hidden=!!n;pane.hidden=n!==2
   document.body.classList.toggle('planning',n===2);document.body.classList.toggle('model',!!n)
   for(const b of tabs.querySelectorAll('[data-mode]'))b.classList.toggle('active',+b.dataset.mode===n)
   if(n){notify('Review the preview before applying.');setView(n===1?'orbit':'plan');resetView();build();controls()}
   else $('header b').textContent='Video3D / Scan'
   if(n)$('header b').textContent='Video3D / Studio'
 }
 const lock=['ceiling','floor'],attached=['window','door','opening']
 function validate(p){
   if(p.scan!==base.scan||p.version!==1||!Number.isFinite(p.height)||p.height<1.8||p.height>8||!Array.isArray(p.items)||p.items.length>400||p.items[0]?.kind!=='floor'||p.items[1]?.kind!=='ceiling')throw Error('Choose a plan from this scan')
   const ids=new Set()
   for(const o of p.items){
     if(!Object.hasOwn(base.sizes,o.kind)||!surfaces.includes(o.material)||!/^#[0-9a-f]{6}$/i.test(o.color)||!/^\w+-\d+$/.test(o.id)||ids.has(o.id))throw Error('Invalid element')
     if(!Array.isArray(o.frames)||o.frames.some(n=>!Number.isInteger(n)||n<0||n>=D.seconds.length))throw Error('Invalid evidence reference')
     ids.add(o.id)
     if(['x','y','z','turn','w','h','d'].some(k=>!Number.isFinite(o[k])||Math.abs(o[k])>1000)||Math.min(o.w,o.h,o.d)<.005||Math.max(o.w,o.h,o.d)>100)throw Error('Check dimensions')
     if(attached.includes(o.kind)){
       const wall=choice(o.parent,p.items)
       if(wall?.kind!=='wall'||!Number.isFinite(o.along)||Math.abs(o.along)+o.w/2>wall.w/2+.001||o.y<0||o.y+o.h>wall.h+.001)throw Error('Opening must fit inside its wall')
       if(p.items.some(t=>t!==o&&t.parent===o.parent&&Math.abs(t.along-o.along)<(o.w+t.w)/2-.001))throw Error('Openings cannot overlap')
     }else if(o.parent)throw Error('Invalid wall attachment')
   }
 }
 function save(){
   try{localStorage.setItem(storage,JSON.stringify(plan))}
   catch{$('#saved').textContent='Storage unavailable. Save JSON to keep your plan.'}
 }
 function refresh(){
   if(!choice())selected='floor-1'
   build();controls()
 }
 function commit(p){
   validate(p);history.push(plan);if(history.length>60)history.shift()
   future=[];pending=null;plan=p;save();refresh();notify('Plan updated. Scan unchanged.')
 }
 function attempt(fn){
   try{fn()}catch(e){notify(e.message);controls()}
 }
 function edit(fn){
   attempt(()=>{if(pending)throw Error('Apply or cancel the preview first')
     const next=clone(plan);fn(next,choice(selected,next.items));commit(next)})
 }
 function beside(p,o,anchor){
   if(o===anchor||o.parent||anchor.parent||lock.includes(o.kind)||lock.includes(anchor.kind))throw Error('Choose separate free-standing elements')
   const footprint=v=>{
     const a=v.turn*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a))
     return [(v.w*c+v.d*s)/2,(v.w*s+v.d*c)/2]
   }
   const floor=p.items[0],[a,b]=footprint(anchor),[w,d]=footprint(o)
   for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const x=anchor.x+dx*(a+w+.09),z=anchor.z+dz*(b+d+.09)
     if(Math.abs(x)+w>floor.w/2||Math.abs(z)+d>floor.d/2)continue
     if(p.items.some(v=>{
       if(v===o||v.parent||lock.includes(v.kind)||v.kind==='rug'||v.y>=o.y+o.h||v.y+v.h<=o.y)return false
       const [l,r]=footprint(v)
       return Math.abs(v.x-x)<w+l&&Math.abs(v.z-z)<d+r
     }))continue
     o.x=x;o.z=z;o.near=anchor.id;return
   }
   throw Error('No clear space beside '+anchor.id+'. Try a smaller piece or another position.')
 }
 function add(p,kind,anchor){
   if(lock.includes(kind)||!Object.hasOwn(base.sizes,kind))throw Error('Choose an available object')
   let n=1;while(choice(kind+'-'+n,p.items))n++
   let [w,h,d]=base.sizes[kind]
   if(kind==='wall')h=p.height
   const o={id:kind+'-'+n,kind,w,h,d,x:focus.x,y:0,z:focus.z,turn:0,color:'#bfaa8b',material:base.finishes[kind]||'wood',source:'Design',frames:[]}
   if(attached.includes(kind)){
     if(anchor?.kind!=='wall')throw Error('Select the host wall first')
     o.parent=anchor.id;o.along=0;o.y=kind==='window'?.85:0
     const free=t=>!p.items.some(v=>v.parent===anchor.id&&Math.abs(v.along-t)<(v.w+w)/2+.03)
     if(!free(0)){
       const limit=anchor.w/2-w/2
       for(let a=-limit;a<=limit;a+=.05)if(free(a)){o.along=a;break}
     }
   }else if(anchor){
     beside(p,o,anchor)
   }
   p.items.push(o);return o
 }
 function remove(p,o){
   if(!o||lock.includes(o.kind))throw Error('The floor and ceiling stay in the plan')
   p.items=p.items.filter(v=>v.id!==o.id&&v.parent!==o.id)
   for(const v of p.items){if(v.near===o.id)delete v.near;if(v.nearest===o.id)delete v.nearest}
 }
 function controls(){
   const o=choice(),menu=$('#parts'),props=$('#properties')
   menu.replaceChildren()
   active().items.forEach(v=>menu.add(new Option(v.id,v.id)))
   menu.value=selected;props.replaceChildren()
   if(!o)return
   const ref=o.parent||o.near||o.nearest
   $('#evidenceLabel').textContent=o.source+(ref?' · '+ref:'')+(o.connects?.length?' · zones '+o.connects.flat().join(' <-> '):'')+' · '+(o.frames?.length||0)+' source views'
   if(o.kind==='wall')$('#evidenceLabel').textContent+=' / '+active().items.filter(v=>v.parent===o.id).length+' attachments'
   $('#sourceView').hidden=!o.frames?.length
   const fields=o.parent?['along','y','w','h','d']:lock.includes(o.kind)?[]:['x','z','y','turn','w','h','d']
   for(const k of fields){
     const label=fresh('label',({along:'Wall offset',x:'X',z:'Z',y:'Elevation',turn:'Angle °',w:'Width',h:'Height',d:'Depth'})[k]+(k==='turn'?'':' (m)'))
     const el=document.createElement('input')
     el.type='number';el.step=k==='turn'?15:.01;el.value=+o[k].toFixed(3);el.id='prop-'+k
     el.onchange=()=>edit((p,obj)=>{obj[k]=el.valueAsNumber})
     label.append(el);props.append(label)
   }
   $('#finish').value=o.material;$('#tint').value=o.color;$('#calibrate').value=active().height
   $('#remove').disabled=lock.includes(o.kind)
   $('#accept').disabled=!pending;$('#cancel').disabled=!pending
   $('#undo').disabled=!history.length||!!pending;$('#redo').disabled=!future.length||!!pending
 }
 function select(id){selected=id;refresh()}
 $('#parts').onchange=e=>select(e.target.value)
 $('#sourceView').onclick=()=>{const frame=choice().frames[0];setMode(0);bar.value=D.seconds[frame];bar.oninput()}
 for(const k of Object.keys(base.sizes).filter(s=>!lock.includes(s)))$('#catalog').add(new Option(k,k))
 surfaces.forEach(k=>$('#finish').add(new Option(k,k)))
 $('#add').onclick=()=>edit((p,obj)=>{const o=add(p,$('#catalog').value,attached.includes($('#catalog').value)?obj:null);validate(p);selected=o.id})
 $('#remove').onclick=()=>edit(remove)
 $('#finish').onchange=e=>edit((p,obj)=>obj.material=e.target.value)
 $('#tint').onchange=e=>edit((p,obj)=>obj.color=e.target.value)
 $('#restore').onclick=()=>{if(confirm('Restore this plan to its original synthetic layout?'))commit(clone(seed))}
 $('#undo').onclick=()=>{future.push(plan);plan=history.pop();save();refresh()}
 $('#redo').onclick=()=>{history.push(plan);plan=future.pop();save();refresh()}
 $('#calibrate').onchange=e=>edit(p=>{
   const height=e.target.valueAsNumber
   for(const o of p.items)for(const k of ['x','y','z','w','h','d','along'])if(k in o)o[k]*=height/p.height
   p.height=height
 })
 $('#export').onclick=()=>{
   const a=document.createElement('a');a.download='Video3D-plan.json'
   a.href=URL.createObjectURL(new Blob([JSON.stringify(plan,null,2)],{type:'application/json'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)
 }
 $('#import').onclick=()=>$('#file').click()
 $('#file').onchange=async e=>{
   const f=e.target.files[0];if(!f)return
   if(f.size>2000000)return notify('Choose a smaller JSON plan')
   const txt=await f.text();attempt(()=>commit(JSON.parse(txt)));e.target.value=''
 }
 // Local command grammar. All proposals use the same validated edit operations as the inspector.
 function propose(text){
   const p=clone(plan)
   function resolve(s){
     const match=choice(s==='selected'?selected:s,p.items)
     if(match)return match
     const list=p.items.filter(o=>o.kind===s)
     if(list.length!==1)throw Error('Choose one element by ID, e.g. chair-1')
     return list[0]
   }
   for(let cmd of text.toLowerCase().trim().split(/\s*(?:,|\band then\b|\bthen\b)\s*/)){
     cmd=cmd.replace(/\b(?:please|the|a|an)\s+/g,'').replace(/\s+/g,' ').replace(/[.!]$/,'')
     let m
     if(m=cmd.match(/^(?:paint|make|change|set) (\S+) (?:to )?(\S+)$/)){
       const list=m[1]==='walls'?p.items.filter(o=>o.kind==='wall'):[resolve(m[1])]
       for(const o of list){
         const v=m[2]
         if(surfaces.includes(v))o.material=v
         else if(Object.hasOwn(palette,v)||/^#[a-f0-9]{6}$/.test(v)){
           o.color=palette[v]||v
           if(v==='oak'||v==='walnut')o.material='wood'
         }else throw Error('Use a material, color name or #rrggbb')
       }
     }else if(m=cmd.match(/^add (\w+)(?: (?:to|on|beside|next to) (\S+))?$/)){
       add(p,m[1],m[2]?resolve(m[2]):attached.includes(m[1])?resolve('selected'):null)
     }else if(m=cmd.match(/^(remove|delete) (\S+)$/))remove(p,resolve(m[2]))
     else if(m=cmd.match(/^move (\S+) (?:beside|next to) (\S+)$/))beside(p,resolve(m[1]),resolve(m[2]))
     else if(m=cmd.match(/^move (\S+) (left|right|forward|back|up|down) ([\d.]+)\s*(m|cm|meters?)?$/)){
       const o=resolve(m[1]),dir=m[2],v=+m[3]*(m[4]==='cm'?.01:1)
       const key=['up','down'].includes(dir)?'y':o.parent?'along':['left','right'].includes(dir)?'x':'z'
       o[key]+=v*(['left','forward','down'].includes(dir)?-1:1)
     }else if(m=cmd.match(/^rotate (\S+) (?:by )?(-?[\d.]+)(?: degrees|°)?$/)){
       const o=resolve(m[1]);if(o.parent)throw Error('Rotate the host wall instead')
       o.turn+=+m[2]
     }else if(m=cmd.match(/^(widen|shorten|raise) (\S+) to ([\d.]+)\s*m?$/)){
       resolve(m[2])[m[1]==='raise'?'h':'w']=+m[3]
     }else throw Error('Command not recognized. See example instructions.')
   }
   validate(p);return p
 }
 function answer(text){
   const q=text.trim().toLowerCase().replace(/[?.!]$/,'').replace(/\bthe\s+/g,'')
   const m=q.match(/^(how big is|size of|dimensions of|what is near|what's near|what is beside|find|show|where is|what material is) ([-\w]+)$/)
   if(!m)return false
   const o=choice(m[2]==='selected'?selected:m[2])||plan.items.find(v=>v.kind===m[2])
   if(!o)throw Error('Choose an element from the scene list.')
   select(o.id)
   const center=obj=>{
     if(!obj.parent)return [obj.x,obj.z]
     const p=choice(obj.parent),a=p.turn*Math.PI/180
     return [p.x+obj.along*Math.cos(a),p.z-obj.along*Math.sin(a)]
   }
   const [x,z]=center(o),dimension=v=>v.toFixed(2)+' m'
   if(/near|beside/.test(m[1])){
     const list=plan.items.filter(v=>v!==o&&!lock.includes(v.kind)&&v.kind!=='wall').map(v=>{
       const [a,b]=center(v)
       return [v.id,Math.hypot(x-a,z-b)]
     }).sort((a,b)=>a[1]-b[1])
     notify('Nearest to '+o.id+' by estimated floor-plan centers: '+list.slice(0,3).map(([id,d])=>id+' ('+dimension(d)+')').join(', '))
   }else if(/show|find|where/.test(m[1])){
     setView('plan');focus.set(x,0,z);zoom=lock.includes(o.kind)?1:2.2
     notify(o.id+' at X '+dimension(x)+', Z '+dimension(z)+(o.parent?' on '+o.parent:'')+'. '+o.source+'.')
   }else if(m[1].includes('material')){
     notify(o.id+' uses '+o.material+' '+o.color+'. Finish is an estimate or a design choice.')
   }else notify(o.id+' estimated width, height and depth: '+[o.w,o.h,o.d].map(dimension).join(' x '))
   return true
 }
 $('#assistant').onsubmit=e=>{
   e.preventDefault()
   pending=null;refresh()
   attempt(()=>{
     if(answer($('#command').value))return
     pending=propose($('#command').value)
     refresh();notify('Preview only. Apply to keep these edits or cancel to discard.')
   })
 }
 $('#accept').onclick=()=>{if(pending)commit(pending)}
 $('#cancel').onclick=()=>{pending=null;refresh();notify('Preview discarded.')}
 const ray=new T.Raycaster(),ground=new T.Plane(new T.Vector3(0,1,0),0)
 function pointer(e){
   const r=surface.getBoundingClientRect()
   ray.setFromCamera({x:(e.clientX-r.left)/r.width*2-1,y:1-(e.clientY-r.top)/r.height*2},cam)
   return ray.ray.intersectPlane(ground,new T.Vector3())
 }
 function hit(){
   const hits=ray.intersectObjects(roots.filter(g=>g.visible),true)
   return hits.find(r=>r.object.visible)?.object.parent.userData.id
 }
 surface.onpointerdown=e=>{
   if(walking()){
     stop();surface.setPointerCapture(e.pointerId)
     touches.set(e.pointerId,{x:e.clientX,y:e.clientY});return
   }
   if(!cam||drag)return
   surface.setPointerCapture(e.pointerId)
   const pos=pointer(e),id=hit(),o=choice(id)
   drag={x:e.clientX,y:e.clientY,pos,id,orig:o&&clone(o),moved:false}
 }
 surface.onpointermove=e=>{
   if(walking())return look(e)
   if(!drag||!surface.hasPointerCapture(e.pointerId))return
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y
   if(Math.abs(dx)+Math.abs(dy)<2)return
   drag.moved=true
   if(view==='orbit'){theta-=dx*.008;tilt=T.MathUtils.clamp(tilt+dy*.006,.16,1.56)}
   else{
     const now=pointer(e),o=drag.orig
     if(mode===2&&!pending&&o&&drag.id&&!lock.includes(o.kind)&&!o.parent){
       const group=roots.find(g=>g.userData.id===drag.id)
       group.position.set(o.x+now.x-drag.pos.x,o.y,o.z+now.z-drag.pos.z)
       drag.end=group.position.clone()
     }else focus.sub(now.sub(drag.pos))
   }
   drag.x=e.clientX;drag.y=e.clientY;dirty=true
 }
 surface.onpointerup=e=>{
   const d=drag;drag=null
   if(!d||mode!==2||pending)return
   if(d.end){
     selected=d.id;edit((p,o)=>{o.x=d.end.x;o.z=d.end.z})
   }else if(!d.moved&&d.id)select(d.id)
 }
 surface.onpointercancel=()=>{drag=null;refresh()}
 surface.onwheel=e=>{
   if(walking()){e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))}
   else{e.preventDefault();zoom=T.MathUtils.clamp(zoom*Math.exp(-e.deltaY*.0015),.35,9);dirty=true}
 }
 tabs.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>setMode(+b.dataset.mode))
 tabs.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>setView(b.dataset.view))
 $('#command').oninput=()=>{if(pending){pending=null;refresh();notify('Preview cleared. Submit to preview the new command.')}}
 $('#reset')?.addEventListener('click',home)
 $('#fit').onclick=()=>{resetView();reset();home()}
 play.addEventListener('click',()=>{if(mode){home();setView('walk')}})
 bar.addEventListener('input',()=>{if(mode){home();setView('walk')}})
 window.addEventListener('resize',()=>dirty=true)
 try{
   const data=localStorage.getItem(storage)
   if(data){const prior=JSON.parse(data);validate(prior);plan=prior}
 }catch{notify('Local copy unavailable. Use Save JSON.')}
 return {draw,get moving(){return walking()&&(held.size||advance||strafe)},get mode(){return mode}}
})()

 const open=i=>{
   bar.value=times[i];reset()
   if(!studio.mode)$('[data-mode="1"]').click()
   dirty=true
 }
 $('[data-mode="0"]').addEventListener('click',exit)
 $('#saved').textContent='Session only. Save JSON to keep edits. Exports contain private floor plan data.'
 const zoomBtn=(id,dy)=>$(id).onclick=()=>$('#studioCanvas').dispatchEvent(new WheelEvent('wheel',{deltaY:dy}))
 zoomBtn('#zoomIn',-185);zoomBtn('#zoomOut',185)
 function tick(now){
   const dt=Math.min(.12,(now-prev)/1000);prev=now
   if(playing){bar.value=+bar.value+dt;dirty=true;if(+bar.value>=end-.01)stop()}
   if(studio.mode&&(dirty||keys.size||studio.moving)&&window.innerWidth){
     let i=times.findIndex(t=>t>=+bar.value)
     if(i<0)i=times.length-1
     const a=Math.max(0,i-1),frac=(+bar.value-times[a])/(times[i]-times[a]||1)
     let [x,y,z]=D.cams[i].map((row,j)=>row.map((v,k)=>v*frac+D.cams[a][j][k]*(1-frac)))
     ;[x,z]=rotate(x,z,yaw);[y,z]=rotate(y,z,pitch)
     const forward=keys.has('w')-keys.has('s'),right=keys.has('d')-keys.has('a')
     for(let j=0;j<3;j++)move[j]+=dt*(forward*z[j]+right*x[j])
     for(const row of [x,y,z])for(let j=0;j<3;j++)row[3]-=row[j]*move[j]
     studio.draw(x,y,z,i,dt);dirty=false
   }
   requestAnimationFrame(tick)
 }
 open(index);requestAnimationFrame(tick)
 return open
}
