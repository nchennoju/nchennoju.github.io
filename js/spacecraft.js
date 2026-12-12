// Small perspective renderer for the homepage. Model coordinates use +Z toward the viewer.
(function () {
  "use strict";
  const hero = document.querySelector(".hero");
  if (!hero) return;
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const tau = Math.PI * 2;
  const faces = [];
  let steel, dark, body;
  const pigments=new Map();
  function face(points, color) {
    if(!pigments.has(color)){
      const digits=color.slice(1);
      const hex=parseInt(digits.length===3 ? digits.replace(/./g,c=>c+c) : digits,16);
      pigments.set(color,[hex>>16,hex>>8&255,hex&255]);
    }
    const [a,b,c] = points;
    const u = b.map((n,i) => n-a[i]), v = c.map((n,i) => n-a[i]);
    const normal = [u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    const len = Math.hypot(...normal);
    faces.push({points, normal:normal.map(n=>n/len), color:pigments.get(color)});
  }
  function box(x,y,z,w,h,d,color) {
    const corners = [-1,1].flatMap(k => [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) =>
      [x+i*w/2,y+j*h/2,z+k*d/2]));
    [[4,5,6,7],[1,0,3,2],[0,4,7,3],[5,1,2,6],[3,7,6,2],[0,1,5,4]].forEach(ids =>
      face(ids.map(n=>corners[n]),color));
  }
  const blue="#309afc", amber="#ff9138";
  // Tapered sections along the model's local Z axis.
  function hull(profile, x=0, y=0, sides=16,flatten=1) {
    let previous;
    for(const [z,r,color] of profile){
      const ring=Array.from({length:sides},(_,i)=>{
        const a=tau*i/sides;
        return [x+r*Math.cos(a),y+flatten*r*Math.sin(a),z];
      });
      if(previous) ring.forEach((v,i)=>{
        const j=(i+1)%sides;
        face([previous[i],previous[j],ring[j],v],color);
      });
      previous=ring;
    }
  }
  function sheet(points,color){
    face(points,color);
    face(points.slice().reverse(),color);
  }
  const glass="#12273f", cyan="#50e2fa";
  function rocket(){
    // Continuous pearl shell, recessed dark bands and polished silver edges.
    hull([[-4.48,.01],[-4.46,.4,glass],[-4.37,.41,steel],[-4.04,.3,dark],
      [-3.98,.55,steel],[-3.75,.6,dark],[-3.68,.61,cyan],[-3.2,.61,body],
      [-2.15,.61,body],[-1.9,.61,body],[-1.84,.61,steel],[-1.15,.61,body],
      [-.35,.61,body],[.35,.61,body],[.39,.61,steel],[.49,.61,blue],
      [.55,.61,cyan],[.9,.61,glass],[.95,.61,steel],[1.25,.63,body],
      [1.85,.68,body],[2.25,.68,body],[2.32,.68,cyan],[2.68,.67,glass],
      [2.76,.665,steel],[3.15,.62,body],[3.55,.53,body],[3.97,.39,body],
      [4.29,.23,body],[4.49,.07,body],[4.52,.002,steel]],0,0,28);
    for(let i=0;i<4;i++){
      const a=i*tau/4+.52;
      const fin=(r,z)=>[r*Math.cos(a),r*Math.sin(a),z];
      sheet([fin(.57,-3.87),fin(1.36,-4.19),fin(1.24,-3.55),fin(.57,-2.06)],body);
      sheet([fin(.58,-3.87),fin(1.36,-4.19),fin(1.32,-3.98),fin(.58,-3.43)],glass);
      sheet([fin(1.36,-4.19),fin(1.52,-4.25),fin(1.4,-3.76),fin(1.24,-3.55)],blue);
      sheet([fin(1.52,-4.25),fin(1.57,-4.26),fin(1.45,-3.82),fin(1.4,-3.76)],cyan);
    }
  }
  function wing(){
    // Sculpted leading edge and a notched, swept trailing edge.
    for(const s of [-1,1]){
      const stations=[
        [0,2.55,-1.52,.61],[.7,2.08,-1.32,.46],[1.32,1.63,-.52,.25],
        [2.6,.68,-1.1,.17],[2.71,.6,-1.16,.16],[2.98,.4,-1.29,.15],
        [3.92,-.36,-1.83,.11],[4.3,-.73,-2.06,.09],[4.57,-1.13,-2.28,.05]
      ];
      function point(i,t,side){
        const [x,front,rear,r]=stations[i];
        const lift=.06*x+Math.max(0,x-4.3)*1.95;
        return [s*x,side*r*Math.sin(Math.PI*Math.pow(t,.72))-lift,front+(rear-front)*t];
      }
      const cuts=[0,.08,.35,.76,.8,1];
      for(let i=0;i<stations.length-1;i++){
        for(let j=1;j<cuts.length;j++) for(const side of [-1,1]){
          const a=cuts[j-1],b=cuts[j];
          let paint=[body,body,body,cyan,blue,body,glass,blue][i];
          if(j===1) paint=i>5?cyan:steel;
          if(j===4) paint=dark;
          if(j===5) paint=i>5?cyan:steel;
          sheet([point(i,a,side),point(i+1,a,side),point(i+1,b,side),point(i,b,side)],paint);
        }
      }
    }
    hull([[-.78,.01],[-.18,.29,glass],[.48,.4,glass],[.95,.36,"#245079"],
      [1.41,.25,glass],[1.76,.01,glass]],0,-.55);
    hull([[-1.74,.01],[-1.62,.23,blue],[-1.22,.29,dark]]);
  }
  function quad(){
    for(const s of [-1,1]) for(const t of [-1,1]){
      const x=2.12*s,z=1.86*t;
      const arm=(u,v,h)=>[s*(.46+1.66*u+v),.06-.14*u+h,t*(.62+1.24*u-v)];
      for(let i=0;i<4;i++){
        const a=i/4,b=a+.25, r=.18-.08*a, q=r-.02;
        sheet([arm(a,-r,-.1),arm(a,r,-.1),arm(b,q,-.1),arm(b,-q,-.1)],i===2?dark:body);
        for(const k of [-1,1]){
          sheet([arm(a,k*r,-.1),arm(b,k*q,-.1),arm(b,k*q,.12),arm(a,k*r,.12)],steel);
        }
        sheet([arm(a,-r,.12),arm(a,r,.12),arm(b,q,.12),arm(b,-q,.12)],dark);
      }
      // Turn each stack upright while retaining the local face normals.
      const start=faces.length;
      hull([[-.32,.01],[-.26,.22,dark],[-.06,.29,body],[.06,.3,body],
        [.13,.29,t>0?cyan:amber],[.29,.23,glass],[.31,.01,steel]],0,0,10);
      for(let i=start;i<faces.length;i++){
        const f=faces[i];
        f.points=f.points.map(([a,b,c])=>[x+a,-c-.06,z+b]);
        const [a,b,c]=f.normal;
        f.normal=[a,-c,b];
      }
      box(x,-.45,z,.19,.18,.19,steel);
    }
    hull([[-1.54,.01],[-1.41,.43,dark],[-1.32,.52,blue],[-1,.62,body],
      [-.44,.73,body],[-.34,.74,steel],[.45,.79,body],[.81,.79,body],
      [.92,.77,cyan],[1.18,.68,glass],[1.3,.54,body],[1.32,.01,steel]],0,-.12,12,.74);
    box(0,-.655,-.08,.53,.05,.92,dark);
    for(let i=0;i<4;i++)box(0,-.69,-.32+i*.17,.31,.025,.06,cyan);
    hull([[1,.01],[1.22,.4,dark],[1.55,.4,glass],[1.59,.37,steel],
      [1.62,.29,glass],[1.64,.25,blue],[1.66,.21,cyan],[1.68,.16,glass],[1.7,.01,"#154778"]],0,.16);
  }
  function propeller(x,z,angle,vertical,col){
    for(const s of [-1,1]){
      const blade=(u,v)=>{
        const a=s*(u*Math.cos(angle)-v*Math.sin(angle));
        const b=s*(v*Math.cos(angle)+u*Math.sin(angle));
        return vertical?[a,b,z]:[x+a,-.44,z+b];
      };
      sheet([blade(.07,-.05),blade(.62,-.15),blade(.62,.12),blade(.07,.05)],dark);
      sheet([blade(.62,-.15),blade(1.39,-.07),blade(1.39,.12),blade(.62,.12)],steel);
      sheet([blade(1.39,-.07),blade(1.54,.01),blade(1.5,.12),blade(1.39,.12)],col);
    }
  }
  const models=[
    {id:"rocket",name:"Rocket",build:rocket,angles:[.1,1.28,-.49],size:10},
    {id:"wing",name:"Flying wing",build:wing,angles:[-.96,-.36,.16],size:10},
    {id:"quad",name:"Quadcopter",build:quad,angles:[-.67,-.47,-.13],size:9.5},
  ];
  let model, baseCount;
  const viewer=document.createElement("div");
  viewer.className="vehicle-view";
  const controls=document.createElement("div");
  controls.className="vehicle-options";
  controls.setAttribute("role","group");
  controls.setAttribute("aria-label","Choose a 3D model");
  for(const item of models){
    const button=document.createElement("button");
    button.type="button";
    button.textContent=item.name;
    button.addEventListener("click",()=>select(item));
    controls.append(button);
  }
  function buildModel(){
    const style=getComputedStyle(document.documentElement);
    body=style.getPropertyValue("--vehicle-body").trim();
    steel=style.getPropertyValue("--vehicle-metal").trim();
    dark=style.getPropertyValue("--vehicle-trim").trim();
    faces.length=0;
    model.build();
    baseCount=faces.length;
  }
  function select(item){
    model=item;
    document.documentElement.dataset.vehicle=item.id;
    document.dispatchEvent(new Event("vehiclechange"));
    buildModel();
    yaw=pitch=turn=tilt=hoverX=hoverY=0;
    Array.from(controls.children).forEach((button,i)=>button.setAttribute("aria-pressed",models[i]===item));
    canvas.setAttribute("aria-label",item.name+" 3D model. Drag or use arrow keys to rotate. Home resets the view.");
    draw();
    request();
  }
  canvas.className="spacecraft";
  canvas.tabIndex=0;
  canvas.setAttribute("role","img");
  canvas.title="Drag to rotate · Home to reset";
  viewer.append(canvas,controls);
  hero.append(viewer);
  hero.classList.add("has-model");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let width=0,height=0,frame=0,visible=true,last=0,time=0;
  let yaw=0,pitch=0,turn=0,tilt=0,hoverX=0,hoverY=0,drag=null;
  select(models[0]);
  // Repaint without resetting the camera, animation clock or scroll timeline.
  new MutationObserver(()=>{
    buildModel();
    draw();
  }).observe(document.documentElement,{attributes:true,attributeFilter:["data-theme"]});
  function draw() {
    if(!width || !height) return;
    ctx.clearRect(0,0,width,height);
    const idle=motion.matches ? 0 : Math.sin(time*.7);
    faces.length=baseCount;
    const spin=motion.matches ? .45 : time*4;
    if(model.build===quad){
      for(const s of [-1,1]) for(const t of [-1,1]){
        propeller(2.12*s,1.86*t,spin*s*t+.6*s,false,t>0?blue:amber);
      }
    } else if(model.build===wing) propeller(0,-1.72,spin,true,amber);
    const [a,b,c]=model.angles;
    const ax=a+pitch+.045*idle, ay=b+yaw, az=c+.03*idle;
    const [cx,cy,cz]=[ax,ay,az].map(Math.cos);
    const [sx,sy,sz]=[ax,ay,az].map(Math.sin);
    function rotate([x,y,z]) {
      const a=y*cx-z*sx, b=y*sx+z*cx, c=x*cy+b*sy;
      return [c*cz-a*sz,c*sz+a*cz,b*cy-x*sy];
    }
    let scale=Math.min(width/model.size,height/7.65);
    const queue=[];
    for(const f of faces){
      const [nx,ny,nz]=rotate(f.normal);
      const vertices=f.points.map(rotate);
      const [x,y,z]=vertices[0];
      if(nz*(18-z)-nx*x-ny*y<=0) continue;
      const depth=vertices.reduce((sum,v)=>sum+v[2],0)/vertices.length;
      const light=Math.max(0,-.36*nx-.8*ny+.48*nz);
      // Fit extreme viewing angles, including the full sweep of the props.
      for(const [px,py,pz] of vertices){
        const distance=(18-pz)/18;
        scale=Math.min(scale,width*.48*distance/Math.abs(px),height*.48*distance/(Math.abs(py)+.15));
      }
      const highlight=Math.pow(Math.max(0,-.22*nx-.46*ny+.86*nz),22);
      queue.push({f,vertices,depth,light,highlight});
    }
    queue.sort((a,b)=>a.depth-b.depth);
    for(const {f,vertices,light,highlight} of queue){
      const p=vertices.map(([x,y,z])=>[width*.5+x*scale*18/(18-z),height*.5+idle*scale*.11+y*scale*18/(18-z)]);
      ctx.beginPath();
      for(const v of p) ctx.lineTo(...v);
      ctx.closePath();
      // Shade the outline and face together to avoid seams between facets.
      const gain=.46+.54*light;
      const [r,g,b]=f.color;
      const tint="rgb("+Math.round(r*gain+highlight*79)+","+Math.round(g*gain+highlight*91)+","+Math.round(b*gain+highlight*101)+")";
      ctx.fillStyle=ctx.strokeStyle=tint;
      ctx.lineWidth=.8;
      ctx.fill();
      ctx.stroke();
    }
  }

  function request() {
    if(visible && !document.hidden && !frame) frame=requestAnimationFrame(animate);
  }
  function animate(now) {
    frame=0;
    if(!visible || document.hidden) return;
    const dt=Math.min(50,now-last);
    if(dt<30 && !drag){ request(); return; }
    last=now;
    const mix=motion.matches || drag ? 1 : 1-Math.exp(-dt/100);
    if(!motion.matches) time+=dt/1000;
    yaw+=(turn+hoverX-yaw)*mix;
    pitch+=(tilt+hoverY-pitch)*mix;
    draw();
    if(!motion.matches) request();
  }
  new ResizeObserver(()=>{
    width=canvas.clientWidth;height=canvas.clientHeight;
    const ratio=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(width*ratio);canvas.height=Math.round(height*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    draw();
    request();
  }).observe(canvas);
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    request();
  }).observe(hero);
  document.addEventListener("visibilitychange",request);
  function rest(){ hoverX=hoverY=0; request(); }
  motion.addEventListener("change",rest);
  hero.addEventListener("pointerleave",rest);
  hero.addEventListener("pointermove",e=>{
    if(drag && drag.id===e.pointerId){
      turn=drag.turn+(e.clientX-drag.x)*4/width;
      if(e.pointerType!=="touch") tilt=clamp(drag.tilt-(e.clientY-drag.y)*2/height);
      request();
    } else if(!drag && !motion.matches && e.pointerType==="mouse"){
      const bounds=hero.getBoundingClientRect();
      hoverX=((e.clientX-bounds.left)/bounds.width-.5)*.52;
      hoverY=(.5-(e.clientY-bounds.top)/bounds.height)*.36;
    }
  });
  function clamp(v){return Math.max(-.95,Math.min(.75,v));}
  canvas.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.button!==0) return;
    canvas.setPointerCapture(e.pointerId);
    turn=yaw; tilt=pitch;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,turn,tilt};
    rest();
  });
  canvas.addEventListener("lostpointercapture",()=>{drag=null;});
  canvas.addEventListener("keydown",e=>{
    switch(e.key){
      case "ArrowLeft": turn-=.2; break;
      case "ArrowRight": turn+=.2; break;
      case "ArrowUp": tilt=clamp(tilt+.15); break;
      case "ArrowDown": tilt=clamp(tilt-.15); break;
      case "Home": turn=tilt=0; break;
      default: return;
    }
    e.preventDefault();rest();
  });
})();
