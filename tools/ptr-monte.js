// Historical replay only. The recorded track renderer may interpolate between
// observations. The rolling fit below never uses its interpolated XY position.
function makeForecast(){
 const {sin,cos,atan2,hypot}=Math,pink='#ff91cd';
 function normals(seed){
 let state=seed>>>0;
 function random(){state=(Math.imul(state,1664525)+1013904223)>>>0;return (state+.5)/4294967296}
 return ()=>Math.sqrt(-2*Math.log(random()))*cos(2*PI*random())
}
function ensemble(seed){
 const normal=normals(seed);
 return Array.from({length:500},()=>Array.from({length:5},normal))
}
let seed=5172,draws=ensemble(seed);
// Ellipses from empirical distances in the endpoint cloud's principal axes.
const levels=[['P50',mint],['P90',gold],['P95','#ff914e']];
function contours(pts){
 let xx=0,yy=0,xy=0;
 for(const [x,y] of pts){xx+=x*x;yy+=y*y;xy+=x*y}
 const phi=atan2(2*xy,xx-yy)/2,c=cos(phi),s=sin(phi),d=hypot(xx-yy,2*xy);
 const a=Math.sqrt((xx+yy+d)/(2*pts.length)),b=Math.sqrt(Math.max(0,xx+yy-d)/(2*pts.length));
 if(!a)return [];
 const dist=pts.map(([x,y])=>hypot((x*c+y*s)/a,b>a*1e-6?(y*c-x*s)/b:0)).sort((x,y)=>x-y);
 return [249,449,474].map((index,i)=>{
   const radius=dist[index]/cos(PI/96),outline=[];
   for(let j=0;j<=96;j++){
     const angle=(2*j+1)*PI/96,x=radius*a*cos(angle),y=radius*b*sin(angle);
     outline.push([x*c-y*s,x*s+y*c])
   }
   return [outline,levels[i][1]]
 })
}
function dispersion(f){
 if(!f.fit.length)return null;
 const [x,y,z,end]=f.fit.at(-1),dt=end-f.fit[0][3];
 if(dt<=0)return null;
 const tau=2,wind=+$('bias').value*dt,gust=$('gusts').checked?+$('gust').value*Math.sqrt(Math.max(0,2*tau*(dt+tau*Math.expm1(-dt/tau)))):0;
 const drift=+$('drift').value/100;
 const pts=draws.map(([a,b,c,d,e])=>{
  const dx=wind*a+gust*c+(x-f.raw[0])*drift*e,dy=wind*b+gust*d+(y-f.raw[1])*drift*e;
  return [dx,dy,hypot(dx,dy)]
 });
 const sorted=pts.map(p=>p[2]).sort((a,b)=>a-b);
 return {pts,contours:contours(pts),x,y,z,dt,r50:sorted[249],r90:sorted[449],max:sorted[499],label:'+'+dt.toFixed(1)+' s'}
}
function scatter(g,m,x,y,size,extent,mini){
 const unit=size/extent;
 g.save();g.translate(x,y);
 for(let j=-4;j<=4;j++){
  const u=size*j/4,l=j?'#20394c':'#426079';
  path(g,[[u,-size],[u,size]],l,.8);path(g,[[-size,u],[size,u]],l,.8)
 }

 for(const [dx,dy,r] of m.pts){
  dot(g,dx*unit,-dy*unit,mini?.95:1.95,'#ff97cc88')
 }
 for(const [pts,col] of m.contours)path(g,pts.map(([a,b])=>[a*unit,-b*unit]),col,mini?1:1.6);
 path(g,[[-5,0],[5,0]],'white',1.3);path(g,[[0,-5],[0,5]],'white',1.3);
 g.restore()
}
function detailChart(g,w,h,m){
 g.fillStyle='#0a1725';g.fillRect(0,0,w,h);
 if(!m){
  return
 }
 const right=clamp(w*.34,115,194),cw=w-right,sz=Math.min(cw-52,h-60)/2;
 const x=cw/2,y=h/2,extent=Math.max(5,Math.ceil(m.max/5)*5);
 scatter(g,m,x,y,sz,extent,false);
 levels.forEach(([name,color],i)=>text(g,name,x+(i-1)*Math.min(48,sz*.63),y-sz-9,color,10,'center'));
 text(g,'N',x-sz+4,y-sz+13,mut,10);
 text(g,'E',x+sz+9,y+4,mint,11);
 text(g,'±'+extent+' m',x,y+sz+19,mut,10,'center');
 const l=cw+13;
 path(g,[[cw,14],[cw,h-14]],'#26394c');
 const y0=h*.5-Math.min(h*.395,128),step=Math.min(64,h*.207);
 text(g,'500 SAMPLES',l,y0+6,mint,11);
 text(g,m.label.toUpperCase(),l,y0+24,mut,10);
 for(const [i,r,col,k] of [[0,m.r90,pink,'R90  /  90%'],[1,m.r50,mint,'R50  /  50%']]){
   const yy=y0+step*(.86+i);
   text(g,k,l,yy,mut,10);text(g,r.toFixed(1)+' m',l,yy+22,col,clamp(w*.035,16,22))
 }
 const yy=y0+step*2.98;
 text(g,'RADIAL DISTANCE',l,yy,mut,10);
 const bins=Array(16).fill(0);
 for(const p of m.pts)bins[Math.min(15,Math.floor(p[2]*16/extent))]++;
 const max=Math.max(...bins),bw=(right-28)/16,barH=Math.min(32,step*.52);
 bins.forEach((v,i)=>{let by=barH*v/max;g.fillStyle=i*extent/16<m.r50?mint:i*extent/16<m.r90?pink:mut;g.fillRect(l+i*bw,yy+barH+9-by,bw-2,by)});
 text(g,'0',l,yy+barH+22,mut,9);text(g,extent+' m',w-14,yy+barH+22,mut,9,'right')
}
function footprints(g,project,f){
 const m=f.mc;
 if(!m)return;
 const outlines=m.contours.map(([pts,col])=>[pts.map(([x,y])=>project([m.x+x,m.y+y,m.z])),col]);
 if(outlines.length)path(g,outlines[1][0],'#ffd16618',1,[],true);
 // A small representative subset of endpoints is connected to the fit.
 for(let i=0;i<24;i++){
  const [dx,dy]=m.pts[i*20];
  path(g,f.fit.filter((p,j)=>j%4===0||j===f.fit.length-1).map(p=>{
   const a=(p[3]-f.fit[0][3])/m.dt;
   return project([p[0]+dx*a,p[1]+dy*a,p[2]])
  }),'#ff87c832',.9)
 }
 for(let [dx,dy,r] of m.pts){
  const [x,y]=project([m.x+dx,m.y+dy,m.z]);dot(g,x,y,1.2,r<=m.r90?'#ff91d082':'#d2dff080')
 }
 for(const [pts,col] of outlines)path(g,pts,col,1.4)
}

 function slope(rows,column){
  const center=rows.reduce((sum,r)=>sum+r[0],0)/rows.length;
  let xx=0,xy=0;
  for(const row of rows){
   const delta=row[0]-center;
   xx+=delta*delta;
   xy+=delta*row[column];
  }
  return xx?xy/xx:0;
 }
 // Reuse the same draw for repeated renders at a given time and settings.
 let cached=null,key='';
 function model(i,shown,flag){
  const h=+$('historySec').value,preview=+$('ahead').value;
  const dt=Math.min(preview,duration-t),end=t+dt;
  const last=fixes[shown-1],row=samples[i];
  const id=[t,i,shown,flag,seed,h,preview,$('bias').value,$('gust').value,$('drift').value,$('gusts').checked].join('/');
  if(key===id&&cached)return cached;
  key=id;
  const heights=samples.slice(before(samples,Math.max(0,row[0]-h)),i+1);
  const climb=slope(heights,1);
  const useHeight=dt>0&&row[0]-heights[0][0]>=1;
  const z=useHeight?row[1]+climb*dt:null;
  const recent=[];
  for(let k=shown-1;k>=0;k--){
   const p=fixes[k];
   if(p[0]<last[0]-h || (recent.length && recent.at(-1)[0]-p[0]>2))break;
   recent.push(p)
  }
  const result={fit:[],mc:null,z,end,dt,n:recent.length,why:''};
  cached=result;
  if(dt<=0)result.why=t>=duration?'End of log':'Increase preview to see a fit';
  else if(flag!==1||t-last[0]>1)result.why='No fresh GPS · XY preview paused';
  else if(recent.length<3||!useHeight)result.why='Waiting for three recent GPS changes';
  if(result.why)return result;

  const vx=slope(recent,1),vy=slope(recent,2);
  const raw=[last[1],last[2],row[1]];
  for(let k=0;k<=12;k++){
   const step=(end-last[0])*k/12;
   result.fit.push([last[1]+vx*step,last[2]+vy*step,row[1]+climb*(last[0]+step-t),last[0]+step])
  }

  result.mc=dispersion({fit:result.fit,raw});
  result.mc.label='+'+dt.toFixed(1)+' s';
  return result
 }
 function draw(g,project,result){
  if(!result.mc)return;
  footprints(g,project,result);
  path(g,result.fit.map(project),pink,2,[4,3]);
  dot(g,...project(result.fit.at(-1)),3.5,pink);
 }
 function update(i,shown,flag){
  const f=model(i,shown,flag),m=f.mc;
  $('fitLabel').textContent=m?'┄ Rolling fit · '+f.n+' GPS changes':f.why;
  $('horizon').textContent=(+$('ahead').value).toFixed(1)+' s';
  $('spread').textContent=m?'R90 · '+m.r90.toFixed(1)+' m':'R90 · —';
  if(!$('mcBody').hidden){
   $('futureTime').textContent=f.dt?f.end.toFixed(1)+' s':'—';
   $('futureZ').textContent=f.z===null?'—':height(f.z);
   $('historyN').textContent=m?f.n:'—';
   $('biasOut').textContent=(+$('bias').value).toFixed(1)+' m/s';
   $('gustOut').textContent=$('gusts').checked?(+$('gust').value).toFixed(1)+' m/s':'Off';
   $('gust').disabled=!$('gusts').checked;
   $('driftOut').textContent=$('drift').value+'%';
   $('mcExplain').textContent=m?'Offsets around the pink trend. P50, P90 and P95 enclose simulated samples. R90 is the radius containing 90% of draws. Scenario assumptions are illustrative.':
     f.why+'. '+(f.z===null?'Select a time with more history or preview remaining.':'The height trend uses recorded barometer samples only.');
   const [g,w,h]=context($('endpoints'));
   if(m)detailChart(g,w,h,m);
   else{
    text(g,'Horizontal preview unavailable',w/2,h/2-8,mut,12,'center');
    text(g,'Try the example at 40 s',w/2,h/2+16,mint,11,'center')
   }
  }
  return f
 }
 function expand(value){
  $('mcBody').hidden=!value;
  $('monte').setAttribute('aria-expanded',String(value));
  $('monte').textContent=value?'Monte Carlo −':'Monte Carlo ＋';
  render()
 }
 function defaults(){
  for(const [id,val] of Object.entries({historySec:5,ahead:4,bias:.7,gust:1.8,drift:5}))$(id).value=val;
  $('gusts').checked=true;seed=5172;draws=ensemble(seed);
 }
 function init(){
  $('monte').onclick=()=>expand($('mcBody').hidden);
  $('spread').onclick=()=>expand(true);
  $('example').onclick=()=>{pause();defaults();seek(40);expand(true)};
  $('restore').onclick=()=>{defaults();render()};
  $('reroll').onclick=()=>{draws=ensemble(++seed);render()};
  for(const id of ['historySec','ahead','bias','gust','drift','gusts'])$(id).oninput=render;
  new ResizeObserver(()=>{if(!$('mcBody').hidden)render()}).observe($('endpoints'))
 }
 return {update,draw,init}
}
